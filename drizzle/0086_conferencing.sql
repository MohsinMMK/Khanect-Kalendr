ALTER TABLE "appointments" ADD COLUMN "meeting_provider" varchar(20);--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "meeting_url" text;--> statement-breakpoint
ALTER TABLE "calendar_feed_tokens" ADD COLUMN "hide_names" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "memberships" ADD COLUMN "default_conferencing" varchar(20);--> statement-breakpoint
ALTER TABLE "services" ADD COLUMN "conferencing" varchar(20);--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_meeting_provider_valid" CHECK ("appointments"."meeting_provider" is null or "appointments"."meeting_provider" in ('google_meet', 'microsoft_teams', 'kalendr_video', 'none'));--> statement-breakpoint
ALTER TABLE "memberships" ADD CONSTRAINT "memberships_default_conferencing_valid" CHECK ("memberships"."default_conferencing" is null or "memberships"."default_conferencing" in ('google_meet', 'microsoft_teams', 'kalendr_video', 'none'));--> statement-breakpoint
ALTER TABLE "services" ADD CONSTRAINT "services_conferencing_valid" CHECK ("services"."conferencing" is null or "services"."conferencing" in ('google_meet', 'microsoft_teams', 'kalendr_video', 'none'));