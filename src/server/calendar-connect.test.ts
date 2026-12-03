/** @vitest-environment node */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { appleConnectInputSchema } from "@/lib/calendar-sync";
import { CalendarProviderError } from "@/server/calendars/errors";
import { FakeCalendarProvider } from "@/server/calendars/fake";
import type { StaffContext } from "@/server/staff-context";

vi.mock("server-only", () => ({}));

let apple: FakeCalendarProvider;
const saveConnection = vi.fn(async () => ({ connectionId: "connection-1" }));

vi.mock("@/server/calendars/runtime", () => ({
  calendarMode: () => "live",
  calendarProvider: () => apple,
  providerStates: () => [{ provider: "apple", available: true, reason: null }],
}));
vi.mock("@/server/entitlements", () => ({ requireFeature: () => undefined }));
vi.mock("@/server/calendar-sync", () => ({
  requireOwnCalendars: () => "membership-1",
  appleCredentials: (input: { appleId: string; appPassword: string }) => ({ kind: "caldav", provider: "apple", serverUrl: "https://caldav.icloud.com", username: input.appleId, appPassword: input.appPassword }),
  saveConnection: (...args: unknown[]) => saveConnection(...(args as [])),
  suggestChoices: async () => ({ writeTo: null, checkFor: ["home"], writesElsewhere: true }),
}));

const { checkApple, connectApple } = await import("@/server/calendar-connect");

const context = {} as StaffContext;
const login = { appleId: "me@icloud.com", appPassword: "abcd-efgh-ijkl-mnop" };

beforeEach(() => {
  saveConnection.mockClear();
  apple = new FakeCalendarProvider({ id: "apple", supportsPush: false });
  apple.addCalendar("home", "Home", { primary: true });
  apple.addCalendar("work", "Work");
});

describe("connecting Apple Calendar", () => {
  it("lists the calendars and saves nothing at the check step", async () => {
    await expect(checkApple(context, login)).resolves.toEqual({
      calendars: [{ id: "home", name: "Home", primary: true, canWrite: true }, { id: "work", name: "Work", primary: false, canWrite: true }],
      suggested: { writeTo: null, checkFor: ["home"], writesElsewhere: true },
    });
    expect(saveConnection).not.toHaveBeenCalled();
  });

  it.each([
    ["a wrong or removed password, or two-factor off", new CalendarProviderError("revoked", "caldav", { status: 401 }), "apple_sign_in_refused", /app-specific password[\s\S]*two-factor authentication is on/],
    ["a blocked account", new CalendarProviderError("invalid", "caldav", { status: 403 }), "apple_access_blocked", /two-factor authentication/],
    ["iCloud not answering", new CalendarProviderError("transient", "caldav"), "apple_unreachable", /Nothing was saved/],
  ])("says what went wrong for %s, and saves nothing", async (_name, error, code, message) => {
    apple.failNext("listCalendars", error, 2);
    await expect(checkApple(context, login)).rejects.toMatchObject({ code, message: expect.stringMatching(message) });
    await expect(connectApple(context, login)).rejects.toMatchObject({ code });
    expect(saveConnection).not.toHaveBeenCalled();
  });

  it("explains an account with no calendar", async () => {
    apple = new FakeCalendarProvider({ id: "apple", supportsPush: false });
    await expect(checkApple(context, login)).rejects.toMatchObject({ code: "apple_no_calendars" });
  });

  it("saves the chosen calendars, and refuses a choice that is no longer there", async () => {
    await expect(connectApple(context, { ...login, writeTo: "gone", checkFor: [] })).rejects.toMatchObject({ code: "calendar_not_found" });
    await connectApple(context, { ...login, appleId: "Me@iCloud.com", writeTo: "work", checkFor: ["home", "work"] });
    expect(saveConnection).toHaveBeenCalledWith(context, "membership-1", "apple", "me@icloud.com",
      expect.objectContaining({ kind: "caldav" }), expect.objectContaining({ writeTo: "work", checkFor: ["home", "work"] }));
  });

  it("accepts the password however it was pasted, and refuses a normal password", () => {
    for (const pasted of ["abcd efgh ijkl mnop", "ABCD-EFGH-IJKL-MNOP", "  abcdefghijklmnop  "]) {
      expect(appleConnectInputSchema.parse({ ...login, appPassword: pasted }).appPassword).toBe("abcd-efgh-ijkl-mnop");
    }
    const refused = appleConnectInputSchema.safeParse({ ...login, appPassword: "MyApplePassw0rd!" });
    expect(refused.success).toBe(false);
    expect(refused.error?.issues[0]?.message).toBe("An app-specific password looks like abcd-efgh-ijkl-mnop.");
  });
});
