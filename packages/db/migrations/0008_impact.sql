CREATE TABLE "trip_views" (
	"trip_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"viewed_at" timestamp with time zone NOT NULL,
	CONSTRAINT "trip_views_trip_id_user_id_viewed_at_pk" PRIMARY KEY("trip_id","user_id","viewed_at")
);
--> statement-breakpoint
ALTER TABLE "trip_riders" ADD COLUMN "people_helped" integer;--> statement-breakpoint
ALTER TABLE "trip_views" ADD CONSTRAINT "trip_views_trip_id_trips_id_fk" FOREIGN KEY ("trip_id") REFERENCES "public"."trips"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_views" ADD CONSTRAINT "trip_views_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "trip_riders_user_idx" ON "trip_riders" USING btree ("user_id","joined_at");