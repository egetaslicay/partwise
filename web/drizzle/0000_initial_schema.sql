CREATE TYPE "public"."change_field" AS ENUM('mass_kg', 'unit_cost', 'quantity');--> statement-breakpoint
CREATE TYPE "public"."change_status" AS ENUM('draft', 'submitted', 'approved', 'rejected', 'applied');--> statement-breakpoint
CREATE TYPE "public"."part_kind" AS ENUM('assembly', 'part');--> statement-breakpoint
CREATE SEQUENCE "public"."change_request_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"table_name" text NOT NULL,
	"row_id" uuid NOT NULL,
	"action" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"changed_by" text,
	"at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bom_lines" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"parent_id" uuid NOT NULL,
	"child_id" uuid NOT NULL,
	"quantity" numeric(10, 3) NOT NULL,
	"find_number" integer,
	CONSTRAINT "bom_lines_parent_child_uq" UNIQUE("parent_id","child_id"),
	CONSTRAINT "bom_lines_qty_positive" CHECK ("bom_lines"."quantity" > 0),
	CONSTRAINT "bom_lines_no_self" CHECK ("bom_lines"."parent_id" <> "bom_lines"."child_id")
);
--> statement-breakpoint
CREATE TABLE "change_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"change_request_id" uuid NOT NULL,
	"field" "change_field" NOT NULL,
	"part_id" uuid,
	"bom_line_id" uuid,
	"old_value" numeric(12, 4) NOT NULL,
	"new_value" numeric(12, 4) NOT NULL,
	CONSTRAINT "change_items_target" CHECK (("change_items"."field" = 'quantity' AND "change_items"."bom_line_id" IS NOT NULL) OR ("change_items"."field" <> 'quantity' AND "change_items"."part_id" IS NOT NULL)),
	CONSTRAINT "change_items_new_nonneg" CHECK ("change_items"."new_value" >= 0)
);
--> statement-breakpoint
CREATE TABLE "change_requests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"number" text DEFAULT 'ECR-' || lpad(nextval('change_request_seq')::text, 4, '0') NOT NULL,
	"program_id" uuid NOT NULL,
	"title" text NOT NULL,
	"reason" text,
	"status" "change_status" DEFAULT 'draft' NOT NULL,
	"requested_by" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone,
	CONSTRAINT "change_requests_number_unique" UNIQUE("number")
);
--> statement-breakpoint
CREATE TABLE "parts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_id" uuid NOT NULL,
	"part_number" text NOT NULL,
	"name" text NOT NULL,
	"kind" "part_kind" DEFAULT 'part' NOT NULL,
	"material" text,
	"mass_kg" numeric(12, 4),
	"unit_cost" numeric(12, 2),
	"revision" text DEFAULT 'A' NOT NULL,
	"cad_source" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "parts_part_number_unique" UNIQUE("part_number"),
	CONSTRAINT "parts_mass_nonneg" CHECK ("parts"."mass_kg" IS NULL OR "parts"."mass_kg" >= 0),
	CONSTRAINT "parts_cost_nonneg" CHECK ("parts"."unit_cost" IS NULL OR "parts"."unit_cost" >= 0)
);
--> statement-breakpoint
CREATE TABLE "programs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "programs_code_unique" UNIQUE("code")
);
--> statement-breakpoint
ALTER TABLE "bom_lines" ADD CONSTRAINT "bom_lines_parent_id_parts_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."parts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bom_lines" ADD CONSTRAINT "bom_lines_child_id_parts_id_fk" FOREIGN KEY ("child_id") REFERENCES "public"."parts"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_items" ADD CONSTRAINT "change_items_change_request_id_change_requests_id_fk" FOREIGN KEY ("change_request_id") REFERENCES "public"."change_requests"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_items" ADD CONSTRAINT "change_items_part_id_parts_id_fk" FOREIGN KEY ("part_id") REFERENCES "public"."parts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_items" ADD CONSTRAINT "change_items_bom_line_id_bom_lines_id_fk" FOREIGN KEY ("bom_line_id") REFERENCES "public"."bom_lines"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "change_requests" ADD CONSTRAINT "change_requests_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "parts" ADD CONSTRAINT "parts_program_id_programs_id_fk" FOREIGN KEY ("program_id") REFERENCES "public"."programs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "audit_log_row_idx" ON "audit_log" USING btree ("row_id","at");--> statement-breakpoint
CREATE INDEX "bom_lines_child_idx" ON "bom_lines" USING btree ("child_id");--> statement-breakpoint
CREATE INDEX "change_items_cr_idx" ON "change_items" USING btree ("change_request_id");--> statement-breakpoint
CREATE INDEX "parts_program_idx" ON "parts" USING btree ("program_id");