CREATE TABLE "device" (
	"session_id" text PRIMARY KEY NOT NULL,
	"push_token" text NOT NULL,
	"language" text NOT NULL,
	CONSTRAINT "device_push_token_unique" UNIQUE("push_token")
);
--> statement-breakpoint
ALTER TABLE "device" ADD CONSTRAINT "device_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE cascade ON UPDATE no action;