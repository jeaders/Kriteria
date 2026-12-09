import type { RawAttribute, SearchCandidate } from "@/lib/types";
import { fetchJsonSafe } from "./http";

interface OFFSearchHit {
  code?: string;
  product_name?: string;
  product_name_it?: string;
  product_name_en?: string;
  brands?: string[] | string;
  quantity?: string;
  categories?: string[] | string;
  categories_tags?: string[];
  nutriscore_grade?: string;
  nova_group?: number;
  ecoscore_grade?: string;
  image_url?: string;
  image_front_url?: string;
  image_front_small_url?: string;
  ingredients_text_it?: string;
  ingredients_text_en?: string;
  ingredients_text?: string;
  ingredients_n?: number;
  allergens_tags?: string[];
  labels_tags?: string[];
  countries_tags?: string[];
  origins?: string;
  unique_scans_n?: number;
  nutriments?: Record<string, number | string | undefined>;
}

interface OFFSearchResponse {
  hits?: OFFSearchHit[];
  count?: number;
}

interface OFFProductResponse {
  status?: number;
  code?: string;
  product?: OFFSearchHit;
}

export interface OpenFoodFactsProductData {
  barcode: string;
  name: string;
  brand: string;
  category: string;
  description: string;
  summary: string;
  imageUrl: string | null;
  sourceUrl: string;
  attributes: RawAttribute[];
}

function normalizeBrand(brands: string[] | string | undefined): string {
  if (!brands) return "";
  const list = Array.isArray(brands) ? brands : brands.split(",");
  const first = list[0]?.trim() ?? "";
  return first.replace(/^[a-z]{2}:/i, "").trim();
}

function buildOFFImageUrl(hit: OFFSearchHit): string | null {
  if (hit.image_front_url && hit.image_front_url.startsWith("http")) return hit.image_front_url;
  if (hit.image_url && hit.image_url.startsWith("http")) return hit.image_url;
  if (hit.image_front_small_url && hit.image_front_small_url.startsWith("http")) {
    return hit.image_front_small_url.replace(".200.", ".400.");
  }
  return null;
}

function pickProductName(hit: OFFSearchHit): string {
  const raw =
    hit.product_name_it?.trim() ||
    hit.product_name?.trim() ||
    hit.product_name_en?.trim() ||
    "";
  return raw;
}

function formatTag(tag: string): string {
  return tag
    .replace(/^[a-z]{2}:/i, "")
    .replace(/-/g, " ")
    .trim();
}

function formatNutrient(val: unknown): number | null {
  if (typeof val === "number" && Number.isFinite(val)) {
    return Math.round(val * 100) / 100;
  }
  if (typeof val === "string") {
    const n = Number.parseFloat(val);
    if (Number.isFinite(n)) return Math.round(n * 100) / 100;
  }
  return null;
}

export async function searchOpenFoodFacts(
  query: string,
  limit = 6
): Promise<SearchCandidate[]> {
  const fields = [
    "code",
    "product_name",
    "product_name_it",
    "product_name_en",
    "brands",
    "quantity",
    "nutriscore_grade",
    "image_front_url",
    "image_url",
    "unique_scans_n",
    "nutriments",
  ].join(",");

  const url =
    `https://search.openfoodfacts.org/search?q=${encodeURIComponent(query)}` +
    `&page_size=${limit * 2}&sort_by=unique_scans_n&fields=${fields}`;

  const data = await fetchJsonSafe<OFFSearchResponse>(url, 7000);
  const hits = data?.hits ?? [];
  const qLower = query.trim().toLowerCase();
  const qTokens = qLower.split(/\s+/).filter((t) => t.length >= 2);
  const scored: Array<{ candidate: SearchCandidate; score: number; dedupeKey: string }> = [];

  for (const hit of hits) {
    const code = hit.code?.trim();
    const name = pickProductName(hit);
    if (!code || !name || name.length < 2) continue;
    // Skip invalid/test short barcodes like 00000024
    if (/^0{4,}/.test(code)) continue;

    const hasNutriments = Boolean(
      hit.nutriments &&
        (hit.nutriments["energy-kcal_100g"] !== undefined ||
          hit.nutriments["energy-kcal"] !== undefined ||
          hit.nutriments["sugars_100g"] !== undefined ||
          hit.nutriments["proteins_100g"] !== undefined)
    );

    const brand = normalizeBrand(hit.brands);
    const displayName =
      brand && !name.toLowerCase().includes(brand.toLowerCase())
        ? `${name} (${brand})`
        : name;

    const nameLower = name.toLowerCase();
    const fullLower = displayName.toLowerCase();
    let score = 0;
    if (nameLower === qLower) score += 100;
    else if (nameLower.startsWith(qLower)) score += 60;
    else if (nameLower.includes(qLower)) score += 35;
    else if (qTokens.every((tok) => fullLower.includes(tok))) score += 25;
    else if (!qTokens.some((tok) => nameLower.includes(tok))) score -= 40;

    if (hasNutriments) score += 25;
    const img = buildOFFImageUrl(hit);
    if (img) score += 12;
    if (typeof hit.unique_scans_n === "number" && hit.unique_scans_n > 0) {
      score += Math.min(30, Math.log10(hit.unique_scans_n + 1) * 10);
    }

    const descParts: string[] = [];
    if (brand) descParts.push(brand);
    if (hit.quantity) descParts.push(hit.quantity);
    if (hit.nutriscore_grade && /^[a-e]$/i.test(hit.nutriscore_grade)) {
      descParts.push(`Nutri-Score ${hit.nutriscore_grade.toUpperCase()}`);
    }
    const kcal = formatNutrient(hit.nutriments?.["energy-kcal_100g"] ?? hit.nutriments?.["energy-kcal"]);
    if (kcal !== null) descParts.push(`${Math.round(kcal)} kcal/100g`);

    scored.push({
      score,
      dedupeKey: displayName.toLowerCase().slice(0, 35),
      candidate: {
        sourceKey: `off:${code}`,
        sourceType: "openfoodfacts",
        barcode: code,
        name: displayName,
        description: descParts.join(" · ") || "Prodotto alimentare verificato",
        category: "Alimento",
        domain: "food",
        imageUrl: img,
        sourceUrl: `https://world.openfoodfacts.org/product/${code}`,
        sourceLabel: "Open Food Facts",
      },
    });
  }

  scored.sort((a, b) => b.score - a.score);
  const results: SearchCandidate[] = [];
  const seen = new Set<string>();
  for (const item of scored) {
    if (seen.has(item.dedupeKey)) continue;
    seen.add(item.dedupeKey);
    results.push(item.candidate);
    if (results.length >= limit) break;
  }

  return results;
}

export async function fetchOpenFoodFactsProduct(
  barcode: string
): Promise<OpenFoodFactsProductData | null> {
  const cleanCode = barcode.trim();
  if (!cleanCode) return null;

  // Try official v2 endpoint first, fallback to search-a-licious
  let product: OFFSearchHit | null = null;

  const v2 = await fetchJsonSafe<OFFProductResponse>(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(cleanCode)}.json`,
    7000
  );
  if (v2?.product) {
    product = v2.product;
  } else {
    const search = await fetchJsonSafe<OFFSearchResponse>(
      `https://search.openfoodfacts.org/search?q=code:${encodeURIComponent(cleanCode)}&page_size=1`,
      7000
    );
    product = search?.hits?.[0] ?? null;
  }

  if (!product) return null;

  const rawName = pickProductName(product) || `Prodotto ${cleanCode}`;
  const brand = normalizeBrand(product.brands);
  const name =
    brand && !rawName.toLowerCase().includes(brand.toLowerCase())
      ? `${rawName} (${brand})`
      : rawName;

  const sourceUrl = `https://world.openfoodfacts.org/product/${cleanCode}`;
  const attributes: RawAttribute[] = [];

  const pushAttr = (
    key: string,
    label: string,
    value: string | null | undefined,
    numericValue?: number | null,
    unit?: string | null
  ) => {
    if (!value || !value.trim()) return;
    attributes.push({
      key: `off_${key}`,
      label,
      value: value.trim(),
      source: "Open Food Facts",
      sourceType: "openfoodfacts",
      sourceUrl,
      numericValue: numericValue ?? null,
      unit: unit ?? null,
    });
  };

  pushAttr("brand", "Marca / Produttore", brand || null);
  pushAttr("quantity", "Formato / Quantità", product.quantity || null);
  pushAttr("barcode", "Codice a barre (EAN)", cleanCode);

  if (product.nutriscore_grade && /^[a-e]$/i.test(product.nutriscore_grade)) {
    pushAttr("nutriscore", "Nutri-Score", product.nutriscore_grade.toUpperCase());
  }
  if (typeof product.nova_group === "number" && product.nova_group >= 1 && product.nova_group <= 4) {
    const novaLabels: Record<number, string> = {
      1: "1 (Alimento non trasformato o minimamente trasformato)",
      2: "2 (Ingrediente culinario trasformato)",
      3: "3 (Alimento trasformato)",
      4: "4 (Alimento ultra-trasformato)",
    };
    pushAttr("nova", "Gruppo NOVA (trasformazione)", novaLabels[product.nova_group], product.nova_group);
  }
  if (product.ecoscore_grade && /^[a-e]$/i.test(product.ecoscore_grade)) {
    pushAttr("ecoscore", "Eco-Score ambientale", product.ecoscore_grade.toUpperCase());
  }

  const n = product.nutriments ?? {};
  const nutrientDefs: Array<{ keys: string[]; id: string; label: string; unit: string }> = [
    { keys: ["energy-kcal_100g", "energy-kcal"], id: "kcal", label: "Energia (per 100g)", unit: "kcal" },
    { keys: ["fat_100g", "fat"], id: "fat", label: "Grassi (per 100g)", unit: "g" },
    { keys: ["saturated-fat_100g", "saturated-fat"], id: "sat_fat", label: "Grassi saturi (per 100g)", unit: "g" },
    { keys: ["carbohydrates_100g", "carbohydrates"], id: "carbs", label: "Carboidrati (per 100g)", unit: "g" },
    { keys: ["sugars_100g", "sugars"], id: "sugars", label: "Zuccheri (per 100g)", unit: "g" },
    { keys: ["fiber_100g", "fiber"], id: "fiber", label: "Fibre (per 100g)", unit: "g" },
    { keys: ["proteins_100g", "proteins"], id: "proteins", label: "Proteine (per 100g)", unit: "g" },
    { keys: ["salt_100g", "salt"], id: "salt", label: "Sale (per 100g)", unit: "g" },
    { keys: ["cocoa_100g"], id: "cocoa", label: "Cacao (%)", unit: "%" },
  ];

  for (const def of nutrientDefs) {
    let found: number | null = null;
    for (const k of def.keys) {
      const parsed = formatNutrient(n[k]);
      if (parsed !== null) {
        found = parsed;
        break;
      }
    }
    if (found !== null) {
      pushAttr(def.id, def.label, `${found} ${def.unit}`, found, def.unit);
    }
  }

  if (typeof product.ingredients_n === "number" && product.ingredients_n > 0) {
    pushAttr("ingredients_count", "Numero di ingredienti", `${product.ingredients_n}`, product.ingredients_n);
  }

  const ingredientsText =
    product.ingredients_text_it?.trim() ||
    product.ingredients_text?.trim() ||
    product.ingredients_text_en?.trim() ||
    "";
  if (ingredientsText) {
    const cleanedIng = ingredientsText.replace(/_/g, "").replace(/\s+/g, " ").trim();
    pushAttr("ingredients", "Ingredienti dichiarati", cleanedIng.slice(0, 260));
  }

  if (product.allergens_tags && product.allergens_tags.length > 0) {
    const allergens = [...new Set(product.allergens_tags.map(formatTag).filter(Boolean))].slice(0, 8);
    if (allergens.length > 0) {
      pushAttr("allergens", "Allergeni", allergens.join(", "));
    }
  }

  if (product.origins?.trim()) {
    pushAttr("origins", "Origine ingredienti", product.origins.trim().slice(0, 140));
  }

  if (product.labels_tags && product.labels_tags.length > 0) {
    const labels = [...new Set(product.labels_tags.map(formatTag).filter(Boolean))].slice(0, 6);
    if (labels.length > 0) {
      pushAttr("labels", "Certificazioni / Etichette", labels.join(", "));
    }
  }

  const kcalVal = formatNutrient(n["energy-kcal_100g"] ?? n["energy-kcal"]);
  const sugarsVal = formatNutrient(n["sugars_100g"] ?? n["sugars"]);
  const protVal = formatNutrient(n["proteins_100g"] ?? n["proteins"]);
  const descParts = [brand, product.quantity].filter(Boolean);
  const description =
    descParts.length > 0 ? `${descParts.join(" · ")} — Prodotto alimentare` : "Prodotto alimentare";

  const summaryParts: string[] = [`${name} è un prodotto alimentare registrato nel database pubblico Open Food Facts (EAN ${cleanCode}).`];
  if (kcalVal !== null) {
    summaryParts.push(
      `Apporta ${kcalVal} kcal per 100g` +
        (sugarsVal !== null ? `, con ${sugarsVal} g di zuccheri` : "") +
        (protVal !== null ? ` e ${protVal} g di proteine` : "") +
        "."
    );
  }
  if (product.nutriscore_grade && /^[a-e]$/i.test(product.nutriscore_grade)) {
    summaryParts.push(`Classificazione Nutri-Score: ${product.nutriscore_grade.toUpperCase()}.`);
  }

  return {
    barcode: cleanCode,
    name,
    brand,
    category: "Alimento",
    description,
    summary: summaryParts.join(" "),
    imageUrl: buildOFFImageUrl(product),
    sourceUrl,
    attributes,
  };
}
