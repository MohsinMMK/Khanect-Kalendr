/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import type { AppCard, AppDetail } from "@/lib/apps/catalog";
import type { CalendarOverview } from "@/lib/calendar-sync";
import { permissionKeys, resolvePermissions, type Permission, type StaffRole } from "@/lib/permissions";
import { TestQueryProvider } from "@/test/query-wrapper";

import { StaffAccessProvider } from "../staff-access";
import { AppsWorkspace } from "./apps-workspace";

let database = true;
vi.mock("../clinic-catalog", () => ({ useCatalogLookups: () => ({ database }) }));
vi.mock("../step-up-dialog", () => ({ useStepUp: () => ({ runWithStepUp: <T,>(run: () => Promise<T>) => run() }) }));

const card = (extra: Partial<AppCard>): AppCard => ({
  key: "slack", name: "Slack", tagline: "Post new bookings to a channel.", description: "Your team sees each booking in Slack.", category: "messaging", kind: "native", state: "available", statusText: null,
  dataSent: ["The service name and the time."], manage: null, needsUpgrade: false, ...extra,
});
const detail = (extra: Partial<AppDetail> = {}): AppDetail => ({
  ...card({}),
  credentialFields: [{ key: "botToken", label: "Slack bot token", help: "Copy it from your Slack app.", placeholder: "xoxb-…" }],
  settingFields: [
    { kind: "text", key: "channel", label: "Channel", maxLength: 80 },
    { kind: "switch", key: "showFirstName", label: "Include the customer's first name" },
  ],
  settings: { channel: "#bookings", showFirstName: false }, hasCredentials: false, version: null, installedAt: null, disabledReason: null, uninstallNote: null, events: [], ...extra,
});

type Handler = (url: string, init: RequestInit | undefined) => Response | undefined;
let handlers: Handler[];
let calls: { url: string; method: string; body: unknown }[];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const when = (method: string, path: RegExp | string, answer: () => Response) => handlers.push((url, init) => {
  const matches = typeof path === "string" ? url === path : path.test(url);
  return matches && (init?.method ?? "GET") === method ? answer() : undefined;
});

beforeEach(() => {
  database = true;
  handlers = [];
  calls = [];
  vi.stubGlobal("fetch", vi.fn(async (input: string, init?: RequestInit) => {
    calls.push({ url: input, method: init?.method ?? "GET", body: init?.body ? JSON.parse(String(init.body)) : undefined });
    for (const handler of handlers) { const answer = handler(input, init); if (answer) return answer; }
    return json({ error: { code: "not_found", message: "Not mocked" } }, 404);
  }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function renderScreen({ role = "owner", permissions = permissionKeys, search = "" }: { role?: StaffRole; permissions?: readonly Permission[]; search?: string } = {}) {
  return render(
    <NuqsTestingAdapter searchParams={search} hasMemory>
      <ToastProvider><TestQueryProvider><StaffAccessProvider role={role} permissions={permissions} userId={null}><AppsWorkspace /></StaffAccessProvider></TestQueryProvider></ToastProvider>
    </NuqsTestingAdapter>,
  );
}

const list = [
  card({}),
  card({ key: "hubspot", name: "HubSpot", tagline: "Keep customers in HubSpot up to date.", category: "crm" }),
  card({ key: "webhooks", name: "Webhooks", tagline: "Send events to your own software.", category: "automation", kind: "connected", state: "connected", statusText: "2 addresses receiving events", manage: { section: "developers", label: "Open developer tools" } }),
  card({ key: "google-calendar", name: "Google Calendar", tagline: "Keep bookings and busy time in step.", category: "calendar", kind: "connected", state: "not_connected", statusText: "Nobody has connected one yet", calendar: "google" }),
  card({ key: "calendar-feed", name: "Calendar feed (any app)", tagline: "Subscribe to your day.", category: "calendar", kind: "connected", state: "default", calendar: "feed" }),
  card({ key: "sms", name: "Text messages", tagline: "Reminders by SMS.", category: "messaging", kind: "connected", state: "needs_keys", statusText: "Not set up on this Khanect Kalendr yet" }),
];

const overview: CalendarOverview = {
  mode: "live", providers: [{ provider: "google", available: true, reason: null }, { provider: "microsoft", available: false, reason: "No keys." }, { provider: "apple", available: true, reason: null }],
  maxConnections: 3, connections: [], conflicts: [], eventText: "busy_only", canManageSettings: true, feed: { active: false, createdAt: null },
};

const tile = (name: string) => screen.getByRole("heading", { level: 3, name }).closest("li")!;

describe("the Apps page", () => {
  it("lists every app in the preview, says nothing can be connected there, and opens one", async () => {
    database = false;
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    when("GET", "/api/staff/apps/slack", () => json({ data: detail() }));
    renderScreen();
    expect(screen.getByText(/you can look at every app/)).toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Install Slack" }));
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByRole("button", { name: "Connect" })).toBeDisabled();
  });

  it("shows loading, then every app with its state", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    renderScreen();
    expect(screen.getByRole("status", { name: "Loading apps" })).toBeInTheDocument();
    await screen.findByRole("heading", { level: 3, name: "Slack" });
    expect(within(tile("Webhooks")).getByText("Installed")).toBeInTheDocument();
    expect(within(tile("Calendar feed (any app)")).getByText("Default")).toBeInTheDocument();
    expect(within(tile("Text messages")).getByText("Needs keys")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect Google Calendar" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Details Text messages" })).toBeInTheDocument();
  });

  it("counts each category and filters by it", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    renderScreen();
    const categories = await screen.findByRole("group", { name: "Categories" });
    expect(within(categories).getByRole("button", { name: /Calendars\s*2 apps/ })).toBeInTheDocument();
    await userEvent.click(within(categories).getByRole("button", { name: /CRM\s*1 app/ }));
    expect(screen.getByRole("heading", { level: 2, name: "CRM" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { level: 3, name: "Slack" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Show all apps" }));
    expect(screen.getByRole("heading", { level: 3, name: "Slack" })).toBeInTheDocument();
  });

  it("groups what is installed by category", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    renderScreen();
    await screen.findByRole("heading", { level: 3, name: "Slack" });
    await userEvent.click(screen.getByRole("tab", { name: "Installed" }));
    const automation = await screen.findByRole("region", { name: "Automation" });
    expect(within(automation).getByText("2 addresses receiving events")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Calendars" })).getByRole("heading", { name: "Calendar feed (any app)" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "CRM" })).not.toBeInTheDocument();
  });

  it("offers a retry when the list fails", async () => {
    let failing = true;
    handlers.push(() => (failing ? json({ error: { code: "x", message: "The database is busy." } }, 500) : json({ data: { apps: list } })));
    renderScreen();
    expect(await screen.findByText("Apps could not be loaded")).toBeInTheDocument();
    failing = false;
    await userEvent.click(screen.getByRole("button", { name: /Retry/ }));
    expect(await screen.findByRole("heading", { level: 3, name: "Slack" })).toBeInTheDocument();
  });

  it("searches by name and shows an empty state with a way back", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    renderScreen();
    await screen.findByRole("heading", { level: 3, name: "Slack" });
    await userEvent.type(screen.getByRole("searchbox", { name: "Search apps" }), "hubs");
    expect(screen.queryByRole("heading", { level: 3, name: "Slack" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "HubSpot" })).toBeInTheDocument();
    await userEvent.clear(screen.getByRole("searchbox", { name: "Search apps" }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Search apps" }), "zzz");
    expect(screen.getByText("Nothing matches")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Clear the search" }));
    expect(screen.getByRole("heading", { level: 3, name: "Slack" })).toBeInTheDocument();
  });

  it("installs an app: shows what it can see, sends the key and the choices, and names a refused field", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    when("GET", "/api/staff/apps/slack", () => json({ data: detail() }));
    let answer = json({ error: { code: "validation_error", message: "Please check the highlighted fields.", fieldErrors: { "credentials.botToken": ["That does not look like a Slack bot token."] } } }, 400);
    handlers.push((url, init) => (url === "/api/staff/apps/slack/install" && init?.method === "POST" ? answer.clone() : undefined));
    renderScreen();
    await userEvent.click(await screen.findByRole("button", { name: "Install Slack" }));
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText("What it can see and do")).toBeInTheDocument();
    expect(within(drawer).getByText("The service name and the time.")).toBeInTheDocument();
    await userEvent.type(within(drawer).getByLabelText("Slack bot token"), "nope");
    await userEvent.click(within(drawer).getByRole("button", { name: "Connect" }));
    expect(await within(drawer).findByText("That does not look like a Slack bot token.")).toBeInTheDocument();
    const sent = calls.find((call) => call.url.endsWith("/install"));
    expect(sent?.body).toEqual({ credentials: { botToken: "nope" }, settings: { channel: "#bookings", showFirstName: false } });

    answer = json({ data: detail({ state: "active", version: 1, hasCredentials: true }) });
    await userEvent.clear(within(drawer).getByLabelText("Slack bot token"));
    await userEvent.type(within(drawer).getByLabelText("Slack bot token"), "xoxb-good");
    await userEvent.click(within(drawer).getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(calls.filter((call) => call.url.endsWith("/install"))).toHaveLength(2));
  });

  it("draws groups of choices and field mappings with their help lines", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    when("GET", "/api/staff/apps/hubspot", () => json({ data: detail({ key: "hubspot", name: "HubSpot", settings: {}, settingFields: [
      { kind: "choices", key: "events", label: "Update the contact when", help: "Pick at least one.", options: [{ value: "appointment.created", label: "A new booking" }] },
      { kind: "mapping", key: "fields", label: "Fields", help: "Where each one goes.", rows: [{ key: "email", label: "Email", locked: true, defaultTarget: "email" }] },
    ] }) }));
    renderScreen({ search: "?app=hubspot" });
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByRole("group", { name: "Update the contact when" })).toHaveTextContent("Pick at least one.");
    expect(within(drawer).getByRole("group", { name: "Fields" })).toHaveTextContent("Where each one goes.");
  });

  it("never prefills or prints a saved key when settings open", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: [card({ state: "active" })] } }));
    when("GET", "/api/staff/apps/slack", () => json({ data: detail({ state: "active", version: 2, hasCredentials: true, events: [{ id: "e1", eventType: "appointment.created", outcome: "failed", errorCode: "credential_rejected", createdAt: "2026-11-20T10:00:00.000Z" }] }) }));
    renderScreen();
    await userEvent.click(await screen.findByRole("button", { name: "Manage Slack" }));
    const drawer = await screen.findByRole("dialog");
    expect(await within(drawer).findByText("Activity")).toBeInTheDocument();
    expect(within(drawer).getByText(/no longer accepts the saved key/)).toBeInTheDocument();
    expect(within(drawer).queryByLabelText("Slack bot token")).not.toBeInTheDocument();
    expect(within(drawer).getByRole("button", { name: "Save changes" })).toBeInTheDocument();
  });

  it("opens the app named in the address and connects a calendar with the usual button", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    when("GET", "/api/staff/calendars", () => json({ data: overview }));
    renderScreen({ search: "?app=google-calendar" });
    const drawer = await screen.findByRole("dialog");
    const connect = await within(drawer).findByRole("link", { name: "Connect" });
    expect(connect).toHaveAttribute("href", "/api/staff/calendars/connect/google");
  });

  it("asks for the Apple app-specific password in a dialog over the panel", async () => {
    const apple = card({ key: "apple-calendar", name: "Apple (iCloud) Calendar", category: "calendar", kind: "connected", state: "not_connected", calendar: "apple" });
    when("GET", "/api/staff/apps", () => json({ data: { apps: [apple] } }));
    when("GET", "/api/staff/calendars", () => json({ data: overview }));
    renderScreen({ search: "?app=apple-calendar" });
    const drawer = await screen.findByRole("dialog");
    await userEvent.click(await within(drawer).findByRole("button", { name: "Connect" }));
    const dialog = await screen.findByRole("dialog", { name: "Connect Apple Calendar" });
    expect(within(dialog).getByLabelText("App-specific password")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Connect Apple Calendar" })).not.toBeInTheDocument());
    expect(screen.getByRole("dialog", { name: "Apple (iCloud) Calendar" })).toBeInTheDocument();
  });

  it("shows someone who cannot install apps the details only, and still lets them connect their own calendar", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    when("GET", "/api/staff/calendars", () => json({ data: { ...overview, canManageSettings: false } }));
    renderScreen({ role: "receptionist", permissions: resolvePermissions("receptionist", {}) });
    expect(await screen.findByText(/Installing and removing apps needs permission/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Install Slack" })).not.toBeInTheDocument();
    await userEvent.click(await screen.findByRole("button", { name: "Details Slack" }));
    const drawer = await screen.findByRole("dialog");
    expect(within(drawer).getByText("What it can see and do")).toBeInTheDocument();
    expect(calls.some((call) => call.url === "/api/staff/apps/slack")).toBe(false);
    await userEvent.click(within(drawer).getAllByRole("button", { name: "Close" }).at(-1)!);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await userEvent.click(screen.getByRole("button", { name: "Connect Google Calendar" }));
    expect(await within(await screen.findByRole("dialog")).findByRole("link", { name: "Connect" })).toHaveAttribute("href", "/api/staff/calendars/connect/google");
  });

  it("lists signed-in apps and disconnects one after a confirmation", async () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    when("GET", "/api/staff/oauth/grants", () => json({ data: { grants: [{ id: "g1", clientName: "Khanect Kalendr browser extension", clientKind: "builtin", userId: "u", scopes: ["services:read", "links:write"], createdAt: "2026-11-01T00:00:00.000Z", lastUsedAt: null, revokedAt: null, mine: true }] } }));
    when("POST", "/api/staff/oauth/grants/g1/revoke", () => json({ data: { grant: {} } }));
    renderScreen();
    await userEvent.click(screen.getByRole("tab", { name: "Signed in" }));
    expect(await screen.findByText("Khanect Kalendr browser extension")).toBeInTheDocument();
    expect(screen.getByText("Make single-use booking links")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    await userEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Disconnect" }));
    await waitFor(() => expect(calls.some((call) => call.url === "/api/staff/oauth/grants/g1/revoke" && call.method === "POST")).toBe(true));
  });

  it("hides the registration tab from people who cannot manage keys", () => {
    when("GET", "/api/staff/apps", () => json({ data: { apps: list } }));
    renderScreen({ role: "receptionist", permissions: ["apps.manage"] });
    expect(screen.queryByRole("tab", { name: "Your own apps" })).not.toBeInTheDocument();
  });
});
