import type { DomainMode } from "@/lib/types";

export interface CatalogCategory {
  slug: string;
  name: string;
  wikidataClassId: string;
  domain: DomainMode;
  description: string;
  /** Classi Wikidata dei "modelli" (es. smartphone model) da includere nell'ingestione. */
  modelClassIds?: string[];
}

/**
 * Categorie del catalogo prodotti. Ogni categoria è un sottoalbero di Wikidata
 * (istanze dirette + sottoclassi della classe indicata) e viene popolata dal
 * comando `npm run db:ingest`.
 */
export const CATALOG_CATEGORIES: CatalogCategory[] = [
  {
    slug: "smartphone",
    name: "Smartphone",
    wikidataClassId: "Q22645",
    domain: "tech",
    description: "Telefoni cellulari intelligenti di ogni produttore.",
    modelClassIds: ["Q19723451"],
  },
  {
    slug: "notebook",
    name: "Notebook",
    wikidataClassId: "Q3962",
    domain: "tech",
    description: "Computer portatili e notebook.",
  },
  {
    slug: "tablet",
    name: "Tablet",
    wikidataClassId: "Q155972",
    domain: "tech",
    description: "Tablet e computer con schermo tattile.",
  },
  {
    slug: "cuffie",
    name: "Cuffie",
    wikidataClassId: "Q186819",
    domain: "tech",
    description: "Cuffie e auricolari con e senza cancellazione del rumore.",
    modelClassIds: ["Q127604337"],
  },
  {
    slug: "console",
    name: "Console da gioco",
    wikidataClassId: "Q8076",
    domain: "tech",
    description: "Console domestiche e portatili.",
    modelClassIds: ["Q56682555"],
  },
  {
    slug: "televisori",
    name: "Televisori",
    wikidataClassId: "Q8075",
    domain: "tech",
    description: "Apparecchi televisivi.",
    modelClassIds: ["Q109796918"],
  },
  {
    slug: "smartwatch",
    name: "Smartwatch",
    wikidataClassId: "Q5362345",
    domain: "tech",
    description: "Orologi intelligenti e wearable.",
    modelClassIds: ["Q19799938"],
  },
  {
    slug: "fotocamere",
    name: "Fotocamere",
    wikidataClassId: "Q62927",
    domain: "tech",
    description: "Fotocamere digitali compatte, mirrorless e reflex.",
    modelClassIds: ["Q20741022"],
  },
  {
    slug: "altoparlanti",
    name: "Altoparlanti",
    wikidataClassId: "Q570",
    domain: "tech",
    description: "Diffusori e casse acustiche.",
  },
  {
    slug: "monitor",
    name: "Monitor",
    wikidataClassId: "Q5290",
    domain: "tech",
    description: "Monitor e display per computer.",
    modelClassIds: ["Q136260412"],
  },
];

export function findCatalogCategory(slug: string): CatalogCategory | undefined {
  return CATALOG_CATEGORIES.find((c) => c.slug === slug);
}

export function categoryNameForSlug(slug: string): string {
  return findCatalogCategory(slug)?.name ?? slug;
}
