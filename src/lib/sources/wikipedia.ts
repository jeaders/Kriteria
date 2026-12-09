import * as cheerio from "cheerio";
import type { RawAttribute, SearchCandidate } from "@/lib/types";
import { extractFirstNumber } from "@/lib/utils";
import { fetchJsonSafe } from "./http";

interface WikiQueryResponse {
  query?: {
    search?: Array<{
      pageid: number;
      title: string;
      snippet: string;
    }>;
    pages?: Record<
      string,
      {
        pageid?: number;
        title?: string;
        missing?: boolean;
        extract?: string;
        fullurl?: string;
        pageprops?: {
          wikibase_item?: string;
        };
        thumbnail?: {
          source: string;
          width: number;
          height: number;
        };
      }
    >;
  };
}

interface WikiParseResponse {
  parse?: {
    title?: string;
    pageid?: number;
    text?: {
      "*"?: string;
    };
  };
}

export interface WikipediaArticleData {
  lang: "it" | "en";
  title: string;
  url: string;
  wikidataId: string | null;
  extract: string;
  imageUrl: string | null;
  attributes: RawAttribute[];
}

const IGNORED_LABEL_PATTERNS = [
  /^coordinate$/i,
  /^coordinates$/i,
  /^mappa/i,
  /^posizione$/i,
  /^website$/i,
  /^sito web$/i,
  /^sito$/i,
  /^modifica/i,
  /^voci correlate/i,
  /^note$/i,
  /^stemma$/i,
  /^gonfalone$/i,
  /^bandiera$/i,
  /^flag$/i,
  /^coat of arms$/i,
  /^seal$/i,
  /^logo$/i,
  /^firma$/i,
  /^signature$/i,
  /^patrono$/i,
  /^giorno festivo$/i,
  /^codice istat$/i,
  /^cod\.? catastale$/i,
  /^prefisso$/i,
  /^targa$/i,
  /^iso 3166/i,
  /^fips/i,
  /^gnis/i,
  /^pronunciation$/i,
  /^pronuncia$/i,
  /^sound$/i,
  /^audio$/i,
  /^soprannome/i,
  /^nickname/i,
  /^motto$/i,
  /^inno$/i,
  /^anthem$/i,
  /^nome abitanti$/i,
  /^demonym/i,
  /^altre informazioni$/i,
  /^localizzazione$/i,
  /^amministrazione$/i,
  /^territorio$/i,
  /^evoluzione/i,
  /^modelli correlati$/i,
  /^related$/i,
  /^references$/i,
  /^external links$/i,
  /^see also$/i,
  /^other names$/i,
  /^altri nomi$/i,
  /^codename$/i,
  /^nome in codice$/i,
  /^fcc id$/i,
  /^sar$/i,
  /^hearing aid/i,
  /^online services$/i,
];

function cleanCellText($: cheerio.CheerioAPI, el: ReturnType<cheerio.CheerioAPI>): string {
  const clone = el.clone();

  // Remove style, script, reference superscripts, hidden metadata, coordinates
  clone
    .find(
      "style, script, sup.reference, .reference, .noprint, .mw-editsection, .mw-empty-li, .geo-nondefault, .geo-multi-punct, .geo-microformat, .sortkey, .hatnote, .navbar, .infobox-below, .metadata, .sistersitebox, span[style*='display:none'], span[style*='display: none']"
    )
    .remove();

  // Convert list items and line breaks into clean readable separators
  clone.find("li").each((_, li) => {
    const $li = $(li);
    $li.append("; ");
  });
  clone.find("br").replaceWith("; ");
  clone.find("p").each((_, p) => {
    $(p).append("; ");
  });

  let text = clone.text();
  text = text
    .replace(/\u00a0/g, " ")
    .replace(/\[\d+\]/g, "")
    .replace(/\[[a-z]\]/gi, "")
    .replace(/\[nota\s*\d+\]/gi, "")
    .replace(/\[citazione necessaria\]/gi, "")
    .replace(/\[citation needed\]/gi, "")
    .replace(/\(\s*dettagli\s*\)/gi, "")
    .replace(/\s*;\s*;\s*/g, "; ")
    .replace(/\s*;\s*/g, " · ")
    .replace(/^\s*·\s*|\s*·\s*$/g, "")
    .replace(/\s+/g, " ")
    .replace(/\(\s*\)/g, "")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();

  // Remove trailing " · " and duplicate separators
  text = text.replace(/(?:\s*·\s*){2,}/g, " · ").replace(/^\s*·\s*|\s*·\s*$/g, "").trim();

  // Remove CSS leak fragments if any survived
  if (text.includes(".mw-parser-output") || text.includes("body.skin-")) {
    return "";
  }

  return text;
}

function cleanLabelText(raw: string): string {
  return raw
    .replace(/\u00a0/g, " ")
    .replace(/\[\d+\]/g, "")
    .replace(/\s+/g, " ")
    .replace(/^[•·\-–—:\s]+|[:\s]+$/g, "")
    .trim();
}

export async function searchWikipedia(
  query: string,
  lang: "it" | "en" = "it",
  limit = 5
): Promise<SearchCandidate[]> {
  const url =
    `https://${lang}.wikipedia.org/w/api.php?action=query&list=search` +
    `&srsearch=${encodeURIComponent(query)}&srnamespace=0&srlimit=${limit}&format=json`;

  const data = await fetchJsonSafe<WikiQueryResponse>(url, 6500);
  const items = data?.query?.search ?? [];
  if (items.length === 0) return [];

  const titles = items.map((i) => i.title).join("|");
  const detailsUrl =
    `https://${lang}.wikipedia.org/w/api.php?action=query&prop=pageimages|pageprops|info&inprop=url` +
    `&pithumbsize=320&titles=${encodeURIComponent(titles)}&format=json`;

  const details = await fetchJsonSafe<WikiQueryResponse>(detailsUrl, 6000);
  const pageByTitle = new Map<string, NonNullable<NonNullable<WikiQueryResponse["query"]>["pages"]>[string]>();
  for (const page of Object.values(details?.query?.pages ?? {})) {
    if (page.title && !page.missing) {
      pageByTitle.set(page.title, page);
    }
  }

  const results: SearchCandidate[] = [];
  for (const item of items) {
    const cleanSnippet = item.snippet
      .replace(/<[^>]+>/g, "")
      .replace(/&quot;/g, '"')
      .replace(/&#039;/g, "'")
      .replace(/&amp;/g, "&")
      .replace(/\s+/g, " ")
      .trim();

    if (/disambigua/i.test(item.title) || /may refer to/i.test(cleanSnippet)) continue;

    const page = pageByTitle.get(item.title);
    const qid = page?.pageprops?.wikibase_item ?? null;
    const articleUrl =
      page?.fullurl ??
      `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(item.title.replace(/ /g, "_"))}`;

    results.push({
      sourceKey: qid ? `wd:${qid}` : `wiki:${lang}:${item.title.replace(/ /g, "_")}`,
      sourceType: qid ? "wikidata" : "wikipedia",
      wikidataId: qid,
      wikiTitle: item.title,
      wikiLang: lang,
      name: item.title,
      description: cleanSnippet.slice(0, 140),
      category: lang === "it" ? "Voce Wikipedia" : "Wikipedia",
      domain: "general",
      imageUrl: page?.thumbnail?.source ?? null,
      sourceUrl: articleUrl,
      sourceLabel: lang === "it" ? "Wikipedia IT" : "Wikipedia EN",
    });
  }

  return results;
}

export async function fetchWikipediaArticle(
  title: string,
  lang: "it" | "en"
): Promise<WikipediaArticleData | null> {
  if (!title) return null;

  const queryUrl =
    `https://${lang}.wikipedia.org/w/api.php?action=query&prop=extracts|pageimages|pageprops|info` +
    `&inprop=url&exintro=1&explaintext=1&redirects=1&pithumbsize=900` +
    `&titles=${encodeURIComponent(title)}&format=json`;

  const parseUrl =
    `https://${lang}.wikipedia.org/w/api.php?action=parse&page=${encodeURIComponent(title)}` +
    `&section=0&prop=text&redirects=1&format=json`;

  const [queryData, parseData] = await Promise.all([
    fetchJsonSafe<WikiQueryResponse>(queryUrl, 8500),
    fetchJsonSafe<WikiParseResponse>(parseUrl, 9000),
  ]);

  const pages = Object.values(queryData?.query?.pages ?? {});
  const page = pages.find((p) => !p.missing && p.title);
  if (!page || !page.title) return null;

  const canonicalTitle = page.title;
  const articleUrl =
    page.fullurl ??
    `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(canonicalTitle.replace(/ /g, "_"))}`;
  const extract = (page.extract ?? "").replace(/\s+/g, " ").trim();
  const wikidataId = page.pageprops?.wikibase_item ?? null;
  let imageUrl = page.thumbnail?.source ?? null;

  const attributes: RawAttribute[] = [];
  const seenKeys = new Set<string>();
  const html = parseData?.parse?.text?.["*"] ?? "";

  if (html) {
    const $ = cheerio.load(html);

    // Fallback image from infobox if pageimages didn't return one
    if (!imageUrl) {
      const firstImg = $("table.infobox img, table.sinottico img")
        .filter((_, img) => {
          const w = Number($(img).attr("width") || 0);
          const src = $(img).attr("src") || "";
          return w >= 120 && !src.includes("Flag_of") && !src.includes("Icon") && !src.includes(".svg");
        })
        .first()
        .attr("src");
      if (firstImg) {
        imageUrl = firstImg.startsWith("//") ? `https:${firstImg}` : firstImg;
      }
    }

    // Parse primary infobox (English .infobox or Italian .sinottico)
    const infobox = $("table.infobox, table.sinottico").first();
    if (infobox.length > 0) {
      let currentSection = "";

      infobox.find("> tbody > tr, > tr").each((_, tr) => {
        const $tr = $(tr);
        const ths = $tr.children("th");
        const tds = $tr.children("td");

        // Section header row (single th spanning columns, no td)
        if (ths.length === 1 && tds.length === 0) {
          const secText = cleanLabelText(cleanCellText($, ths.first()));
          if (secText && secText.length < 40 && secText.toLowerCase() !== canonicalTitle.toLowerCase()) {
            currentSection = secText;
          }
          return;
        }

        // Standard key/value row
        if (ths.length >= 1 && tds.length >= 1) {
          const rawLabel = cleanLabelText(cleanCellText($, ths.first()));
          const value = cleanCellText($, tds.first());

          if (!rawLabel || !value) return;
          if (rawLabel.length < 2 || rawLabel.length > 52) return;
          if (value.length < 1 || value.length > 280) return;
          if (IGNORED_LABEL_PATTERNS.some((re) => re.test(rawLabel))) return;
          if (rawLabel.toLowerCase() === canonicalTitle.toLowerCase()) return;

          // Disambiguate generic labels like "Total", "Density", "Estimate", "Rank" using section header
          let label = rawLabel;
          const genericLabels = /^(total|totale|density|densità|estimate|stima|census|metro|urban|urbana|area|water|land|city|città|type|tipo|status|stato|date|data|per capita|pro capite|nominal|ppp|ppa|gdp|pil|summer|winter|max|min|width|height|length|weight)$/i;
          if (currentSection && genericLabels.test(rawLabel) && !currentSection.toLowerCase().includes(rawLabel.toLowerCase())) {
            const cleanedSec = currentSection.replace(/\([^)]*\)/g, "").trim();
            if (cleanedSec.length <= 24) {
              label = `${cleanedSec} (${rawLabel})`;
            }
          }

          const key = `wiki_${lang}_${label.toLowerCase().replace(/[^a-z0-9]+/g, "_")}`;
          if (seenKeys.has(key)) return;
          seenKeys.add(key);

          // Skip purely navigational or single-symbol values
          if (/^[\-–—?·]+$/.test(value)) return;

          const numericValue =
            /\d/.test(value) && value.length <= 60 ? extractFirstNumber(value) : null;

          attributes.push({
            key,
            label,
            value,
            source: lang === "it" ? "Wikipedia IT" : "Wikipedia EN",
            sourceType: lang === "it" ? "wikipedia_it" : "wikipedia_en",
            sourceUrl: articleUrl,
            numericValue,
          });
        }
      });
    }
  }

  // Filter out tiny SVG icons/maps as main photo when possible
  if (imageUrl && (imageUrl.includes("Flag_of_") || imageUrl.includes("Commons-logo") || imageUrl.includes("Question_book"))) {
    imageUrl = null;
  }

  return {
    lang,
    title: canonicalTitle,
    url: articleUrl,
    wikidataId,
    extract,
    imageUrl,
    attributes: attributes.slice(0, 42),
  };
}
