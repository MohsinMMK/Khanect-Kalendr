/**
 * `meeting.link_ready`: the one follow-up that carries a new Meet or Teams link to the customer. The booking
 * confirmation usually goes out before the link exists (it points at the booking's join page), so this sends the direct
 * address once it does. A request still waiting for approval gets it with the approval message instead.
 */
import { z } from "zod";

import { MEETING_LINK_EVENT } from "./meeting";
import type { HandlerDependencies } from "../handlers/appointment-message";
import type { EventHandler } from "../handlers/types";

const payloadSchema = z.object({ appointmentId: z.string().min(1) });

interface Row {
  status: string;
  delivery_mode: string;
  meeting_url: string | null;
  ends_at: Date;
  patient_id: string;
  is_sample: boolean;
  later_in_series: boolean;
}

export function meetingLinkHandler({ sink, now }: HandlerDependencies): EventHandler {
  return async (tenantDb, event) => {
    const parsed = payloadSchema.safeParse(event.payload);
    if (!parsed.success) return { outcome: "dead", code: "invalid_payload" };
    const { appointmentId } = parsed.data;
    const [row] = await tenantDb<Row[]>`
      select appointment.status, appointment.delivery_mode, appointment.meeting_url, appointment.ends_at, appointment.patient_id, appointment.is_sample,
        exists (select 1 from appointments as earlier
          where earlier.tenant_id = appointment.tenant_id and earlier.series_id = appointment.series_id
            and earlier.series_index < appointment.series_index and earlier.status in ('booked', 'checked_in')) as later_in_series
      from appointments as appointment
      where appointment.tenant_id = ${event.tenantId} and appointment.id = ${appointmentId}
      for update of appointment`;
    const at = now();
    // A repeating series would otherwise send one message per visit: the later ones carry their link in their reminders.
    if (!row || row.is_sample || row.later_in_series || row.delivery_mode !== "video" || !row.meeting_url) return "delivered";
    if ((row.status !== "booked" && row.status !== "checked_in") || row.ends_at <= at) return "delivered";
    const outcome = await sink.deliver(tenantDb, {
      tenantId: event.tenantId,
      appointmentId,
      patientId: row.patient_id,
      channel: "email",
      // The email adapter reads the booking itself, so no link travels in the message.
      message: { semanticKey: `meeting-link:${appointmentId}`, templateKey: MEETING_LINK_EVENT, body: "", scheduledAt: at },
    }, at);
    return outcome === "duplicate" ? "delivered" : outcome;
  };
}
