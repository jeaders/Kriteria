import { db } from "@/db";
import { productCategories, products } from "@/db/schema";
import type { SearchCandidate } from "@/lib/types";
import { count, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { findCatalogCategory } from "./catalog-categories";
import { scoreProductMatch } from "./catalog-ranking";

type ProductRow = typeof products.$inferSelect;

function toSearchCandidate(row: ProductRow): SearchCandidate {
  const cat = findCatalogCategory(row.categorySlug);
  return {
    sourceKey: row.sourceKey,
    sourceType: "wikidata",
    wikidataId: row.wikidataId,
    barcode: null,
    wikiTitle: null,
    wikiLang: null,
    name: row.name,
    description:
      row.description || `${row.brand ?? "Produttore sconosciuto"} · ${cat?.name ?? row.categorySlug}`,
    category: cat?.name ?? row.categorySlug,
    domain: cat?.domain ?? "general",
    imageUrl: row.imageUrl,
    sourceUrl: row.wikidataId ? `https://www.wikidata.org/wiki/${row.wikidataId}` : "",
    sourceLabel: "Catalogo Kriteria",
  };
}

/**
 * Cerca nel catalogo locale (popolato da `npm run db:ingest`).
 * Il risultato è già ordinato per pertinenza e popolarità.
 */
export async function searchCatalogProducts(query: string, limit = 5): Promise<SearchCandidate[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const like = `%${q}%`;

  const rows = await db
    .select()
    .from(products)
    .where(or(ilike(products.name, like), ilike(products.brand, like)))
    .orderBy(desc(products.popularity))
    .limit(Math.max(limit * 4, 20));

  return rows
    .map((row) => ({ row, score: scoreProductMatch(q, row) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ row }) => toSearchCandidate(row));
}

export async function listCatalogProducts(options: {
  q?: string | null;
  category?: string | null;
  limit?: number;
  offset?: number;
} = {}): Promise<{ items: ProductRow[]; total: number }> {
  const { q, category, limit = 24, offset = 0 } = options;
  const filters: SQL[] = [];
  if (q && q.trim().length >= 2) {
    const like = `%${q.trim()}%`;
    const nameFilter = or(ilike(products.name, like), ilike(products.brand, like));
    if (nameFilter) filters.push(nameFilter);
  }
  if (category) filters.push(eq(products.categorySlug, category));
  const where = filters.length > 0 ? sql.join(filters, sql` and `) : sql`true`;

  const [items, totals] = await Promise.all([
    db
      .select()
      .from(products)
      .where(where)
      .orderBy(desc(products.popularity), products.name)
      .limit(Math.min(100, Math.max(1, limit)))
      .offset(Math.max(0, offset)),
    db.select({ value: count() }).from(products).where(where),
  ]);

  return { items, total: totals[0]?.value ?? 0 };
}

export async function listCatalogCategories() {
  return db
    .select()
    .from(productCategories)
    .orderBy(desc(productCategories.productCount), productCategories.name);
}

export async function refreshCategoryCounts(): Promise<void> {
  await db.execute(sql`
    update product_categories pc
    set product_count = coalesce(p.cnt, 0), updated_at = now()
    from (select category_slug, count(*)::int as cnt from products group by category_slug) p
    where p.category_slug = pc.slug
  `);
  await db.execute(sql`
    update product_categories pc
    set product_count = 0, updated_at = now()
    where not exists (select 1 from products p where p.category_slug = pc.slug)
  `);
}
