import { db } from "@/db";
import { comparisons } from "@/db/schema";
import { analyzeComparison, reanalyzeVerdictWithAI } from "@/lib/ai/analyzer";
import { getComparisonByIdOrSlug } from "@/lib/comparison-service";
import { resolveAndFetchEntity } from "@/lib/sources/resolver";
import { reanalyzeSchema } from "@/lib/validators";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await getComparisonByIdOrSlug(id, false);
    if (!existing) {
      return NextResponse.json({ error: "Confronto non trovato." }, { status: 404 });
    }

    const body = await request.json().catch(() => ({}));
    const parsed = reanalyzeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Parametri di rianalisi non validi." }, { status: 400 });
    }

    const nextGoal =
      parsed.data.userGoal !== undefined ? parsed.data.userGoal : existing.userGoal;

    // Full live data refresh from external real sources + full AI analysis
    if (parsed.data.refreshData) {
      const refreshedEntities = await Promise.all(
        existing.entities.map((ent) =>
          resolveAndFetchEntity(
            {
              query: ent.name,
              sourceKey: ent.sourceKey,
              wikidataId: ent.wikidataId,
              domain: ent.domain,
            },
            { forceRefresh: true, domainHint: existing.domain }
          )
        )
      );

      const analysis = await analyzeComparison(refreshedEntities, {
        userGoal: nextGoal,
        domainHint: existing.domain,
        customWeights: parsed.data.weights,
      });

      const totalRawFacts = refreshedEntities.reduce(
        (acc, e) => acc + e.rawAttributes.length,
        0
      );

      await db
        .update(comparisons)
        .set({
          category: analysis.category,
          domain: analysis.domain,
          userGoal: nextGoal,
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
          updatedAt: new Date(),
        })
        .where(eq(comparisons.id, existing.id));

      const updated = await getComparisonByIdOrSlug(existing.id, false);
      return NextResponse.json({ comparison: updated });
    }

    // Fast weighted verdict regeneration using updated priority sliders & user goal
    const nextDimensions = existing.dimensions.map((d) => ({
      ...d,
      weight:
        parsed.data.weights && typeof parsed.data.weights[d.id] === "number"
          ? Math.max(0, Math.min(10, Math.round(parsed.data.weights[d.id])))
          : d.weight,
    }));

    const result = await reanalyzeVerdictWithAI({
      entities: existing.entities,
      dimensions: nextDimensions,
      matrixRows: existing.matrixRows,
      userGoal: nextGoal,
    });

    const nextInsights = { ...existing.itemInsights };
    for (const eid of existing.entityIds) {
      if (nextInsights[eid]) {
        nextInsights[eid] = {
          ...nextInsights[eid],
          overallScore: result.weightedScores[eid] ?? nextInsights[eid].overallScore,
        };
      }
    }

    await db
      .update(comparisons)
      .set({
        userGoal: nextGoal,
        dimensions: nextDimensions,
        itemInsights: nextInsights,
        winnerEntityId: result.winnerEntityId,
        verdictHeadline: result.verdictHeadline,
        verdictSummary: result.verdictSummary,
        aiProvider: result.aiProvider,
        aiModel: result.aiModel,
        updatedAt: new Date(),
      })
      .where(eq(comparisons.id, existing.id));

    const updated = await getComparisonByIdOrSlug(existing.id, false);
    return NextResponse.json({ comparison: updated });
  } catch (err) {
    console.error("POST /api/comparisons/[id]/reanalyze error:", err);
    return NextResponse.json(
      { error: "Errore durante il ricalcolo del verdetto AI." },
      { status: 500 }
    );
  }
}
