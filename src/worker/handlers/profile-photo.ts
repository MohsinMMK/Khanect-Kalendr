import { fileStoreKey, getFileStore, type FileStore } from "../../server/file-store";
import { loadDataKeys } from "../../server/keys/ring";
import { postgresDataKeyStore } from "../../server/keys/postgres-store";
import { sealBytes } from "../../server/keys/records";
import { readMediaDimensions, sniffMediaType, type MediaContentType } from "../../server/media-bytes";
import { MICROSOFT_PHOTO_URL, providerPhotoUrl, sizedPhotoUrl } from "../../server/provider-photo";
import { uploadScanMode } from "../../server/scan/clamav";
import { maxMediaBytes } from "../../lib/media";
import { queueFileRemoval } from "./scan-file";
import { MAX_ATTEMPTS, type EventHandler, type HandlerOutcome, type OutboxEvent, type TenantDb } from "./types";

export interface ProfilePhotoDependencies {
  fetch?: typeof fetch;
  store?: () => FileStore;
  scanMode?: () => "scan" | "skip" | "refuse";
}

const DOWNLOAD_TIMEOUT_MS = 10_000;

interface Picture {
  bytes: Buffer;
  contentType: MediaContentType;
  width: number;
  height: number;
}

/** "unavailable" may work on a later try; "unusable" never will. */
type Download = Picture | "unavailable" | "unusable";

function readPayload(payload: unknown): string | null {
  if (!payload || typeof payload !== "object" || !("userId" in payload)) return null;
  const { userId } = payload;
  return typeof userId === "string" && userId.length > 0 && userId.length <= 100 ? userId : null;
}

/** The body, or null once it passes the picture limit: a provider's declared length is never trusted. */
async function readCapped(response: Response): Promise<Buffer | null> {
  if (!response.body) return null;
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks);
    size += value.byteLength;
    if (size > maxMediaBytes) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    chunks.push(value);
  }
}

export async function downloadPhoto(address: string, accessToken: string | null, fetchImpl: typeof fetch): Promise<Download> {
  try {
    // A redirect could lead anywhere, so none is followed.
    const response = await fetchImpl(address, {
      redirect: "error",
      signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
      headers: accessToken ? { authorization: `Bearer ${accessToken}` } : {},
    });
    if (!response.ok) {
      await response.body?.cancel().catch(() => undefined);
      return response.status === 429 || response.status >= 500 ? "unavailable" : "unusable";
    }
    const bytes = await readCapped(response);
    if (!bytes) return "unusable";
    const contentType = sniffMediaType(bytes, { allowPng: true });
    const size = contentType ? readMediaDimensions(bytes, contentType) : null;
    if (!contentType || !size || size.width > 4_096 || size.height > 4_096) return "unusable";
    return { bytes, contentType, ...size };
  } catch {
    // The error text can carry the address, so it goes nowhere.
    return "unavailable";
  }
}

/** Still wanted: an active member of this business with no photo of their own, here or on their booking profile. */
async function needsPhoto(tenantDb: TenantDb, tenantId: string, userId: string): Promise<boolean> {
  const [row] = await tenantDb<{ needed: boolean }[]>`
    select
      exists (select 1 from memberships where tenant_id = ${tenantId} and user_id = ${userId} and is_active)
      and not exists (select 1 from media_assets where tenant_id = ${tenantId} and kind = 'staff_photo' and owner_id = ${userId})
      and not exists (
        select 1 from practitioners as practitioner
        where practitioner.tenant_id = ${tenantId} and practitioner.auth_user_id = ${userId}
          and (practitioner.photo_data_url is not null or exists (
            select 1 from media_assets as media
            where media.tenant_id = practitioner.tenant_id and media.kind = 'practitioner' and media.owner_id = practitioner.id))
      ) as needed`;
  return row?.needed === true;
}

/** The access token from this person's latest Microsoft sign-in, while it still works. */
async function microsoftToken(tenantDb: TenantDb, userId: string): Promise<string | null> {
  const [account] = await tenantDb<{ access_token: string | null }[]>`
    select access_token from auth_accounts
    where user_id = ${userId} and provider_id = 'microsoft'
      and (access_token_expires_at is null or access_token_expires_at > now())
    order by updated_at desc limit 1`;
  return account?.access_token ?? null;
}

/** A photo is a nicety: after the last try the event ends quietly instead of showing as a failed message. */
function later(event: OutboxEvent): HandlerOutcome {
  return event.attemptCount >= MAX_ATTEMPTS ? "delivered" : { outcome: "retry", code: "photo_unavailable" };
}

/**
 * Copies a person's Google or Microsoft picture into this business's own file store as their staff photo, so no page
 * ever loads it from the provider. The address is read from their login, never from the event. Same limits, sealing
 * and virus scan as an upload. A photo the person already has is never replaced, and neither the address, the name
 * nor the token is logged or stored in the event.
 */
export function profilePhotoHandler(dependencies: ProfilePhotoDependencies = {}): EventHandler {
  const fetchImpl = dependencies.fetch ?? fetch;
  const storeFor = dependencies.store ?? getFileStore;
  const scanModeFor = dependencies.scanMode ?? uploadScanMode;
  return async (tenantDb, event) => {
    const userId = readPayload(event.payload);
    if (!userId) return { outcome: "dead", code: "invalid_payload" };
    const scanMode = scanModeFor();
    // Production never takes a file it can't scan.
    if (scanMode === "refuse" || !(await needsPhoto(tenantDb, event.tenantId, userId))) return "delivered";
    const [user] = await tenantDb<{ image: string | null }[]>`select image from auth_users where id = ${userId}`;
    const address = providerPhotoUrl(user?.image);
    if (!address) return "delivered";
    let accessToken: string | null = null;
    if (address === MICROSOFT_PHOTO_URL) {
      accessToken = await microsoftToken(tenantDb, userId);
      if (!accessToken) return "delivered";
    }
    const picture = await downloadPhoto(sizedPhotoUrl(address), accessToken, fetchImpl);
    if (picture === "unavailable") return later(event);
    if (picture === "unusable") return "delivered";

    const keyVersion = await loadDataKeys(postgresDataKeyStore(tenantDb), event.tenantId, { forWrite: true });
    // The event's id names the picture, so a repeated try writes over its own object.
    const storageKey = fileStoreKey(event.tenantId, "media", event.id);
    try {
      await storeFor().replace(storageKey, sealBytes(event.tenantId, picture.bytes));
    } catch {
      return later(event);
    }
    const scanStatus = scanMode === "scan" ? "pending" : "skipped";
    // "do nothing": a photo the person added while this ran is theirs and stays.
    const [added] = await tenantDb`
      insert into media_assets (id, tenant_id, kind, owner_id, content_type, width, height, byte_size, data, storage_key, key_version, scan_status)
      values (${event.id}, ${event.tenantId}, 'staff_photo', ${userId}, ${picture.contentType}, ${picture.width}, ${picture.height},
        ${picture.bytes.length}, null, ${storageKey}, ${keyVersion}, ${scanStatus})
      on conflict do nothing
      returning id`;
    if (!added) {
      await queueFileRemoval(tenantDb, event.tenantId, storageKey);
      return "delivered";
    }
    if (scanStatus === "pending") {
      await tenantDb`
        insert into outbox_events (tenant_id, aggregate_type, aggregate_id, event_type, payload, dedupe_key)
        values (${event.tenantId}, 'media_asset', ${event.id}, 'file.scan', ${tenantDb.json({ table: "media_assets", id: event.id })},
          ${`file.scan:media_assets:${event.id}`})
        on conflict (tenant_id, dedupe_key) do nothing`;
    }
    await tenantDb`
      insert into audit_events (tenant_id, actor_type, action, outcome, metadata)
      values (${event.tenantId}, 'system', 'staff.photo_updated', 'success', ${tenantDb.json({ picture: "imported", userId })})`;
    return "delivered";
  };
}
