import { db } from "@/db";
import { comparisonMessages } from "@/db/schema";
import { answerFollowUpQuestion } from "@/lib/ai/analyzer";
import { getComparisonByIdOrSlug } from "@/lib/comparison-service";
import { chatMessageSchema } from "@/lib/validators";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 45;

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const comparison = await getComparisonByIdOrSlug(id, false);
    if (!comparison) {
      return NextResponse.json({ error: "Confronto non trovato." }, { status: 404 });
    }

    const body = await request.json();
    const parsed = chatMessageSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Domanda non valida." },
        { status: 400 }
      );
    }

    const question = parsed.data.question;

    // Save user question
    const [userRow] = await db
      .insert(comparisonMessages)
      .values({
        comparisonId: comparison.id,
        role: "user",
        content: question,
      })
      .returning();

    const history = (comparison.messages ?? []).map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const { answer, aiModel } = await answerFollowUpQuestion({
      question,
      entities: comparison.entities,
      matrixRows: comparison.matrixRows,
      verdictSummary: comparison.verdictSummary,
      userGoal: comparison.userGoal,
      history,
    });

    const [assistantRow] = await db
      .insert(comparisonMessages)
      .values({
        comparisonId: comparison.id,
        role: "assistant",
        content: answer,
        aiModel,
      })
      .returning();

    return NextResponse.json({
      userMessage: {
        id: userRow.id,
        comparisonId: userRow.comparisonId,
        role: "user",
        content: userRow.content,
        aiModel: null,
        createdAt: userRow.createdAt.toISOString(),
      },
      assistantMessage: {
        id: assistantRow.id,
        comparisonId: assistantRow.comparisonId,
        role: "assistant",
        content: assistantRow.content,
        aiModel: assistantRow.aiModel,
        createdAt: assistantRow.createdAt.toISOString(),
      },
    });
  } catch (err) {
    console.error("POST /api/comparisons/[id]/chat error:", err);
    return NextResponse.json(
      { error: "Errore nella risposta dell'assistente AI." },
      { status: 500 }
    );
  }
}
