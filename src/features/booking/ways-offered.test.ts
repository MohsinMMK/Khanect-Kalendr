import { describe, expect, it } from "vitest";

import { deskDefaultWay, waysOfferedAt } from "./booking-options";

const inPersonA = { kind: "in_person" as const, locationId: "a", note: null };
const call = { kind: "we_call" as const, locationId: null, note: null };

describe("where and how a service is offered", () => {
  it("offers nothing at a branch the service does not run at", () => {
    expect(waysOfferedAt({ locationIds: ["a"], locationOptions: [inPersonA, call] }, "b")).toEqual([]);
  });

  it("keeps in person to its own branch and calls everywhere the service runs", () => {
    const service = { locationIds: ["a", "b"], locationOptions: [inPersonA, call] };
    expect(waysOfferedAt(service, "a")).toEqual([inPersonA, call]);
    expect(waysOfferedAt(service, "b")).toEqual([call]);
  });

  it("has nothing at a branch whose only way is in person somewhere else", () => {
    // The live bug: a service linked to two branches, set up in person at one of them only.
    expect(waysOfferedAt({ locationIds: ["a", "b"], locationOptions: [inPersonA] }, "b")).toEqual([]);
  });

  it("treats an older service without options as in person at each of its branches", () => {
    expect(waysOfferedAt({ locationIds: ["a", "b"] }, "b")).toEqual([{ kind: "in_person", locationId: "b", note: null }]);
    expect(waysOfferedAt({ locationIds: [] }, "z")).toEqual([{ kind: "in_person", locationId: "z", note: null }]);
  });

  it("books in person at the desk when nobody picks, like the server", () => {
    expect(deskDefaultWay([call, inPersonA])).toBe(inPersonA);
    expect(deskDefaultWay([call])).toBe(call);
    expect(deskDefaultWay([])).toBeUndefined();
  });
});
