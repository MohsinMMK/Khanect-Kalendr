import { conferencingChangeSchema } from "@/lib/conferencing";
import { dataResponse, parseJsonBody, routeErrorResponse } from "@/server/http";
import { assertNotReadOnlyImpersonation, getStaffContext } from "@/server/staff-context";
import { getServiceConferencing, setServiceConferencing } from "@/server/video/conferencing-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Context { params: Promise<{ id: string }> }

export async function GET(request: Request, context: Context): Promise<Response> {
  const requestId = crypto.randomUUID();
  try {
    return dataResponse(await getServiceConferencing(await getStaffContext(request.headers), (await context.params).id));
  } catch (error: unknown) {
    return routeErrorResponse(error, "staff.conferencing.service.get", requestId);
  }
}

/** Where one service's video visits happen. */
export async function PUT(request: Request, context: Context): Promise<Response> {
  const requestId = crypto.randomUUID();
  try {
    const staff = await getStaffContext(request.headers);
    assertNotReadOnlyImpersonation(staff);
    return dataResponse(await setServiceConferencing(staff, (await context.params).id, await parseJsonBody(request, conferencingChangeSchema, { maxBytes: 300 })));
  } catch (error: unknown) {
    return routeErrorResponse(error, "staff.conferencing.service.save", requestId);
  }
}
