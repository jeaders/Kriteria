CREATE TABLE "comparison_messages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"comparison_id" uuid NOT NULL,
	"role" text NOT NULL,
	"content" text NOT NULL,
	"ai_model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "comparisons" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"slug" text NOT NULL,
	"title" text NOT NULL,
	"category" text NOT NULL,
	"domain" text DEFAULT 'general' NOT NULL,
	"user_goal" text,
	"is_featured" boolean DEFAULT false NOT NULL,
	"is_favorite" boolean DEFAULT false NOT NULL,
	"entity_ids" jsonb NOT NULL,
	"winner_entity_id" text,
	"verdict_headline" text NOT NULL,
	"verdict_summary" text NOT NULL,
	"verdict_confidence" integer DEFAULT 80 NOT NULL,
	"ai_provider" text NOT NULL,
	"ai_model" text NOT NULL,
	"dimensions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"matrix_rows" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"item_insights" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"suggested_questions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"total_raw_facts" integer DEFAULT 0 NOT NULL,
	"view_count" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "comparisons_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "entities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_key" text NOT NULL,
	"source_type" text NOT NULL,
	"wikidata_id" text,
	"name" text NOT NULL,
	"original_name" text,
	"category" text DEFAULT 'Oggetto' NOT NULL,
	"domain" text DEFAULT 'general' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"summary" text DEFAULT '' NOT NULL,
	"summary_lang" text DEFAULT 'it' NOT NULL,
	"image_url" text,
	"image_credit" text,
	"raw_attributes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"fetched_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "entities_source_key_unique" UNIQUE("source_key")
);
--> statement-breakpoint
ALTER TABLE "comparison_messages" ADD CONSTRAINT "comparison_messages_comparison_id_comparisons_id_fk" FOREIGN KEY ("comparison_id") REFERENCES "public"."comparisons"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "comparison_messages_comp_idx" ON "comparison_messages" USING btree ("comparison_id");--> statement-breakpoint
CREATE INDEX "comparisons_featured_idx" ON "comparisons" USING btree ("is_featured");--> statement-breakpoint
CREATE INDEX "comparisons_domain_idx" ON "comparisons" USING btree ("domain");--> statement-breakpoint
CREATE INDEX "comparisons_created_idx" ON "comparisons" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "entities_wikidata_idx" ON "entities" USING btree ("wikidata_id");--> statement-breakpoint
CREATE INDEX "entities_domain_idx" ON "entities" USING btree ("domain");