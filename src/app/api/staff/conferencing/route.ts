import { conferencingChangeSchema } from "@/lib/conferencing";
import { dataResponse, parseJsonBody, routeErrorResponse } from "@/server/http";
import { assertNotImpersonating, assertNotReadOnlyImpersonation, getStaffContext } from "@/server/staff-context";
import { getMyConferencing, setMyConferencing } from "@/server/video/conferencing-settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** The signed-in person's default video app, and which apps work for them. */
export async function GET(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID();
  try {
    return dataResponse(await getMyConferencing(await getStaffContext(request.headers)));
  } catch (error: unknown) {
    return routeErrorResponse(error, "staff.conferencing.get", requestId);
  }
}

export async function PUT(request: Request): Promise<Response> {
  const requestId = crypto.randomUUID();
  try {
    const context = await getStaffContext(request.headers);
    assertNotReadOnlyImpersonation(context);
    assertNotImpersonating(context);
    return dataResponse(await setMyConferencing(context, await parseJsonBody(request, conferencingChangeSchema, { maxBytes: 300 })));
  } catch (error: unknown) {
    return routeErrorResponse(error, "staff.conferencing.save", requestId);
  }
}
