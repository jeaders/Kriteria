import type { CatalogCategory } from "./catalog-categories";

export interface SparqlValue {
  value: string;
}

export interface SparqlBinding {
  item?: SparqlValue;
  itemLabel?: SparqlValue;
  itemDescription?: SparqlValue;
  brandLabel?: SparqlValue;
  image?: SparqlValue;
  date?: SparqlValue;
  sitelinks?: SparqlValue;
}

export interface ParsedCatalogProduct {
  wikidataId: string;
  sourceKey: string;
  name: string;
  brand: string | null;
  description: string;
  imageUrl: string | null;
  releaseDate: string | null;
  releaseYear: number | null;
  popularity: number;
}

/** Costruisce la query SPARQL che estrae i prodotti di una categoria da Wikidata. */
export function buildCatalogSparqlQuery(
  category: CatalogCategory,
  limit: number,
  modelClassIds: string[] = []
): string {
  const safeLimit = Math.min(2000, Math.max(1, Math.floor(limit)));
  const classes = [category.wikidataClassId, ...modelClassIds.filter((id) => /^Q\d+$/.test(id))];
  const classPattern =
    classes.length > 1
      ? classes.map((id) => `{ ?item wdt:P31/wdt:P279* wd:${id} }`).join(" UNION ")
      : `?item wdt:P31/wdt:P279* wd:${category.wikidataClassId} .`;
  return `SELECT ?item ?itemLabel ?itemDescription ?brandLabel ?image ?date ?sitelinks WHERE {
  ${classPattern}
  OPTIONAL { ?item wdt:P176 ?brand . }
  OPTIONAL { ?item wdt:P18 ?image . }
  OPTIONAL { ?item wdt:P577 ?date . }
  OPTIONAL { ?item wikibase:sitelinks ?sitelinks . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". }
}
ORDER BY DESC(?sitelinks)
LIMIT ${safeLimit}`;
}

function normalizeImageUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  const url = raw.trim().replace(/^http:\/\//i, "https://");
  return /^https:\/\//i.test(url) ? url : null;
}

function parseYear(date: string | undefined): { date: string | null; year: number | null } {
  if (!date) return { date: null, year: null };
  const match = date.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
  return { date, year: match ? Number(match[1]) : null };
}

/**
 * Converte le righe SPARQL in prodotti del catalogo.
 * Scarta le entità senza etichetta reale (il label service restituisce il QID)
 * e unisce le righe duplicate dello stesso item (più immagini/marche).
 */
export function parseCatalogBindings(bindings: SparqlBinding[]): ParsedCatalogProduct[] {
  const byId = new Map<string, ParsedCatalogProduct>();

  for (const b of bindings) {
    const itemUrl = b.item?.value;
    const qid = itemUrl?.match(/entity\/(Q\d+)$/)?.[1];
    if (!qid) continue;

    const label = b.itemLabel?.value?.trim();
    if (!label || label === qid || /^Q\d+$/.test(label)) continue;

    const { date, year } = parseYear(b.date?.value);
    const candidate: ParsedCatalogProduct = {
      wikidataId: qid,
      sourceKey: `wd:${qid}`,
      name: label,
      brand: b.brandLabel?.value?.trim() || null,
      description: b.itemDescription?.value?.trim() || "",
      imageUrl: normalizeImageUrl(b.image?.value),
      releaseDate: date,
      releaseYear: year,
      popularity: Number.parseInt(b.sitelinks?.value ?? "0", 10) || 0,
    };

    const existing = byId.get(qid);
    if (!existing) {
      byId.set(qid, candidate);
      continue;
    }
    // Unisce i campi migliori delle righe duplicate
    byId.set(qid, {
      ...existing,
      brand: existing.brand ?? candidate.brand,
      description: existing.description || candidate.description,
      imageUrl: existing.imageUrl ?? candidate.imageUrl,
      releaseDate: existing.releaseDate ?? candidate.releaseDate,
      releaseYear: existing.releaseYear ?? candidate.releaseYear,
      popularity: Math.max(existing.popularity, candidate.popularity),
    });
  }

  return [...byId.values()];
}
