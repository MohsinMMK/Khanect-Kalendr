/**
 * The address a person follows to join a video visit, for emails and calendar entries. Pure, so the web app, the worker
 * and the tests share it. These addresses let someone into a call: they are never logged and never put in audit rows.
 * No "server-only" import: the worker uses it.
 */
export interface JoinFacts {
  deliveryMode: string | null | undefined;
  /** Empty until the booking was planned; read as Khanect Kalendr video. */
  meetingProvider: string | null | undefined;
  /** The Meet or Teams address, once it exists. */
  meetingUrl: string | null | undefined;
}

const isVideoWithLink = (facts: JoinFacts) => facts.deliveryMode === "video" && facts.meetingProvider !== "none";

/**
 * For the customer: the meeting itself when it exists. Until then (and for Khanect Kalendr video) the booking's own join page,
 * which is always right: it shows the link as soon as there is one, so nothing sent early goes stale.
 */
export function customerJoinLink(origin: string, manageToken: string | null, facts: JoinFacts): string | null {
  if (!isVideoWithLink(facts)) return null;
  if (facts.meetingUrl) return facts.meetingUrl;
  return manageToken ? `${origin}/visit/${encodeURIComponent(manageToken)}` : null;
}

/** For the staff member's own calendar and feed. The Khanect Kalendr page asks them to sign in. */
export function staffJoinLink(origin: string, appointmentId: string, facts: JoinFacts): string | null {
  if (!isVideoWithLink(facts)) return null;
  return facts.meetingUrl || `${origin}/visit/host/${encodeURIComponent(appointmentId)}`;
}
