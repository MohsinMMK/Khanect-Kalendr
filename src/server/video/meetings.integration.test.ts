/** @vitest-environment node */

import { randomUUID } from "node:crypto";

import postgres from "postgres";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { PublicBookingInput } from "@/lib/contracts";
import { resolvePermissions } from "@/lib/permissions";
import type { StaffContext } from "@/server/staff-context";

vi.mock("server-only", () => ({}));

import { createAppointment, mutateStaffAppointment, updateAppointmentStatus } from "@/server/appointment-repository";
import { createFeed, saveConnection, setEventText, setFeedHideNames, suggestChoices, updateSelection } from "@/server/calendar-sync";
import { getIntegrationStates } from "@/server/integration-states";
import { renderFeed } from "@/server/calendar-feed";
import { CalendarProviderError, FakeCalendarProvider } from "@/server/calendars";
import { withTenant } from "@/db/client";
import { meetingServiceIds } from "@/server/video/conferencing";
import { getMyConferencing, setMyConferencing, setServiceConferencing } from "@/server/video/conferencing-settings";
import { getPortalMeeting } from "@/server/video/portal-meeting";
import { getStaffVideo } from "@/server/video/visit-service";
import { drizzleRunner } from "@/server/workflows/runner";
import type { CalendarDeps } from "@/worker/calendar/common";
import { localCaptureSink } from "@/worker/delivery";
import { createHandlers } from "@/worker/handlers";
import { runOutboxBatch } from "@/worker/outbox-worker";

const runtimeUrl = process.env.DATABASE_URL;
const ownerUrl = process.env.KALENDR_TEST_OWNER_URL;
const workerUrl = process.env.WORKER_DATABASE_URL;
const isLocal = (url: string | undefined) => {
  if (!url) return false;
  const parsed = new URL(url);
  return parsed.hostname === "127.0.0.1" && ["5544", "5545"].includes(parsed.port) && ["/kalendr_local", "/nira_local"].includes(parsed.pathname);
};
const describeLocal = isLocal(runtimeUrl) && isLocal(ownerUrl) && isLocal(workerUrl) && process.env.KALENDR_PREVIEW_MODE === "false" ? describe : describe.skip;

describeLocal("Google Meet and Teams links", () => {
  let owner: postgres.Sql;
  let worker: postgres.Sql;
  let tenantA = "";
  let tenantB = "";
  let locationId = "";
  let ownerUserId = "";
  let ownerMembership = "";
  let staffMembership = "";
  let staffUserId = "";
  let asStaff: StaffContext;
  let asOwner: StaffContext;
  const practitionerId = randomUUID();
  const serviceId = randomUUID();
  const idempotencyKeys: string[] = [];
  const google = new FakeCalendarProvider({ id: "google", accountEmail: "meet@example.test" });
  const outlook = new FakeCalendarProvider({ id: "microsoft", accountEmail: "teams@outlook.test" });
  const deps: CalendarDeps = { now: () => new Date(), adapter: (id) => (id === "microsoft" ? outlook : google) };

  const staff = (tenantId: string, membershipId: string, role: "owner" | "practitioner", userId: string): StaffContext => ({
    tenantId, clinicSlug: "x", clinicName: "X", role, permissions: resolvePermissions(role, {}),
    membershipId, userId, userName: "Staff", userEmail: "test@example.com", preview: false,
  });

  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" })
    .format(new Date(Date.now() + 19 * 86_400_000));
  const at = (hour: number) => new Date(`${dayKey}T${String(hour).padStart(2, "0")}:00:00.000+05:30`).toISOString();

  async function drain(): Promise<void> {
    const handlers = createHandlers({ sink: localCaptureSink, now: () => new Date(), calendar: deps });
    for (let round = 0; round < 25; round += 1) {
      const claimed = await runOutboxBatch(worker, { workerId: "meeting-test", batchSize: 50, concurrency: 2, handlers });
      if (claimed === 0) return;
    }
  }
  /** Brings jobs that are waiting to retry up to now, as time passing would. */
  const retryNow = () => owner`update outbox_events set available_at = now() where tenant_id = ${tenantA} and status = 'failed' and event_type = 'calendar.write'`;

  async function book(hour: number): Promise<string> {
    const input: PublicBookingInput = {
      clinicSlug: "lotus-dental", patientType: "new", bookingFor: "self", locationId, serviceId, practitionerId, slotId: randomUUID(),
      startsAt: at(hour), endsAt: new Date(new Date(at(hour)).getTime() + 15 * 60_000).toISOString(),
      firstName: "Vexford", lastName: "Marrowby", phone: "+91 90000 00789", email: "vexford@example.com", preferredChannel: "email",
      accessibilityNeed: "None", acceptedPrivacyNotice: true, messagingConsent: false, locationChoice: { kind: "video" },
    };
    const key = randomUUID();
    idempotencyKeys.push(key);
    return (await createAppointment(input, key, randomUUID().replaceAll("-", ""))).appointmentId;
  }

  const meetingOf = async (appointmentId: string) => (await owner<{ meeting_provider: string | null; meeting_url: string | null; version: number }[]>`
    select meeting_provider, meeting_url, version from appointments where id = ${appointmentId}`)[0]!;
  const eventsFor = async (appointmentId: string, type: string) => (await owner<{ count: number }[]>`
    select count(*)::int as count from outbox_events where tenant_id = ${tenantA} and aggregate_id = ${appointmentId} and event_type = ${type}`)[0]!.count;
  const linkMessages = async (appointmentId: string) => (await owner<{ count: number }[]>`
    select count(*)::int as count from notifications where tenant_id = ${tenantA} and appointment_id = ${appointmentId} and template_key = 'meeting.link_ready'`)[0]!.count;
  const eventIdFor = async (appointmentId: string) => (await owner<{ event_id: string }[]>`
    select event_id from appointment_event_links where tenant_id = ${tenantA} and appointment_id = ${appointmentId} and status = 'active'`)[0]!.event_id;

  async function writeTo(provider: "google" | "microsoft", calendar: string): Promise<void> {
    const [row] = await owner<{ id: string; version: number }[]>`
      select selection.id, selection.version from calendar_selections as selection
      join calendar_connections as connection on connection.id = selection.connection_id
      where selection.tenant_id = ${tenantA} and selection.membership_id = ${staffMembership} and connection.provider = ${provider} and selection.calendar_id = ${calendar}`;
    await updateSelection(asStaff, row!.id, { writesHere: true, version: row!.version });
  }

  const serviceApp = async (app: "google_meet" | "microsoft_teams" | "kalendr_video" | "none" | null) => {
    const [row] = await owner<{ conferencing: "google_meet" | "microsoft_teams" | "kalendr_video" | "none" | null }[]>`select conferencing from services where id = ${serviceId}`;
    await setServiceConferencing(asOwner, serviceId, { app, previous: row!.conferencing });
  };

  beforeAll(async () => {
    process.env.CALENDAR_PROVIDER_MODE = "live";
    owner = postgres(ownerUrl!, { max: 2, prepare: false });
    worker = postgres(workerUrl!, { max: 4, prepare: false });
    tenantA = (await owner<{ id: string }[]>`select id from tenants where slug = 'lotus-dental'`)[0]!.id;
    tenantB = (await owner<{ id: string }[]>`select id from tenants where slug = 'riverbend-care'`)[0]!.id;
    locationId = (await owner<{ id: string }[]>`select id from locations where tenant_id = ${tenantA} limit 1`)[0]!.id;
    const people = await owner<{ id: string; role: string; user_id: string }[]>`select id, role, user_id from memberships where tenant_id = ${tenantA} and is_active order by role`;
    const ownerRow = people.find((row) => row.role === "owner")!;
    const staffRow = people.find((row) => row.role === "practitioner")!;
    ownerMembership = ownerRow.id;
    ownerUserId = ownerRow.user_id;
    staffMembership = staffRow.id;
    staffUserId = staffRow.user_id;
    asStaff = staff(tenantA, staffMembership, "practitioner", staffUserId);
    asOwner = staff(tenantA, ownerMembership, "owner", ownerUserId);
    google.addCalendar("personal", "Personal", { primary: true });
    outlook.addCalendar("main", "Calendar", { primary: true });
    await owner.begin(async (transaction) => {
      await transaction`insert into practitioners (id, tenant_id, auth_user_id, name, title, initials, specialty) values (${practitionerId}, ${tenantA}, ${staffUserId}, 'Meeting Test', 'Doctor', 'MT', 'Testing')`;
      await transaction`
        insert into services (id, tenant_id, name, description, duration_minutes, buffer_before_minutes, buffer_after_minutes,
          slot_interval_minutes, minimum_lead_minutes, maximum_advance_days, booking_mode, patient_types)
        values (${serviceId}, ${tenantA}, 'Meeting Test Service', 'Local integration test', 15, 0, 0, 15, 120, 90, 'instant', ${["new", "returning"]})`;
      await transaction`insert into service_locations (tenant_id, service_id, location_id) values (${tenantA}, ${serviceId}, ${locationId})`;
      await transaction`insert into service_location_options (tenant_id, service_id, kind) values (${tenantA}, ${serviceId}, 'video')`;
      await transaction`insert into practitioner_services (tenant_id, practitioner_id, service_id) values (${tenantA}, ${practitionerId}, ${serviceId})`;
      await transaction`insert into practitioner_locations (tenant_id, practitioner_id, location_id) values (${tenantA}, ${practitionerId}, ${locationId})`;
      for (let day = 1; day <= 7; day += 1) {
        await transaction`
          insert into availability_rules (id, tenant_id, location_id, practitioner_id, day_of_week, starts_at_local, ends_at_local, timezone, valid_from, slot_interval_minutes)
          values (${randomUUID()}, ${tenantA}, ${locationId}, ${practitionerId}, ${day}, '00:00', '23:45', 'Asia/Kolkata', '2025-01-01', 15)`;
      }
    });
    for (const [provider, email] of [["google", "meet@example.test"], ["microsoft", "teams@outlook.test"]] as const) {
      await saveConnection(asStaff, staffMembership, provider, email, {
        kind: "oauth", provider, refreshToken: "refresh", accessToken: "access", expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      });
    }
    await drain();
    await writeTo("google", "personal");
    await drain();
  });

  beforeEach(() => {
    google.meetingOutcome = "ready";
    outlook.meetingOutcome = "ready";
  });

  afterAll(async () => {
    await owner.begin(async (transaction) => {
      const patientIds = await transaction<{ patient_id: string }[]>`select distinct patient_id from appointments where service_id = ${serviceId}`;
      await transaction`delete from calendar_connections where tenant_id = ${tenantA}`;
      await transaction`delete from calendar_feed_tokens where tenant_id = ${tenantA}`;
      await transaction`delete from calendar_business_settings where tenant_id = ${tenantA}`;
      await transaction`delete from staff_notifications where tenant_id = ${tenantA}`;
      await transaction`delete from audit_events where appointment_id in (select id from appointments where service_id = ${serviceId})`;
      await transaction`delete from outbox_events where tenant_id = ${tenantA}`;
      await transaction`delete from notifications where tenant_id = ${tenantA} and appointment_id in (select id from appointments where service_id = ${serviceId})`;
      await transaction`delete from resource_reservations where appointment_id in (select id from appointments where service_id = ${serviceId})`;
      await transaction`delete from appointments where service_id = ${serviceId}`;
      if (idempotencyKeys.length) await transaction`delete from idempotency_keys where tenant_id = ${tenantA} and key in ${transaction(idempotencyKeys)}`;
      if (patientIds.length) await transaction`delete from consent_records where (select set_config('kalendr.consent_erase', 'on', true)) = 'on' and (tenant_id, patient_id) in (select tenant_id, id from patients where id in ${transaction(patientIds.map((row) => row.patient_id))})`;
      if (patientIds.length) await transaction`delete from patients where id in ${transaction(patientIds.map((row) => row.patient_id))}`;
      await transaction`delete from availability_rules where practitioner_id = ${practitionerId}`;
      await transaction`delete from practitioner_services where practitioner_id = ${practitionerId}`;
      await transaction`delete from practitioner_locations where practitioner_id = ${practitionerId}`;
      await transaction`delete from service_locations where service_id = ${serviceId}`;
      await transaction`delete from service_location_options where service_id = ${serviceId}`;
      await transaction`delete from services where id = ${serviceId}`;
      await transaction`delete from practitioners where id = ${practitionerId}`;
      await transaction`update memberships set default_conferencing = null where tenant_id = ${tenantA}`;
    });
    await owner.end();
    await worker.end();
  });

  it("waits for Google to make the room, stores the link once, sends it once and never asks for a second meeting", async () => {
    await serviceApp("google_meet");
    google.meetingOutcome = "pending";
    const appointmentId = await book(9);
    await drain();
    expect(await meetingOf(appointmentId)).toMatchObject({ meeting_provider: "google_meet", meeting_url: null });
    expect(await eventsFor(appointmentId, "video.room")).toBe(0);
    expect(await linkMessages(appointmentId)).toBe(0);
    const [waiting] = await owner<{ status: string; last_error_code: string }[]>`select status, last_error_code from outbox_events where tenant_id = ${tenantA} and aggregate_id = ${appointmentId} and event_type = 'calendar.write'`;
    expect(waiting).toEqual({ status: "failed", last_error_code: "meeting_pending" });

    google.finishMeetings("personal");
    await retryNow();
    await drain();
    const stored = await meetingOf(appointmentId);
    expect(stored.meeting_url).toMatch(/^https:\/\/meet\.google\.com\//);
    expect(await linkMessages(appointmentId)).toBe(1);
    expect(google.meetings.size).toBe(1);
    await expect(getStaffVideo(asStaff, appointmentId)).resolves.toMatchObject({ state: "open", meeting: { app: "google_meet", joinUrl: stored.meeting_url } });
    await expect(getPortalMeeting(tenantA, appointmentId)).resolves.toEqual({ app: "google_meet", joinUrl: stored.meeting_url });
    await expect(getPortalMeeting(tenantB, appointmentId)).resolves.toBeNull();

    // Moving the booking keeps the link: the event moves, no meeting is asked for and nothing is sent again.
    const asked = google.conferenceRequests.length;
    await mutateStaffAppointment(asOwner, appointmentId, { action: "reschedule", startsAt: at(10), practitionerId, expectedVersion: stored.version, notifyCustomer: true });
    await drain();
    expect((await meetingOf(appointmentId)).meeting_url).toBe(stored.meeting_url);
    expect(google.event("personal", await eventIdFor(appointmentId))!.startsAt).toBe(at(10));
    expect(google.conferenceRequests.length).toBe(asked);
    expect(await linkMessages(appointmentId)).toBe(1);
  });

  it("a retry after a lost save finds the same event and the same meeting", async () => {
    const appointmentId = await book(11);
    await drain();
    const first = (await meetingOf(appointmentId)).meeting_url;
    const eventId = await eventIdFor(appointmentId);
    // As if the worker died after Google answered and before anything was saved.
    await owner`delete from appointment_event_links where appointment_id = ${appointmentId}`;
    await owner`update appointments set meeting_url = null where id = ${appointmentId}`;
    await owner`update outbox_events set status = 'pending', available_at = now(), attempt_count = 0 where tenant_id = ${tenantA} and aggregate_id = ${appointmentId} and event_type = 'calendar.write'`;
    const before = google.conferenceRequests.length;
    await drain();
    expect(await eventIdFor(appointmentId)).toBe(eventId);
    expect((await meetingOf(appointmentId)).meeting_url).toBe(first);
    const requests = google.conferenceRequests.slice(before - 1);
    expect(new Set(requests.map((entry) => entry.requestId)).size).toBe(1);
    expect(await linkMessages(appointmentId)).toBe(1);
  });

  it("moves to Khanect Kalendr video and tells the staff member when the account cannot make Teams meetings", async () => {
    await writeTo("microsoft", "main");
    await serviceApp("microsoft_teams");
    outlook.meetingOutcome = "failed";
    const appointmentId = await book(12);
    await drain();
    expect(await meetingOf(appointmentId)).toMatchObject({ meeting_provider: "kalendr_video", meeting_url: null });
    expect(await eventsFor(appointmentId, "video.room")).toBe(1);
    expect(await linkMessages(appointmentId)).toBe(0);
    expect(await eventIdFor(appointmentId)).toBeTruthy();
    const alerts = await owner<{ title: string }[]>`select title from staff_notifications where tenant_id = ${tenantA} and membership_id = ${staffMembership} and title like '%Teams link could not be made%'`;
    expect(alerts).toHaveLength(1);
  });

  it("stops waiting for a link when the calendar keeps failing, and still writes the event later", async () => {
    await serviceApp("google_meet");
    await writeTo("google", "personal");
    google.failNext("createEvent", new CalendarProviderError("transient", "outage"), 6);
    const appointmentId = await book(16);
    for (let attempt = 0; attempt < 7; attempt += 1) {
      await drain();
      await retryNow();
    }
    expect(await meetingOf(appointmentId)).toMatchObject({ meeting_provider: "kalendr_video", meeting_url: null });
    expect(await eventsFor(appointmentId, "video.room")).toBe(1);
    expect(await eventIdFor(appointmentId)).toBeTruthy();
    expect(await linkMessages(appointmentId)).toBe(0);
  });

  it("uses the person's default, and Khanect Kalendr video when their calendar cannot host it", async () => {
    await serviceApp(null);
    await writeTo("google", "personal");
    await expect(setMyConferencing(asStaff, { app: "microsoft_teams", previous: null })).rejects.toMatchObject({ code: "conferencing_unavailable" });
    await setMyConferencing(asStaff, { app: "google_meet", previous: null });
    await expect(setMyConferencing(asStaff, { app: null, previous: null })).rejects.toMatchObject({ code: "version_conflict" });
    const meet = await book(13);
    await drain();
    expect(await meetingOf(meet)).toMatchObject({ meeting_provider: "google_meet" });
    // The calendar changes to one that cannot host Meet: new bookings use Khanect Kalendr video, the old one keeps its link.
    await writeTo("microsoft", "main");
    const daily = await book(14);
    await drain();
    expect(await meetingOf(daily)).toMatchObject({ meeting_provider: "kalendr_video" });
    expect((await meetingOf(meet)).meeting_url).toMatch(/meet\.google\.com/);
    await expect(getMyConferencing(asStaff)).resolves.toMatchObject({ app: "google_meet" });
  });

  it("offers video without Khanect Kalendr video only where somebody can host the meeting", async () => {
    const offered = () => withTenant(tenantA, async (transaction) => (await meetingServiceIds(drizzleRunner(transaction), tenantA)).has(serviceId));
    await writeTo("microsoft", "main");
    await serviceApp("google_meet");
    expect(await offered()).toBe(false);
    await writeTo("google", "personal");
    expect(await offered()).toBe(true);
    await serviceApp("kalendr_video");
    expect(await offered()).toBe(false);
  });

  it("keeps another business out of a service's video setting", async () => {
    const stranger = staff(tenantB, ownerMembership, "owner", ownerUserId);
    await expect(setServiceConferencing(stranger, serviceId, { app: "none", previous: null })).rejects.toMatchObject({ status: 404 });
  });

  it("marks cancelled bookings in the feed and leaves customer names out when asked", async () => {
    await setEventText(asOwner, "full");
    await serviceApp("google_meet");
    await writeTo("google", "personal");
    const appointmentId = await book(15);
    await drain();
    const token = (await createFeed(asStaff)).url.split("/").pop()!.replace(/\.ics$/, "");
    const unfold = async () => (await renderFeed(token))!.replace(/\r\n /g, "");
    expect(await unfold()).toContain("Vexford Marrowby");
    expect(await unfold()).toContain("URL:https://meet.google.com/");
    await setFeedHideNames(asStaff, true);
    const hidden = await unfold();
    expect(hidden).not.toMatch(/Vexford|Marrowby/);
    expect(hidden).toContain("SUMMARY:Meeting Test Service");

    const { version } = await meetingOf(appointmentId);
    await updateAppointmentStatus(ownerUserId, appointmentId, { status: "cancelled", reason: "Feed test", expectedVersion: version });
    const after = await unfold();
    const entry = after.split("BEGIN:VEVENT").find((part) => part.includes(`UID:${appointmentId}@kalendr.app`))!;
    expect(entry).toContain("STATUS:CANCELLED");
    expect(entry).not.toContain("meet.google.com");
    // A new address keeps the choice.
    const renewed = (await createFeed(asStaff)).url.split("/").pop()!.replace(/\.ics$/, "");
    expect(await renderFeed(renewed)).not.toMatch(/Vexford|Marrowby/);
  });

  it("tells the Apps page what the signed-in person has connected and which video apps work", async () => {
    await writeTo("google", "personal");
    const states = await getIntegrationStates(asStaff);
    expect(states.calendars.map((calendar) => [calendar.provider, calendar.status])).toEqual([["google", "active"], ["microsoft", "active"], ["apple", "not_connected"]]);
    expect(states.conferencing.options.filter((option) => option.available).map((option) => option.app)).toEqual(["google_meet", "kalendr_video", "none"]);
    // Another person's accounts never show.
    expect((await getIntegrationStates(asOwner)).calendars.every((calendar) => calendar.status === "not_connected")).toBe(true);
  });

  it("never suggests taking bookings away from another calendar when Apple is connected", async () => {
    await writeTo("google", "personal");
    const listed = [{ id: "personal", name: "Personal", primary: true, canWrite: true, timezone: null }];
    await expect(suggestChoices(asStaff, staffMembership, "new@icloud.test", listed)).resolves.toEqual({ writeTo: null, checkFor: ["personal"], writesElsewhere: true });
    await expect(suggestChoices(asOwner, ownerMembership, "new@icloud.test", listed)).resolves.toEqual({ writeTo: "personal", checkFor: ["personal"], writesElsewhere: false });
  });

  it("saves the Apple calendar choices at once and the worker's check keeps them", async () => {
    const calendars = [{ id: "personal", name: "Personal", primary: true, canWrite: true, timezone: null }, { id: "second", name: "Second", primary: false, canWrite: true, timezone: null }];
    google.addCalendar("second", "Second");
    await owner`delete from calendar_connections where tenant_id = ${tenantA} and provider = 'microsoft'`;
    const { connectionId } = await saveConnection(asStaff, staffMembership, "apple", "apple@icloud.test",
      { kind: "caldav", provider: "apple", serverUrl: "https://caldav.icloud.com", username: "apple@icloud.test", appPassword: "abcd-efgh-ijkl-mnop" },
      { calendars, writeTo: "second", checkFor: ["second"] });
    const choices = () => owner<{ calendar_id: string; writes_here: boolean; blocks_availability: boolean }[]>`
      select calendar_id, writes_here, blocks_availability from calendar_selections where connection_id = ${connectionId} order by calendar_id`;
    const expected = [
      { calendar_id: "personal", writes_here: false, blocks_availability: false },
      { calendar_id: "second", writes_here: true, blocks_availability: true },
    ];
    expect(await choices()).toEqual(expected);
    // A reconnect starts from what was saved. (Asked before the check below, whose fake reports its own address.)
    await expect(suggestChoices(asStaff, staffMembership, "Apple@iCloud.test", calendars)).resolves.toEqual({ writeTo: "second", checkFor: ["second"], writesElsewhere: false });
    await drain();
    expect(await choices()).toEqual(expected);
    const writers = await owner<{ count: number }[]>`select count(*)::int as count from calendar_selections where tenant_id = ${tenantA} and membership_id = ${staffMembership} and writes_here`;
    expect(writers[0]!.count).toBe(1);
  });
});
