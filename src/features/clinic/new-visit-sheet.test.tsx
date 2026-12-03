/** @vitest-environment jsdom */

import "@testing-library/jest-dom/vitest";

import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import type { Appointment, Service } from "@/lib/domain";
import type { ServiceLocationOption } from "@/lib/service-setup";

import { NewVisitProvider, useNewVisit, type NewVisitPrefill } from "./new-visit-sheet";

// jsdom under this Node version has no localStorage, and the property layout preview lives there.
const stored = new Map<string, string>();
Object.defineProperty(window, "localStorage", {
  configurable: true,
  value: {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => void stored.set(key, value),
    removeItem: (key: string) => void stored.delete(key),
    clear: () => stored.clear(),
  },
});

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }), usePathname: () => "/dashboard" }));

// Lets one test give a service its own ways of meeting, on top of the preview catalog.
const extraOptions = new Map<string, ServiceLocationOption[]>();
vi.mock("./clinic-catalog", async (importOriginal) => {
  const real = await importOriginal<typeof import("./clinic-catalog")>();
  return {
    ...real,
    useCatalogLookups: () => {
      const catalog = real.useCatalogLookups();
      if (!extraOptions.size) return catalog;
      return { ...catalog, services: catalog.services.map((item: Service) => (extraOptions.has(item.id) ? { ...item, locationOptions: extraOptions.get(item.id) } : item)) };
    },
  };
});

afterEach(() => { cleanup(); extraOptions.clear(); push.mockClear(); window.sessionStorage.clear(); window.localStorage.clear(); });

function savedAppointments(): Appointment[] {
  return JSON.parse(window.sessionStorage.getItem("kalendr-preview-appointments-v1") ?? "[]") as Appointment[];
}

function Opener({ prefill }: { prefill?: NewVisitPrefill }) {
  const { openNewVisit } = useNewVisit();
  return <button type="button" onClick={() => openNewVisit(prefill)}>Open booking</button>;
}

describe("booking in the side sheet", () => {
  it("books an existing customer from the sheet and keeps the visit's own properties", async () => {
    const user = userEvent.setup();
    render(<NewVisitProvider><Opener /></NewVisitProvider>);
    await user.click(screen.getByRole("button", { name: "Open booking" }));
    const sheet = await screen.findByRole("dialog");

    await user.type(within(sheet).getByRole("searchbox", { name: /Find a/ }), "Ananya");
    await user.click(within(sheet).getByRole("button", { name: /Ananya Rao/ }));

    await user.click(within(sheet).getByRole("combobox", { name: /^Service:/ }));
    await user.click((await screen.findAllByRole("option"))[0]);
    await user.click(within(sheet).getByRole("combobox", { name: /^Time:/ }));
    const times = await screen.findAllByRole("option");
    expect(times.length).toBeGreaterThan(0);
    await user.click(times[0]);
    await user.type(within(sheet).getByRole("textbox", { name: "Reason" }), "Follow-up check");

    await user.click(within(sheet).getByRole("button", { name: /^Book/ }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    const created = savedAppointments().find((item) => item.id.startsWith("apt_preview_"));
    expect(created).toMatchObject({ reasonForVisit: "Follow-up check", status: "booked", bookingSource: "staff" });
  });

  it("asks for what is missing instead of booking", async () => {
    const user = userEvent.setup();
    render(<NewVisitProvider><Opener /></NewVisitProvider>);
    await user.click(screen.getByRole("button", { name: "Open booking" }));
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("button", { name: /^Book/ }));
    expect(within(sheet).getByText(/^Choose a .*, or add a new one\./)).toBeInTheDocument();
    expect(savedAppointments().some((item) => item.id.startsWith("apt_preview_"))).toBe(false);
  });

  it("starts with the customer it was opened for", async () => {
    const user = userEvent.setup();
    render(<NewVisitProvider><Opener prefill={{ patientId: "patient_ananya" }} /></NewVisitProvider>);
    await user.click(screen.getByRole("button", { name: "Open booking" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByText("Ananya Rao")).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Change" })).toBeInTheDocument();
  });

  it("falls back to the booking page where the sheet isn't mounted", async () => {
    const user = userEvent.setup();
    render(<Opener prefill={{ patientId: "patient_ananya", date: "2026-08-31" }} />);
    await user.click(screen.getByRole("button", { name: "Open booking" }));
    expect(push).toHaveBeenCalledWith("/appointments/new?patient=patient_ananya&date=2026-08-31");
  });

  it("moves to a location that offers the service, and only lists those locations", async () => {
    const user = userEvent.setup();
    // Implant consultation runs at Indiranagar only; the sheet opens at Koramangala.
    render(<NewVisitProvider><Opener prefill={{ patientId: "patient_ananya", locationId: "loc_koramangala" }} /></NewVisitProvider>);
    await user.click(screen.getByRole("button", { name: "Open booking" }));
    const sheet = await screen.findByRole("dialog");
    expect(within(sheet).getByRole("combobox", { name: /^Location:/ })).toHaveTextContent(/Koramangala/);

    await user.click(within(sheet).getByRole("combobox", { name: /^Service:/ }));
    await user.click(await screen.findByRole("option", { name: /Implant consultation/ }));
    expect(within(sheet).getByRole("combobox", { name: /^Location:/ })).toHaveTextContent(/Indiranagar/);

    await user.click(within(sheet).getByRole("combobox", { name: /^Location:/ }));
    const places = await screen.findAllByRole("option");
    expect(places.map((item) => item.textContent)).toEqual([expect.stringMatching(/Indiranagar/)]);
  });

  it("offers only the ways of visiting that the location really has", async () => {
    // In person at Indiranagar only; a phone call from either branch.
    extraOptions.set("service_cleaning", [
      { kind: "in_person", locationId: "loc_indiranagar", note: null },
      { kind: "we_call", locationId: null, note: null },
    ]);
    const user = userEvent.setup();
    render(<NewVisitProvider><Opener prefill={{ patientId: "patient_ananya", locationId: "loc_indiranagar" }} /></NewVisitProvider>);
    await user.click(screen.getByRole("button", { name: "Open booking" }));
    const sheet = await screen.findByRole("dialog");
    await user.click(within(sheet).getByRole("combobox", { name: /^Service:/ }));
    await user.click(await screen.findByRole("option", { name: /Routine cleaning/ }));

    // Two ways here, so the desk is asked, with in person as the default.
    expect(within(sheet).getByRole("combobox", { name: /^How:/ })).toHaveTextContent("Visit in person");
    await user.click(within(sheet).getByRole("combobox", { name: /^How:/ }));
    const ways = await screen.findAllByRole("option");
    expect(ways.map((item) => item.textContent)).toEqual(["Visit in person", "We call you"]);
    await user.click(ways[1]!);
    expect(within(sheet).getByRole("combobox", { name: /^How:/ })).toHaveTextContent("We call you");

    // At Koramangala only the call is offered, so there is nothing to ask.
    await user.click(within(sheet).getByRole("combobox", { name: /^Location:/ }));
    await user.click(await screen.findByRole("option", { name: /Koramangala/ }));
    expect(within(sheet).queryByRole("combobox", { name: /^How:/ })).not.toBeInTheDocument();
  });
});
