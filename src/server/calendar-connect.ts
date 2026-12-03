import "server-only";

import { calendarProviderSchema, type AppleCalendars, type AppleConnectInput, type AppleLoginInput, type CalendarProviderName } from "@/lib/calendar-sync";
import { CalendarProviderError, isOAuthProvider, type CalendarInfo, type OAuthCalendarProvider } from "@/server/calendars";
import { calendarMode, calendarProvider, providerStates } from "@/server/calendars/runtime";

import { ApiError } from "./api-error";
import { createOAuthState, verifyOAuthState } from "./calendar-oauth-state";
import { appleCredentials, requireOwnCalendars, saveConnection, suggestChoices } from "./calendar-sync";
import { requireFeature } from "./entitlements";
import { appOrigin, env } from "./env";
import type { StaffContext } from "./staff-context";

export const oauthProviderSchema = calendarProviderSchema.exclude(["apple"]);

/** Connecting a calendar is a paid feature (Free has no calendar sync); the plan is checked before anything is saved. */
function requireCalendarSync(context: StaffContext): string {
  requireFeature(context, "calendarSync");
  return requireOwnCalendars(context);
}

function authSecret(): string {
  const secret = env().BETTER_AUTH_SECRET;
  if (!secret) throw new ApiError(503, "auth_unavailable", "Calendar sign-in is not configured.");
  return secret;
}

function redirectUriFor(provider: CalendarProviderName): string {
  return `${appOrigin()}/api/staff/calendars/callback/${provider}`;
}

function oauthAdapter(provider: CalendarProviderName): OAuthCalendarProvider {
  const adapter = calendarProvider(provider);
  if (!isOAuthProvider(adapter)) throw new ApiError(400, "not_oauth", "This calendar connects with a password, not a sign-in page.");
  return adapter;
}

/** Where to send the person to sign in, and the cookie value that ties the answer to this browser. No outside call. */
export function beginConnect(context: StaffContext, provider: Exclude<CalendarProviderName, "apple">): { redirectTo: string; nonce: string } {
  const membershipId = requireCalendarSync(context);
  const state = providerStates().find((item) => item.provider === provider);
  if (!state?.available) throw new ApiError(409, "provider_unavailable", state?.reason ?? "This calendar is not available.");
  const { state: signed, nonce } = createOAuthState(authSecret(), { tenantId: context.tenantId, membershipId, provider });
  if (calendarMode() === "fake") {
    // Test accounts: skip the provider and go straight to our own callback with the fake's good code.
    const url = new URL(redirectUriFor(provider));
    url.search = new URLSearchParams({ code: "good-code", state: signed }).toString();
    return { redirectTo: url.toString(), nonce };
  }
  return { redirectTo: oauthAdapter(provider).buildAuthUrl(signed, redirectUriFor(provider)), nonce };
}

/**
 * The provider's redirect back. The state must match the cookie and the person signed in now. The code
 * exchange is the one outside call a request makes here: the provider has to answer before the person can
 * continue. Everything after it (checking the account, listing calendars) is done by the worker.
 */
export async function finishConnect(
  context: StaffContext,
  provider: Exclude<CalendarProviderName, "apple">,
  input: { code: string | null; state: string | null; cookieNonce: string | null },
): Promise<{ connectionId: string }> {
  const membershipId = requireCalendarSync(context);
  const checked = verifyOAuthState(authSecret(), input.state, input.cookieNonce, { tenantId: context.tenantId, membershipId, provider });
  if (!checked.ok) throw new ApiError(400, "invalid_state", "That sign-in link has expired or was not started here. Try connecting again.");
  if (!input.code) throw new ApiError(400, "no_code", "The calendar did not send back a sign-in code. Try connecting again.");
  let exchanged;
  try {
    exchanged = await oauthAdapter(provider).exchangeCode(input.code, redirectUriFor(provider));
  } catch {
    throw new ApiError(502, "provider_refused", "The calendar did not accept the sign-in. Try connecting again.");
  }
  return saveConnection(context, membershipId, provider, exchanged.accountEmail, {
    kind: "oauth", provider, refreshToken: exchanged.refreshToken, accessToken: exchanged.accessToken, expiresAt: exchanged.expiresAt,
  });
}

/** How long iCloud gets to answer while the person waits. */
const APPLE_CHECK_TIMEOUT_MS = 15_000;

/** What to tell someone whose iCloud sign-in did not work. Apple answers 401 for all the first three causes alike. */
export function appleSignInProblem(error: unknown): ApiError {
  const field = (status: number, code: string, message: string) => new ApiError(status, code, message, { appPassword: [message] });
  if (error instanceof CalendarProviderError && (error.kind === "revoked" || error.status === 401)) {
    return field(422, "apple_sign_in_refused",
      "Apple refused this sign-in. Check the Apple ID email, and that you pasted an app-specific password, not your usual Apple password. If it worked before, it was removed or your Apple password changed: make a new one. Apple only offers these passwords when two-factor authentication is on.");
  }
  if (error instanceof CalendarProviderError && error.status === 403) {
    return field(422, "apple_access_blocked",
      "Apple blocked access to this account. Turn on two-factor authentication, check at account.apple.com that the account has no pending notice, then make a new app-specific password.");
  }
  return new ApiError(502, "apple_unreachable", "iCloud did not answer. Nothing was saved. Try again in a minute.");
}

/**
 * Signs in to iCloud and lists the calendars. This is a deliberate exception to "no outside call in a request": the
 * person is waiting to learn whether the password works, nothing is saved if it does not, and the call is time limited.
 */
async function listAppleCalendars(input: AppleLoginInput): Promise<CalendarInfo[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let calendars: CalendarInfo[];
  try {
    calendars = await Promise.race([
      calendarProvider("apple").listCalendars(appleCredentials(input)),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new CalendarProviderError("transient", "caldav: timed out")), APPLE_CHECK_TIMEOUT_MS); }),
    ]);
  } catch (error: unknown) {
    throw appleSignInProblem(error);
  } finally {
    clearTimeout(timer);
  }
  if (calendars.length === 0) {
    throw new ApiError(422, "apple_no_calendars", "That sign-in works, but the account has no calendar. Turn on Calendars in iCloud settings, then try again.");
  }
  return calendars;
}

function requireApple(context: StaffContext): string {
  const membershipId = requireCalendarSync(context);
  const state = providerStates().find((item) => item.provider === "apple");
  if (!state?.available) throw new ApiError(409, "provider_unavailable", state?.reason ?? "This calendar is not available.");
  return membershipId;
}

/** The first step of connecting Apple: does the password work, and which calendars are there. Nothing is saved. */
export async function checkApple(context: StaffContext, input: AppleLoginInput): Promise<AppleCalendars> {
  const membershipId = requireApple(context);
  const calendars = await listAppleCalendars(input);
  return {
    calendars: calendars.map(({ id, name, primary, canWrite }) => ({ id, name, primary, canWrite })),
    suggested: await suggestChoices(context, membershipId, input.appleId.toLowerCase(), calendars),
  };
}

/**
 * Checks the Apple login again, then saves it with the chosen calendars. The worker confirms it and does the first read.
 */
export async function connectApple(context: StaffContext, input: AppleConnectInput): Promise<{ connectionId: string }> {
  const membershipId = requireApple(context);
  const calendars = await listAppleCalendars(input);
  const known = new Set(calendars.map((calendar) => calendar.id));
  const unknown = [input.writeTo, ...(input.checkFor ?? [])].some((id) => typeof id === "string" && !known.has(id));
  if (unknown) throw new ApiError(409, "calendar_not_found", "Your calendars changed while you were choosing. Look them up again.");
  return saveConnection(context, membershipId, "apple", input.appleId.toLowerCase(), appleCredentials(input),
    { calendars, writeTo: input.writeTo, checkFor: input.checkFor });
}
