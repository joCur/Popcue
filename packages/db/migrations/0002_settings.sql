CREATE TABLE "settings" (
	"user_id" text PRIMARY KEY NOT NULL,
	"country" text NOT NULL,
	"country_changed_at" timestamp with time zone NOT NULL
);
--> statement-breakpoint
ALTER TABLE "settings" ADD CONSTRAINT "settings_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;