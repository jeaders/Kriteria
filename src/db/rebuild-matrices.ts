import "dotenv/config";
import { inArray } from "drizzle-orm";
import { db, pool } from "./index";
import { comparisons, entities } from "./schema";
import { buildAlignedMatrixRows } from "../lib/ai/analyzer";
import type { ComparisonEntity, DomainMode } from "../lib/types";

/**
 * Ricostruisce la matrice comparativa dei dossier già salvati con il codice corrente.
 * Uso: tsx src/db/rebuild-matrices.ts [--write] [--verbose]
 * Senza --write stampa solo il report, senza toccare il database.
 */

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

async function main() {
  const write = process.argv.includes("--write");
  const verbose = process.argv.includes("--verbose");

  const comps = await db.select().from(comparisons).orderBy(comparisons.slug);
  let totalRows = 0;
  let totalWinners = 0;
  let totalNumeric = 0;
  let totalComparable = 0;
  const missingByLabel = new Map<string, { count: number; sample: string }>();

  for (const comp of comps) {
    const ids = comp.entityIds ?? [];
    const entityRows = ids.length
      ? await db.select().from(entities).where(inArray(entities.id, ids))
      : [];
    const byId = new Map(entityRows.map((r) => [r.id, r]));
    const ordered = ids
      .map((id) => byId.get(id))
      .filter((r): r is typeof entities.$inferSelect => Boolean(r))
      .map(mapEntityRow);

    if (ordered.length < 2) {
      console.log(`[SKIP] ${comp.slug}: entità insufficienti (${ordered.length})`);
      continue;
    }

    const { matrixRows } = buildAlignedMatrixRows(ordered);
    const winners = matrixRows.filter((r) => r.bestEntityId).length;
    const numeric = matrixRows.filter((r) => r.isNumeric).length;
    const comparable = matrixRows.filter((r) => {
      const filled = Object.values(r.values).filter((c) => c.value !== null).length;
      return filled >= 2;
    }).length;

    totalRows += matrixRows.length;
    totalWinners += winners;
    totalNumeric += numeric;
    totalComparable += comparable;

    console.log(
      `${write ? "[WRITE]" : "[DRY]  "} ${comp.slug}: ${winners}/${matrixRows.length} righe con vincitore (${numeric} numeriche, ${comparable} con >=2 valori)`
    );

    if (verbose) {
      for (const row of matrixRows) {
        if (!row.bestEntityId) continue;
        const winner = ordered.find((e) => e.id === row.bestEntityId)?.name ?? "?";
        console.log(`    + ${row.label} -> ${winner} (hib=${row.higherIsBetter})`);
      }
    }

    for (const row of matrixRows) {
      if (row.bestEntityId) continue;
      const sample = ordered
        .map((e) => `${e.name}=${row.values[e.id]?.value ?? "∅"} [unit=${row.values[e.id]?.unit ?? "-"}, num=${row.values[e.id]?.numericValue ?? "-"}]`)
        .join(" | ");
      const entry = missingByLabel.get(row.label) ?? { count: 0, sample: "" };
      entry.count += 1;
      if (!entry.sample) entry.sample = sample;
      missingByLabel.set(row.label, entry);
      if (verbose) {
        console.log(`    - ${row.label} (hib=${row.higherIsBetter}, numeric=${row.isNumeric}): ${sample}`);
      }
    }

    if (write) {
      await db
        .update(comparisons)
        .set({ matrixRows, updatedAt: new Date() })
        .where(inArray(comparisons.id, [comp.id]));
    }
  }

  console.log("");
  console.log(
    `TOTALE: ${comps.length} dossier, ${totalWinners}/${totalRows} righe con vincitore (${((totalWinners / Math.max(1, totalRows)) * 100).toFixed(1)}%), ${totalNumeric} righe numeriche, ${totalComparable} righe con almeno 2 valori.`
  );
  if (verbose) {
    console.log("");
    console.log("Righe senza vincitore, per etichetta:");
    for (const [label, { count }] of [...missingByLabel.entries()].sort((a, b) => b[1].count - a[1].count)) {
      console.log(`  ${count}x ${label}`);
    }
  }
}

main()
  .catch((err) => {
    console.error("[Kriteria Rebuild] Errore:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
