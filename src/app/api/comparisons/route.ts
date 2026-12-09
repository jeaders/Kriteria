import { createLiveComparison, listComparisonSummaries } from "@/lib/comparison-service";
import type { DomainMode } from "@/lib/types";
import { createComparisonSchema } from "@/lib/validators";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  try {
    const sp = request.nextUrl.searchParams;
    const featuredOnly = sp.get("featured") === "true";
    const favoritesOnly = sp.get("favorites") === "true";
    const domain = sp.get("domain");
    const search = sp.get("q");
    const limitParam = Number.parseInt(sp.get("limit") ?? "30", 10);
    const limit = Number.isFinite(limitParam) ? Math.min(60, Math.max(1, limitParam)) : 30;

    const comparisons = await listComparisonSummaries({
      featuredOnly,
      favoritesOnly,
      domain,
      search,
      limit,
    });

    return NextResponse.json({ comparisons, count: comparisons.length });
  } catch (err) {
    console.error("GET /api/comparisons error:", err);
    return NextResponse.json(
      { error: "Impossibile caricare l'archivio dei confronti." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = createComparisonSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Dati di richiesta non validi." },
        { status: 400 }
      );
    }

    const comparison = await createLiveComparison({
      items: parsed.data.items,
      userGoal: parsed.data.userGoal ?? null,
      domainHint: (parsed.data.domainHint as DomainMode) ?? "general",
      forceRefresh: parsed.data.forceRefresh ?? false,
    });

    return NextResponse.json({ comparison }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Errore durante la creazione del confronto.";
    console.error("POST /api/comparisons error:", msg);
    return NextResponse.json({ error: msg }, { status: 400 });
  }
}
