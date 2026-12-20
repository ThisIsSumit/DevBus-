CREATE EXTENSION IF NOT EXISTS postgis;--> statement-breakpoint
CREATE TYPE "public"."report_type" AS ENUM('crowded', 'breakdown', 'cancelled', 'wrong_bus');--> statement-breakpoint
CREATE TYPE "public"."rider_mode" AS ENUM('rider', 'conductor');--> statement-breakpoint
CREATE TYPE "public"."trip_status" AS ENUM('scheduled', 'live', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('rider', 'conductor', 'admin');--> statement-breakpoint
CREATE TABLE "route_stops" (
	"route_id" uuid NOT NULL,
	"stop_id" uuid NOT NULL,
	"seq" smallint NOT NULL,
	"distance_along_m" integer NOT NULL,
	CONSTRAINT "route_stops_route_id_seq_pk" PRIMARY KEY("route_id","seq")
);
--> statement-breakpoint
CREATE TABLE "routes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"shape" geometry(LineString, 4326) NOT NULL,
	"length_m" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	CONSTRAINT "routes_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "scheduled_trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"route_id" uuid NOT NULL,
	"depart_time" time NOT NULL,
	"days_of_week" smallint[] NOT NULL,
	"operator_note" text
);
--> statement-breakpoint
CREATE TABLE "segment_times" (
	"route_id" uuid NOT NULL,
	"from_stop" uuid NOT NULL,
	"to_stop" uuid NOT NULL,
	"hour_of_week" smallint NOT NULL,
	"p50_s" integer NOT NULL,
	"p90_s" integer NOT NULL,
	"samples" integer NOT NULL,
	CONSTRAINT "segment_times_route_id_from_stop_to_stop_hour_of_week_pk" PRIMARY KEY("route_id","from_stop","to_stop","hour_of_week")
);
--> statement-breakpoint
CREATE TABLE "stops" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name_en" text NOT NULL,
	"name_hi" text NOT NULL,
	"location" geometry(Point, 4326) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "location_points" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"recorded_at" timestamp with time zone NOT NULL,
	"location" geometry(Point, 4326) NOT NULL,
	"accuracy_m" real NOT NULL,
	"speed" real,
	"heading" real,
	CONSTRAINT "location_points_user_id_recorded_at_pk" PRIMARY KEY("user_id","recorded_at")
) PARTITION BY RANGE ("recorded_at");
--> statement-breakpoint
CREATE TABLE "reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"type" "report_type" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "stop_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"trip_id" uuid,
	"scheduled_trip_id" uuid,
	"stop_id" uuid NOT NULL,
	"minutes_before" smallint NOT NULL,
	"fired_at" timestamp with time zone,
	CONSTRAINT "stop_alerts_one_trip" CHECK (num_nonnulls("stop_alerts"."trip_id", "stop_alerts"."scheduled_trip_id") = 1)
);
--> statement-breakpoint
CREATE TABLE "trip_riders" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"mode" "rider_mode" NOT NULL,
	"joined_at" timestamp with time zone DEFAULT now() NOT NULL,
	"left_at" timestamp with time zone,
	"trust_score" real NOT NULL,
	CONSTRAINT "trip_riders_trip_id_user_id_joined_at_pk" PRIMARY KEY("trip_id","user_id","joined_at")
);
--> statement-breakpoint
CREATE TABLE "trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"scheduled_trip_id" uuid NOT NULL,
	"service_date" date NOT NULL,
	"status" "trip_status" DEFAULT 'scheduled' NOT NULL,
	"started_at" timestamp with time zone,
	"ended_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "devices" (
	"user_id" uuid NOT NULL,
	"push_token" text NOT NULL,
	"platform" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "devices_user_id_push_token_pk" PRIMARY KEY("user_id","push_token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"phone_hash" text NOT NULL,
	"name" text,
	"role" "user_role" DEFAULT 'rider' NOT NULL,
	"lang" text DEFAULT 'en' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_phone_hash_unique" UNIQUE("phone_hash")
);
--> statement-breakpoint
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "route_stops" ADD CONSTRAINT "route_stops_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "scheduled_trips" ADD CONSTRAINT "scheduled_trips_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segment_times" ADD CONSTRAINT "segment_times_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segment_times" ADD CONSTRAINT "segment_times_from_stop_stops_id_fk" FOREIGN KEY ("from_stop") REFERENCES "public"."stops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "segment_times" ADD CONSTRAINT "segment_times_to_stop_stops_id_fk" FOREIGN KEY ("to_stop") REFERENCES "public"."stops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reports" ADD CONSTRAINT "reports_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD CONSTRAINT "stop_alerts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD CONSTRAINT "stop_alerts_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD CONSTRAINT "stop_alerts_scheduled_trip_id_scheduled_trips_id_fk" FOREIGN KEY ("scheduled_trip_id") REFERENCES "public"."scheduled_trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_alerts" ADD CONSTRAINT "stop_alerts_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_riders" ADD CONSTRAINT "trip_riders_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_riders" ADD CONSTRAINT "trip_riders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trips" ADD CONSTRAINT "trips_scheduled_trip_id_scheduled_trips_id_fk" FOREIGN KEY ("scheduled_trip_id") REFERENCES "public"."scheduled_trips"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "devices" ADD CONSTRAINT "devices_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "route_stops_stop_idx" ON "route_stops" USING btree ("stop_id");--> statement-breakpoint
CREATE INDEX "routes_shape_idx" ON "routes" USING gist ("shape");--> statement-breakpoint
CREATE INDEX "scheduled_trips_route_idx" ON "scheduled_trips" USING btree ("route_id");--> statement-breakpoint
CREATE INDEX "stops_location_idx" ON "stops" USING gist ("location");--> statement-breakpoint
CREATE INDEX "location_points_trip_idx" ON "location_points" USING btree ("trip_id","recorded_at");--> statement-breakpoint
CREATE INDEX "location_points_location_idx" ON "location_points" USING gist ("location");--> statement-breakpoint
CREATE INDEX "stop_alerts_trip_idx" ON "stop_alerts" USING btree ("trip_id");--> statement-breakpoint
CREATE UNIQUE INDEX "trips_run_idx" ON "trips" USING btree ("scheduled_trip_id","service_date");--> statement-breakpoint
-- Catches points of days without a partition of their own, so none is ever refused.
CREATE TABLE "location_points_default" PARTITION OF "location_points" DEFAULT;--> statement-breakpoint
-- One partition for each day (UTC) of location_points. Days that have one already are left alone,
-- and so are days whose points are in the default partition: PostgreSQL cannot move them.
CREATE FUNCTION create_location_partitions(first_day date, days integer) RETURNS void
LANGUAGE plpgsql AS $$
DECLARE
	day date;
BEGIN
	FOR day IN SELECT first_day + n FROM generate_series(0, days - 1) AS n LOOP
		BEGIN
			EXECUTE format(
				'CREATE TABLE IF NOT EXISTS %I PARTITION OF location_points FOR VALUES FROM (%L) TO (%L)',
				'location_points_' || to_char(day, 'YYYYMMDD'),
				to_char(day, 'YYYY-MM-DD') || ' 00:00:00+00',
				to_char(day + 1, 'YYYY-MM-DD') || ' 00:00:00+00'
			);
		EXCEPTION WHEN check_violation THEN
			RAISE WARNING 'location_points: % stays in the default partition', day;
		END;
	END LOOP;
END
$$;--> statement-breakpoint
-- From yesterday, as phones send late points too.
SELECT create_location_partitions((now() AT TIME ZONE 'UTC')::date - 1, 9);
