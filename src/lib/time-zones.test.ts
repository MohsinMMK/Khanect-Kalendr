/** @vitest-environment node */

import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { timezoneSchema } from "./availability-setup";
import { clinicRegistrationSchema } from "./clinic-registration";
import { orgDefaultsSchema } from "./enterprise-contracts";
import { currentZoneName, currentZoneNames, oldZoneNames } from "./time-zones";

const offset = (timeZone: string, at: Date) =>
  new Intl.DateTimeFormat("en", { timeZone, timeZoneName: "longOffset" }).formatToParts(at).find((part) => part.type === "timeZoneName")!.value;

describe("current time zone names", () => {
  it("renames the old names browsers report, in any case, and leaves the rest alone", () => {
    expect(currentZoneName("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(currentZoneName("asia/calcutta")).toBe("Asia/Kolkata");
    expect(currentZoneName("Europe/Kiev")).toBe("Europe/Kyiv");
    expect(currentZoneName("Asia/Kolkata")).toBe("Asia/Kolkata");
    expect(currentZoneName("Mars/Olympus")).toBe("Mars/Olympus");
  });

  it("never changes the clock and never points at another old name", () => {
    const old = new Set(oldZoneNames.map(([name]) => name));
    expect(old.size).toBe(oldZoneNames.length);
    for (const [name, current] of oldZoneNames) {
      expect(old.has(current), current).toBe(false);
      for (const at of [new Date("2027-01-15T12:00:00Z"), new Date("2027-07-15T12:00:00Z")]) expect(offset(name, at), name).toBe(offset(current, at));
    }
  });

  it("offers only current names in the pickers", () => {
    const names = currentZoneNames();
    expect(names).toContain("Asia/Kolkata");
    expect(names).not.toContain("Asia/Calcutta");
    expect(new Set(names).size).toBe(names.length);
  });

  it("saves the current name wherever a zone comes in", () => {
    expect(timezoneSchema.parse(" Asia/Calcutta ")).toBe("Asia/Kolkata");
    expect(timezoneSchema.safeParse("Mars/Olympus").success).toBe(false);
    expect(orgDefaultsSchema.parse({ timezone: "Asia/Calcutta" }).timezone).toBe("Asia/Kolkata");
    expect(orgDefaultsSchema.parse({ timezone: null }).timezone).toBeNull();
    const registered = clinicRegistrationSchema.shape.timezone;
    expect(registered.parse("Asia/Calcutta")).toBe("Asia/Kolkata");
    expect(registered.parse(undefined)).toBe("Asia/Kolkata");
    expect(registered.safeParse("Mars/Olympus").success).toBe(false);
  });

  it("matches the list migration 0088 used on saved rows", () => {
    const file = readdirSync("drizzle").find((name) => name.startsWith("0088_"))!;
    const pairs = [...readFileSync(`drizzle/${file}`, "utf8").matchAll(/^ {2}\('([^']+)', '([^']+)'\)/gm)].map((match) => [match[1], match[2]]);
    expect(pairs).toEqual(oldZoneNames.map((pair) => [...pair]));
  });
});
