import { db } from "@/db";
import { entities } from "@/db/schema";
import type {
  ComparisonEntity,
  ComparisonInputItem,
  DomainMode,
  EntitySource,
  RawAttribute,
  SearchCandidate,
} from "@/lib/types";
import { eq } from "drizzle-orm";
import { searchCatalogProducts } from "@/lib/catalog";
import { fetchOpenFoodFactsProduct, searchOpenFoodFacts } from "./openfoodfacts";
import { fetchWikidataEntityDetails, searchWikidata } from "./wikidata";
import { fetchWikipediaArticle, searchWikipedia } from "./wikipedia";

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function rowToEntity(row: typeof entities.$inferSelect): ComparisonEntity {
  return {
    id: row.id,
    sourceKey: row.sourceKey,
    sourceType: row.sourceType,
    wikidataId: row.wikidataId,
    name: row.name,
    originalName: row.originalName,
    category: row.category,
    domain: (row.domain as DomainMode) || "general",
    description: row.description,
    summary: row.summary,
    summaryLang: row.summaryLang,
    imageUrl: row.imageUrl,
    imageCredit: row.imageCredit,
    rawAttributes: row.rawAttributes ?? [],
    sources: row.sources ?? [],
    fetchedAt: row.fetchedAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function normalizeSearchText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function scoreSearchCandidate(query: string, candidate: SearchCandidate): number {
  const qNorm = normalizeSearchText(query);
  const qTokens = qNorm.split(/\s+/).filter((t) => t.length >= 1);
  const nameNorm = normalizeSearchText(candidate.name);
  const descNorm = normalizeSearchText(candidate.description || "");
  const catNorm = normalizeSearchText(candidate.category || "");
  const hay = `${nameNorm} ${descNorm} ${catNorm}`;

  let score = 0;

  if (nameNorm === qNorm) score += 140;
  else if (nameNorm.startsWith(qNorm)) score += 75;
  else if (nameNorm.includes(qNorm)) score += 40;
  else if (descNorm.includes(qNorm)) score += 15;

  let matched = 0;
  let yearTokens = 0;
  let yearMatched = 0;
  let nameMatched = 0;

  for (const tok of qTokens) {
    if (hay.includes(tok)) matched += 1;
    if (nameNorm.includes(tok)) nameMatched += 1;
    if (/^(19|20)\d{2}$/.test(tok)) {
      yearTokens += 1;
      if (hay.includes(tok)) yearMatched += 1;
    }
  }

  if (qTokens.length > 0) {
    score += matched * 15;
    score += nameMatched * 8;
    if (matched === qTokens.length) score += 55;
  }

  if (yearTokens > 0) {
    if (yearMatched === yearTokens) score += 60;
    else if (yearMatched === 0) score -= 30;
  }

  if (candidate.sourceType === "wikidata") score += 8;
  if (candidate.wikidataId) score += 6;
  if (candidate.imageUrl) score += 6;
  if (candidate.description && candidate.description.length >= 18) score += 4;
  // Prefer concrete, specific entities over generic page titles when year/variant is requested
  if (/wikipedia$/i.test(candidate.sourceLabel) && !candidate.wikidataId) score -= 4;

  return score;
}

function mergeAndRankCandidates(query: string, groups: SearchCandidate[][], limit = 8): SearchCandidate[] {
  const map = new Map<string, { candidate: SearchCandidate; score: number }>();

  for (const group of groups) {
    for (const cand of group) {
      const score = scoreSearchCandidate(query, cand);
      const existing = map.get(cand.sourceKey);
      if (!existing) {
        map.set(cand.sourceKey, { candidate: cand, score });
      } else {
        // Keep highest score and prefer richer metadata
        const better = score > existing.score ? cand : existing.candidate;
        const merged: SearchCandidate = {
          ...existing.candidate,
          ...better,
          name: better.name || existing.candidate.name,
          description:
            (better.description?.length ?? 0) >= (existing.candidate.description?.length ?? 0)
              ? better.description
              : existing.candidate.description,
          imageUrl: existing.candidate.imageUrl || better.imageUrl || null,
          wikidataId: existing.candidate.wikidataId || better.wikidataId || null,
          wikiTitle: existing.candidate.wikiTitle || better.wikiTitle || null,
          wikiLang: existing.candidate.wikiLang || better.wikiLang || null,
          sourceLabel:
            existing.candidate.sourceType === "wikidata" || better.sourceType === "wikidata"
              ? (existing.candidate.sourceLabel.includes("Wikidata") ? existing.candidate.sourceLabel : better.sourceLabel)
              : better.sourceLabel,
        };
        // If one has wikidata key, ensure key reflects wikidata
        if (merged.wikidataId && !merged.sourceKey.startsWith("wd:")) {
          merged.sourceKey = `wd:${merged.wikidataId}`;
          merged.sourceType = "wikidata";
        }
        map.set(merged.sourceKey, {
          candidate: merged,
          score: Math.max(score, existing.score),
        });
      }
    }
  }

  return [...map.values()]
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.candidate);
}

export async function searchAllSources(
  query: string,
  domain: DomainMode = "general"
): Promise<SearchCandidate[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  if (domain === "food") {
    const [offResults, wdResults, wikiItResults] = await Promise.all([
      searchOpenFoodFacts(q, 6),
      searchWikidata(q, 5),
      searchWikipedia(q, "it", 3),
    ]);
    return mergeAndRankCandidates(q, [offResults, wdResults, wikiItResults], 8);
  }

  // Universal search: Wikidata + Wikipedia IT/EN in parallel for maximum coverage
  const [wdResults, wikiItResults, wikiEnResults] = await Promise.all([
    searchWikidata(q, 8),
    searchWikipedia(q, "it", 5),
    searchWikipedia(q, "en", 6),
  ]);

  let combined = mergeAndRankCandidates(q, [wdResults, wikiItResults, wikiEnResults], 8);

  // If user searches a barcode or likely food query in general mode, enrich gently
  if (/^\d{8,14}$/.test(q)) {
    const off = await searchOpenFoodFacts(q, 3);
    combined = mergeAndRankCandidates(q, [off, combined], 8);
  }

  // Catalog hits first: they are instant and already ranked by relevance/popularity.
  const catalog = await searchCatalogProducts(q, 4).catch(() => []);
  if (catalog.length > 0) {
    const seen = new Set(
      catalog.flatMap((c) => [c.sourceKey, c.wikidataId].filter((v): v is string => Boolean(v)))
    );
    const live = combined.filter(
      (c) => !seen.has(c.sourceKey) && !(c.wikidataId && seen.has(c.wikidataId))
    );
    combined = [...catalog, ...live].slice(0, 8);
  }

  return combined;
}

function mergeAttributes(groups: RawAttribute[][]): RawAttribute[] {
  const merged: RawAttribute[] = [];
  const seenLabelSource = new Set<string>();
  const seenExactLabel = new Map<string, string>();

  for (const group of groups) {
    for (const attr of group) {
      const cleanVal = attr.value.trim();
      if (!cleanVal) continue;
      const normLabel = attr.label.toLowerCase().trim();
      const pairKey = `${attr.sourceType}:${normLabel}`;
      if (seenLabelSource.has(pairKey)) continue;
      seenLabelSource.add(pairKey);

      // Avoid exact duplicate label+value across sources
      const prevVal = seenExactLabel.get(normLabel);
      if (prevVal && prevVal.toLowerCase() === cleanVal.toLowerCase()) continue;
      seenExactLabel.set(normLabel, cleanVal);

      merged.push(attr);
    }
  }
  return merged.slice(0, 65);
}

export async function resolveAndFetchEntity(
  input: ComparisonInputItem,
  options: {
    domainHint?: DomainMode;
    forceRefresh?: boolean;
    onResolved?: (info: { name: string; category: string; wikidataId?: string | null }) => void;
  } = {}
): Promise<ComparisonEntity> {
  const { domainHint = "general", forceRefresh = false, onResolved } = options;
  const nowIso = new Date().toISOString();

  // 1. Check direct cache by sourceKey if provided
  if (input.sourceKey && !forceRefresh) {
    const cached = await db
      .select()
      .from(entities)
      .where(eq(entities.sourceKey, input.sourceKey))
      .limit(1);
    if (cached[0]) {
      const age = Date.now() - cached[0].fetchedAt.getTime();
      if (age < CACHE_TTL_MS && (cached[0].rawAttributes?.length ?? 0) > 0) {
        onResolved?.({
          name: cached[0].name,
          category: cached[0].category,
          wikidataId: cached[0].wikidataId,
        });
        return rowToEntity(cached[0]);
      }
    }
  }

  // 2. Determine exact source target
  let sourceType = input.sourceType;
  let wikidataId = input.wikidataId ?? null;
  let barcode = input.barcode ?? null;
  let wikiTitle = input.wikiTitle ?? null;
  let wikiLang: "it" | "en" | null = input.wikiLang ?? null;

  if (input.sourceKey?.startsWith("wd:") && !wikidataId) {
    sourceType = "wikidata";
    wikidataId = input.sourceKey.slice(3);
  } else if (input.sourceKey?.startsWith("off:") && !barcode) {
    sourceType = "openfoodfacts";
    barcode = input.sourceKey.slice(4);
  } else if (input.sourceKey?.startsWith("wiki:") && !wikiTitle) {
    const parts = input.sourceKey.split(":");
    if (parts.length >= 3) {
      sourceType = "wikipedia";
      wikiLang = parts[1] === "en" ? "en" : "it";
      wikiTitle = parts.slice(2).join(":").replace(/_/g, " ");
    }
  }

  // If no explicit identifier, run live search to find best verified candidate
  if (!wikidataId && !barcode && !wikiTitle) {
    const candidates = await searchAllSources(input.query, input.domain || domainHint);
    if (candidates.length === 0) {
      throw new Error(
        `Nessun dato reale trovato nelle fonti pubbliche per "${input.query}". Prova con il nome completo o ufficiale dell'oggetto.`
      );
    }
    const best = candidates[0];
    sourceType = best.sourceType;
    wikidataId = best.wikidataId ?? null;
    barcode = best.barcode ?? null;
    wikiTitle = best.wikiTitle ?? null;
    wikiLang = best.wikiLang ?? null;
  }

  // Check cache again if we just resolved a wikidataId or barcode
  const resolvedSourceKey = barcode
    ? `off:${barcode}`
    : wikidataId
    ? `wd:${wikidataId}`
    : `wiki:${wikiLang ?? "it"}:${(wikiTitle ?? input.query).replace(/ /g, "_")}`;

  if (!forceRefresh) {
    const cached = await db
      .select()
      .from(entities)
      .where(eq(entities.sourceKey, resolvedSourceKey))
      .limit(1);
    if (cached[0]) {
      const age = Date.now() - cached[0].fetchedAt.getTime();
      if (age < CACHE_TTL_MS && (cached[0].rawAttributes?.length ?? 0) > 0) {
        onResolved?.({
          name: cached[0].name,
          category: cached[0].category,
          wikidataId: cached[0].wikidataId,
        });
        return rowToEntity(cached[0]);
      }
    }
  }

  // 3A. Handle Open Food Facts product
  if (sourceType === "openfoodfacts" && barcode) {
    const off = await fetchOpenFoodFactsProduct(barcode);
    if (!off) {
      throw new Error(
        `Impossibile recuperare la scheda nutrizionale Open Food Facts per "${input.query}" (${barcode}).`
      );
    }

    onResolved?.({ name: off.name, category: off.category, wikidataId: null });

    const sources: EntitySource[] = [
      {
        name: "Open Food Facts",
        type: "openfoodfacts",
        url: off.sourceUrl,
        retrievedAt: nowIso,
      },
    ];

    const record = await upsertEntity({
      sourceKey: `off:${off.barcode}`,
      sourceType: "openfoodfacts",
      wikidataId: null,
      name: off.name,
      originalName: null,
      category: off.category,
      domain: "food",
      description: off.description,
      summary: off.summary,
      summaryLang: "it",
      imageUrl: off.imageUrl,
      imageCredit: off.imageUrl ? "Open Food Facts" : null,
      rawAttributes: off.attributes,
      sources,
    });
    return record;
  }

  // 3B. Handle Wikidata + Wikipedia IT & EN parallel extraction (richest universal source!)
  if (wikidataId) {
    const wd = await fetchWikidataEntityDetails(wikidataId);
    if (wd) {
      onResolved?.({
        name: wd.name,
        category: wd.category,
        wikidataId: wd.qid,
      });

      const [wikiIt, wikiEn] = await Promise.all([
        wd.itWikiTitle ? fetchWikipediaArticle(wd.itWikiTitle, "it") : Promise.resolve(null),
        wd.enWikiTitle ? fetchWikipediaArticle(wd.enWikiTitle, "en") : Promise.resolve(null),
      ]);

      // Bonus: if domain is food and query looks like a well-known food brand/product, also check OFF?
      // Keep it clean & strictly matched: only enrich with exact product name if domain is food
      let offBonusAttrs: RawAttribute[] = [];
      let offSource: EntitySource | null = null;
      if (wd.domain === "food" || domainHint === "food") {
        const offMatches = await searchOpenFoodFacts(wd.name, 2);
        const topOff = offMatches.find(
          (m) =>
            m.barcode &&
            (m.name.toLowerCase().includes(wd.name.toLowerCase()) ||
              wd.name.toLowerCase().includes(m.name.toLowerCase().split("(")[0].trim()))
        );
        if (topOff?.barcode) {
          const prod = await fetchOpenFoodFactsProduct(topOff.barcode);
          if (prod && prod.attributes.length >= 4) {
            offBonusAttrs = prod.attributes.filter((a) =>
              /kcal|fat|sat_fat|carbs|sugars|fiber|proteins|salt|nutriscore|nova|ingredients/.test(a.key)
            );
            offSource = {
              name: `Open Food Facts (${prod.name})`,
              type: "openfoodfacts",
              url: prod.sourceUrl,
              retrievedAt: nowIso,
            };
          }
        }
      }

      const sources: EntitySource[] = [
        {
          name: `Wikidata (${wd.qid})`,
          type: "wikidata",
          url: wd.sourceUrl,
          retrievedAt: nowIso,
        },
      ];
      if (wikiIt) {
        sources.push({
          name: "Wikipedia (IT)",
          type: "wikipedia_it",
          url: wikiIt.url,
          retrievedAt: nowIso,
        });
      }
      if (wikiEn) {
        sources.push({
          name: "Wikipedia (EN)",
          type: "wikipedia_en",
          url: wikiEn.url,
          retrievedAt: nowIso,
        });
      }
      if (offSource) sources.push(offSource);

      // Combine attributes prioritizing rich technical EN infobox + IT sinottico + Wikidata + OFF
      const mergedAttributes = mergeAttributes([
        offBonusAttrs,
        wikiIt?.attributes ?? [],
        wikiEn?.attributes ?? [],
        wd.attributes,
      ]);

      // Pick best summary (Italian preferred, fallback to English)
      const summary =
        (wikiIt?.extract && wikiIt.extract.length >= 80 ? wikiIt.extract : null) ||
        wikiEn?.extract ||
        wikiIt?.extract ||
        wd.description ||
        "";
      const summaryLang =
        wikiIt?.extract && wikiIt.extract.length >= 80
          ? "it"
          : wikiEn?.extract
          ? "en"
          : "it";

      // Pick best verified real photograph (prefer Wikipedia pageimages or Wikidata P18)
      const imageUrl = wd.imageUrl || wikiEn?.imageUrl || wikiIt?.imageUrl || null;

      return upsertEntity({
        sourceKey: `wd:${wd.qid}`,
        sourceType: "wikidata",
        wikidataId: wd.qid,
        name: wd.name,
        originalName: wd.originalName,
        category: wd.category,
        domain: wd.domain,
        description: wd.description || wd.category,
        summary: summary.slice(0, 1800),
        summaryLang,
        imageUrl,
        imageCredit: imageUrl ? "Wikimedia Commons" : null,
        rawAttributes: mergedAttributes,
        sources,
      });
    }
  }

  // 3C. Direct Wikipedia fallback if no Wikidata QID matched
  const targetTitle = wikiTitle || input.query;
  const targetLang: "it" | "en" = wikiLang || "it";
  const article =
    (await fetchWikipediaArticle(targetTitle, targetLang)) ||
    (await fetchWikipediaArticle(targetTitle, targetLang === "it" ? "en" : "it"));

  if (!article) {
    throw new Error(
      `Nessun dato verificato recuperabile per "${input.query}". Verifica il nome dell'oggetto e riprova.`
    );
  }

  // If the Wikipedia article links to a Wikidata QID, enrich recursively once
  if (article.wikidataId) {
    return resolveAndFetchEntity(
      {
        query: input.query,
        sourceKey: `wd:${article.wikidataId}`,
        sourceType: "wikidata",
        wikidataId: article.wikidataId,
      },
      options
    );
  }

  onResolved?.({ name: article.title, category: "Voce Wikipedia", wikidataId: null });

  return upsertEntity({
    sourceKey: `wiki:${article.lang}:${article.title.replace(/ /g, "_")}`,
    sourceType: "wikipedia",
    wikidataId: null,
    name: article.title,
    originalName: null,
    category: "Oggetto",
    domain: domainHint,
    description: article.extract.slice(0, 140),
    summary: article.extract.slice(0, 1800),
    summaryLang: article.lang,
    imageUrl: article.imageUrl,
    imageCredit: article.imageUrl ? "Wikimedia Commons" : null,
    rawAttributes: article.attributes,
    sources: [
      {
        name: article.lang === "it" ? "Wikipedia (IT)" : "Wikipedia (EN)",
        type: article.lang === "it" ? "wikipedia_it" : "wikipedia_en",
        url: article.url,
        retrievedAt: nowIso,
      },
    ],
  });
}

async function upsertEntity(data: {
  sourceKey: string;
  sourceType: string;
  wikidataId: string | null;
  name: string;
  originalName: string | null;
  category: string;
  domain: DomainMode;
  description: string;
  summary: string;
  summaryLang: string;
  imageUrl: string | null;
  imageCredit: string | null;
  rawAttributes: RawAttribute[];
  sources: EntitySource[];
}): Promise<ComparisonEntity> {
  const now = new Date();
  const [saved] = await db
    .insert(entities)
    .values({
      ...data,
      fetchedAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: entities.sourceKey,
      set: {
        sourceType: data.sourceType,
        wikidataId: data.wikidataId,
        name: data.name,
        originalName: data.originalName,
        category: data.category,
        domain: data.domain,
        description: data.description,
        summary: data.summary,
        summaryLang: data.summaryLang,
        imageUrl: data.imageUrl,
        imageCredit: data.imageCredit,
        rawAttributes: data.rawAttributes,
        sources: data.sources,
        fetchedAt: now,
        updatedAt: now,
      },
    })
    .returning();

  return rowToEntity(saved);
}
