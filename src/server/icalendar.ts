import type { AppointmentStatus } from "@/lib/domain";
import { escapeIcsText } from "@/lib/event-wording";
import type { TermWords } from "@/lib/terminology";

export interface CalendarAppointmentInput {
  appointmentId: string;
  version: number;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  clinicName: string;
  clinicPhone: string;
  serviceName: string;
  practitionerName: string;
  locationName: string;
  locationAddress: string;
  locationCity: string;
  /** The business's own words. Leaving it out keeps the healthcare wording. */
  words?: Pick<TermWords, "Appointment">;
  /** The business's own wording for this service (feature 50). Without it the usual title and description are written. */
  entry?: { title: string; description: string | null };
  /** The video call's address. It becomes the place, and is repeated in the description and as the event's URL. */
  joinUrl?: string | null;
  /**
   * Set for a file attached to an email: the mail app then updates the event it already has (REQUEST) or removes it
   * (CANCEL), matching on the UID and the rising SEQUENCE. Left out for a file someone downloads, which stays PUBLISH.
   */
  invite?: CalendarInvite;
}

export interface CalendarInvite {
  /** The business: RFC 5546 needs an organiser, or mail apps treat the file as a plain import. */
  organizer: { name: string; email: string };
  /** The one person this copy is addressed to. Nobody else's address is ever written. */
  attendee: { email: string };
}

export type CalendarMethod = "PUBLISH" | "REQUEST" | "CANCEL";

/** The METHOD a file carries; the email's attachment type must say the same. */
export function calendarMethod(input: Pick<CalendarAppointmentInput, "status" | "invite">): CalendarMethod {
  if (!input.invite || !mailbox(input.invite.organizer.email) || !mailbox(input.invite.attendee.email)) return "PUBLISH";
  return calendarStatus(input.status) === "CANCELLED" ? "CANCEL" : "REQUEST";
}

/** A plain address that is safe inside an iCalendar line: no spaces, control characters or separators. */
function mailbox(value: string): string | null {
  const trimmed = value.trim();
  return /^[^\s<>,;:"\\@]+@[^\s<>,;:"\\@]+$/.test(trimmed) ? trimmed : null;
}

/** A quoted parameter value cannot hold quotes or line breaks, and has no escape for them. */
const quotedParameter = (value: string): string => `"${value.replace(/[\u0000-\u001f\u007f"]/g, " ").trim()}"`;

/** Only an https address with nothing that could end the line is written as the event's URL. */
function safeUrl(value: string | null | undefined): string | null {
  return value && /^https?:\/\/[^\s\u0000-\u001f]+$/.test(value) ? value : null;
}

export function createAppointmentCalendar(
  input: CalendarAppointmentInput,
  generatedAt = new Date(),
): string {
  const method = calendarMethod(input);
  const joinUrl = safeUrl(input.joinUrl);
  const place = [input.locationName, input.locationAddress, input.locationCity].filter(Boolean).join(", ");
  const description = input.entry?.description ?? `${input.words?.Appointment ?? "Appointment"} with ${input.practitionerName}. For changes, contact ${input.clinicName} at ${input.clinicPhone}.`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kalendr//Clinic Appointments//EN",
    "CALSCALE:GREGORIAN",
    `METHOD:${method}`,
    "BEGIN:VEVENT",
    `UID:${escapeCalendarText(`${input.appointmentId}@kalendr.app`)}`,
    `DTSTAMP:${formatCalendarDate(generatedAt)}`,
    `DTSTART:${formatCalendarDate(new Date(input.startsAt))}`,
    `DTEND:${formatCalendarDate(new Date(input.endsAt))}`,
    `SEQUENCE:${Math.max(0, input.version)}`,
    `STATUS:${calendarStatus(input.status)}`,
    `SUMMARY:${escapeCalendarText(input.entry?.title ?? `${input.serviceName} · ${input.clinicName}`)}`,
    // A video call happens at its link. A place is left out while a request waits on a service that hides its address.
    ...(joinUrl || place ? [`LOCATION:${escapeCalendarText(joinUrl ?? place)}`] : []),
    `DESCRIPTION:${escapeCalendarText(joinUrl ? `${description}\nJoin the video call: ${joinUrl}` : description)}`,
    ...(joinUrl ? [`URL:${joinUrl}`] : []),
    ...(input.invite && method !== "PUBLISH" ? inviteLines(input.invite) : []),
    "END:VEVENT",
    "END:VCALENDAR",
  ];

  return `${lines.flatMap(foldCalendarLine).join("\r\n")}\r\n`;
}

function inviteLines(invite: CalendarInvite): string[] {
  return [
    `ORGANIZER;CN=${quotedParameter(invite.organizer.name)}:mailto:${mailbox(invite.organizer.email)}`,
    // Already booked, so the mail app is not asked to send an answer back.
    `ATTENDEE;CUTYPE=INDIVIDUAL;ROLE=REQ-PARTICIPANT;PARTSTAT=ACCEPTED;RSVP=FALSE:mailto:${mailbox(invite.attendee.email)}`,
  ];
}

export interface FeedEvent {
  appointmentId: string;
  version: number;
  status: AppointmentStatus;
  startsAt: string;
  endsAt: string;
  /** Already shaped by the business's privacy setting. */
  summary: string;
  description?: string;
  location?: string;
  url?: string | null;
}

/** How often a subscribed calendar is asked to read the feed again. Apple honours it; Google reads on its own clock. */
export const FEED_REFRESH_MINUTES = 15;

/** A subscribe-only calendar of one staff member's appointments (feature 16). Text is whatever the caller allows. */
export function createFeedCalendar(events: readonly FeedEvent[], generatedAt = new Date()): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Kalendr//Staff Feed//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Khanect Kalendr",
    `REFRESH-INTERVAL;VALUE=DURATION:PT${FEED_REFRESH_MINUTES}M`,
    `X-PUBLISHED-TTL:PT${FEED_REFRESH_MINUTES}M`,
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${escapeCalendarText(`${event.appointmentId}@kalendr.app`)}`,
      `DTSTAMP:${formatCalendarDate(generatedAt)}`,
      `DTSTART:${formatCalendarDate(new Date(event.startsAt))}`,
      `DTEND:${formatCalendarDate(new Date(event.endsAt))}`,
      `SEQUENCE:${Math.max(0, event.version)}`,
      `STATUS:${calendarStatus(event.status)}`,
      `SUMMARY:${escapeCalendarText(event.summary)}`,
      ...(event.location ? [`LOCATION:${escapeCalendarText(event.location)}`] : []),
      ...(event.description ? [`DESCRIPTION:${escapeCalendarText(event.description)}`] : []),
      ...(safeUrl(event.url) ? [`URL:${safeUrl(event.url)}`] : []),
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return `${lines.flatMap(foldCalendarLine).join("\r\n")}\r\n`;
}

function formatCalendarDate(date: Date): string {
  if (Number.isNaN(date.getTime())) {
    throw new Error("Cannot create a calendar event from an invalid date.");
  }

  return date
    .toISOString()
    .replaceAll("-", "")
    .replaceAll(":", "")
    .replace(/\.\d{3}Z$/, "Z");
}

const escapeCalendarText = escapeIcsText;

function calendarStatus(status: AppointmentStatus): "CONFIRMED" | "TENTATIVE" | "CANCELLED" {
  if (status === "cancelled" || status === "entered_in_error" || status === "declined" || status === "expired") {
    return "CANCELLED";
  }
  return status === "requested" ? "TENTATIVE" : "CONFIRMED";
}

function foldCalendarLine(line: string): string[] {
  const maximumOctets = 75;
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= maximumOctets) return [line];

  let prefix = "";
  let segment = "";
  const segments: string[] = [];
  for (const character of line) {
    if (
      segment &&
      encoder.encode(`${prefix}${segment}${character}`).length > maximumOctets
    ) {
      segments.push(`${prefix}${segment}`);
      prefix = " ";
      segment = character;
      continue;
    }
    segment += character;
  }
  segments.push(`${prefix}${segment}`);
  return segments;
}
