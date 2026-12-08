/**
 * The Meet or Teams link of a booking, from the calendar worker's side: storing it once, telling the customer once, and
 * giving up on it in favour of another video link when the calendar account cannot make one. The link lets someone into
 * a call: it is never logged, and no outbox payload carries it.
 */
import { createHash } from "node:crypto";

import { conferencingLabels, type MeetingApp } from "../../lib/conferencing";
import { videoMode } from "../../server/video";
import { planVideoRoom } from "../../server/video/plan";
import { postgresRunner } from "../../server/workflows/runner";
import type { TenantDb } from "../handlers/types";
import { alertMember } from "./common";

export const MEETING_LINK_EVENT = "meeting.link_ready";

/** After this many tries a meeting still "being made" is given up on. The retries before it span a few minutes. */
export const MEETING_MAX_ATTEMPTS = 6;

/** The same for every retry of a booking, so a repeated request never makes a second meeting. */
export function meetingRequestId(appointmentId: string): string {
  return createHash("sha256").update(`kalendr-meeting:${appointmentId}`).digest("hex");
}

/**
 * Saves the link on the booking and, in the same transaction, queues the one message that carries it to the customer.
 * A booking that already has a link keeps it and nothing is sent again.
 */
export async function storeMeetingLink(tenantDb: TenantDb, tenantId: string, appointmentId: string, url: string): Promise<void> {
  const saved = await tenantDb`
    update appointments set meeting_url = ${url}, updated_at = now()
    where tenant_id = ${tenantId} and id = ${appointmentId} and meeting_url is null
    returning id`;
  if (saved.length === 0) return;
  await tenantDb`
    insert into outbox_events (tenant_id, aggregate_type, aggregate_id, event_type, payload, dedupe_key)
    values (${tenantId}, 'appointment', ${appointmentId}, ${MEETING_LINK_EVENT}, ${tenantDb.json({ appointmentId })}, ${`${MEETING_LINK_EVENT}:${appointmentId}`})
    on conflict (tenant_id, dedupe_key) do nothing`;
}

/**
 * The calendar account cannot give this booking a meeting. It moves to Khanect Kalendr video (or to no link when that is off),
 * and the staff member is told. The customer's join page already sent keeps working. Returns the new choice.
 */
export async function abandonMeeting(
  tenantDb: TenantDb,
  tenantId: string,
  appointmentId: string,
  membershipId: string | null,
  app: MeetingApp,
): Promise<"kalendr_video" | "none"> {
  const next = videoMode() === "off" ? "none" as const : "kalendr_video" as const;
  const changed = await tenantDb`
    update appointments set meeting_provider = ${next}, updated_at = now()
    where tenant_id = ${tenantId} and id = ${appointmentId} and meeting_url is null and meeting_provider = ${app}
    returning id`;
  if (changed.length === 0) return next;
  await planVideoRoom(postgresRunner(tenantDb), tenantId, appointmentId);
  if (membershipId) {
    await alertMember(
      tenantDb,
      tenantId,
      membershipId,
      next === "kalendr_video"
        ? `A ${conferencingLabels[app]} link could not be made. The booking uses Khanect Kalendr video.`
        : `A ${conferencingLabels[app]} link could not be made. Send the customer a link yourself.`,
      `/schedule?open=${encodeURIComponent(appointmentId)}`,
      `meeting.failed:${appointmentId}`,
    );
  }
  return next;
}
