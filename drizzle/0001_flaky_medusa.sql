CREATE TABLE "product_categories" (
	"slug" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"wikidata_class_id" text,
	"domain" text DEFAULT 'tech' NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"product_count" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "products" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"source_key" text NOT NULL,
	"wikidata_id" text,
	"name" text NOT NULL,
	"brand" text,
	"category_slug" text NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"image_url" text,
	"release_year" integer,
	"attributes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"sources" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"popularity" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "products_source_key_unique" UNIQUE("source_key")
);
--> statement-breakpoint
ALTER TABLE "products" ADD CONSTRAINT "products_category_slug_product_categories_slug_fk" FOREIGN KEY ("category_slug") REFERENCES "public"."product_categories"("slug") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "products_category_idx" ON "products" USING btree ("category_slug");--> statement-breakpoint
CREATE INDEX "products_brand_idx" ON "products" USING btree ("brand");--> statement-breakpoint
CREATE INDEX "products_name_idx" ON "products" USING btree ("name");