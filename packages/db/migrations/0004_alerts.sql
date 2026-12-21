ALTER TABLE "stop_alerts" ADD COLUMN "tell_if_late" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD COLUMN "days_of_week" smallint[];--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD COLUMN "label" text;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD COLUMN "enabled" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD COLUMN "snoozed_until" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "devices" ADD COLUMN "lang" text DEFAULT 'en' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "stop_alerts_trip_stop_idx" ON "stop_alerts" USING btree ("user_id","trip_id","stop_id");--> statement-breakpoint
CREATE INDEX "stop_alerts_scheduled_idx" ON "stop_alerts" USING btree ("scheduled_trip_id");--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD CONSTRAINT "stop_alerts_days" CHECK (("stop_alerts"."scheduled_trip_id" is null) = ("stop_alerts"."days_of_week" is null));