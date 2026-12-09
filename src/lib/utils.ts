import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ComparisonDimension } from "./types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const SLOT_THEMES = [
  {
    letter: "A",
    name: "Oggetto A",
    color: "#3B49DF",
    colorRgb: "59, 73, 223",
    softBg: "#EEF0FF",
    border: "#C9CFFF",
    text: "#2A36B8",
    badgeBg: "bg-[#EEF0FF] text-[#2A36B8] border-[#C9CFFF]",
    ring: "ring-[#3B49DF]/25",
    dot: "bg-[#3B49DF]",
  },
  {
    letter: "B",
    name: "Oggetto B",
    color: "#0D9468",
    colorRgb: "13, 148, 104",
    softBg: "#E7F7F1",
    border: "#A9E5CE",
    text: "#096E4D",
    badgeBg: "bg-[#E7F7F1] text-[#096E4D] border-[#A9E5CE]",
    ring: "ring-[#0D9468]/25",
    dot: "bg-[#0D9468]",
  },
  {
    letter: "C",
    name: "Oggetto C",
    color: "#C85A17",
    colorRgb: "200, 90, 23",
    softBg: "#FEF0E6",
    border: "#F6C8A9",
    text: "#9A410C",
    badgeBg: "bg-[#FEF0E6] text-[#9A410C] border-[#F6C8A9]",
    ring: "ring-[#C85A17]/25",
    dot: "bg-[#C85A17]",
  },
] as const;

export function getSlotTheme(index: number) {
  return SLOT_THEMES[index % SLOT_THEMES.length];
}

export function proxyImageUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl || typeof rawUrl !== "string") return null;
  const trimmed = rawUrl.trim();
  if (!trimmed.startsWith("https://") && !trimmed.startsWith("http://")) return null;
  return `/api/image?url=${encodeURIComponent(trimmed)}`;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function computeWeightedScores(
  entityIds: string[],
  dimensions: ComparisonDimension[],
  customWeights?: Record<string, number>
): Record<string, number> {
  const result: Record<string, number> = {};
  if (dimensions.length === 0) {
    for (const id of entityIds) result[id] = 0;
    return result;
  }

  for (const id of entityIds) {
    let weightedSum = 0;
    let weightTotal = 0;
    for (const dim of dimensions) {
      const w = Math.max(0, customWeights?.[dim.id] ?? dim.weight ?? 5);
      const s = dim.scores[id];
      if (typeof s === "number" && Number.isFinite(s) && w > 0) {
        weightedSum += s * w;
        weightTotal += w;
      }
    }
    result[id] = weightTotal > 0 ? Math.round((weightedSum / weightTotal) * 10) / 10 : 0;
  }
  return result;
}

export function formatItalianDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("it-IT", {
      day: "numeric",
      month: "short",
      year: "numeric",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatItalianDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("it-IT", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatProviderLabel(provider: string, model?: string): string {
  switch (provider) {
    case "pollinations":
      return `AI Gratuita · Pollinations (${model || "openai-fast"})`;
    case "groq":
      return `AI · Groq (${model || "llama-3.3-70b"})`;
    case "gemini":
      return `AI · Google Gemini (${model || "gemini-2.0-flash"})`;
    case "openrouter":
      return `AI · OpenRouter (${model || "free"})`;
    case "openai":
      return `AI · OpenAI (${model || "gpt-4o-mini"})`;
    case "llm7":
      return `AI Gratuita · LLM7 (${model || "default"})`;
    default:
      return "Motore Analitico Multi-Criterio (Dati Reali)";
  }
}

export function getDomainLabel(domain: string): string {
  switch (domain) {
    case "tech":
      return "Tech & Dispositivi";
    case "auto":
      return "Auto & Motori";
    case "place":
      return "Città & Luoghi";
    case "food":
      return "Alimenti & Bevande";
    case "media":
      return "Libri, Film & Cultura";
    default:
      return "Universale";
  }
}

export function extractFirstNumber(text: string): number | null {
  if (!text) return null;
  const cleaned = text.replace(/\u00a0/g, " ").trim();
  // Match standard number formats with optional thousand separators
  const match = cleaned.match(/-?\d{1,3}(?:[.,\s]\d{3})*(?:[.,]\d+)?|-?\d+(?:[.,]\d+)?/);
  if (!match) return null;
  let numStr = match[0].replace(/\s+/g, "");

  // Handle European vs US decimal/thousand separators
  if (numStr.includes(",") && numStr.includes(".")) {
    if (numStr.lastIndexOf(",") > numStr.lastIndexOf(".")) {
      numStr = numStr.replace(/\./g, "").replace(",", ".");
    } else {
      numStr = numStr.replace(/,/g, "");
    }
  } else if (numStr.includes(",")) {
    const parts = numStr.split(",");
    if (parts.length === 2 && parts[1].length <= 2) {
      numStr = numStr.replace(",", ".");
    } else if (parts.every((p, idx) => idx === 0 || p.length === 3)) {
      numStr = numStr.replace(/,/g, "");
    } else {
      numStr = numStr.replace(",", ".");
    }
  } else if (numStr.includes(".")) {
    const parts = numStr.split(".");
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3 && Number(parts[0]) >= 1)) {
      // e.g. 1.287.360 or 2.860
      if (parts.length > 2) {
        numStr = numStr.replace(/\./g, "");
      }
    }
  }

  const parsed = Number.parseFloat(numStr);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Unità di misura supportate per il confronto numerico.
 * Ogni unità viene ricondotta a una dimensione omogenea e a un fattore di scala,
 * così che "1 kg" e "1000 g" risultino equivalenti (e non vinca il numero più grande).
 */
const UNIT_TABLE: Record<string, { dimension: string; factor: number }> = {
  // massa (base: grammi)
  mg: { dimension: "mass", factor: 0.001 },
  g: { dimension: "mass", factor: 1 },
  gr: { dimension: "mass", factor: 1 },
  gm: { dimension: "mass", factor: 1 },
  grammi: { dimension: "mass", factor: 1 },
  grammo: { dimension: "mass", factor: 1 },
  hg: { dimension: "mass", factor: 100 },
  kg: { dimension: "mass", factor: 1000 },
  kilogrammi: { dimension: "mass", factor: 1000 },
  t: { dimension: "mass", factor: 1_000_000 },
  tonnellate: { dimension: "mass", factor: 1_000_000 },
  lb: { dimension: "mass", factor: 453.59237 },
  libbre: { dimension: "mass", factor: 453.59237 },
  oz: { dimension: "mass", factor: 28.349523 },
  // lunghezza (base: millimetri)
  mm: { dimension: "length", factor: 1 },
  cm: { dimension: "length", factor: 10 },
  dm: { dimension: "length", factor: 100 },
  m: { dimension: "length", factor: 1000 },
  metri: { dimension: "length", factor: 1000 },
  km: { dimension: "length", factor: 1_000_000 },
  pollici: { dimension: "length", factor: 25.4 },
  inch: { dimension: "length", factor: 25.4 },
  in: { dimension: "length", factor: 25.4 },
  ft: { dimension: "length", factor: 304.8 },
  piedi: { dimension: "length", factor: 304.8 },
  mi: { dimension: "length", factor: 1_609_344 },
  mile: { dimension: "length", factor: 1_609_344 },
  miles: { dimension: "length", factor: 1_609_344 },
  miglio: { dimension: "length", factor: 1_609_344 },
  miglia: { dimension: "length", factor: 1_609_344 },
  // superficie (base: m²)
  m2: { dimension: "area", factor: 1 },
  mq: { dimension: "area", factor: 1 },
  cm2: { dimension: "area", factor: 0.0001 },
  km2: { dimension: "area", factor: 1_000_000 },
  ha: { dimension: "area", factor: 10_000 },
  ettari: { dimension: "area", factor: 10_000 },
  // volume (base: millilitri)
  ml: { dimension: "volume", factor: 1 },
  cl: { dimension: "volume", factor: 10 },
  dl: { dimension: "volume", factor: 100 },
  l: { dimension: "volume", factor: 1000 },
  lt: { dimension: "volume", factor: 1000 },
  litri: { dimension: "volume", factor: 1000 },
  cc: { dimension: "volume", factor: 1 },
  cm3: { dimension: "volume", factor: 1 },
  m3: { dimension: "volume", factor: 1_000_000 },
  // potenza (base: watt)
  w: { dimension: "power", factor: 1 },
  watt: { dimension: "power", factor: 1 },
  kw: { dimension: "power", factor: 1000 },
  mw: { dimension: "power", factor: 1_000_000 },
  cv: { dimension: "power", factor: 735.49875 },
  cavalli: { dimension: "power", factor: 735.49875 },
  hp: { dimension: "power", factor: 745.699872 },
  // velocità (base: km/h)
  "km/h": { dimension: "speed", factor: 1 },
  kmh: { dimension: "speed", factor: 1 },
  kph: { dimension: "speed", factor: 1 },
  mph: { dimension: "speed", factor: 1.609344 },
  "m/s": { dimension: "speed", factor: 3.6 },
  // tempo (base: secondi)
  s: { dimension: "time", factor: 1 },
  sec: { dimension: "time", factor: 1 },
  secondi: { dimension: "time", factor: 1 },
  min: { dimension: "time", factor: 60 },
  minuti: { dimension: "time", factor: 60 },
  h: { dimension: "time", factor: 3600 },
  ore: { dimension: "time", factor: 3600 },
  giorni: { dimension: "time", factor: 86_400 },
  // dati digitali (base: GB)
  b: { dimension: "data", factor: 1e-9 },
  kb: { dimension: "data", factor: 1e-6 },
  mb: { dimension: "data", factor: 0.001 },
  gb: { dimension: "data", factor: 1 },
  tb: { dimension: "data", factor: 1000 },
  // energia (base: kcal)
  kcal: { dimension: "energy", factor: 1 },
  kj: { dimension: "energy", factor: 0.2390057 },
  wh: { dimension: "energy", factor: 0.860421 },
  // carica elettrica (base: mAh)
  mah: { dimension: "charge", factor: 1 },
  ah: { dimension: "charge", factor: 1000 },
  // frequenza (base: Hz)
  hz: { dimension: "frequency", factor: 1 },
  khz: { dimension: "frequency", factor: 1000 },
  ghz: { dimension: "frequency", factor: 1_000_000 },
  // risoluzione fotografica (base: megapixel)
  mp: { dimension: "resolution", factor: 1 },
};

export function normalizeUnitKey(unit?: string | null): string {
  if (!unit) return "";
  return unit
    .toString()
    .toLowerCase()
    .replace(/²/g, "2")
    .replace(/³/g, "3")
    .replace(/\s+/g, "")
    .replace(/[.,;:]+$/g, "")
    .trim();
}

export interface BaseMeasure {
  value: number;
  dimension: string;
}

/**
 * Converte un valore con unità in una misura normalizzata confrontabile.
 * Unità sconosciute restano confrontabili solo con la stessa identica unità.
 */
export function toBaseMeasure(
  value: number | null | undefined,
  unit?: string | null
): BaseMeasure | null {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const key = normalizeUnitKey(unit);
  if (!key) return { value, dimension: "plain" };
  const known = UNIT_TABLE[key];
  if (known) return { value: value * known.factor, dimension: known.dimension };
  return { value, dimension: `unit:${key}` };
}

/**
 * Confronta due misure omogenee: 1 se a > b, -1 se a < b, 0 se equivalenti
 * (entro una tolleranza dello 0,5%), null se non confrontabili.
 */
export function compareMeasures(a: BaseMeasure | null, b: BaseMeasure | null): number | null {
  if (!a || !b || a.dimension !== b.dimension) return null;
  const tolerance = Math.max(Math.abs(a.value), Math.abs(b.value)) * 0.005;
  if (Math.abs(a.value - b.value) <= tolerance) return 0;
  return a.value > b.value ? 1 : -1;
}

export function getInitials(name: string): string {
  const words = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "K";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}
