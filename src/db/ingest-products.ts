import "dotenv/config";
import type { EntitySource, RawAttribute } from "../lib/types";
import { CATALOG_CATEGORIES, findCatalogCategory, type CatalogCategory } from "../lib/catalog-categories";
import {
  buildCatalogSparqlQuery,
  parseCatalogBindings,
  type ParsedCatalogProduct,
  type SparqlBinding,
} from "../lib/catalog-wikidata";
import { refreshCategoryCounts } from "../lib/catalog";
import { fetchJsonSafe, fetchWithTimeout } from "../lib/sources/http";
import { db, pool } from "./index";
import { productCategories, products } from "./schema";
import { inArray, sql } from "drizzle-orm";

/**
 * Ingestione del catalogo prodotti da Wikidata.
 *
 * Uso:
 *   npm run db:ingest                        # tutte le categorie, 300 prodotti ciascuna
 *   npm run db:ingest -- --limit=500          # più prodotti per categoria
 *   npm run db:ingest -- --category=smartphone,cuffie
 *   npm run db:ingest -- --reset             # svuota le categorie selezionate prima di importare
 *   npm run db:ingest -- --dry-run            # mostra cosa verrebbe importato
 */

const SPARQL_ENDPOINT = "https://query.wikidata.org/sparql";

function argValues(name: string): string[] {
  return process.argv
    .slice(2)
    .filter((a) => a.startsWith(`--${name}=`))
    .flatMap((a) => a.slice(name.length + 3).split(","))
    .map((v) => v.trim())
    .filter(Boolean);
}

function argNumber(name: string, fallback: number): number {
  const raw = argValues(name)[0];
  const n = raw ? Number.parseInt(raw, 10) : NaN;
  return Number.isFinite(n) ? n : fallback;
}

async function runSparql(query: string): Promise<SparqlBinding[]> {  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchWithTimeout(SPARQL_ENDPOINT, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/sparql-results+json",
        },
        body: new URLSearchParams({ query }).toString(),
        timeoutMs: 90_000,
      });
      if (!res.ok) {
        lastError = new Error(`SPARQL HTTP ${res.status}`);
        await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        continue;
      }
      const data = (await res.json()) as { results?: { bindings?: SparqlBinding[] } };
      return data.results?.bindings ?? [];
    } catch (err) {
      lastError = err;
      await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
    }
  }
  throw lastError instanceof Error ? lastError : new Error("Query SPARQL fallita");
}

/** Cerca su Wikidata la classe "modello" della categoria (es. "smartphone model"). */
async function discoverModelClass(name: string): Promise<string | null> {
  const url = `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(
    `${name} model`
  )}&language=en&format=json&limit=5`;
  const data = await fetchJsonSafe<{
    search?: Array<{ id: string; description?: string }>;
  }>(url, 15_000);
  const hit = data?.search?.find(
    (s) =>
      /model|type of|line of/i.test(s.description ?? "") &&
      !/app|software|emulator|album|film|song/i.test(s.description ?? "")
  );
  return hit?.id ?? null;
}

function buildAttributes(p: ParsedCatalogProduct, category: CatalogCategory): RawAttribute[] {
  const sourceUrl = `https://www.wikidata.org/wiki/${p.wikidataId}`;
  const base = { source: "Wikidata", sourceType: "wikidata" as const, sourceUrl };
  const attrs: RawAttribute[] = [
    {
      key: "category",
      label: "Categoria",
      value: category.name,
      ...base,
    },
  ];
  if (p.brand) {
    attrs.push({ key: "brand", label: "Marca", value: p.brand, ...base });
  }
  if (p.releaseDate) {
    attrs.push({
      key: "release_date",
      label: "Data di uscita",
      value: p.releaseDate.slice(0, 10),
      numericValue: p.releaseYear,
      unit: null,
      ...base,
    });
  }
  return attrs;
}

function buildSources(p: ParsedCatalogProduct): EntitySource[] {
  return [
    {
      name: `Wikidata (${p.wikidataId})`,
      type: "wikidata",
      url: `https://www.wikidata.org/wiki/${p.wikidataId}`,
      retrievedAt: new Date().toISOString(),
    },
  ];
}

async function upsertProducts(rows: ParsedCatalogProduct[], category: CatalogCategory) {
  for (let i = 0; i < rows.length; i += 100) {
    const chunk = rows.slice(i, i + 100);
    const now = new Date();
    try {
      await db
        .insert(products)
        .values(
          chunk.map((p) => ({
            sourceKey: p.sourceKey,
            wikidataId: p.wikidataId,
            name: p.name,
            brand: p.brand,
            categorySlug: category.slug,
            description: p.description,
            imageUrl: p.imageUrl,
            releaseYear: p.releaseYear,
            attributes: buildAttributes(p, category),
            sources: buildSources(p),
            popularity: p.popularity,
            updatedAt: now,
          }))
        )
        .onConflictDoUpdate({
          target: products.sourceKey,
          set: {
            name: sql`excluded.name`,
            brand: sql`excluded.brand`,
            categorySlug: sql`excluded.category_slug`,
            description: sql`excluded.description`,
            imageUrl: sql`excluded.image_url`,
            releaseYear: sql`excluded.release_year`,
            attributes: sql`excluded.attributes`,
            sources: sql`excluded.sources`,
            popularity: sql`excluded.popularity`,
            updatedAt: now,
          },
        });
    } catch (err) {
      const msg = err instanceof Error ? err.message.split("\n")[0] : String(err);
      console.error(`  [ERR] blocco ${i / 100 + 1} (${category.name}): ${msg.slice(0, 200)}`);
    }
  }
}

async function main() {
  const limit = Math.min(2000, Math.max(10, argNumber("limit", 300)));
  const dryRun = process.argv.includes("--dry-run");
  const reset = process.argv.includes("--reset");
  const onlySlugs = argValues("category");
  const selected = onlySlugs.length
    ? CATALOG_CATEGORIES.filter((c) => onlySlugs.includes(c.slug))
    : CATALOG_CATEGORIES;

  if (selected.length === 0) {
    console.error(
      `Nessuna categoria corrispondente. Disponibili: ${CATALOG_CATEGORIES.map((c) => c.slug).join(", ")}`
    );
    process.exitCode = 1;
    return;
  }

  console.log(`[Kriteria Ingest] ${selected.length} categorie, max ${limit} prodotti ciascuna${dryRun ? " (dry-run)" : ""}.`);

  if (!dryRun) {
    for (const cat of CATALOG_CATEGORIES) {
      await db
        .insert(productCategories)
        .values({
          slug: cat.slug,
          name: cat.name,
          wikidataClassId: cat.wikidataClassId,
          domain: cat.domain,
          description: cat.description,
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: productCategories.slug,
          set: {
            name: cat.name,
            wikidataClassId: cat.wikidataClassId,
            domain: cat.domain,
            description: cat.description,
            updatedAt: new Date(),
          },
        });
    }
  }

  if (!dryRun && reset) {
    await db.delete(products).where(inArray(products.categorySlug, selected.map((c) => c.slug)));
    console.log("[Kriteria Ingest] Categorie selezionate svuotate (--reset).");
  }

  let total = 0;
  for (const category of selected) {
    const discovered = category.modelClassIds?.length
      ? category.modelClassIds
      : [await discoverModelClass(category.name)].filter((id): id is string => Boolean(id));
    const query = buildCatalogSparqlQuery(category, limit, discovered);
    console.log(
      `  [QUERY] ${category.name} (${category.wikidataClassId}${
        discovered.length ? ` + modelli ${discovered.join(", ")}` : ""
      })...`
    );
    try {
      const bindings = await runSparql(query);
      const parsed = parseCatalogBindings(bindings);
      console.log(`  [OK] ${category.name}: ${parsed.length} prodotti reali (${bindings.length} righe).`);
      if (dryRun) {
        console.log(
          "    es: " +
            parsed.slice(0, 5).map((p) => `${p.name}${p.brand ? ` (${p.brand})` : ""}`).join(" · ")
        );
      } else {
        await upsertProducts(parsed, category);
        total += parsed.length;
      }
    } catch (err) {
      console.error(`  [ERR] ${category.name}:`, err instanceof Error ? err.message : err);
    }
    // Cortesia verso il servizio pubblico
    await new Promise((r) => setTimeout(r, 1200));
  }

  if (!dryRun) {
    await refreshCategoryCounts();
    console.log(`[Kriteria Ingest] Completato: ${total} prodotti elaborati.`);
  }
}

main()
  .catch((err) => {
    console.error("[Kriteria Ingest] Errore fatale:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
