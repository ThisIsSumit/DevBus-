CREATE TABLE "conductor_pins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"pin_hash" text NOT NULL,
	"depot" text NOT NULL,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"revoked_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "conductors" (
	"user_id" uuid PRIMARY KEY NOT NULL,
	"route_id" uuid NOT NULL,
	"pin_id" uuid,
	"verified_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "conductor_pins" ADD CONSTRAINT "conductor_pins_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conductors" ADD CONSTRAINT "conductors_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conductors" ADD CONSTRAINT "conductors_route_id_routes_id_fk" FOREIGN KEY ("route_id") REFERENCES "public"."routes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "conductors" ADD CONSTRAINT "conductors_pin_id_conductor_pins_id_fk" FOREIGN KEY ("pin_id") REFERENCES "public"."conductor_pins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "conductor_pins_hash_idx" ON "conductor_pins" USING btree ("pin_hash");