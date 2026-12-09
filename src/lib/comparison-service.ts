import crypto from "crypto";
import { db } from "@/db";
import { comparisonMessages, comparisons, entities } from "@/db/schema";
import { analyzeComparison } from "@/lib/ai/analyzer";
import { resolveAndFetchEntity } from "@/lib/sources/resolver";
import type {
  ComparisonDTO,
  ComparisonEntity,
  ComparisonInputItem,
  ComparisonMessageDTO,
  ComparisonSummaryCard,
  DomainMode,
  StreamEventPayload,
} from "@/lib/types";
import { slugify } from "@/lib/utils";
import { desc, eq, inArray, sql } from "drizzle-orm";

function mapEntityRow(row: typeof entities.$inferSelect): ComparisonEntity {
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

function mapMessageRow(row: typeof comparisonMessages.$inferSelect): ComparisonMessageDTO {
  return {
    id: row.id,
    comparisonId: row.comparisonId,
    role: row.role === "assistant" ? "assistant" : "user",
    content: row.content,
    aiModel: row.aiModel,
    createdAt: row.createdAt.toISOString(),
  };
}

export async function createLiveComparison(params: {
  items: ComparisonInputItem[];
  userGoal?: string | null;
  domainHint?: DomainMode;
  isFeatured?: boolean;
  forceRefresh?: boolean;
  customSlug?: string;
  onEvent?: (event: StreamEventPayload) => void;
}): Promise<ComparisonDTO> {
  const { items, userGoal, domainHint = "general", isFeatured = false, forceRefresh = false, customSlug, onEvent } = params;

  if (items.length < 2 || items.length > 3) {
    throw new Error("Seleziona 2 oppure 3 oggetti da confrontare.");
  }

  onEvent?.({
    type: "stage",
    stage: "resolving",
    progress: 10,
    message: `Ricerca e verifica di ${items.length} oggetti su fonti pubbliche ufficiali...`,
  });

  // Resolve and extract all 2 or 3 entities in parallel!
  const resolvedEntities = await Promise.all(
    items.map(async (item, slotIndex) => {
      const ent = await resolveAndFetchEntity(item, {
        domainHint,
        forceRefresh,
        onResolved: (info) => {
          onEvent?.({
            type: "entity_resolved",
            slotIndex,
            progress: 22 + slotIndex * 8,
            message: `Identificato: ${info.name}`,
            entity: {
              name: info.name,
              category: info.category,
              wikidataId: info.wikidataId,
            },
          });
        },
      });

      onEvent?.({
        type: "entity_extracted",
        slotIndex,
        progress: 42 + slotIndex * 8,
        message: `Estratti ${ent.rawAttributes.length} dati reali per ${ent.name}`,
        entity: {
          name: ent.name,
          category: ent.category,
          wikidataId: ent.wikidataId,
          imageUrl: ent.imageUrl,
          factCount: ent.rawAttributes.length,
          sources: ent.sources.map((s) => s.name),
        },
      });

      return ent;
    })
  );

  // Deduplicate exact same entity ID
  const uniqueIds = new Set(resolvedEntities.map((e) => e.id));
  if (uniqueIds.size < 2) {
    throw new Error(
      "Gli oggetti inseriti corrispondono alla stessa entità reale. Scegli almeno due oggetti distinti."
    );
  }

  // Deduplicate if slot 2 and 3 resolved to same entity while slot 1 is different
  const finalEntities: ComparisonEntity[] = [];
  const seen = new Set<string>();
  for (const e of resolvedEntities) {
    if (!seen.has(e.id)) {
      seen.add(e.id);
      finalEntities.push(e);
    }
  }

  const totalRawFacts = finalEntities.reduce((acc, e) => acc + e.rawAttributes.length, 0);

  onEvent?.({
    type: "stage",
    stage: "analyzing",
    progress: 72,
    message: `Allineamento di ${totalRawFacts} dati reali e sintesi del verdetto AI...`,
  });

  const analysis = await analyzeComparison(finalEntities, {
    userGoal: userGoal?.trim() || null,
    domainHint,
  });

  onEvent?.({
    type: "ai_status",
    progress: 90,
    aiProvider: analysis.aiProvider,
    aiModel: analysis.aiModel,
    message: `Analisi completata (${analysis.matrixRows.length} parametri confrontati). Salvataggio dossier...`,
  });

  const title = finalEntities.map((e) => e.name).join(" vs ");
  const suffix = crypto.randomBytes(2).toString("hex");
  const slug = customSlug || `${slugify(title)}-${suffix}`;

  const [created] = await db
    .insert(comparisons)
    .values({
      slug,
      title,
      category: analysis.category,
      domain: analysis.domain,
      userGoal: userGoal?.trim() || null,
      isFeatured,
      isFavorite: false,
      entityIds: finalEntities.map((e) => e.id),
      winnerEntityId: analysis.winnerEntityId,
      verdictHeadline: analysis.verdictHeadline,
      verdictSummary: analysis.verdictSummary,
      verdictConfidence: analysis.verdictConfidence,
      aiProvider: analysis.aiProvider,
      aiModel: analysis.aiModel,
      dimensions: analysis.dimensions,
      matrixRows: analysis.matrixRows,
      itemInsights: analysis.itemInsights,
      suggestedQuestions: analysis.suggestedQuestions,
      totalRawFacts,
      viewCount: 1,
    })
    .returning();

  onEvent?.({
    type: "complete",
    progress: 100,
    slug: created.slug,
    comparisonId: created.id,
    message: "Dossier comparativo pronto!",
  });

  return {
    id: created.id,
    slug: created.slug,
    title: created.title,
    category: created.category,
    domain: (created.domain as DomainMode) || "general",
    userGoal: created.userGoal,
    isFeatured: created.isFeatured,
    isFavorite: created.isFavorite,
    entityIds: created.entityIds,
    entities: finalEntities,
    winnerEntityId: created.winnerEntityId,
    verdictHeadline: created.verdictHeadline,
    verdictSummary: created.verdictSummary,
    verdictConfidence: created.verdictConfidence,
    aiProvider: created.aiProvider,
    aiModel: created.aiModel,
    dimensions: created.dimensions,
    matrixRows: created.matrixRows,
    itemInsights: created.itemInsights,
    suggestedQuestions: created.suggestedQuestions,
    totalRawFacts: created.totalRawFacts,
    viewCount: created.viewCount,
    createdAt: created.createdAt.toISOString(),
    updatedAt: created.updatedAt.toISOString(),
    messages: [],
  };
}

export async function getComparisonByIdOrSlug(
  idOrSlug: string,
  incrementView = false
): Promise<ComparisonDTO | null> {
  const isUuid =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(idOrSlug);

  const rows = await db
    .select()
    .from(comparisons)
    .where(isUuid ? eq(comparisons.id, idOrSlug) : eq(comparisons.slug, idOrSlug))
    .limit(1);

  const comp = rows[0];
  if (!comp) return null;

  if (incrementView) {
    db.update(comparisons)
      .set({ viewCount: sql`${comparisons.viewCount} + 1` })
      .where(eq(comparisons.id, comp.id))
      .catch(() => {});
  }

  const [entityRows, msgRows] = await Promise.all([
    comp.entityIds.length > 0
      ? db.select().from(entities).where(inArray(entities.id, comp.entityIds))
      : Promise.resolve([]),
    db
      .select()
      .from(comparisonMessages)
      .where(eq(comparisonMessages.comparisonId, comp.id))
      .orderBy(comparisonMessages.createdAt),
  ]);

  const entityMap = new Map(entityRows.map((r) => [r.id, mapEntityRow(r)]));
  const orderedEntities = comp.entityIds
    .map((id) => entityMap.get(id))
    .filter((e): e is ComparisonEntity => Boolean(e));

  return {
    id: comp.id,
    slug: comp.slug,
    title: comp.title,
    category: comp.category,
    domain: (comp.domain as DomainMode) || "general",
    userGoal: comp.userGoal,
    isFeatured: comp.isFeatured,
    isFavorite: comp.isFavorite,
    entityIds: comp.entityIds,
    entities: orderedEntities,
    winnerEntityId: comp.winnerEntityId,
    verdictHeadline: comp.verdictHeadline,
    verdictSummary: comp.verdictSummary,
    verdictConfidence: comp.verdictConfidence,
    aiProvider: comp.aiProvider,
    aiModel: comp.aiModel,
    dimensions: comp.dimensions,
    matrixRows: comp.matrixRows,
    itemInsights: comp.itemInsights,
    suggestedQuestions: comp.suggestedQuestions,
    totalRawFacts: comp.totalRawFacts,
    viewCount: comp.viewCount,
    createdAt: comp.createdAt.toISOString(),
    updatedAt: comp.updatedAt.toISOString(),
    messages: msgRows.map(mapMessageRow),
  };
}

export async function listComparisonSummaries(options: {
  featuredOnly?: boolean;
  favoritesOnly?: boolean;
  domain?: string | null;
  search?: string | null;
  limit?: number;
} = {}): Promise<ComparisonSummaryCard[]> {
  const { featuredOnly = false, favoritesOnly = false, domain, search, limit = 30 } = options;

  const allRows = await db
    .select()
    .from(comparisons)
    .orderBy(desc(comparisons.isFavorite), desc(comparisons.createdAt))
    .limit(100);

  let filtered = allRows;
  if (featuredOnly) {
    filtered = filtered.filter((r) => r.isFeatured);
  }
  if (favoritesOnly) {
    filtered = filtered.filter((r) => r.isFavorite);
  }
  if (domain && domain !== "all" && domain !== "general") {
    filtered = filtered.filter((r) => r.domain === domain);
  }
  if (search && search.trim().length > 0) {
    const q = search.trim().toLowerCase();
    filtered = filtered.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.verdictHeadline.toLowerCase().includes(q)
    );
  }

  const sliced = filtered.slice(0, limit);
  if (sliced.length === 0) return [];

  const allEntityIds = [...new Set(sliced.flatMap((r) => r.entityIds))];
  const entRows =
    allEntityIds.length > 0
      ? await db
          .select({
            id: entities.id,
            name: entities.name,
            category: entities.category,
            imageUrl: entities.imageUrl,
          })
          .from(entities)
          .where(inArray(entities.id, allEntityIds))
      : [];

  const entMap = new Map(entRows.map((e) => [e.id, e]));

  return sliced.map((comp) => {
    const ents = comp.entityIds
      .map((id) => {
        const e = entMap.get(id);
        if (!e) return null;
        return {
          id: e.id,
          name: e.name,
          category: e.category,
          imageUrl: e.imageUrl,
          score: comp.itemInsights?.[id]?.overallScore ?? 0,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const winnerName = comp.winnerEntityId
      ? entMap.get(comp.winnerEntityId)?.name ?? null
      : null;

    return {
      id: comp.id,
      slug: comp.slug,
      title: comp.title,
      category: comp.category,
      domain: (comp.domain as DomainMode) || "general",
      isFeatured: comp.isFeatured,
      isFavorite: comp.isFavorite,
      winnerEntityId: comp.winnerEntityId,
      winnerName,
      verdictHeadline: comp.verdictHeadline,
      aiProvider: comp.aiProvider,
      totalRawFacts: comp.totalRawFacts,
      matrixRowCount: comp.matrixRows?.length ?? 0,
      createdAt: comp.createdAt.toISOString(),
      entities: ents,
    };
  });
}
