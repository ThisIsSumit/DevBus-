CREATE TYPE "public"."trip_end_reason" AS ENUM('last_stop', 'silence');--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "end_reason" "trip_end_reason";