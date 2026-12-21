CREATE TYPE "public"."fullness" AS ENUM('seatsFree', 'standing', 'packed');--> statement-breakpoint
ALTER TABLE "reports" ADD COLUMN "fullness" "fullness";--> statement-breakpoint
CREATE INDEX "reports_trip_idx" ON "reports" USING btree ("trip_id","type","created_at");--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_fullness" CHECK (("reports"."type" = 'crowded') = ("reports"."fullness" is not null));