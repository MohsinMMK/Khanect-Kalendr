import { appleLoginInputSchema, calendarProviderSchema } from "@/lib/calendar-sync";
import { ApiError } from "@/server/api-error";
import { checkApple } from "@/server/calendar-connect";
import { dataResponse, enforceLimit, parseJsonBody, routeErrorResponse } from "@/server/http";
import { assertNotImpersonating, assertNotReadOnlyImpersonation, getStaffContext } from "@/server/staff-context";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Apple only: does this app-specific password work, and which calendars does it open? Nothing is saved. */
export async function POST(request: Request, { params }: { params: Promise<{ provider: string }> }): Promise<Response> {
  const requestId = crypto.randomUUID();
  try {
    const provider = calendarProviderSchema.safeParse((await params).provider);
    if (!provider.success || provider.data !== "apple") throw new ApiError(404, "provider_not_found", "That calendar is not available.");
    const context = await getStaffContext(request.headers);
    assertNotReadOnlyImpersonation(context);
    assertNotImpersonating(context);
    await enforceLimit(request, "calendar_apple.member", `${context.tenantId}:${context.userId}`);
    return dataResponse(await checkApple(context, await parseJsonBody(request, appleLoginInputSchema, { maxBytes: 2_000 })));
  } catch (error: unknown) {
    return routeErrorResponse(error, "staff.calendars.check_apple", requestId);
  }
}
