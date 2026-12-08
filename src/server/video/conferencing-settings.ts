import "server-only";

import { sql } from "drizzle-orm";

import { withTenant, type KalendrTransaction } from "@/db/client";
import { auditEvents } from "@/db/schema";
import {
  conferencingApps,
  conferencingAppSchema,
  conferencingLabels,
  isMeetingApp,
  meetingAppCalendar,
  type ConferencingApp,
  type ConferencingChange,
  type ConferencingOption,
  type PersonConferencing,
  type ServiceConferencing,
} from "@/lib/conferencing";
import { calendarProviderLabels } from "@/lib/calendar-sync";

import { ApiError } from "../api-error";
import { isPreviewMode } from "../preview-repository";
import { requirePermission, type StaffContext } from "../staff-context";
import { requireOwnCalendars } from "../calendar-sync";
import { videoMode } from "./index";

/** The "default video app" of a person and of a service: reading, choosing, and saying which apps will actually work. */

const parseApp = (value: unknown): ConferencingApp | null => {
  const parsed = conferencingAppSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

const kalendrOption = (): ConferencingOption => videoMode() === "off"
  ? { app: "kalendr_video", available: false, reason: "Khanect Kalendr video is not set up for this site." }
  : { app: "kalendr_video", available: true, reason: null };

/** Which apps work for somebody whose bookings are written to these kinds of calendar. */
export function optionsFor(writeCalendars: ReadonlySet<string>, reason: (calendar: string) => string): ConferencingOption[] {
  return conferencingApps.map((app) => {
    if (app === "kalendr_video") return kalendrOption();
    if (!isMeetingApp(app)) return { app, available: true, reason: null };
    const calendar = meetingAppCalendar[app];
    return writeCalendars.has(calendar) ? { app, available: true, reason: null } : { app, available: false, reason: reason(calendarProviderLabels[calendar]) };
  });
}

async function writeCalendarsOf(transaction: KalendrTransaction, tenantId: string, where: ReturnType<typeof sql>): Promise<Set<string>> {
  const rows = await transaction.execute<{ provider: string }>(sql`
    select distinct connection.provider from calendar_selections as selection
    join calendar_connections as connection on connection.tenant_id = selection.tenant_id and connection.id = selection.connection_id
    where selection.tenant_id = ${tenantId} and selection.writes_here and selection.can_write and connection.status = 'active' and ${where}`);
  return new Set(Array.from(rows, (row) => row.provider));
}

export async function myConferencingIn(transaction: KalendrTransaction, tenantId: string, membershipId: string): Promise<PersonConferencing> {
  const [row] = await transaction.execute<{ default_conferencing: string | null }>(sql`
    select default_conferencing from memberships where tenant_id = ${tenantId} and id = ${membershipId}`);
  const calendars = await writeCalendarsOf(transaction, tenantId, sql`selection.membership_id = ${membershipId}`);
  return {
    app: parseApp(row?.default_conferencing),
    options: optionsFor(calendars, (calendar) => `Connect ${calendar} and choose it under "Write new bookings to".`),
  };
}

export async function getMyConferencing(context: StaffContext): Promise<PersonConferencing> {
  const membershipId = requireOwnCalendars(context);
  return withTenant(context.tenantId, (transaction) => myConferencingIn(transaction, context.tenantId, membershipId));
}

const staleChange = () => new ApiError(409, "version_conflict", "This changed on another screen. Reloaded.");

export async function setMyConferencing(context: StaffContext, change: ConferencingChange): Promise<PersonConferencing> {
  const membershipId = requireOwnCalendars(context);
  return withTenant(context.tenantId, async (transaction) => {
    const view = await myConferencingIn(transaction, context.tenantId, membershipId);
    const option = view.options.find((item) => item.app === change.app);
    if (option && !option.available && change.app !== view.app) throw new ApiError(409, "conferencing_unavailable", option.reason ?? `${conferencingLabels[option.app]} is not available.`);
    const changed = await transaction.execute<{ id: string }>(sql`
      update memberships set default_conferencing = ${change.app}, updated_at = now()
      where tenant_id = ${context.tenantId} and id = ${membershipId} and default_conferencing is not distinct from ${change.previous}
      returning id`);
    if (changed.length === 0) throw staleChange();
    await transaction.insert(auditEvents).values({
      tenantId: context.tenantId, actorUserId: context.userId, actorType: "staff", action: "conferencing.default_changed", outcome: "success",
      metadata: { app: change.app },
    });
    return { ...view, app: change.app };
  });
}

function refusePreview(context: StaffContext): void {
  if (context.preview || isPreviewMode()) throw new ApiError(409, "preview_only", "This setting can't be saved in the preview.");
}

async function serviceConferencingIn(transaction: KalendrTransaction, tenantId: string, serviceId: string): Promise<ServiceConferencing> {
  const [row] = await transaction.execute<{ conferencing: string | null }>(sql`select conferencing from services where tenant_id = ${tenantId} and id = ${serviceId}`);
  if (!row) throw new ApiError(404, "service_not_found", "Service not found.");
  const calendars = await writeCalendarsOf(transaction, tenantId, sql`selection.membership_id in (
    select membership.id from practitioner_services as link
    join practitioners as practitioner on practitioner.tenant_id = link.tenant_id and practitioner.id = link.practitioner_id
    join memberships as membership on membership.tenant_id = practitioner.tenant_id and membership.user_id = practitioner.auth_user_id and membership.is_active
    where link.tenant_id = ${tenantId} and link.service_id = ${serviceId})`);
  return {
    app: parseApp(row.conferencing),
    options: optionsFor(calendars, (calendar) => `Nobody who does this has ${calendar} receiving their bookings yet.`),
  };
}

export async function getServiceConferencing(context: StaffContext, serviceId: string): Promise<ServiceConferencing> {
  requirePermission(context, "settings.manage");
  refusePreview(context);
  return withTenant(context.tenantId, (transaction) => serviceConferencingIn(transaction, context.tenantId, serviceId));
}

/** A service may be set before anyone has connected the calendar it needs: until then its bookings use another link. */
export async function setServiceConferencing(context: StaffContext, serviceId: string, change: ConferencingChange): Promise<ServiceConferencing> {
  requirePermission(context, "settings.manage");
  refusePreview(context);
  return withTenant(context.tenantId, async (transaction) => {
    const view = await serviceConferencingIn(transaction, context.tenantId, serviceId);
    const changed = await transaction.execute<{ id: string }>(sql`
      update services set conferencing = ${change.app}, updated_at = now()
      where tenant_id = ${context.tenantId} and id = ${serviceId} and conferencing is not distinct from ${change.previous}
      returning id`);
    if (changed.length === 0) throw staleChange();
    await transaction.insert(auditEvents).values({
      tenantId: context.tenantId, actorUserId: context.userId, actorType: "staff", action: "service.conferencing_changed", outcome: "success",
      metadata: { serviceId, app: change.app },
    });
    return { ...view, app: change.app };
  });
}
