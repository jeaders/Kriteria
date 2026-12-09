export type DomainMode = "general" | "tech" | "auto" | "place" | "food" | "media";

export type SourceType = "wikidata" | "wikipedia_it" | "wikipedia_en" | "openfoodfacts" | "openlibrary";

export interface RawAttribute {
  key: string;
  label: string;
  value: string;
  source: string;
  sourceType: SourceType;
  sourceUrl: string;
  numericValue?: number | null;
  unit?: string | null;
}

export interface EntitySource {
  name: string;
  type: SourceType;
  url: string;
  retrievedAt: string;
}

export interface SearchCandidate {
  sourceKey: string;
  sourceType: "wikidata" | "openfoodfacts" | "wikipedia";
  wikidataId?: string | null;
  barcode?: string | null;
  wikiTitle?: string | null;
  wikiLang?: "it" | "en" | null;
  name: string;
  description: string;
  category: string;
  domain: DomainMode;
  imageUrl?: string | null;
  sourceUrl: string;
  sourceLabel: string;
}

export interface ComparisonEntity {
  id: string;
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
  fetchedAt: string;
  updatedAt: string;
}

export interface ComparisonDimension {
  id: string;
  label: string;
  description: string;
  weight: number; // 1 to 10 (default 5)
  scores: Record<string, number>; // entityId -> 0..100
  rationale: string;
}

export interface MatrixCell {
  value: string | null;
  numericValue?: number | null;
  unit?: string | null;
  source?: string | null;
  sourceUrl?: string | null;
  note?: string | null;
}

export interface MatrixRow {
  id: string;
  group: string;
  label: string;
  values: Record<string, MatrixCell>;
  bestEntityId?: string | null;
  higherIsBetter?: boolean | null;
  isNumeric: boolean;
  isDifferent: boolean;
}

export interface ItemInsight {
  overallScore: number; // 0..100 weighted total
  summaryIt: string;
  bestFor: string;
  pros: string[];
  cons: string[];
  keyHighlight: {
    label: string;
    value: string;
  } | null;
}

export interface ComparisonMessageDTO {
  id: string;
  comparisonId: string;
  role: "user" | "assistant";
  content: string;
  aiModel: string | null;
  createdAt: string;
}

export interface ComparisonDTO {
  id: string;
  slug: string;
  title: string;
  category: string;
  domain: DomainMode;
  userGoal: string | null;
  isFeatured: boolean;
  isFavorite: boolean;
  entityIds: string[];
  entities: ComparisonEntity[];
  winnerEntityId: string | null;
  verdictHeadline: string;
  verdictSummary: string;
  verdictConfidence: number;
  aiProvider: string;
  aiModel: string;
  dimensions: ComparisonDimension[];
  matrixRows: MatrixRow[];
  itemInsights: Record<string, ItemInsight>;
  suggestedQuestions: string[];
  totalRawFacts: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
  messages?: ComparisonMessageDTO[];
}

export interface ComparisonSummaryCard {
  id: string;
  slug: string;
  title: string;
  category: string;
  domain: DomainMode;
  isFeatured: boolean;
  isFavorite: boolean;
  winnerEntityId: string | null;
  winnerName: string | null;
  verdictHeadline: string;
  aiProvider: string;
  totalRawFacts: number;
  matrixRowCount: number;
  createdAt: string;
  entities: Array<{
    id: string;
    name: string;
    category: string;
    imageUrl: string | null;
    score: number;
  }>;
}

export interface ComparisonInputItem {
  query: string;
  sourceKey?: string;
  sourceType?: "wikidata" | "openfoodfacts" | "wikipedia";
  wikidataId?: string | null;
  barcode?: string | null;
  wikiTitle?: string | null;
  wikiLang?: "it" | "en" | null;
  domain?: DomainMode;
}

export interface StreamEventPayload {
  type: "stage" | "entity_resolved" | "entity_extracted" | "ai_status" | "complete" | "error";
  stage?: "resolving" | "extracting" | "analyzing" | "saving";
  slotIndex?: number;
  message: string;
  progress?: number;
  entity?: {
    name: string;
    category: string;
    wikidataId?: string | null;
    imageUrl?: string | null;
    factCount?: number;
    sources?: string[];
  };
  aiProvider?: string;
  aiModel?: string;
  slug?: string;
  comparisonId?: string;
}
