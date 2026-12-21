CREATE TYPE "public"."rider_flag_reason" AS ENUM('mock_location', 'off_bus');--> statement-breakpoint
CREATE TABLE "rider_flags" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"reason" "rider_flag_reason" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"said_on_bus" boolean,
	"answered_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "trust_score" real DEFAULT 0.5 NOT NULL;--> statement-breakpoint
ALTER TABLE "rider_flags" ADD CONSTRAINT "rider_flags_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rider_flags" ADD CONSTRAINT "rider_flags_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "rider_flags_once_idx" ON "rider_flags" USING btree ("trip_id","user_id","reason");--> statement-breakpoint
CREATE INDEX "rider_flags_user_idx" ON "rider_flags" USING btree ("user_id","created_at");--> statement-breakpoint
-- Added by hand: conductors verified before trust was kept per user start higher, as new ones do.
UPDATE "users" SET "trust_score" = 0.8 WHERE "role" = 'conductor';