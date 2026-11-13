CREATE TABLE "qr_activation_codes" (
	"qr_code_id" uuid PRIMARY KEY NOT NULL,
	"code_hash" text NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	"locked_until" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qr_activation_codes_failed_attempts_check" CHECK ("qr_activation_codes"."failed_attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "qr_batches" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"quantity" integer NOT NULL,
	"created_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "qr_batches_quantity_check" CHECK ("qr_batches"."quantity" > 0)
);
--> statement-breakpoint
ALTER TABLE "qr_codes" ADD COLUMN "batch_id" uuid;--> statement-breakpoint
ALTER TABLE "qr_codes" ADD COLUMN "batch_serial" integer;--> statement-breakpoint
ALTER TABLE "qr_activation_codes" ADD CONSTRAINT "qr_activation_codes_qr_code_id_qr_codes_id_fk" FOREIGN KEY ("qr_code_id") REFERENCES "public"."qr_codes"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_batches" ADD CONSTRAINT "qr_batches_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "qr_batches_created_at_idx" ON "qr_batches" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_batch_id_qr_batches_id_fk" FOREIGN KEY ("batch_id") REFERENCES "public"."qr_batches"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_batch_serial_unique" UNIQUE("batch_id","batch_serial");--> statement-breakpoint
ALTER TABLE "qr_codes" ADD CONSTRAINT "qr_codes_batch_check" CHECK (("qr_codes"."batch_id" is null and "qr_codes"."batch_serial" is null)
        or ("qr_codes"."batch_id" is not null and "qr_codes"."batch_serial" > 0));