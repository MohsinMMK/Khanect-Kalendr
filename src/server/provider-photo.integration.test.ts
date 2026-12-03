/** @vitest-environment node */

import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ get: () => undefined }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
// The stand-in must be on before the sign-in configuration is first read.
vi.hoisted(() => { process.env.KALENDR_DEV_OAUTH = "true"; });

import { GET as devPhoto } from "@/app/api/dev-oauth/photo/route";
import { POST as devToken } from "@/app/api/dev-oauth/token/route";
import { GET as devUserInfo } from "@/app/api/dev-oauth/userinfo/route";
import { auth } from "@/lib/auth";
import { clinicRegistrationSchema, registerClinic } from "@/server/clinic-registration";
import { issueDevGrant } from "@/server/dev-oauth";
import { findOwnStaffPhotoUrl, readPublicMedia } from "@/server/media";
import { devPhotoUrl, MICROSOFT_PHOTO_URL, PROVIDER_PHOTO_EVENT } from "@/server/provider-photo";
import type { StaffContext } from "@/server/staff-context";
import { adoptProviderPhoto } from "@/server/staff-security";
import { profilePhotoHandler, type ProfilePhotoDependencies } from "@/worker/handlers/profile-photo";
import { MAX_ATTEMPTS, type OutboxEvent } from "@/worker/handlers/types";

const runtimeUrl = process.env.DATABASE_URL;
const ownerUrl = process.env.KALENDR_TEST_OWNER_URL;
const workerUrl = process.env.WORKER_DATABASE_URL;
const isLocal = (url: string | undefined) => {
  if (!url) return false;
  const parsed = new URL(url);
  return parsed.hostname === "127.0.0.1" && ["5544", "5545", "5601", "5609"].includes(parsed.port);
};
const describeLocal = isLocal(runtimeUrl) && isLocal(ownerUrl) && isLocal(workerUrl) && process.env.KALENDR_PREVIEW_MODE === "false" ? describe : describe.skip;

const google = "https://lh3.googleusercontent.com/a/example=s96-c";
const picture = async () => new Uint8Array(await (await devPhoto()).arrayBuffer());

describeLocal("a Google or Microsoft photo becomes the person's staff photo", () => {
  let owner: postgres.Sql;
  let worker: postgres.Sql;
  const suffix = randomUUID().slice(0, 8);
  const files = mkdtempSync(path.join(tmpdir(), "kalendr-photo-"));

  beforeAll(() => {
    vi.stubEnv("KALENDR_FILE_STORE_DIR", files);
    owner = postgres(ownerUrl!, { max: 1, prepare: false });
    worker = postgres(workerUrl!, { max: 1, prepare: false });
  });

  afterAll(async () => {
    await owner.end();
    await worker.end();
    rmSync(files, { recursive: true, force: true });
    vi.unstubAllEnvs();
    delete process.env.KALENDR_DEV_OAUTH;
  });

  async function business(label: string): Promise<string> {
    const [row] = await owner<{ id: string }[]>`
      insert into tenants (slug, name, legal_name, phone, email, timezone)
      values (${`photo-${label}-${suffix}`}, 'Photo Test', 'Photo Test', '+919000000998', ${`photo-${label}-${suffix}@example.com`}, 'Asia/Kolkata')
      returning id`;
    return row!.id;
  }

  async function person(tenantIds: string[], image: string | null = null): Promise<{ id: string; email: string }> {
    const id = randomUUID();
    const email = `photo.${suffix}.${id.slice(0, 8)}@example.com`;
    await owner`insert into auth_users (id, name, email, email_verified, image) values (${id}, 'Kept Name', ${email}, true, ${image})`;
    for (const tenantId of tenantIds) await owner`insert into memberships (tenant_id, user_id, role, is_active) values (${tenantId}, ${id}, 'receptionist', true)`;
    return { id, email };
  }

  const queued = (userId: string) => owner<{ id: string; tenant_id: string; payload: unknown }[]>`
    select id, tenant_id, payload from outbox_events where event_type = ${PROVIDER_PHOTO_EVENT} and aggregate_id = ${userId} order by tenant_id`;
  const photos = (userId: string) => owner<{ id: string; tenant_id: string; scan_status: string; width: number }[]>`
    select id, tenant_id, scan_status, width from media_assets where kind = 'staff_photo' and owner_id = ${userId}`;
  const imageOf = async (userId: string) => (await owner<{ image: string | null }[]>`select image from auth_users where id = ${userId}`)[0]?.image ?? null;
  const servePicture = () => vi.fn(async () => devPhoto()) as unknown as typeof fetch;

  /** The worker's side: its own database role, inside the business's row-level scope. */
  async function work(tenantId: string, userId: string, dependencies: ProfilePhotoDependencies = {}, attemptCount = 1) {
    const event: OutboxEvent = { id: randomUUID(), tenantId, aggregateType: "auth_user", aggregateId: userId, eventType: PROVIDER_PHOTO_EVENT, payload: { userId }, dedupeKey: randomUUID(), attemptCount };
    return worker.begin(async (tenantDb) => {
      await tenantDb`select set_config('app.tenant_id', ${tenantId}, true)`;
      return profilePhotoHandler({ scanMode: () => "skip", ...dependencies })(tenantDb, event);
    });
  }

  it("carries a Google sign-up's name and photo into the new business", async () => {
    const slug = `photo-signup-${suffix}`;
    const email = `${slug}@example.com`;
    const input = clinicRegistrationSchema.parse({ clinicName: "Photo Sign-up Studio", slug, ownerName: "Asha Rao", email, ownerPractices: true, practice: { name: "Asha Rao", title: "Stylist", specialty: "Hair" } });
    const created = await registerClinic(input, { email, method: "google", name: "Asha Rao", picture: devPhotoUrl()!, expiresAt: Date.now() + 60_000 });
    const [user] = await owner<{ id: string; name: string; image: string; email_verified: boolean }[]>`select id, name, image, email_verified from auth_users where email = ${email}`;
    expect(user).toMatchObject({ name: "Asha Rao", image: devPhotoUrl(), email_verified: true });
    // The event names the person only: no address, name or email waits in the queue.
    expect(await queued(user!.id)).toMatchObject([{ tenant_id: created.tenantId, payload: { userId: user!.id } }]);

    expect(await work(created.tenantId, user!.id, { fetch: servePicture() })).toBe("delivered");
    const [photo] = await photos(user!.id);
    expect(photo).toMatchObject({ tenant_id: created.tenantId, scan_status: "skipped", width: 96 });
    const context = { tenantId: created.tenantId, clinicSlug: slug, userId: user!.id, preview: false } as StaffContext;
    const url = await findOwnStaffPhotoUrl(context);
    expect(url).toBe(`/api/public/media/${slug}/${photo!.id}`);
    expect(new Uint8Array((await readPublicMedia(slug, photo!.id))!.bytes)).toEqual(await picture());
    // It is the owner's staff photo, not their public booking photo.
    const [{ count }] = await owner<{ count: number }[]>`select count(*)::int as count from media_assets where tenant_id = ${created.tenantId} and kind = 'practitioner'`;
    expect(count).toBe(0);
    const audits = await owner`select 1 from audit_events where tenant_id = ${created.tenantId} and action = 'staff.photo_updated'`;
    expect(audits).toHaveLength(1);
  });

  it("queues nothing for a sign-up without a picture", async () => {
    const slug = `photo-none-${suffix}`;
    const email = `${slug}@example.com`;
    await registerClinic(clinicRegistrationSchema.parse({ clinicName: "No Photo Studio", slug, ownerName: "No Photo", email }), { email, method: "microsoft", expiresAt: Date.now() + 60_000 });
    const [user] = await owner<{ id: string; image: string | null }[]>`select id, image from auth_users where email = ${email}`;
    expect(user!.image).toBeNull();
    expect(await queued(user!.id)).toHaveLength(0);
  });

  it("keeps a sign-in photo only while the login has none, and queues it once for each business", async () => {
    const first = await business("one");
    const second = await business("two");
    const someone = await person([first, second]);
    await adoptProviderPhoto(someone.id, "https://example.com/me.png");
    expect(await imageOf(someone.id)).toBeNull();

    await adoptProviderPhoto(someone.id, google);
    expect(await imageOf(someone.id)).toBe(google);
    expect((await queued(someone.id)).map((row) => row.tenant_id)).toEqual([first, second].sort());

    // Finished events are cleared away in time; a later sign-in still adds none, so a removed photo stays removed.
    await owner`delete from outbox_events where aggregate_id = ${someone.id}`;
    await adoptProviderPhoto(someone.id, MICROSOFT_PHOTO_URL);
    expect(await imageOf(someone.id)).toBe(google);
    expect(await queued(someone.id)).toHaveLength(0);
  });

  it("never replaces a photo the person already has, and skips people who left", async () => {
    const tenantId = await business("kept");
    const store = { put: vi.fn(), replace: vi.fn(), get: vi.fn(), remove: vi.fn() };
    const fetchImpl = servePicture();

    const uploaded = await person([tenantId], google);
    const existing = randomUUID();
    await owner`insert into media_assets (id, tenant_id, kind, owner_id, content_type, width, height, byte_size, data, scan_status)
      values (${existing}, ${tenantId}, 'staff_photo', ${uploaded.id}, 'image/png', 1, 1, 1, ${Buffer.from([0])}, 'clean')`;
    expect(await work(tenantId, uploaded.id, { fetch: fetchImpl, store: () => store })).toBe("delivered");
    expect((await photos(uploaded.id)).map((row) => row.id)).toEqual([existing]);

    const booked = await person([tenantId], google);
    await owner`insert into practitioners (id, tenant_id, auth_user_id, name, title, initials, specialty, photo_data_url)
      values (${randomUUID()}, ${tenantId}, ${booked.id}, 'Booked', 'Stylist', 'B', 'Hair', 'data:image/png;base64,AAAA')`;
    expect(await work(tenantId, booked.id, { fetch: fetchImpl, store: () => store })).toBe("delivered");

    const left = await person([tenantId], google);
    await owner`update memberships set is_active = false where user_id = ${left.id}`;
    expect(await work(tenantId, left.id, { fetch: fetchImpl, store: () => store })).toBe("delivered");

    // Another business's event can't reach a person who does not work there.
    const elsewhere = await person([await business("other")], google);
    expect(await work(tenantId, elsewhere.id, { fetch: fetchImpl, store: () => store })).toBe("delivered");

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(store.replace).not.toHaveBeenCalled();
    expect(await photos(booked.id)).toHaveLength(0);
  });

  it("fetches only allowed addresses, scans where a scanner is set up, and refuses unscanned files in production", async () => {
    const tenantId = await business("rules");
    const fetchImpl = servePicture();
    const planted = await person([tenantId], "http://169.254.169.254/latest/meta-data");
    expect(await work(tenantId, planted.id, { fetch: fetchImpl })).toBe("delivered");
    const unscanned = await person([tenantId], google);
    expect(await work(tenantId, unscanned.id, { fetch: fetchImpl, scanMode: () => "refuse" })).toBe("delivered");
    expect(fetchImpl).not.toHaveBeenCalled();

    expect(await work(tenantId, unscanned.id, { fetch: fetchImpl, scanMode: () => "scan" })).toBe("delivered");
    expect(vi.mocked(fetchImpl).mock.calls[0]![0]).toBe("https://lh3.googleusercontent.com/a/example=s256-c");
    const [pending] = await photos(unscanned.id);
    expect(pending!.scan_status).toBe("pending");
    const scans = await owner`select 1 from outbox_events where tenant_id = ${tenantId} and event_type = 'file.scan' and aggregate_id = ${pending!.id}`;
    expect(scans).toHaveLength(1);
  });

  it("reads a Microsoft photo with the person's own token, and not at all once it has expired", async () => {
    const tenantId = await business("graph");
    const signedIn = await person([tenantId], MICROSOFT_PHOTO_URL);
    const fetchImpl = servePicture();
    await owner`insert into auth_accounts (id, account_id, provider_id, user_id, access_token, access_token_expires_at)
      values (${randomUUID()}, ${randomUUID()}, 'microsoft', ${signedIn.id}, 'old-token', now() - interval '1 minute')`;
    expect(await work(tenantId, signedIn.id, { fetch: fetchImpl })).toBe("delivered");
    expect(fetchImpl).not.toHaveBeenCalled();

    await owner`update auth_accounts set access_token = 'graph-token', access_token_expires_at = now() + interval '1 hour' where user_id = ${signedIn.id}`;
    expect(await work(tenantId, signedIn.id, { fetch: fetchImpl })).toBe("delivered");
    expect(vi.mocked(fetchImpl).mock.calls[0]![1]).toMatchObject({ headers: { authorization: "Bearer graph-token" } });
    expect(await photos(signedIn.id)).toHaveLength(1);
  });

  it("tries again while the provider is unavailable, then ends quietly", async () => {
    const tenantId = await business("busy");
    const someone = await person([tenantId], google);
    const busy = vi.fn(async () => new Response("", { status: 503 })) as unknown as typeof fetch;
    expect(await work(tenantId, someone.id, { fetch: busy })).toEqual({ outcome: "retry", code: "photo_unavailable" });
    expect(await work(tenantId, someone.id, { fetch: busy }, MAX_ATTEMPTS)).toBe("delivered");
    expect(await photos(someone.id)).toHaveLength(0);
  });

  describe("signing in through Better Auth with the stand-in", () => {
    const base = () => process.env.BETTER_AUTH_URL!;

    /** The browser's two steps: ask to sign in, then come back from the provider with a code. */
    async function signIn(provider: "google" | "microsoft", account: { email: string; name: string; verified?: boolean; picture?: boolean }) {
      vi.stubGlobal("fetch", async (input: string | URL | Request, init?: RequestInit) => {
        const request = new Request(input, init);
        if (request.url.endsWith("/api/dev-oauth/token")) return devToken(request);
        if (request.url.endsWith("/api/dev-oauth/userinfo")) return devUserInfo(request);
        throw new Error("No other address is called during a sign-in");
      });
      try {
        const started = await auth.api.signInSocial({ body: { provider, callbackURL: "/dashboard" }, asResponse: true });
        const { url } = (await started.json()) as { url: string };
        const callback = new URL(`${base()}/api/auth/callback/${provider}`);
        callback.searchParams.set("code", issueDevGrant({ verified: true, picture: true, ...account }));
        callback.searchParams.set("state", new URL(url).searchParams.get("state")!);
        const cookie = started.headers.getSetCookie().map((line) => line.split(";")[0]).join("; ");
        return await auth.handler(new Request(callback, { headers: { cookie } }));
      } finally {
        vi.unstubAllGlobals();
      }
    }
    const signedIn = (response: Response) => response.headers.getSetCookie().some((line) => line.includes("session_token="));

    it.each(["google", "microsoft"] as const)("keeps the %s photo, and neither the name nor the email the provider sent", async (provider) => {
      const tenantId = await business(`in-${provider}`);
      const invited = await person([tenantId]);
      const response = await signIn(provider, { email: invited.email, name: "Provider Name" });
      expect(signedIn(response)).toBe(true);
      const [user] = await owner<{ name: string; email: string; image: string }[]>`select name, email, image from auth_users where id = ${invited.id}`;
      expect(user).toEqual({ name: "Kept Name", email: invited.email, image: devPhotoUrl() });
      expect(await queued(invited.id)).toMatchObject([{ tenant_id: tenantId }]);

      // Signing in again, with the account now linked, queues nothing more.
      await owner`delete from outbox_events where aggregate_id = ${invited.id}`;
      expect(signedIn(await signIn(provider, { email: invited.email, name: "Provider Name" }))).toBe(true);
      expect(await queued(invited.id)).toHaveLength(0);
    });

    it("fills an empty photo on a later sign-in of an already linked account", async () => {
      const tenantId = await business("linked");
      const invited = await person([tenantId]);
      await signIn("google", { email: invited.email, name: "P", picture: false });
      expect(await imageOf(invited.id)).toBeNull();
      await signIn("google", { email: invited.email, name: "P" });
      expect(await imageOf(invited.id)).toBe(devPhotoUrl());
    });

    it("takes nothing from a sign-in that is refused", async () => {
      const unverified = await person([await business("unverified")]);
      expect(signedIn(await signIn("google", { email: unverified.email, name: "P", verified: false }))).toBe(false);
      expect(await imageOf(unverified.id)).toBeNull();

      const outsider = await person([]);
      expect(signedIn(await signIn("google", { email: outsider.email, name: "P" }))).toBe(false);
      expect(await imageOf(outsider.id)).toBeNull();
    });
  });
});
