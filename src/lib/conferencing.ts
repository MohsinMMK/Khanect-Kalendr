/**
 * Where a video visit happens, shared by the server, the worker and the screens. Client-safe: no database, no secrets.
 */
import { z } from "zod";

export const conferencingApps = ["google_meet", "microsoft_teams", "kalendr_video", "none"] as const;
export const conferencingAppSchema = z.enum(conferencingApps);
export type ConferencingApp = z.infer<typeof conferencingAppSchema>;

/** The two whose link is made by writing the booking into the staff member's own calendar. */
export type MeetingApp = "google_meet" | "microsoft_teams";
export const isMeetingApp = (value: unknown): value is MeetingApp => value === "google_meet" || value === "microsoft_teams";

/** The calendar account each of them needs. */
export const meetingAppCalendar = { google_meet: "google", microsoft_teams: "microsoft" } as const satisfies Record<MeetingApp, "google" | "microsoft">;

export const conferencingLabels: Record<ConferencingApp, string> = {
  google_meet: "Google Meet",
  microsoft_teams: "Microsoft Teams",
  kalendr_video: "Khanect Kalendr video",
  none: "No video link",
};

/** Used when neither the service nor the person has chosen. */
export const SYSTEM_CONFERENCING: ConferencingApp = "kalendr_video";

export const conferencingOptionSchema = z.object({
  app: conferencingAppSchema,
  available: z.boolean(),
  /** Set when not available: what to do about it, in plain words. */
  reason: z.string().nullable(),
});
export type ConferencingOption = z.infer<typeof conferencingOptionSchema>;

/** GET and PUT /api/staff/conferencing: the signed-in person's default. */
export const personConferencingSchema = z.object({
  /** Null: not chosen, so Khanect Kalendr video. */
  app: conferencingAppSchema.nullable(),
  options: z.array(conferencingOptionSchema),
});
export type PersonConferencing = z.infer<typeof personConferencingSchema>;

/** GET and PUT /api/staff/conferencing/services/[id]. Null means "each person's default". */
export const serviceConferencingSchema = z.object({
  app: conferencingAppSchema.nullable(),
  options: z.array(conferencingOptionSchema),
});
export type ServiceConferencing = z.infer<typeof serviceConferencingSchema>;

/** `previous` is what the screen showed: a change made elsewhere meanwhile is refused, not overwritten. */
export const conferencingChangeSchema = z.strictObject({
  app: conferencingAppSchema.nullable(),
  previous: conferencingAppSchema.nullable(),
});
export type ConferencingChange = z.infer<typeof conferencingChangeSchema>;
