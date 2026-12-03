/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/toast";
import { TestQueryProvider } from "@/test/query-wrapper";

import { CalendarConnect } from "./calendar-connect";

const overview = {
  mode: "live",
  providers: [{ provider: "google", available: true, reason: null }, { provider: "microsoft", available: false, reason: "Add the Outlook keys." }, { provider: "apple", available: true, reason: null }],
  maxConnections: 3,
  connections: [{ id: "c1", provider: "google", accountEmail: "me@example.com", status: "active", lastErrorCode: null, ownerName: "Asha", mine: true, calendars: [] }],
  conflicts: [], eventText: "busy_only", canManageSettings: false, feed: { active: false, createdAt: null },
};

const show = (provider: "google" | "microsoft", preview = false) =>
  render(<ToastProvider><TestQueryProvider><CalendarConnect provider={provider} preview={preview} /></TestQueryProvider></ToastProvider>);

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("CalendarConnect, for another page to place", () => {
  it("shows that provider's own accounts and a way to add one", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: overview })));
    show("google");
    expect(await screen.findByRole("list", { name: "Connected Google Calendar accounts" })).toHaveTextContent("me@example.com");
    expect(screen.getByRole("link", { name: "Add another Google Calendar account" })).toHaveAttribute("href", "/api/staff/calendars/connect/google");
  });

  it("says why a provider cannot be connected", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ data: overview })));
    show("microsoft");
    expect(await screen.findByText("Add the Outlook keys.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Connect Outlook" })).toBeDisabled();
  });

  it("asks nothing in the preview", () => {
    const mock = vi.fn();
    vi.stubGlobal("fetch", mock);
    show("google", true);
    expect(screen.getByText(/not available in the preview/)).toBeInTheDocument();
    expect(mock).not.toHaveBeenCalled();
  });
});
