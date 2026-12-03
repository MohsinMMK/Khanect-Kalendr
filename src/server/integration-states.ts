import "server-only";

import { and, eq, ne } from "drizzle-orm";

import { withTenant } from "@/db/client";
import { calendarConnections } from "@/db/schema";
import { calendarProviderIds, type CalendarProviderName, type ConnectionStatus } from "@/lib/calendar-sync";
import type { PersonConferencing } from "@/lib/conferencing";

import { providerStates } from "./calendars/runtime";
import { can, type StaffContext } from "./staff-context";
import { myConferencingIn, optionsFor } from "./video/conferencing-settings";

export interface CalendarState {
  provider: CalendarProviderName;
  /** False when this site has no keys for it. */
  available: boolean;
  reason: string | null;
  /** The signed-in person's own: the worst of their accounts, so "needs reconnecting" is never hidden. */
  status: ConnectionStatus | "not_connected";
}

export interface IntegrationStates {
  calendars: CalendarState[];
  /** The person's default video app and which apps work for them now. */
  conferencing: PersonConferencing;
}

const worst: ConnectionStatus[] = ["needs_reconnect", "pending", "active"];

/**
 * The signed-in person's calendar and video connections, for a server-rendered list of apps. Never includes anyone
 * else's accounts, an address or a token. In the preview, or without permission, everything reads as not connected.
 */
export async function getIntegrationStates(context: StaffContext): Promise<IntegrationStates> {
  const nothing = (): IntegrationStates => ({
    calendars: calendarProviderIds.map((provider) => ({ provider, available: false, reason: "Not available in the preview.", status: "not_connected" })),
    conferencing: { app: null, options: optionsFor(new Set(), (calendar) => `Connect ${calendar} first.`) },
  });
  const membershipId = context.membershipId;
  if (context.preview || !membershipId || !can(context, "calendars.own")) return nothing();
  const states = providerStates();
  return withTenant(context.tenantId, async (transaction) => {
    const mine = await transaction.select({ provider: calendarConnections.provider, status: calendarConnections.status }).from(calendarConnections)
      .where(and(eq(calendarConnections.tenantId, context.tenantId), eq(calendarConnections.membershipId, membershipId), ne(calendarConnections.status, "disconnecting")));
    return {
      calendars: states.map((state) => ({
        ...state,
        status: worst.find((status) => mine.some((row) => row.provider === state.provider && row.status === status)) ?? "not_connected",
      })),
      conferencing: await myConferencingIn(transaction, context.tenantId, membershipId),
    };
  });
}
