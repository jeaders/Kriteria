import type { DomainMode, RawAttribute, SearchCandidate } from "@/lib/types";
import { fetchJsonSafe } from "./http";

interface WbSearchResult {
  search?: Array<{
    id: string;
    label?: string;
    description?: string;
    url?: string;
  }>;
}

interface WbClaim {
  rank?: string;
  mainsnak?: {
    snaktype?: string;
    datatype?: string;
    datavalue?: {
      type?: string;
      value?: unknown;
    };
  };
  qualifiers?: Record<
    string,
    Array<{
      datavalue?: {
        value?: unknown;
      };
    }>
  >;
}

interface WbEntity {
  id: string;
  labels?: Record<string, { value: string }>;
  descriptions?: Record<string, { value: string }>;
  claims?: Record<string, WbClaim[]>;
  sitelinks?: Record<string, { site: string; title: string; url?: string }>;
}

interface WbGetEntitiesResponse {
  entities?: Record<string, WbEntity>;
}

interface CommonsImageInfoResponse {
  query?: {
    pages?: Record<
      string,
      {
        title?: string;
        imageinfo?: Array<{
          thumburl?: string;
          url?: string;
          mime?: string;
        }>;
      }
    >;
  };
}

export interface WikidataEntityData {
  qid: string;
  name: string;
  originalName: string | null;
  description: string;
  category: string;
  domain: DomainMode;
  imageUrl: string | null;
  itWikiTitle: string | null;
  enWikiTitle: string | null;
  sourceUrl: string;
  attributes: RawAttribute[];
}

// Disambiguation, Wikimedia internal pages, scholarly articles to exclude from object search
const EXCLUDED_INSTANCE_QIDS = new Set([
  "Q4167410", // Wikimedia disambiguation page
  "Q4167836", // Wikimedia category
  "Q11266439", // Wikimedia template
  "Q13406463", // Wikimedia list article
  "Q13442814", // scholarly article
  "Q17329259", // encyclopedic article
  "Q22808320", // Wikimedia human name disambiguation
  "Q101352", // family name
  "Q202444", // given name
  "Q12308941", // male given name
  "Q11879590", // female given name
]);

// Curated high-value Wikidata properties covering virtually every comparable domain
const CURATED_PROPERTIES: Array<{ pid: string; label: string }> = [
  { pid: "P31", label: "Tipologia" },
  { pid: "P176", label: "Produttore" },
  { pid: "P178", label: "Sviluppatore" },
  { pid: "P1716", label: "Marchio" },
  { pid: "P50", label: "Autore" },
  { pid: "P57", label: "Regista" },
  { pid: "P123", label: "Editore" },
  { pid: "P495", label: "Paese d'origine" },
  { pid: "P17", label: "Stato" },
  { pid: "P30", label: "Continente" },
  { pid: "P36", label: "Capitale" },
  { pid: "P577", label: "Data di pubblicazione / uscita" },
  { pid: "P571", label: "Data di fondazione / inizio" },
  { pid: "P580", label: "Inizio produzione" },
  { pid: "P582", label: "Fine produzione" },
  { pid: "P2284", label: "Prezzo di listino (riferimento)" },
  { pid: "P306", label: "Sistema operativo" },
  { pid: "P880", label: "Processore (CPU)" },
  { pid: "P400", label: "Piattaforma" },
  { pid: "P277", label: "Linguaggio di programmazione" },
  { pid: "P275", label: "Licenza" },
  { pid: "P136", label: "Genere" },
  { pid: "P186", label: "Materiale principale" },
  { pid: "P462", label: "Colori" },
  { pid: "P2067", label: "Peso / Massa" },
  { pid: "P2043", label: "Lunghezza" },
  { pid: "P2049", label: "Larghezza" },
  { pid: "P2048", label: "Altezza" },
  { pid: "P2610", label: "Spessore" },
  { pid: "P2386", label: "Diametro" },
  { pid: "P3021", label: "Passo (interasse)" },
  { pid: "P2234", label: "Volume / Capacità" },
  { pid: "P1083", label: "Capienza massima" },
  { pid: "P2109", label: "Potenza nominale" },
  { pid: "P2052", label: "Velocità massima" },
  { pid: "P2073", label: "Autonomia" },
  { pid: "P1082", label: "Popolazione" },
  { pid: "P2046", label: "Superficie" },
  { pid: "P2044", label: "Altitudine" },
  { pid: "P38", label: "Valuta" },
  { pid: "P37", label: "Lingua ufficiale" },
  { pid: "P421", label: "Fuso orario" },
  { pid: "P2131", label: "PIL nominale" },
  { pid: "P2132", label: "PIL pro capite" },
  { pid: "P1081", label: "Indice di sviluppo umano (HDI)" },
  { pid: "P2250", label: "Aspettativa di vita" },
  { pid: "P1104", label: "Numero di pagine" },
  { pid: "P2047", label: "Durata" },
  { pid: "P2130", label: "Costo / Budget" },
  { pid: "P2142", label: "Incasso (Box office)" },
  { pid: "P2146", label: "Periodo orbitale" },
  { pid: "P7015", label: "Gravità superficiale" },
  { pid: "P2076", label: "Temperatura" },
  { pid: "P141", label: "Stato di conservazione" },
  { pid: "P155", label: "Predecessore" },
  { pid: "P156", label: "Successore" },
  { pid: "P527", label: "Componenti / Ingredienti" },
  { pid: "P166", label: "Riconoscimenti" },
  { pid: "P1128", label: "Dipendenti" },
  { pid: "P2139", label: "Ricavi totali" },
];

const UNIT_SHORTCUTS: Record<string, string> = {
  Q41803: "g",
  Q11570: "kg",
  Q191118: "t",
  Q174789: "mm",
  Q174728: "cm",
  Q11573: "m",
  Q828224: "km",
  Q712226: "km²",
  Q25343: "m²",
  Q180154: "km/h",
  Q182429: "m/s",
  Q25236: "W",
  Q3320608: "kW",
  Q160857: "CV",
  Q7727: "min",
  Q25235: "h",
  Q11574: "s",
  Q573: "giorni",
  Q577: "anni",
  Q4917: "USD",
  Q4916: "EUR",
  Q8146: "JPY",
  Q25224: "GBP",
  Q218593: "pollici",
  Q11582: "L",
  Q233290: "mL",
  Q25267: "°C",
  Q11579: "K",
};

function pickLabel(labels?: Record<string, { value: string }>): string | undefined {
  if (!labels) return undefined;
  return (
    labels.it?.value ||
    labels.en?.value ||
    labels.mul?.value ||
    Object.values(labels)[0]?.value
  );
}

function inferDomainAndCategory(
  instanceLabels: string[],
  description: string
): { domain: DomainMode; category: string } {
  const instText = instanceLabels.join(" ").toLowerCase();
  const combined = `${instText} ${description}`.toLowerCase();

  // Check places first when clearly a city/country/region (prevents substring mismatches)
  if (/\b(città|city|comune|capitale|capital|metropoli|metropolis|megacity|municipality|prefettura|prefecture)\b/.test(instText)) {
    return { domain: "place", category: "Città" };
  }
  if (/\b(stato sovrano|sovereign state|country|nazione|isola|island|continente|montagna|lago|mare|fiume|parco)\b/.test(instText)) {
    return { domain: "place", category: "Luogo / Paese" };
  }

  if (/\b(smartphone|telefono|iphone|cellulare|mobile phone|phablet)\b/.test(combined)) {
    return { domain: "tech", category: "Smartphone" };
  }
  if (/\b(laptop|notebook|computer|macbook|tablet|ipad|personal computer)\b/.test(combined)) {
    return { domain: "tech", category: "Computer & Tablet" };
  }
  if (/\b(console|playstation|xbox|nintendo|videogame console|video game console)\b/.test(combined)) {
    return { domain: "tech", category: "Console" };
  }
  if (/\b(cuffie|headphones?|earbuds?|auricolari|speaker|altoparlante|microfono)\b/.test(combined)) {
    return { domain: "tech", category: "Audio" };
  }
  if (/\b(fotocamera|camera|mirrorless|reflex|obiettivo|lens|drone)\b/.test(combined)) {
    return { domain: "tech", category: "Fotografia" };
  }
  if (/\b(automobile|autovettura|auto|car|veicolo|vehicle|berlina|sedan|suv|motocicletta|motorcycle|scooter|bicicletta|aereo|aircraft|treno|nave)\b/.test(combined)) {
    return { domain: "auto", category: "Auto & Veicoli" };
  }
  if (/\b(città|city|comune|capitale|metropoli|municipality|regione|provincia)\b/.test(combined)) {
    return { domain: "place", category: "Città" };
  }
  if (/\b(stato sovrano|sovereign state|country|nazione|isola|island|continente|montagna|lago|mare|fiume|parco)\b/.test(combined)) {
    return { domain: "place", category: "Luogo / Paese" };
  }
  if (/\b(smartwatch|orologio|watch|televisore|television|monitor|processore|gpu|cpu|scheda video|software|linguaggio di programmazione|programming language|sistema operativo|applicazione|browser)\b/.test(combined)) {
    return { domain: "tech", category: "Tecnologia" };
  }
  if (/\b(alimento|food|cibo|formaggio|cheese|bevanda|drink|beverage|crema|cioccolato|pasta|vino|wine|birra|beer|caffè|coffee|dolce|piatto|dish|frutto)\b/.test(combined)) {
    return { domain: "food", category: "Alimento" };
  }
  if (/\b(film|movie|serie tv|television series|libro|book|romanzo|novel|videogioco|video game|album|canzone|fumetto|manga|anime)\b/.test(combined)) {
    return { domain: "media", category: "Cultura & Media" };
  }
  if (/\b(pianeta|planet|stella|star|satellite|galassia|elemento chimico)\b/.test(combined)) {
    return { domain: "general", category: "Scienza" };
  }
  if (/\b(strumento musicale|musical instrument)\b/.test(combined)) {
    return { domain: "general", category: "Strumento Musicale" };
  }
  if (/\b(azienda|company|impresa|società|business|marchio|brand)\b/.test(combined)) {
    return { domain: "general", category: "Azienda / Brand" };
  }

  const firstInst = instanceLabels[0];
  const capitalized = firstInst
    ? firstInst.charAt(0).toUpperCase() + firstInst.slice(1)
    : "Oggetto";
  return { domain: "general", category: capitalized.slice(0, 28) };
}

function getBestClaim(claims: WbClaim[] | undefined): WbClaim[] {
  if (!claims || claims.length === 0) return [];
  const preferred = claims.filter((c) => c.rank === "preferred" && c.mainsnak?.snaktype === "value");
  if (preferred.length > 0) return preferred;
  const normal = claims.filter((c) => c.rank !== "deprecated" && c.mainsnak?.snaktype === "value");
  return normal.length > 0 ? normal : [];
}

function getMostRecentClaim(claims: WbClaim[]): WbClaim {
  if (claims.length <= 1) return claims[0];
  // Sort by point-in-time qualifier P585 descending if available
  const scored = claims.map((c) => {
    const p585 = c.qualifiers?.P585?.[0]?.datavalue?.value as { time?: string } | undefined;
    const t = p585?.time ?? "";
    return { c, t };
  });
  scored.sort((a, b) => (a.t < b.t ? 1 : a.t > b.t ? -1 : 0));
  return scored[0].c;
}

function formatWikidataTime(timeStr: string, precision?: number): string {
  const match = timeStr.match(/^([+-]?\d+)-(\d{2})-(\d{2})/);
  if (!match) return timeStr;
  const yearNum = Number.parseInt(match[1], 10);
  const yearStr = yearNum < 0 ? `${Math.abs(yearNum)} a.C.` : `${yearNum}`;
  if (precision !== undefined && precision <= 9) return yearStr;
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const monthsIt = [
    "",
    "gennaio",
    "febbraio",
    "marzo",
    "aprile",
    "maggio",
    "giugno",
    "luglio",
    "agosto",
    "settembre",
    "ottobre",
    "novembre",
    "dicembre",
  ];
  if (precision === 10 || day === 0) {
    return month >= 1 && month <= 12 ? `${monthsIt[month]} ${yearStr}` : yearStr;
  }
  if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
    return `${day} ${monthsIt[month]} ${yearStr}`;
  }
  return yearStr;
}

function formatItalianNumber(n: number): string {
  if (!Number.isFinite(n)) return String(n);
  if (Math.abs(n) >= 1_000_000_000) {
    return `${(n / 1_000_000_000).toLocaleString("it-IT", { maximumFractionDigits: 2 })} miliardi`;
  }
  if (Number.isInteger(n)) {
    return n.toLocaleString("it-IT");
  }
  return n.toLocaleString("it-IT", { maximumFractionDigits: 2 });
}

export async function resolveCommonsThumbnails(
  fileNames: string[],
  width = 800
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  const unique = [...new Set(fileNames.filter(Boolean))].slice(0, 20);
  if (unique.length === 0) return map;

  const titles = unique.map((f) => `File:${f}`).join("|");
  const url =
    `https://commons.wikimedia.org/w/api.php?action=query&titles=${encodeURIComponent(titles)}` +
    `&prop=imageinfo&iiprop=url|mime&iiurlwidth=${width}&format=json`;

  const data = await fetchJsonSafe<CommonsImageInfoResponse>(url, 6000);
  for (const page of Object.values(data?.query?.pages ?? {})) {
    const info = page.imageinfo?.[0];
    if (!page.title || !info) continue;
    // Avoid SVG/PDF/audio where possible; thumburl is rasterized PNG/JPG for SVGs
    const finalUrl = info.thumburl || info.url;
    if (!finalUrl) continue;
    const rawName = page.title.replace(/^File:/, "").replace(/_/g, " ");
    map.set(rawName, finalUrl);
    map.set(rawName.replace(/ /g, "_"), finalUrl);
  }
  return map;
}

interface WdTextSearchResponse {
  query?: {
    search?: Array<{
      title: string;
      snippet?: string;
    }>;
  };
}

function scoreWikidataCandidate(
  query: string,
  name: string,
  description: string,
  instanceLabels: string[],
  hasItWiki: boolean,
  hasEnWiki: boolean,
  hasImage: boolean
): number {
  const q = query.toLowerCase().trim().replace(/\s+/g, " ");
  const qTokens = q.split(/\s+/).filter((t) => t.length >= 1);
  const nLower = name.toLowerCase();
  const dLower = description.toLowerCase();
  const instLower = instanceLabels.join(" ").toLowerCase();
  const hay = `${nLower} ${dLower} ${instLower}`;

  let score = 0;
  if (nLower === q) score += 130;
  else if (nLower.startsWith(q)) score += 70;
  else if (nLower.includes(q)) score += 35;

  let matched = 0;
  let yearTokens = 0;
  let yearMatched = 0;
  for (const tok of qTokens) {
    if (hay.includes(tok)) {
      matched += 1;
    }
    if (/^(19|20)\d{2}$/.test(tok)) {
      yearTokens += 1;
      if (hay.includes(tok)) yearMatched += 1;
    }
  }

  if (qTokens.length > 0) {
    score += matched * 14;
    if (matched === qTokens.length) score += 45;
  }

  if (yearTokens > 0) {
    if (yearMatched === yearTokens) score += 50;
    else if (yearMatched === 0) score -= 25;
  }

  // Extra boost when key tokens appear directly in label
  const nameTokenHits = qTokens.filter((t) => nLower.includes(t)).length;
  score += nameTokenHits * 6;

  if (hasItWiki) score += 14;
  if (hasEnWiki) score += 16;
  if (hasImage) score += 8;
  if (description) score += 5;
  // Prefer concrete instances over generic categories/lists in many cases
  if (/disambiguation|categoria|category|list of/i.test(description)) score -= 40;

  return score;
}

export async function searchWikidata(
  query: string,
  limit = 7
): Promise<SearchCandidate[]> {
  const q = query.trim();
  if (!q) return [];

  const [itRes, enRes, fullTextRes] = await Promise.all([
    fetchJsonSafe<WbSearchResult>(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=it&uselang=it&format=json&limit=${Math.max(limit, 6)}`,
      6500
    ),
    fetchJsonSafe<WbSearchResult>(
      `https://www.wikidata.org/w/api.php?action=wbsearchentities&search=${encodeURIComponent(q)}&language=en&uselang=en&format=json&limit=${Math.max(limit, 8)}`,
      6500
    ),
    fetchJsonSafe<WdTextSearchResponse>(
      `https://www.wikidata.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(q)}&srnamespace=0&srlimit=${Math.max(limit, 8)}&format=json`,
      6500
    ),
  ]);

  const orderedIds: string[] = [];
  const seen = new Set<string>();
  const rawDescMap = new Map<string, { label?: string; desc?: string }>();

  const pushId = (id: string | undefined, label?: string, desc?: string) => {
    if (!id || !/^Q\d+$/.test(id) || seen.has(id)) return;
    seen.add(id);
    orderedIds.push(id);
    rawDescMap.set(id, { label, desc });
  };

  // Prioritize entity-search results, then add full-text CirrusSearch matches (critical for queries like "MacBook Pro 2015")
  for (const item of [...(enRes?.search ?? []), ...(itRes?.search ?? [])]) {
    pushId(item.id, item.label, item.description);
  }
  for (const item of fullTextRes?.query?.search ?? []) {
    pushId(item.title);
  }

  const limitedIds = orderedIds.slice(0, 18);
  if (limitedIds.length === 0) return [];

  const entitiesRes = await fetchJsonSafe<WbGetEntitiesResponse>(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${limitedIds.join("|")}&props=labels|descriptions|claims|sitelinks&languages=it|en|mul&languagefallback=1&sitefilter=itwiki|enwiki&format=json`,
    7000
  );

  const entityMap = entitiesRes?.entities ?? {};
  const fileNames: string[] = [];
  const candidateEntities: Array<{ id: string; entity: WbEntity; p18?: string; p31Ids: string[] }> = [];
  const p31ToResolve = new Set<string>();

  for (const id of limitedIds) {
    const ent = entityMap[id];
    if (!ent) continue;

    const p31Claims = getBestClaim(ent.claims?.P31);
    const p31Ids = p31Claims
      .map((c) => (c.mainsnak?.datavalue?.value as { id?: string } | undefined)?.id)
      .filter((x): x is string => Boolean(x));

    if (p31Ids.some((pid) => EXCLUDED_INSTANCE_QIDS.has(pid))) continue;

    const descIt = ent.descriptions?.it?.value ?? "";
    const descEn = ent.descriptions?.en?.value ?? "";
    const rawDesc = rawDescMap.get(id)?.desc ?? "";
    if (/disambigua/i.test(descIt) || /disambiguation/i.test(descEn) || /disambiguation/i.test(rawDesc)) continue;

    // Require at least some real description or sitelink to avoid noisy stub QIDs
    const hasSitelink = Boolean(ent.sitelinks?.itwiki || ent.sitelinks?.enwiki);
    if (!hasSitelink && !descIt && !descEn && !rawDesc) continue;

    p31Ids.slice(0, 2).forEach((pid) => p31ToResolve.add(pid));

    const p18Claim = getBestClaim(ent.claims?.P18)[0];
    const p18 =
      typeof p18Claim?.mainsnak?.datavalue?.value === "string"
        ? p18Claim.mainsnak.datavalue.value
        : undefined;
    if (p18) fileNames.push(p18);

    candidateEntities.push({ id, entity: ent, p18, p31Ids });
  }

  // Resolve P31 labels & thumbnail images in parallel
  const p31IdsArr = [...p31ToResolve].slice(0, 30);
  const [p31LabelsRes, thumbsMap] = await Promise.all([
    p31IdsArr.length > 0
      ? fetchJsonSafe<WbGetEntitiesResponse>(
          `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${p31IdsArr.join("|")}&props=labels&languages=it|en|mul&languagefallback=1&format=json`,
          5500
        )
      : Promise.resolve(null),
    resolveCommonsThumbnails(fileNames, 240),
  ]);

  const p31LabelMap = new Map<string, string>();
  for (const [qid, e] of Object.entries(p31LabelsRes?.entities ?? {})) {
    const lbl = pickLabel(e.labels);
    if (lbl) p31LabelMap.set(qid, lbl);
  }

  const results: Array<SearchCandidate & { _score: number }> = [];

  for (const { id, entity, p18, p31Ids } of candidateEntities) {
    const name =
      pickLabel(entity.labels) ||
      entity.sitelinks?.itwiki?.title ||
      entity.sitelinks?.enwiki?.title ||
      rawDescMap.get(id)?.label ||
      id;
    const description =
      entity.descriptions?.it?.value ||
      entity.descriptions?.en?.value ||
      rawDescMap.get(id)?.desc ||
      "";
    const instanceLabels = p31Ids
      .map((pid) => p31LabelMap.get(pid))
      .filter((x): x is string => Boolean(x));

    const { domain, category } = inferDomainAndCategory(instanceLabels, description);
    const hasItWiki = Boolean(entity.sitelinks?.itwiki);
    const hasEnWiki = Boolean(entity.sitelinks?.enwiki);
    const imageUrl = p18 ? thumbsMap.get(p18) ?? thumbsMap.get(p18.replace(/ /g, "_")) ?? null : null;

    const score = scoreWikidataCandidate(q, name, description, instanceLabels, hasItWiki, hasEnWiki, Boolean(imageUrl));

    results.push({
      sourceKey: `wd:${id}`,
      sourceType: "wikidata",
      wikidataId: id,
      wikiTitle: entity.sitelinks?.itwiki?.title ?? entity.sitelinks?.enwiki?.title ?? null,
      wikiLang: entity.sitelinks?.itwiki ? "it" : entity.sitelinks?.enwiki ? "en" : null,
      name,
      description: description || category,
      category,
      domain,
      imageUrl,
      sourceUrl: `https://www.wikidata.org/wiki/${id}`,
      sourceLabel: hasItWiki || hasEnWiki ? "Wikidata · Wikipedia" : "Wikidata",
      _score: score,
    });
  }

  results.sort((a, b) => b._score - a._score);
  return results.slice(0, limit).map(({ _score: _, ...rest }) => rest);
}

export async function fetchWikidataEntityDetails(
  qid: string
): Promise<WikidataEntityData | null> {
  const cleanQid = qid.trim().toUpperCase();
  if (!/^Q\d+$/.test(cleanQid)) return null;

  const url =
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${cleanQid}` +
    `&props=labels|descriptions|claims|sitelinks&languages=it|en|mul&languagefallback=1&sitefilter=itwiki|enwiki&format=json`;

  const res = await fetchJsonSafe<WbGetEntitiesResponse>(url, 8500);
  const entity = res?.entities?.[cleanQid];
  if (!entity || !entity.id) return null;

  const itWikiTitle = entity.sitelinks?.itwiki?.title ?? null;
  const enWikiTitle = entity.sitelinks?.enwiki?.title ?? null;
  const nameEn = entity.labels?.en?.value || entity.labels?.mul?.value;
  const rawName = pickLabel(entity.labels) || itWikiTitle || enWikiTitle || cleanQid;
  // Normalize Wikipedia's capitalized "IPhone" -> "iPhone" / "IPad" -> "iPad"
  const name = rawName.replace(/^IPhone\b/, "iPhone").replace(/^IPad\b/, "iPad").replace(/^IMac\b/, "iMac");
  const originalName = nameEn && nameEn !== name ? nameEn : null;
  const description =
    entity.descriptions?.it?.value || entity.descriptions?.en?.value || "";
  const sourceUrl = `https://www.wikidata.org/wiki/${cleanQid}`;

  // Collect all referenced QIDs (entity values & units) to resolve labels in one batch
  const qidsToResolve = new Set<string>();
  const claimsByPid = new Map<string, WbClaim[]>();

  for (const { pid } of CURATED_PROPERTIES) {
    const valid = getBestClaim(entity.claims?.[pid]);
    if (valid.length === 0) continue;

    // For quantitative metrics like population, GDP, HDI, take most recent single value
    const singleRecent = new Set(["P1082", "P2131", "P2132", "P1081", "P2250", "P1128", "P2139"]);
    const selected = singleRecent.has(pid) ? [getMostRecentClaim(valid)] : valid.slice(0, 4);
    claimsByPid.set(pid, selected);

    for (const c of selected) {
      const dv = c.mainsnak?.datavalue;
      if (!dv) continue;
      if (dv.type === "wikibase-entityid") {
        const refId = (dv.value as { id?: string } | undefined)?.id;
        if (refId) qidsToResolve.add(refId);
      } else if (dv.type === "quantity") {
        const unitUri = (dv.value as { unit?: string } | undefined)?.unit ?? "";
        const m = unitUri.match(/\/(Q\d+)$/);
        if (m && !UNIT_SHORTCUTS[m[1]]) {
          qidsToResolve.add(m[1]);
        }
      }
    }
  }

  // P18 image
  const p18Claim = getBestClaim(entity.claims?.P18)[0];
  const p18File =
    typeof p18Claim?.mainsnak?.datavalue?.value === "string"
      ? p18Claim.mainsnak.datavalue.value
      : null;

  const resolveIdsArr = [...qidsToResolve].slice(0, 50);
  const [labelsRes, thumbsMap] = await Promise.all([
    resolveIdsArr.length > 0
      ? fetchJsonSafe<WbGetEntitiesResponse>(
          `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${resolveIdsArr.join("|")}&props=labels&languages=it|en|mul&languagefallback=1&format=json`,
          6500
        )
      : Promise.resolve(null),
    p18File ? resolveCommonsThumbnails([p18File], 900) : Promise.resolve(new Map<string, string>()),
  ]);

  const labelMap = new Map<string, string>();
  for (const [id, ent] of Object.entries(labelsRes?.entities ?? {})) {
    const lbl = pickLabel(ent.labels);
    if (lbl) labelMap.set(id, lbl);
  }

  const attributes: RawAttribute[] = [];
  const instanceLabels: string[] = [];

  for (const { pid, label } of CURATED_PROPERTIES) {
    const selected = claimsByPid.get(pid);
    if (!selected || selected.length === 0) continue;

    const formattedValues: string[] = [];
    let firstNum: number | null = null;
    let firstUnit: string | null = null;

    for (const c of selected) {
      const dv = c.mainsnak?.datavalue;
      if (!dv) continue;

      if (dv.type === "wikibase-entityid") {
        const refId = (dv.value as { id?: string } | undefined)?.id;
        if (refId) {
          const resolved = labelMap.get(refId);
          if (resolved) {
            formattedValues.push(resolved);
            if (pid === "P31") instanceLabels.push(resolved);
          }
        }
      } else if (dv.type === "quantity") {
        const qVal = dv.value as { amount?: string; unit?: string } | undefined;
        if (qVal?.amount) {
          const amountNum = Number.parseFloat(qVal.amount);
          if (Number.isFinite(amountNum)) {
            const unitMatch = (qVal.unit ?? "").match(/\/(Q\d+)$/);
            const unitQid = unitMatch?.[1];
            const unitStr = unitQid
              ? UNIT_SHORTCUTS[unitQid] ?? labelMap.get(unitQid) ?? ""
              : "";
            const numFormatted = formatItalianNumber(amountNum);
            const p585 = c.qualifiers?.P585?.[0]?.datavalue?.value as { time?: string } | undefined;
            const yearNote = p585?.time ? p585.time.match(/^\+?(\d{4})/)?.[1] : null;
            const text = `${numFormatted}${unitStr ? ` ${unitStr}` : ""}${
              yearNote && pid === "P1082" ? ` (${yearNote})` : ""
            }`;
            formattedValues.push(text);
            if (firstNum === null) {
              firstNum = amountNum;
              firstUnit = unitStr || null;
            }
          }
        }
      } else if (dv.type === "time") {
        const tVal = dv.value as { time?: string; precision?: number } | undefined;
        if (tVal?.time) {
          formattedValues.push(formatWikidataTime(tVal.time, tVal.precision));
        }
      } else if (dv.type === "string") {
        if (typeof dv.value === "string" && dv.value.trim()) {
          formattedValues.push(dv.value.trim());
        }
      } else if (dv.type === "monolingualtext") {
        const mVal = dv.value as { text?: string } | undefined;
        if (mVal?.text) formattedValues.push(mVal.text);
      }
    }

    const uniqueVals = [...new Set(formattedValues)].slice(0, 4);
    if (uniqueVals.length === 0) continue;

    attributes.push({
      key: `wd_${pid.toLowerCase()}`,
      label,
      value: uniqueVals.join(", "),
      source: `Wikidata (${cleanQid})`,
      sourceType: "wikidata",
      sourceUrl,
      numericValue: firstNum,
      unit: firstUnit,
    });
  }

  const { domain, category } = inferDomainAndCategory(instanceLabels, description);
  const imageUrl = p18File
    ? thumbsMap.get(p18File) ?? thumbsMap.get(p18File.replace(/ /g, "_")) ?? null
    : null;

  return {
    qid: cleanQid,
    name,
    originalName,
    description,
    category,
    domain,
    imageUrl,
    itWikiTitle,
    enWikiTitle,
    sourceUrl,
    attributes,
  };
}
