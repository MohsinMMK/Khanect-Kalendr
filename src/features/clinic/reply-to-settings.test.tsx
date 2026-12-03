/** @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { TestQueryProvider } from "@/test/query-wrapper";

vi.mock("./clinic-catalog", () => ({ useCatalogLookups: () => ({ database: true }) }));

import { ReplyToSettings } from "./reply-to-settings";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("reply-to code", () => {
  it("sends a pasted code by itself, and clears a wrong one for the next try", async () => {
    const checked: string[] = [];
    vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => {
      const body = init?.body ? (JSON.parse(String(init.body)) as { action: string; code?: string }) : null;
      if (body?.action === "send") return new Response(JSON.stringify({ data: { sent: true } }));
      if (body?.action === "verify") {
        checked.push(body.code ?? "");
        if (checked.length === 1) return new Response(JSON.stringify({ error: { code: "invalid_code", message: "That code isn't right or has expired." } }), { status: 400 });
        return new Response(JSON.stringify({ data: { email: "hello@example.com" } }));
      }
      return new Response(JSON.stringify({ data: { email: null } }));
    }));
    const user = userEvent.setup();
    render(<TestQueryProvider><ReplyToSettings /></TestQueryProvider>);
    await user.type(screen.getByLabelText("Email address"), "hello@example.com");
    await user.click(screen.getByRole("button", { name: "Send a code" }));
    const first = await screen.findByRole("textbox", { name: "Code" });
    expect(first).toHaveFocus();
    await user.paste("111 111");
    expect(await screen.findByRole("alert")).toHaveTextContent("That code isn't right");
    await waitFor(() => expect(first).toHaveFocus());
    expect(first).toHaveValue("");
    expect(first).toHaveAttribute("aria-invalid", "true");
    await user.click(screen.getByRole("button", { name: "Confirm" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Enter the 6-digit code.");
    await user.click(first);
    await user.keyboard("222222");
    await waitFor(() => expect(checked).toEqual(["111111", "222222"]));
    await waitFor(() => expect(screen.queryByRole("textbox", { name: "Code" })).not.toBeInTheDocument());
  });
});
