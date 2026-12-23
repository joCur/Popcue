CREATE TABLE "notification" (
	"user_id" text NOT NULL,
	"film_id" integer NOT NULL,
	"kind" text NOT NULL,
	"country" text NOT NULL,
	"release_date" date NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	CONSTRAINT "notification_user_id_film_id_kind_country_release_date_pk" PRIMARY KEY("user_id","film_id","kind","country","release_date")
);
--> statement-breakpoint
ALTER TABLE "film" ADD COLUMN "date_changes" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "settings" ADD COLUMN "reminders_recorded_on" date;--> statement-breakpoint
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_film_id_watchlist_entry_user_id_film_id_fk" FOREIGN KEY ("user_id","film_id") REFERENCES "public"."watchlist_entry"("user_id","film_id") ON DELETE cascade ON UPDATE no action;