/**
 * Where a video booking happens, decided in one place for the web app, the planner and the calendar worker.
 *
 * The order is: the service's choice, else the staff member's own default, else Khanect Kalendr video. Google Meet and Teams
 * only work when that person's bookings are written into a Google or Microsoft calendar, because the meeting is made by
 * writing the event. The answer is stored on the booking the first time, and the meeting link is made once and kept.
 *
 * No "server-only" import: the worker uses it.
 */
import { sql } from "drizzle-orm";

import {
  SYSTEM_CONFERENCING,
  conferencingAppSchema,
  isMeetingApp,
  meetingAppCalendar,
  type ConferencingApp,
  type MeetingApp,
} from "../../lib/conferencing";
import { asString, type Runner } from "../workflows/runner";
import { videoMode } from "./index";

/** The calendar account a person's bookings are written into, when there is one working. */
export type WriteCalendar = "google" | "microsoft" | "apple" | null;

export function canHost(app: MeetingApp, calendar: WriteCalendar): boolean {
  return calendar === meetingAppCalendar[app];
}

/**
 * What to use when `wanted` is asked for. A meeting app the person cannot host falls back to Khanect Kalendr video; with
 * Khanect Kalendr video switched off, to the meeting app their calendar does support, else no link.
 */
export function usableApp(wanted: ConferencingApp, calendar: WriteCalendar, kalendrVideo: boolean): ConferencingApp {
  if (wanted === "none") return "none";
  if (isMeetingApp(wanted) && canHost(wanted, calendar)) return wanted;
  if (kalendrVideo) return "kalendr_video";
  if (calendar === "google") return "google_meet";
  if (calendar === "microsoft") return "microsoft_teams";
  return "none";
}

export interface MeetingFacts {
  deliveryMode: string;
  provider: ConferencingApp | null;
  url: string | null;
}

const appOf = (value: unknown): ConferencingApp | null => {
  const parsed = conferencingAppSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

/**
 * Settles where a video booking happens and stores it on the booking. A choice already stored is kept, so changing a
 * setting never moves an existing booking. The one exception: a meeting app with no link yet that the (possibly new)
 * staff member cannot host is replaced. A link that exists is kept for the life of the booking.
 */
export async function resolveMeeting(run: Runner, tenantId: string, appointmentId: string, kalendrVideo: boolean = videoMode() !== "off"): Promise<MeetingFacts | null> {
  const [row] = await run(sql`
    select appointment.delivery_mode, appointment.meeting_provider, appointment.meeting_url,
      service.conferencing as service_app, membership.default_conferencing as person_app,
      (select connection.provider from calendar_selections as selection
        join calendar_connections as connection on connection.tenant_id = selection.tenant_id and connection.id = selection.connection_id
        where selection.tenant_id = membership.tenant_id and selection.membership_id = membership.id
          and selection.writes_here and selection.can_write and connection.status = 'active') as write_calendar,
      exists (select 1 from video_rooms as room where room.tenant_id = appointment.tenant_id and room.appointment_id = appointment.id) as has_room
    from appointments as appointment
    join services as service on service.tenant_id = appointment.tenant_id and service.id = appointment.service_id
    join practitioners as practitioner on practitioner.tenant_id = appointment.tenant_id and practitioner.id = appointment.practitioner_id
    left join memberships as membership on membership.tenant_id = practitioner.tenant_id and membership.user_id = practitioner.auth_user_id and membership.is_active
    where appointment.tenant_id = ${tenantId} and appointment.id = ${appointmentId}`);
  if (!row) return null;
  const deliveryMode = asString(row.delivery_mode);
  const stored = appOf(row.meeting_provider);
  const url = typeof row.meeting_url === "string" && row.meeting_url ? row.meeting_url : null;
  if (deliveryMode !== "video" || url) return { deliveryMode, provider: stored, url };

  const calendar = (typeof row.write_calendar === "string" ? row.write_calendar : null) as WriteCalendar;
  let next: ConferencingApp;
  if (stored) {
    if (!isMeetingApp(stored) || canHost(stored, calendar)) return { deliveryMode, provider: stored, url };
    next = usableApp(stored, calendar, kalendrVideo);
  } else {
    // A booking that already has a Khanect Kalendr room (made before this choice existed) stays there.
    next = row.has_room === true ? "kalendr_video" : usableApp(appOf(row.service_app) ?? appOf(row.person_app) ?? SYSTEM_CONFERENCING, calendar, kalendrVideo);
  }
  await run(sql`update appointments set meeting_provider = ${next} where tenant_id = ${tenantId} and id = ${appointmentId} and meeting_url is null`);
  return { deliveryMode, provider: next, url };
}

/**
 * Services that can be offered as a video visit while Khanect Kalendr video is switched off: ones set to "no video link" (the
 * business sends its own), and ones where somebody who does them can host the chosen Meet or Teams meeting.
 */
export async function meetingServiceIds(run: Runner, tenantId: string): Promise<Set<string>> {
  const rows = await run(sql`
    select service.id from services as service
    where service.tenant_id = ${tenantId} and (service.conferencing = 'none' or exists (
      select 1 from practitioner_services as link
      join practitioners as practitioner on practitioner.tenant_id = link.tenant_id and practitioner.id = link.practitioner_id and practitioner.is_active
      join memberships as membership on membership.tenant_id = practitioner.tenant_id and membership.user_id = practitioner.auth_user_id and membership.is_active
      join calendar_selections as selection on selection.tenant_id = membership.tenant_id and selection.membership_id = membership.id and selection.writes_here and selection.can_write
      join calendar_connections as connection on connection.tenant_id = selection.tenant_id and connection.id = selection.connection_id and connection.status = 'active'
      where link.tenant_id = service.tenant_id and link.service_id = service.id
        and ((coalesce(service.conferencing, membership.default_conferencing) = 'google_meet' and connection.provider = 'google')
          or (coalesce(service.conferencing, membership.default_conferencing) = 'microsoft_teams' and connection.provider = 'microsoft'))))`);
  return new Set(rows.map((row) => asString(row.id)));
}
