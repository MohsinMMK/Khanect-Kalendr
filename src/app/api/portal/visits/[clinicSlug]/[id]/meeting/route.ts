import { dataResponse, routeErrorResponse } from "@/server/http";
import { requirePatientAccount } from "@/server/patient-auth";
import { resolvePortalVisit } from "@/server/patient-portal";
import { getPortalMeeting } from "@/server/video/portal-meeting";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The video link of one of the signed-in customer's own visits, or null when it has none to show. */
export async function GET(request: Request, context: { params: Promise<{ clinicSlug: string; id: string }> }): Promise<Response> {
  const requestId = crypto.randomUUID();
  try {
    const { clinicSlug, id } = await context.params;
    const visit = await resolvePortalVisit(await requirePatientAccount(request.headers), clinicSlug, id);
    return dataResponse(await getPortalMeeting(visit.tenantId, visit.appointmentId));
  } catch (error: unknown) {
    return routeErrorResponse(error, "portal.visit.meeting", requestId);
  }
}
