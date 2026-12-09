import { db } from "@/db";
import { comparisons } from "@/db/schema";
import { getComparisonByIdOrSlug } from "@/lib/comparison-service";
import { computeWeightedScores } from "@/lib/utils";
import { patchComparisonSchema } from "@/lib/validators";
import { eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const comparison = await getComparisonByIdOrSlug(id, true);
    if (!comparison) {
      return NextResponse.json({ error: "Confronto non trovato." }, { status: 404 });
    }
    return NextResponse.json({ comparison });
  } catch (err) {
    console.error("GET /api/comparisons/[id] error:", err);
    return NextResponse.json({ error: "Errore nel recupero del confronto." }, { status: 500 });
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await getComparisonByIdOrSlug(id, false);
    if (!existing) {
      return NextResponse.json({ error: "Confronto non trovato." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = patchComparisonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati non validi." },
        { status: 400 }
      );
    }

    const updates: Partial<typeof comparisons.$inferInsert> = {
      updatedAt: new Date(),
    };

    if (typeof parsed.data.isFavorite === "boolean") {
      updates.isFavorite = parsed.data.isFavorite;
    }
    if (parsed.data.userGoal !== undefined) {
      updates.userGoal = parsed.data.userGoal;
    }
    if (parsed.data.weights) {
      const nextDims = existing.dimensions.map((d) => ({
        ...d,
        weight:
          parsed.data.weights && typeof parsed.data.weights[d.id] === "number"
            ? Math.max(0, Math.min(10, Math.round(parsed.data.weights[d.id])))
            : d.weight,
      }));
      const scores = computeWeightedScores(existing.entityIds, nextDims);
      const nextInsights = { ...existing.itemInsights };
      for (const eid of existing.entityIds) {
        if (nextInsights[eid]) {
          nextInsights[eid] = { ...nextInsights[eid], overallScore: scores[eid] ?? 0 };
        }
      }
      const sorted = [...existing.entityIds].sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0));
      updates.dimensions = nextDims;
      updates.itemInsights = nextInsights;
      updates.winnerEntityId = sorted[0] ?? existing.winnerEntityId;
    }

    await db.update(comparisons).set(updates).where(eq(comparisons.id, existing.id));
    const updated = await getComparisonByIdOrSlug(existing.id, false);
    return NextResponse.json({ comparison: updated });
  } catch (err) {
    console.error("PATCH /api/comparisons/[id] error:", err);
    return NextResponse.json({ error: "Errore nell'aggiornamento del confronto." }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const existing = await getComparisonByIdOrSlug(id, false);
    if (!existing) {
      return NextResponse.json({ error: "Confronto non trovato." }, { status: 404 });
    }

    await db.delete(comparisons).where(eq(comparisons.id, existing.id));
    return NextResponse.json({ deleted: true, id: existing.id });
  } catch (err) {
    console.error("DELETE /api/comparisons/[id] error:", err);
    return NextResponse.json({ error: "Errore nell'eliminazione del confronto." }, { status: 500 });
  }
}
