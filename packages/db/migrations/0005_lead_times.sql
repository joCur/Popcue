ALTER TABLE "settings" ALTER COLUMN "country" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ALTER COLUMN "country_changed_at" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "lead_time_days" integer DEFAULT 28 NOT NULL;--> statement-breakpoint
ALTER TABLE "watchlist_entry" ADD COLUMN "lead_time_days" integer;