import "server-only";

import { sql } from "drizzle-orm";

import { withTenant } from "@/db/client";
import { isMeetingApp, type MeetingApp } from "@/lib/conferencing";

export interface PortalMeeting {
  app: MeetingApp;
  joinUrl: string;
}

/**
 * The Meet or Teams link of a confirmed upcoming visit, for a signed-in customer who owns it (the caller checks that).
 * Khanect Kalendr video visits are joined from the booking's own page, so they answer null.
 */
export async function getPortalMeeting(tenantId: string, appointmentId: string): Promise<PortalMeeting | null> {
  return withTenant(tenantId, async (transaction) => {
    const [row] = await transaction.execute<{ meeting_provider: string | null; meeting_url: string | null }>(sql`
      select meeting_provider, meeting_url from appointments
      where tenant_id = ${tenantId} and id = ${appointmentId} and delivery_mode = 'video'
        and status in ('booked', 'checked_in') and ends_at > now()`);
    return row && isMeetingApp(row.meeting_provider) && row.meeting_url ? { app: row.meeting_provider, joinUrl: row.meeting_url } : null;
  });
}
