/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ params: new URLSearchParams() }));
vi.mock("next/navigation", () => ({ useSearchParams: () => mocks.params }));

import { DeviceScreen } from "./device-screen";

const consent = { clientName: "Khanect Kalendr browser extension", clientDescription: "Lists your booking links.", scopes: [], redirectHost: "localhost" };
const sent: unknown[] = [];

function answer(...responses: Response[]) {
  vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
    sent.push(JSON.parse(String(init?.body)));
    return responses.shift() ?? new Response(JSON.stringify({ data: { consent } }));
  }));
}

const typed = () => screen.getAllByRole<HTMLInputElement>("textbox").map((input) => input.value).join("");
const first = () => screen.getByRole("textbox", { name: "Code from the extension" });
const show = () => render(<DeviceScreen businessName="Sample Clinic" personName="Asha" />);

beforeEach(() => {
  mocks.params = new URLSearchParams();
  sent.length = 0;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("device code screen", () => {
  it("has eight named slots and fills them from the address without moving on", () => {
    mocks.params = new URLSearchParams({ code: "bcdf-ghjk" });
    answer();
    show();
    expect(screen.getAllByRole("textbox")).toHaveLength(8);
    expect(screen.getByRole("textbox", { name: "Character 8 of 8" })).toBeInTheDocument();
    expect(typed()).toBe("BCDFGHJK");
    expect(screen.getByRole("button", { name: "Continue" })).toBeEnabled();
    expect(sent).toHaveLength(0);
  });

  it("takes a pasted code in any case, with its dash, and looks it up by itself", async () => {
    answer();
    const user = userEvent.setup();
    show();
    await user.click(first());
    await user.paste("bcdf-ghjk");
    expect(await screen.findByText("BCDF-GHJK")).toBeInTheDocument();
    expect(sent).toEqual([{ code: "BCDF-GHJK" }]);
  });

  it("clears a code nobody has and goes back to the first slot", async () => {
    answer(new Response(JSON.stringify({ error: { code: "code_not_found", message: "That code was not found or has run out." } }), { status: 404 }));
    const user = userEvent.setup();
    show();
    await user.type(first(), "bcdfghjk");
    expect(await screen.findByText("That code was not found or has run out.")).toBeInTheDocument();
    await waitFor(() => expect(first()).toHaveFocus());
    expect(typed()).toBe("");
    expect(first()).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("button", { name: "Continue" })).toBeDisabled();
  });

  it("keeps the code on the Allow step when it has run out by then", async () => {
    answer(
      new Response(JSON.stringify({ data: { consent } })),
      new Response(JSON.stringify({ error: { code: "code_not_found", message: "That code was not found or has run out." } }), { status: 404 }),
    );
    const user = userEvent.setup();
    show();
    await user.type(first(), "bcdfghjk");
    await user.click(await screen.findByRole("button", { name: "Allow" }));
    expect(await screen.findByText("That code was not found or has run out.")).toBeInTheDocument();
    expect(screen.getByText("BCDF-GHJK")).toBeInTheDocument();
    expect(sent.at(-1)).toEqual({ code: "BCDF-GHJK", approve: true });
  });
});
