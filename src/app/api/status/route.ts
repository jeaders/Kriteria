import { db } from "@/db";
import { comparisons, entities } from "@/db/schema";
import { getActiveAIInfo } from "@/lib/ai/client";
import { fetchWithTimeout } from "@/lib/sources/http";
import { count, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

async function pingSource(name: string, url: string) {
  const start = Date.now();
  try {
    const res = await fetchWithTimeout(url, { timeoutMs: 5500 });
    return {
      name,
      ok: res.ok,
      status: res.status,
      latencyMs: Date.now() - start,
    };
  } catch {
    return {
      name,
      ok: false,
      status: 0,
      latencyMs: Date.now() - start,
    };
  }
}

export async function GET() {
  const [dbStats, checks] = await Promise.all([
    Promise.all([
      db.execute(sql`select 1`),
      db.select({ value: count() }).from(entities),
      db.select({ value: count() }).from(comparisons),
    ])
      .then(([, entCount, compCount]) => ({
        ok: true,
        entitiesCount: entCount[0]?.value ?? 0,
        comparisonsCount: compCount[0]?.value ?? 0,
      }))
      .catch(() => ({
        ok: false,
        entitiesCount: 0,
        comparisonsCount: 0,
      })),
    Promise.all([
      pingSource(
        "Wikidata API",
        "https://www.wikidata.org/w/api.php?action=wbsearchentities&search=Roma&language=it&format=json&limit=1"
      ),
      pingSource(
        "Wikipedia IT API",
        "https://it.wikipedia.org/w/api.php?action=query&meta=siteinfo&format=json"
      ),
      pingSource(
        "Wikipedia EN API",
        "https://en.wikipedia.org/w/api.php?action=query&meta=siteinfo&format=json"
      ),
      pingSource(
        "Open Food Facts API",
        "https://search.openfoodfacts.org/search?q=Nutella&page_size=1"
      ),
      pingSource("Pollinations Free AI", "https://text.pollinations.ai/models"),
    ]),
  ]);

  return NextResponse.json({
    checkedAt: new Date().toISOString(),
    database: dbStats,
    activeAI: getActiveAIInfo(),
    services: checks,
  });
}
