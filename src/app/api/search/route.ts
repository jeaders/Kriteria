import { searchAllSources } from "@/lib/sources/resolver";
import type { DomainMode } from "@/lib/types";
import { NextRequest, NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const ALLOWED_DOMAINS = new Set<DomainMode>(["general", "tech", "auto", "place", "food", "media"]);

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = request.nextUrl;
    const q = (searchParams.get("q") ?? "").trim();
    const rawDomain = (searchParams.get("domain") ?? "general") as DomainMode;
    const domain: DomainMode = ALLOWED_DOMAINS.has(rawDomain) ? rawDomain : "general";

    if (q.length < 2) {
      return NextResponse.json({ results: [], query: q });
    }

    if (q.length > 120) {
      return NextResponse.json(
        { error: "La query di ricerca è troppo lunga (max 120 caratteri)." },
        { status: 400 }
      );
    }

    const results = await searchAllSources(q, domain);
    return NextResponse.json({ results, query: q, domain });
  } catch (err) {
    console.error("Search API error:", err);
    return NextResponse.json(
      { error: "Errore temporaneo durante la ricerca nelle fonti pubbliche." },
      { status: 500 }
    );
  }
}
