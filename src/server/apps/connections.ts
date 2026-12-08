import "server-only";

import { sql } from "drizzle-orm";

import { withTenant } from "@/db/client";
import type { AppCard, AppState } from "@/lib/apps/catalog";
import type { CalendarProviderName } from "@/lib/calendar-sync";
import type { Permission } from "@/lib/permissions";
import { providerStates } from "@/server/calendars/runtime";
import { env } from "@/server/env";
import type { StaffContext } from "@/server/staff-context";
import { videoMode } from "@/server/video";

/**
 * The integrations built before the Apps page (calendars, video, payments, WhatsApp, text messages, webhooks, API keys,
 * the AI assistant connection and website embeds), listed here so a business finds every connection in one place. Each
 * keeps its own screen or component, credentials and rules: this file only reports its state and says where it is managed.
 * Nothing is copied from them.
 */

interface Status { state: AppState; text: string | null }

interface Counts extends Record<string, unknown> {
  calendars_google: number;
  calendars_microsoft: number;
  calendars_apple: number;
  mine_google: number;
  mine_microsoft: number;
  mine_apple: number;
  my_feed: number;
  payments_active: number;
  webhooks_active: number;
  keys_active: number;
  embed_origins: number;
  whatsapp_enabled: boolean | null;
  sms_enabled: boolean | null;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/**
 * A calendar is connected by one person for themselves, so the line says whether the reader's own is. Only someone who
 * manages everyone's calendars is told how many others have one.
 */
function calendarStatus(provider: CalendarProviderName, total: number, mine: number, seesTeam: boolean): Status {
  if (total > 0) {
    const others = total - mine;
    const own = mine > 0 ? "Yours is connected" : "Yours is not connected yet";
    if (!seesTeam || others === 0) return { state: "connected", text: own };
    return { state: "connected", text: mine > 0 ? `${own}, and ${others} more in your team` : `${plural(total, "account", "accounts")} connected by your team, none of yours` };
  }
  const ready = providerStates().find((item) => item.provider === provider)?.available ?? false;
  return ready ? { state: "not_connected", text: "Nobody has connected one yet" } : { state: "needs_keys", text: "Not set up on this Khanect Kalendr yet" };
}

/**
 * Meet and Teams links are made through the person's own Google or Outlook calendar connection, so they are ready exactly
 * when that calendar is connected and its keys are set on this Khanect Kalendr.
 */
function meetingLinkStatus(provider: "google" | "microsoft", mine: number): Status {
  const calendarName = provider === "google" ? "Google Calendar" : "Outlook Calendar";
  if (mine > 0) return { state: "connected", text: `Ready through your ${calendarName}` };
  const ready = providerStates().find((item) => item.provider === provider)?.available ?? false;
  return ready ? { state: "not_connected", text: `Connect your ${calendarName} first` } : { state: "needs_keys", text: "Not set up on this Khanect Kalendr yet" };
}

const calendarData = [
  "Bookings are written to the calendar you choose.",
  "Busy times are read so you are not double-booked. Event titles and guests are not shown to your team.",
];

export async function connectedCards(context: StaffContext, canUseApi: boolean): Promise<AppCard[]> {
  const settings = env();
  const me = context.membershipId ?? "";
  const counts = context.preview ? null : await withTenant(context.tenantId, async (transaction) => {
    const [row] = await transaction.execute<Counts>(sql`
      select
        (select count(*)::int from calendar_connections where tenant_id = ${context.tenantId} and provider = 'google' and status in ('pending', 'active')) as calendars_google,
        (select count(*)::int from calendar_connections where tenant_id = ${context.tenantId} and provider = 'microsoft' and status in ('pending', 'active')) as calendars_microsoft,
        (select count(*)::int from calendar_connections where tenant_id = ${context.tenantId} and provider = 'apple' and status in ('pending', 'active')) as calendars_apple,
        (select count(*)::int from calendar_connections where tenant_id = ${context.tenantId} and membership_id = ${me} and provider = 'google' and status in ('pending', 'active')) as mine_google,
        (select count(*)::int from calendar_connections where tenant_id = ${context.tenantId} and membership_id = ${me} and provider = 'microsoft' and status in ('pending', 'active')) as mine_microsoft,
        (select count(*)::int from calendar_connections where tenant_id = ${context.tenantId} and membership_id = ${me} and provider = 'apple' and status in ('pending', 'active')) as mine_apple,
        (select count(*)::int from calendar_feed_tokens where tenant_id = ${context.tenantId} and membership_id = ${me}) as my_feed,
        (select count(*)::int from tenant_payment_accounts where tenant_id = ${context.tenantId} and status = 'active') as payments_active,
        (select count(*)::int from webhook_endpoints where tenant_id = ${context.tenantId} and status = 'active') as webhooks_active,
        (select count(*)::int from api_keys where tenant_id = ${context.tenantId} and revoked_at is null and (expires_at is null or expires_at > now())) as keys_active,
        (select count(*)::int from tenant_embed_origins where tenant_id = ${context.tenantId}) as embed_origins,
        (select whatsapp_enabled from tenant_channel_settings where tenant_id = ${context.tenantId}) as whatsapp_enabled,
        (select sms_enabled from tenant_channel_settings where tenant_id = ${context.tenantId}) as sms_enabled`);
    return row ?? null;
  });
  const whatsappReady = Boolean(settings.WHATSAPP_ACCESS_TOKEN && settings.WHATSAPP_PHONE_NUMBER_ID);
  const smsReady = settings.SMS_PROVIDER === "msg91" ? Boolean(settings.MSG91_AUTH_KEY && settings.MSG91_SENDER_ID)
    : settings.SMS_PROVIDER === "twilio" ? Boolean(settings.TWILIO_ACCOUNT_SID && settings.TWILIO_AUTH_TOKEN && settings.TWILIO_FROM) : false;
  const channelStatus = (ready: boolean, enabled: boolean | null | undefined): Status =>
    !ready ? { state: "needs_keys", text: "Not set up on this Khanect Kalendr yet" }
      : enabled === false ? { state: "paused", text: "Switched off for your business" }
        : { state: "connected", text: "On for your business" };
  const mode = videoMode();
  const video: Status = mode === "daily" ? { state: "default", text: "Video visits are on" }
    : mode === "test" ? { state: "default", text: "On in test mode: no real rooms are made" }
      : { state: "needs_keys", text: "Not set up on this Khanect Kalendr yet" };
  const payments: Status = (counts?.payments_active ?? 0) > 0 ? { state: "connected", text: "A payment account is connected" } : { state: "not_connected", text: "No payment account yet" };

  /** The way to an app's own screen, only for someone who may open it. */
  const manageWith = (permission: Permission, manage: NonNullable<AppCard["manage"]>) => (context.permissions.includes(permission) ? manage : null);
  const payment = manageWith("payments.settings", { section: "payments", label: "Payment settings" });
  const messageSettings = manageWith("settings.manage", { section: "messaging", label: "Message settings" });
  const developers = manageWith("api.manage", { section: "developers", label: "Open developer tools" });
  const videoDefault: AppCard["manage"] = context.preview ? null : { href: "/profile", label: "Choose your default video app" };

  const make = (card: Omit<AppCard, "kind" | "needsUpgrade" | "statusText" | "state"> & { needsUpgrade?: boolean }, status: Status): AppCard =>
    ({ ...card, kind: "connected", needsUpgrade: card.needsUpgrade ?? false, state: status.state, statusText: status.text });

  const calendar = (provider: CalendarProviderName, key: string, name: string, tagline: string, description: string): AppCard =>
    make({ key, name, tagline, description, category: "calendar", calendar: provider, dataSent: calendarData, manage: null },
      calendarStatus(provider, counts?.[`calendars_${provider}`] ?? 0, counts?.[`mine_${provider}`] ?? 0, context.permissions.includes("calendars.manage")));

  /** How many keys, addresses or websites there are is for whoever may open that screen; others see only the state. */
  const detailFor = (permission: Permission, status: Status): Status => (context.permissions.includes(permission) ? status : { ...status, text: null });

  return [
    calendar("google", "google-calendar", "Google Calendar", "Keep bookings and busy time in step.",
      "Connect the Google account you already use. Your busy time blocks online booking, and new bookings appear in your calendar."),
    calendar("microsoft", "microsoft-calendar", "Outlook Calendar", "Keep bookings and busy time in step.",
      "Connect a Microsoft 365 or Outlook.com account. Your busy time blocks online booking, and new bookings appear in your calendar."),
    calendar("apple", "apple-calendar", "Apple (iCloud) Calendar", "Keep bookings and busy time in step.",
      "Connect iCloud Calendar with an app-specific password from your Apple account. Never your normal Apple password."),
    make({ key: "calendar-feed", name: "Calendar feed (any app)", tagline: "Subscribe to your day from any calendar app.", category: "calendar", calendar: "feed", manage: null,
      description: "A private link that any calendar app able to subscribe can read. It shows your Khanect Kalendr bookings and updates by itself. It does not block times in Khanect Kalendr.",
      dataSent: ["Your own bookings, with as much detail as your business chose for calendars.", "Anyone who has the link can read it, so keep it private."] },
      { state: "default", text: (counts?.my_feed ?? 0) > 0 ? "Your private link is on" : "Make your private link when you want it" }),
    make({ key: "video-visits", name: "Video visits", tagline: "A private room for each online visit.", category: "video", manage: manageWith("settings.manage", { href: "/services", label: "Choose which services" }),
      description: "Khanect Kalendr's own video visits. Switch a service to online and each booking gets a private room that opens around its time.",
      dataSent: ["A room is made for each online visit and ends with it.", "The customer's name is shown in the room."] }, video),
    make({ key: "google-meet", name: "Google Meet", tagline: "A Meet link on each online booking.", category: "video", manage: videoDefault,
      description: "Online bookings get a Google Meet link, made in your connected Google Calendar. Choose Meet as your default video app, or for one service in its settings. If a link cannot be made, the booking falls back to Video visits.",
      dataSent: ["The booking is written to your Google Calendar with a Meet link.", "The customer gets the same link in their confirmation."] }, meetingLinkStatus("google", counts?.mine_google ?? 0)),
    make({ key: "microsoft-teams", name: "Microsoft Teams", tagline: "A Teams link on each online booking.", category: "video", manage: videoDefault,
      description: "Online bookings get a Teams link, made in your connected Microsoft 365 calendar. Choose Teams as your default video app, or for one service in its settings. If a link cannot be made, the booking falls back to Video visits.",
      dataSent: ["The booking is written to your Outlook calendar as a Teams meeting.", "The customer gets the same link in their confirmation."] }, meetingLinkStatus("microsoft", counts?.mine_microsoft ?? 0)),
    make({ key: "online-payments", name: "Online payments", tagline: "Take deposits and full payment at booking.", category: "payments", manage: payment,
      description: "Connect your Razorpay or Stripe account to take a deposit or the full price while someone books.",
      dataSent: ["The amount and the booking reference go to your payment provider.", "Card details never reach Khanect Kalendr."] }, payments),
    make({ key: "whatsapp", name: "WhatsApp", tagline: "Reminders and replies on WhatsApp.", category: "messaging", manage: messageSettings,
      description: "Send approved reminder messages on WhatsApp and answer replies in Messages.",
      dataSent: ["Approved message templates with the booking time.", "The customer's WhatsApp number."] }, channelStatus(whatsappReady, counts?.whatsapp_enabled)),
    make({ key: "sms", name: "Text messages", tagline: "Reminders by SMS.", category: "messaging", manage: messageSettings,
      description: "Send reminders as text messages through your approved sender.",
      dataSent: ["Reminder text with the booking time.", "The customer's mobile number."] }, channelStatus(smsReady, counts?.sms_enabled)),
    make({ key: "webhooks", name: "Webhooks", tagline: "Send events to your own software.", category: "automation", needsUpgrade: !canUseApi, manage: developers,
      description: "Khanect Kalendr calls your address when a booking changes, with a signature you can check.",
      dataSent: ["Ids, times and numbers for each booking event. No names, phones or emails."] },
      detailFor("api.manage", (counts?.webhooks_active ?? 0) > 0 ? { state: "connected", text: `${plural(counts?.webhooks_active ?? 0, "address", "addresses")} receiving events` } : { state: "not_connected", text: "No address yet" })),
    make({ key: "ai-assistants", name: "AI assistants (MCP)", tagline: "Let an AI assistant check times and book.", category: "automation", needsUpgrade: !canUseApi, manage: { href: "/developers", label: "Read the guide" },
      description: "Connect an assistant that speaks the Model Context Protocol. It can only do what the API key you give it allows.",
      dataSent: ["What each API key you give the assistant may read or change."] },
      { state: canUseApi ? "available" : "unavailable", text: canUseApi ? "Uses an API key you make" : "Comes with the Growth plan" }),
    make({ key: "wordpress", name: "WordPress", tagline: "A shortcode and a block for your WordPress site.", category: "website", manage: manageWith("settings.manage", { section: "website", label: "Get the embed code" }),
      description: "Add booking to a WordPress page with a block or a shortcode.",
      dataSent: ["Nothing leaves your site until a visitor opens the booking form.", "The plugin keeps only your Khanect Kalendr address and business name."] },
      { state: "available", text: "Plugin: integrations/wordpress in the Khanect Kalendr repository" }),
    make({ key: "website-embed", name: "Website booking widget", tagline: "Put booking on your own website.", category: "website", manage: manageWith("settings.manage", { section: "website", label: "Get the code" }),
      description: "Show your booking page inside your own website, or open it from a button.",
      dataSent: ["Nothing leaves your site until a visitor opens the booking form."] },
      detailFor("settings.manage", (counts?.embed_origins ?? 0) > 0 ? { state: "connected", text: `${plural(counts?.embed_origins ?? 0, "website", "websites")} allowed` } : { state: "available", text: "Not on a website yet" })),
    make({ key: "api-keys", name: "API keys", tagline: "Let your software read and book.", category: "developer", needsUpgrade: !canUseApi, manage: developers,
      description: "Make keys for your own software to read services and times, and to book.",
      dataSent: ["Whatever you allow each key to read or change."] },
      detailFor("api.manage", (counts?.keys_active ?? 0) > 0 ? { state: "connected", text: `${plural(counts?.keys_active ?? 0, "active key", "active keys")}` } : { state: "not_connected", text: "No keys yet" })),
  ];
}
