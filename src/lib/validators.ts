import { z } from "zod";

export const createComparisonSchema = z.object({
  items: z
    .array(
      z.object({
        query: z.string().trim().min(1).max(160),
        sourceKey: z.string().trim().max(200).optional(),
        sourceType: z.enum(["wikidata", "openfoodfacts", "wikipedia"]).optional(),
        wikidataId: z.string().trim().max(40).nullable().optional(),
        barcode: z.string().trim().max(40).nullable().optional(),
        wikiTitle: z.string().trim().max(200).nullable().optional(),
        wikiLang: z.enum(["it", "en"]).nullable().optional(),
        domain: z.enum(["general", "tech", "auto", "place", "food", "media"]).optional(),
      })
    )
    .min(2, "Inserisci almeno 2 oggetti da confrontare.")
    .max(3, "Puoi confrontare fino a 3 oggetti contemporaneamente."),
  userGoal: z.string().trim().max(400).nullable().optional(),
  domainHint: z.enum(["general", "tech", "auto", "place", "food", "media"]).optional(),
  forceRefresh: z.boolean().optional(),
});

export const patchComparisonSchema = z.object({
  isFavorite: z.boolean().optional(),
  userGoal: z.string().trim().max(400).nullable().optional(),
  weights: z.record(z.string(), z.number().min(0).max(10)).optional(),
});

export const reanalyzeSchema = z.object({
  userGoal: z.string().trim().max(400).nullable().optional(),
  weights: z.record(z.string(), z.number().min(0).max(10)).optional(),
  refreshData: z.boolean().optional(),
});

export const chatMessageSchema = z.object({
  question: z.string().trim().min(2, "Scrivi una domanda.").max(500),
});
