import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import type {
  ComparisonDimension,
  EntitySource,
  ItemInsight,
  MatrixRow,
  RawAttribute,
} from "@/lib/types";

export const entities = pgTable(
  "entities",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceKey: text("source_key").notNull().unique(),
    sourceType: text("source_type").notNull(), // 'wikidata' | 'openfoodfacts' | 'wikipedia'
    wikidataId: text("wikidata_id"),
    name: text("name").notNull(),
    originalName: text("original_name"),
    category: text("category").notNull().default("Oggetto"),
    domain: text("domain").notNull().default("general"),
    description: text("description").notNull().default(""),
    summary: text("summary").notNull().default(""),
    summaryLang: text("summary_lang").notNull().default("it"),
    imageUrl: text("image_url"),
    imageCredit: text("image_credit"),
    rawAttributes: jsonb("raw_attributes").$type<RawAttribute[]>().notNull().default([]),
    sources: jsonb("sources").$type<EntitySource[]>().notNull().default([]),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("entities_wikidata_idx").on(table.wikidataId),
    index("entities_domain_idx").on(table.domain),
  ]
);

export const comparisons = pgTable(
  "comparisons",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    slug: text("slug").notNull().unique(),
    title: text("title").notNull(),
    category: text("category").notNull(),
    domain: text("domain").notNull().default("general"),
    userGoal: text("user_goal"),
    isFeatured: boolean("is_featured").default(false).notNull(),
    isFavorite: boolean("is_favorite").default(false).notNull(),
    entityIds: jsonb("entity_ids").$type<string[]>().notNull(),
    winnerEntityId: text("winner_entity_id"),
    verdictHeadline: text("verdict_headline").notNull(),
    verdictSummary: text("verdict_summary").notNull(),
    verdictConfidence: integer("verdict_confidence").notNull().default(80),
    aiProvider: text("ai_provider").notNull(),
    aiModel: text("ai_model").notNull(),
    dimensions: jsonb("dimensions").$type<ComparisonDimension[]>().notNull().default([]),
    matrixRows: jsonb("matrix_rows").$type<MatrixRow[]>().notNull().default([]),
    itemInsights: jsonb("item_insights").$type<Record<string, ItemInsight>>().notNull().default({}),
    suggestedQuestions: jsonb("suggested_questions").$type<string[]>().notNull().default([]),
    totalRawFacts: integer("total_raw_facts").notNull().default(0),
    viewCount: integer("view_count").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("comparisons_featured_idx").on(table.isFeatured),
    index("comparisons_domain_idx").on(table.domain),
    index("comparisons_created_idx").on(table.createdAt),
  ]
);

export const comparisonMessages = pgTable(
  "comparison_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    comparisonId: uuid("comparison_id")
      .notNull()
      .references(() => comparisons.id, { onDelete: "cascade" }),
    role: text("role").notNull(), // 'user' | 'assistant'
    content: text("content").notNull(),
    aiModel: text("ai_model"),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("comparison_messages_comp_idx").on(table.comparisonId)]
);

export const productCategories = pgTable("product_categories", {
  slug: text("slug").primaryKey(),
  name: text("name").notNull(),
  wikidataClassId: text("wikidata_class_id"),
  domain: text("domain").notNull().default("tech"),
  description: text("description").notNull().default(""),
  productCount: integer("product_count").notNull().default(0),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const products = pgTable(
  "products",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    sourceKey: text("source_key").notNull().unique(),
    wikidataId: text("wikidata_id"),
    name: text("name").notNull(),
    brand: text("brand"),
    categorySlug: text("category_slug")
      .notNull()
      .references(() => productCategories.slug),
    description: text("description").notNull().default(""),
    imageUrl: text("image_url"),
    releaseYear: integer("release_year"),
    attributes: jsonb("attributes").$type<RawAttribute[]>().notNull().default([]),
    sources: jsonb("sources").$type<EntitySource[]>().notNull().default([]),
    popularity: integer("popularity").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index("products_category_idx").on(table.categorySlug),
    index("products_brand_idx").on(table.brand),
    index("products_name_idx").on(table.name),
  ]
);
