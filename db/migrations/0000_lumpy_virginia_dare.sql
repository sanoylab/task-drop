CREATE SCHEMA IF NOT EXISTS "task_drop";
--> statement-breakpoint
CREATE TYPE "task_drop"."attachment_kind" AS ENUM('image', 'file', 'audio');--> statement-breakpoint
CREATE TYPE "task_drop"."client_impact" AS ENUM('blocking', 'annoying', 'nice_to_have');--> statement-breakpoint
CREATE TYPE "task_drop"."comment_author_type" AS ENUM('owner', 'client');--> statement-breakpoint
CREATE TYPE "task_drop"."transcript_status" AS ENUM('none', 'pending', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "task_drop"."upload_status" AS ENUM('pending', 'complete');--> statement-breakpoint
CREATE TYPE "task_drop"."work_item_priority" AS ENUM('low', 'medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "task_drop"."work_item_status" AS ENUM('new', 'in_progress', 'needs_info', 'ready_to_test', 'done', 'declined');--> statement-breakpoint
CREATE TYPE "task_drop"."work_item_type" AS ENUM('bug', 'feature', 'question', 'change');--> statement-breakpoint
CREATE TABLE "task_drop"."projects" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"client_name" text,
	"color" text,
	"code" text NOT NULL,
	"item_seq" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"archived_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "projects_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "task_drop"."project_access_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"label" text,
	"can_view_all_items" boolean DEFAULT true NOT NULL,
	"expires_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"last_used_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "project_access_links_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "task_drop"."work_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"short_ref" text NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"type" "task_drop"."work_item_type" NOT NULL,
	"status" "task_drop"."work_item_status" DEFAULT 'new' NOT NULL,
	"priority" "task_drop"."work_item_priority" DEFAULT 'medium' NOT NULL,
	"client_impact" "task_drop"."client_impact" DEFAULT 'annoying' NOT NULL,
	"submitted_by_name" text,
	"submitted_by_email" text,
	"access_link_id" uuid,
	"environment" jsonb,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"closed_at" timestamp with time zone,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "task_drop"."comments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_item_id" uuid NOT NULL,
	"author_name" text NOT NULL,
	"author_type" "task_drop"."comment_author_type" NOT NULL,
	"body" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "task_drop"."attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_item_id" uuid NOT NULL,
	"comment_id" uuid,
	"kind" "task_drop"."attachment_kind" NOT NULL,
	"file_name" text NOT NULL,
	"content_type" text NOT NULL,
	"size_bytes" integer NOT NULL,
	"storage_key" text NOT NULL,
	"width" integer,
	"height" integer,
	"duration_seconds" integer,
	"transcript_text" text,
	"transcript_status" "task_drop"."transcript_status" DEFAULT 'none' NOT NULL,
	"upload_status" "task_drop"."upload_status" DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "task_drop"."activity_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"work_item_id" uuid NOT NULL,
	"type" text NOT NULL,
	"actor" text NOT NULL,
	"from_value" text,
	"to_value" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "task_drop"."rate_limits" (
	"key" text NOT NULL,
	"window_start" timestamp with time zone NOT NULL,
	"count" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "rate_limits_key_window_start_pk" PRIMARY KEY("key","window_start")
);
--> statement-breakpoint
CREATE TABLE "task_drop"."work_item_search" (
	"work_item_id" uuid PRIMARY KEY NOT NULL,
	"search_vector" "tsvector",
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "task_drop"."project_access_links" ADD CONSTRAINT "project_access_links_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "task_drop"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_drop"."work_items" ADD CONSTRAINT "work_items_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "task_drop"."projects"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_drop"."work_items" ADD CONSTRAINT "work_items_access_link_id_project_access_links_id_fk" FOREIGN KEY ("access_link_id") REFERENCES "task_drop"."project_access_links"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_drop"."comments" ADD CONSTRAINT "comments_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "task_drop"."work_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_drop"."attachments" ADD CONSTRAINT "attachments_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "task_drop"."work_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_drop"."attachments" ADD CONSTRAINT "attachments_comment_id_comments_id_fk" FOREIGN KEY ("comment_id") REFERENCES "task_drop"."comments"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_drop"."activity_events" ADD CONSTRAINT "activity_events_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "task_drop"."work_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "task_drop"."work_item_search" ADD CONSTRAINT "work_item_search_work_item_id_work_items_id_fk" FOREIGN KEY ("work_item_id") REFERENCES "task_drop"."work_items"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "work_items_project_id_short_ref_idx" ON "task_drop"."work_items" USING btree ("project_id","short_ref");