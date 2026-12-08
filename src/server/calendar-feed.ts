import "server-only";

import { sql } from "drizzle-orm";

import { getDatabase, withTenant } from "@/db/client";
import type { AppointmentStatus } from "@/lib/domain";
import { eventContent } from "@/server/calendars/logic";
import { eventTextSchema, type EventTextSetting } from "@/lib/calendar-sync";
import { sampleValues, staffEntry } from "@/lib/event-wording";

import { feedTokenHash, isFeedToken } from "./calendar-feed-token";
import { appOrigin } from "./env";
import { createFeedCalendar, type FeedEvent } from "./icalendar";
import { staffJoinLink } from "./video/join-link";

interface FeedRow extends Record<string, unknown> {
  id: string;
  version: number;
  status: AppointmentStatus;
  starts_at: Date;
  ends_at: Date;
  first_name: string;
  last_name: string;
  service_name: string;
  location_name: string;
  location_address: string;
  location_city: string;
  business_name: string;
  person_name: string;
  customer_event_title: string | null;
  staff_event_title: string | null;
  event_description: string | null;
  hide_notes_in_calendar: boolean;
  hide_details_in_calendar: boolean;
  delivery_mode: string;
  meeting_provider: string | null;
  meeting_url: string | null;
}

/** Days of past and future appointments a feed carries. Enough for a phone calendar; small enough to stay quick. */
const FEED_PAST_DAYS = 14;
const FEED_FUTURE_DAYS = 180;
/** Ended bookings stay in the feed marked cancelled, so a subscribed calendar strikes them out instead of guessing. */
const CANCELLED_STATUSES: ReadonlySet<AppointmentStatus> = new Set(["cancelled", "declined", "expired", "entered_in_error"]);

/**
 * The entry when its owner keeps customer names out of their feed. Nothing the business wrote is used, because a title
 * or description of theirs may carry a name or an answer.
 */
function namelessEntry(eventText: EventTextSetting, row: FeedRow): { title: string; description: string | null; location?: string } {
  if (row.hide_details_in_calendar) return { title: `Busy: ${row.business_name}`, description: null };
  if (eventText === "busy_only") return { title: "Busy", description: null };
  if (eventText !== "full") return { title: row.service_name, description: null };
  return { title: row.service_name, description: `Open in Khanect Kalendr: ${appOrigin()}/schedule?open=${encodeURIComponent(row.id)}`, location: row.location_name };
}

/**
 * The .ics text for a feed token, or null when the token is not valid (never made, regenerated, revoked, or
 * its owner is deactivated). Titles follow the business's privacy setting and the owner's "hide customer names" choice;
 * no phone, email or notes are ever included.
 */
export async function renderFeed(rawToken: string): Promise<string | null> {
  const token = rawToken.replace(/\.ics$/i, "");
  if (!isFeedToken(token)) return null;
  const database = getDatabase();
  if (!database) return null;
  const owner = (await database.execute<{ tenant_id: string; membership_id: string }>(sql`select tenant_id, membership_id from kalendr_resolve_calendar_feed(${feedTokenHash(token)})`))[0];
  if (!owner) return null;
  return withTenant(owner.tenant_id, async (transaction) => {
    const [setting] = await transaction.execute<{ event_text: string }>(sql`select event_text from calendar_business_settings where tenant_id = ${owner.tenant_id}`);
    const eventText = eventTextSchema.catch("busy_only").parse(setting?.event_text);
    const [feed] = await transaction.execute<{ hide_names: boolean }>(sql`select hide_names from calendar_feed_tokens where tenant_id = ${owner.tenant_id} and membership_id = ${owner.membership_id}`);
    const hideNames = feed?.hide_names === true;
    const rows = await transaction.execute<FeedRow>(sql`
      select appointment.id, appointment.version, appointment.status, appointment.starts_at, appointment.ends_at,
        patient.first_name, patient.last_name, service.name as service_name, location.name as location_name,
        location.address as location_address, location.city as location_city, tenant.name as business_name, practitioner.name as person_name,
        service.customer_event_title, service.staff_event_title, service.event_description, service.hide_notes_in_calendar, service.hide_details_in_calendar,
        appointment.delivery_mode, appointment.meeting_provider, appointment.meeting_url
      from memberships as membership
      join practitioners as practitioner on practitioner.tenant_id = membership.tenant_id and practitioner.auth_user_id = membership.user_id
      join appointments as appointment on appointment.tenant_id = practitioner.tenant_id and appointment.practitioner_id = practitioner.id
      join patients as patient on patient.tenant_id = appointment.tenant_id and patient.id = appointment.patient_id
      join services as service on service.tenant_id = appointment.tenant_id and service.id = appointment.service_id
      join locations as location on location.tenant_id = appointment.tenant_id and location.id = appointment.location_id
      join tenants as tenant on tenant.id = appointment.tenant_id
      where membership.tenant_id = ${owner.tenant_id} and membership.id = ${owner.membership_id}
        and appointment.status in ('requested', 'booked', 'checked_in', 'completed', 'cancelled', 'declined', 'expired', 'entered_in_error')
        and appointment.starts_at >= now() - ${FEED_PAST_DAYS} * interval '1 day'
        and appointment.starts_at <= now() + ${FEED_FUTURE_DAYS} * interval '1 day'
      order by appointment.starts_at
      limit 2000`);
    const events: FeedEvent[] = rows.map((row) => {
      const content = eventContent(eventText, {
        firstName: row.first_name,
        lastName: row.last_name,
        serviceName: row.service_name,
        locationName: row.location_name,
        appointmentUrl: `${appOrigin()}/schedule?open=${encodeURIComponent(row.id)}`,
      });
      // The service's own wording (feature 50); the owner's per-service choice wins over the business-wide setting. Answers to
      // booking questions are not read here, so a feed shows a question placeholder as typed.
      const usesWording = eventText !== "busy_only" || row.hide_details_in_calendar || Boolean(row.staff_event_title?.trim());
      const entry = !usesWording ? null : staffEntry(
        { customerTitle: row.customer_event_title, staffTitle: row.staff_event_title, description: row.event_description, hideNotes: row.hide_notes_in_calendar, hideDetails: row.hide_details_in_calendar },
        {
          ...sampleValues(row.business_name, row.location_name, [row.location_address, row.location_city].filter(Boolean).join(", "), row.service_name, row.person_name, Math.round((new Date(row.ends_at).getTime() - new Date(row.starts_at).getTime()) / 60_000)),
          customer: `${row.first_name} ${row.last_name}`.trim(), customerFirstName: row.first_name,
        },
        { title: content.title, description: content.description ?? null, ...(content.location ? { location: content.location } : {}) },
      );
      const shown = hideNames
        ? namelessEntry(eventText, row)
        : entry ?? { title: content.title, description: content.description ?? null, ...(content.location ? { location: content.location } : {}) };
      // A "Busy" entry says nothing about the visit, so it carries no way into the call either.
      const join = eventText === "busy_only" || row.hide_details_in_calendar || CANCELLED_STATUSES.has(row.status)
        ? null
        : staffJoinLink(appOrigin(), row.id, { deliveryMode: row.delivery_mode, meetingProvider: row.meeting_provider, meetingUrl: row.meeting_url });
      const description = [shown.description, join ? `Join the video call: ${join}` : null].filter(Boolean).join("\n");
      const location = join ?? ("location" in shown ? shown.location : undefined);
      return {
        appointmentId: row.id,
        version: row.version,
        status: row.status,
        startsAt: new Date(row.starts_at).toISOString(),
        endsAt: new Date(row.ends_at).toISOString(),
        summary: shown.title,
        ...(description ? { description } : {}),
        ...(location ? { location } : {}),
        ...(join ? { url: join } : {}),
      };
    });
    return createFeedCalendar(events);
  });
}
