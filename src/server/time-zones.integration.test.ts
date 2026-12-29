/** @vitest-environment node */

import { readdirSync, readFileSync } from "node:fs";

import { afterAll, beforeAll, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { currentZoneName, oldZoneNames } from "@/lib/time-zones";
import { describeScratch } from "@/server/testing/scratch-database";
import { createSchedulingFixture, type SchedulingFixture } from "@/server/testing/scheduling-fixture";

describeScratch("time zone names against a real database", () => {
  let fixture: SchedulingFixture;

  beforeAll(async () => { fixture = await createSchedulingFixture(process.env.KALENDR_TEST_OWNER_URL ?? "", { name: "Zone names" }); });
  afterAll(async () => { await fixture?.cleanup(); });

  it("turns every zone a browser can report into one PostgreSQL knows", async () => {
    const rows = await fixture.owner<{ name: string }[]>`select name from pg_timezone_names`;
    const known = new Set(rows.map((row) => row.name));
    const saved = [...Intl.supportedValuesOf("timeZone"), ...oldZoneNames.map(([old]) => old)].map(currentZoneName);
    expect(saved.filter((zone) => !known.has(zone))).toEqual([]);
  });

  it("migration 0088 renames saved zones, so the digest and summary lists work again", async () => {
    const file = readdirSync("drizzle").find((name) => name.startsWith("0088_"))!;
    const statements = readFileSync(`drizzle/${file}`, "utf8").split("--> statement-breakpoint");
    const id = fixture.tenantId;
    const failed = new Error("roll back");
    // Everything happens in one transaction that is rolled back, so other tests never see a business with an old name.
    await expect(fixture.owner.begin(async (transaction) => {
      await transaction`update tenants set timezone = 'Asia/Calcutta', defaults = jsonb_set(coalesce(defaults, '{}'), '{timezone}', '"Europe/Kiev"') where id = ${id}`;
      await transaction`update locations set timezone = 'Asia/Calcutta' where tenant_id = ${id}`;
      await transaction`update availability_schedules set timezone = 'Asia/Calcutta' where tenant_id = ${id}`;
      await transaction`update availability_rules set timezone = 'Asia/Calcutta' where tenant_id = ${id}`;
      await expect(transaction.savepoint((inner) => inner`select kalendr_staff_digest_tenants()`)).rejects.toMatchObject({ code: "22023" });

      for (const statement of statements) await transaction.unsafe(statement);

      const [tenant] = await transaction`select timezone, defaults ->> 'timezone' as default_zone from tenants where id = ${id}`;
      expect(tenant).toMatchObject({ timezone: "Asia/Kolkata", default_zone: "Europe/Kyiv" });
      const zones = await transaction<{ timezone: string }[]>`
        select timezone from locations where tenant_id = ${id} union select timezone from availability_schedules where tenant_id = ${id}
        union select timezone from availability_rules where tenant_id = ${id}`;
      expect(zones.map((row) => row.timezone)).toEqual(["Asia/Kolkata"]);
      await transaction`select kalendr_staff_digest_tenants()`;
      await transaction`select kalendr_owner_summary_tenants()`;
      throw failed;
    })).rejects.toBe(failed);
  });
});
