import "server-only";

import { sql } from "drizzle-orm";

import { type KalendrTransaction, withTenant } from "@/db/client";
import { customerEntry } from "@/lib/event-wording";

import { loadWordingContext } from "./calendar-wording";
import { appOrigin } from "./env";
import { loadRecordKeys } from "./record-crypto";
import { customerJoinLink } from "./video/join-link";
import { drizzleRunner } from "./workflows/runner";

/**
 * The customer's calendar invite for one appointment, in the business's own wording (feature 50). Returns nothing when
 * the service sets no wording, so the usual invite is written unchanged. The web routes use this; the worker builds the
 * same entry from the same context.
 */
export async function customerInviteEntry(tenantId: string, appointmentId: string, options: { hidePlace?: boolean } = {}): Promise<{ title: string; description: string | null } | undefined> {
  return withTenant(tenantId, async (transaction: KalendrTransaction) => {
    const run = drizzleRunner(transaction);
    // Keys are only needed when a question's answer is used; loading them is cheap and never fails the invite.
    await loadRecordKeys(transaction, tenantId).catch(() => undefined);
    const context = await loadWordingContext(run, tenantId, appointmentId, options);
    if (!context || (!context.wording.customerTitle?.trim() && !context.wording.description?.trim())) return undefined;
    return customerEntry(context.wording, context.values, `${context.values.service} · ${context.values.business}`, "", context.questionKeys);
  });
}

/**
 * The video call's address for a downloaded calendar file: the meeting, or the booking's join page when the caller holds
 * the private booking link. Nothing for a visit that is not a confirmed video call.
 */
export async function customerInviteJoinUrl(tenantId: string, appointmentId: string, manageToken: string | null = null): Promise<string | null> {
  return withTenant(tenantId, async (transaction: KalendrTransaction) => {
    const [row] = await transaction.execute<{ status: string; delivery_mode: string; meeting_provider: string | null; meeting_url: string | null }>(sql`
      select status, delivery_mode, meeting_provider, meeting_url from appointments where tenant_id = ${tenantId} and id = ${appointmentId}`);
    if (!row || (row.status !== "booked" && row.status !== "checked_in")) return null;
    return customerJoinLink(appOrigin(), manageToken, { deliveryMode: row.delivery_mode, meetingProvider: row.meeting_provider, meetingUrl: row.meeting_url });
  });
}
