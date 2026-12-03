ALTER TABLE "practitioners" ADD COLUMN "social_links" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "tenants" ADD COLUMN "social_links" jsonb DEFAULT '[]'::jsonb NOT NULL;