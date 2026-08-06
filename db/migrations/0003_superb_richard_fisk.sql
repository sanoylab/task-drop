CREATE TYPE "task_drop"."notification_type" AS ENUM('new_item', 'new_comment');--> statement-breakpoint
CREATE TABLE "task_drop"."notification_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"project_id" uuid NOT NULL,
	"type" "task_drop"."notification_type" NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"sent_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "task_drop"."notification_events" ADD CONSTRAINT "notification_events_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "task_drop"."projects"("id") ON DELETE no action ON UPDATE no action;