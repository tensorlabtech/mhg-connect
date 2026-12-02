CREATE TABLE "card_order_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"actor_id" text,
	"action" text NOT NULL,
	"amount" bigint,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "card_orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"quantity" integer NOT NULL,
	"qr_code_id" uuid,
	"preset_id" text,
	"recipient_name" text NOT NULL,
	"recipient_phone" text NOT NULL,
	"recipient_address" text NOT NULL,
	"note" text,
	"total" bigint,
	"deposit_percent" integer NOT NULL,
	"amount_paid" bigint DEFAULT 0 NOT NULL,
	"status" text DEFAULT 'quote' NOT NULL,
	"payment_code" text,
	"payment_token" text,
	"payment_info" jsonb,
	"consent_text" text NOT NULL,
	"consent_at" timestamp with time zone NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "card_orders_code_unique" UNIQUE("code"),
	CONSTRAINT "card_orders_kind_check" CHECK ("card_orders"."kind" in ('retail', 'own', 'team')),
	CONSTRAINT "card_orders_status_check" CHECK ("card_orders"."status" in ('quote', 'awaiting-payment', 'deposit-paid', 'paid', 'printing', 'shipped', 'cancelled')),
	CONSTRAINT "card_orders_quantity_check" CHECK ("card_orders"."quantity" between 1 and 5000 and ("card_orders"."kind" = 'retail' or "card_orders"."quantity" >= 4)),
	CONSTRAINT "card_orders_money_check" CHECK ("card_orders"."deposit_percent" between 1 and 100 and "card_orders"."amount_paid" >= 0 and ("card_orders"."total" is null or "card_orders"."total" >= 0)),
	CONSTRAINT "card_orders_version_check" CHECK ("card_orders"."version" > 0)
);
--> statement-breakpoint
CREATE TABLE "user_consents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" text NOT NULL,
	"kind" text NOT NULL,
	"policy_date" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_consents_kind_check" CHECK ("user_consents"."kind" in ('register'))
);
--> statement-breakpoint
ALTER TABLE "card_order_events" ADD CONSTRAINT "card_order_events_order_id_card_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."card_orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_order_events" ADD CONSTRAINT "card_order_events_actor_id_user_id_fk" FOREIGN KEY ("actor_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_orders" ADD CONSTRAINT "card_orders_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "card_orders" ADD CONSTRAINT "card_orders_qr_code_id_qr_codes_id_fk" FOREIGN KEY ("qr_code_id") REFERENCES "public"."qr_codes"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "user_consents" ADD CONSTRAINT "user_consents_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "card_order_events_order_idx" ON "card_order_events" USING btree ("order_id","created_at");--> statement-breakpoint
CREATE INDEX "card_orders_user_created_idx" ON "card_orders" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "card_orders_status_created_idx" ON "card_orders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "user_consents_user_idx" ON "user_consents" USING btree ("user_id");