CREATE TYPE "public"."eta_confidence" AS ENUM('high', 'low', 'scheduled');--> statement-breakpoint
CREATE TABLE "eta_accuracy" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "eta_accuracy_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"route_id" uuid NOT NULL,
	"stop_id" uuid NOT NULL,
	"confidence" "eta_confidence" NOT NULL,
	"made_at" timestamp with time zone NOT NULL,
	"horizon_s" integer NOT NULL,
	"error_s" integer NOT NULL,
	"hour_of_week" smallint NOT NULL
);
--> statement-breakpoint
CREATE TABLE "eta_predictions" (
	"trip_id" uuid NOT NULL,
	"stop_id" uuid NOT NULL,
	"made_at" timestamp with time zone NOT NULL,
	"predicted_at" timestamp with time zone NOT NULL,
	"confidence" "eta_confidence" NOT NULL,
	CONSTRAINT "eta_predictions_trip_id_stop_id_made_at_pk" PRIMARY KEY("trip_id","stop_id","made_at")
);
--> statement-breakpoint
CREATE TABLE "stop_passes" (
	"trip_id" uuid NOT NULL,
	"stop_id" uuid NOT NULL,
	"scheduled_trip_id" uuid NOT NULL,
	"route_id" uuid NOT NULL,
	"passed_at" timestamp with time zone NOT NULL,
	"timetable_at" timestamp with time zone NOT NULL,
	CONSTRAINT "stop_passes_trip_id_stop_id_pk" PRIMARY KEY("trip_id","stop_id")
);
--> statement-breakpoint
ALTER TABLE "scheduled_trips" ADD COLUMN "typical_delay_s" integer;--> statement-breakpoint
ALTER TABLE "scheduled_trips" ADD COLUMN "delay_samples" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "eta_accuracy" ADD CONSTRAINT "eta_accuracy_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eta_accuracy" ADD CONSTRAINT "eta_accuracy_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eta_predictions" ADD CONSTRAINT "eta_predictions_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "eta_predictions" ADD CONSTRAINT "eta_predictions_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_passes" ADD CONSTRAINT "stop_passes_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_passes" ADD CONSTRAINT "stop_passes_stop_id_stops_id_fk" FOREIGN KEY ("stop_id") REFERENCES "public"."stops"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_passes" ADD CONSTRAINT "stop_passes_scheduled_trip_id_scheduled_trips_id_fk" FOREIGN KEY ("scheduled_trip_id") REFERENCES "public"."scheduled_trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "stop_passes" ADD CONSTRAINT "stop_passes_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "eta_accuracy_route_idx" ON "eta_accuracy" USING btree ("route_id","made_at");--> statement-breakpoint
CREATE INDEX "eta_predictions_made_idx" ON "eta_predictions" USING btree ("made_at");--> statement-breakpoint
CREATE INDEX "stop_passes_passed_idx" ON "stop_passes" USING btree ("passed_at");