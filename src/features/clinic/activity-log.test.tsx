/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ActivityLog } from "./activity-log";

vi.mock("./clinic-catalog", () => ({ useCatalogLookups: () => ({ database: true }) }));

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("ActivityLog", () => {
  it("shows Khanect Kalendr support sessions as one plain sentence with their own badge", async () => {
    const entries = [
      { id: "1", occurredAt: "2026-11-19T08:00:00.000Z", actor: "Khanect Kalendr support", outcome: "success", summary: "Khanect Kalendr support started a session (read-only)", changes: [], appointmentId: null, support: true },
      { id: "2", occurredAt: "2026-11-19T07:00:00.000Z", actor: "Asha Rao", outcome: "success", summary: "Changed a role", changes: [], appointmentId: null },
    ];
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ data: { entries, nextCursor: null } }) }) as Response));
    render(<ActivityLog />);
    const sentence = await screen.findByText("Khanect Kalendr support started a session (read-only)");
    expect(sentence.textContent).not.toMatch(/Khanect Kalendr support Khanect Kalendr support/i);
    expect(screen.getByText("Khanect Kalendr support")).toBeInTheDocument();
    expect(screen.getByText("changed a role")).toBeInTheDocument();
  });
});
