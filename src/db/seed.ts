import "dotenv/config";
import { db, pool } from "./index";
import { comparisons } from "./schema";
import { createLiveComparison } from "../lib/comparison-service";
import type { DomainMode } from "../lib/types";
import { eq } from "drizzle-orm";

/**
 * 100% Real-Data Live Seed Script (Zero Mock Data).
 * Fetches authentic structured attributes from Wikidata, Wikipedia (IT & EN),
 * and Open Food Facts, then runs the live AI synthesis pipeline and persists
 * the resulting verified dossiers to PostgreSQL.
 */
const LIVE_SHOWCASES: Array<{
  slug: string;
  domain: DomainMode;
  userGoal: string;
  items: Array<{ query: string }>;
}> = [
  {
    slug: "iphone-16-pro-vs-samsung-galaxy-s24-ultra-vs-google-pixel-9-pro",
    domain: "tech",
    userGoal: "Confronto completo tra smartphone top di gamma per prestazioni, fotocamera e display",
    items: [
      { query: "iPhone 16 Pro" },
      { query: "Samsung Galaxy S24 Ultra" },
      { query: "Google Pixel 9 Pro" },
    ],
  },
  {
    slug: "playstation-5-vs-xbox-series-x-vs-nintendo-switch",
    domain: "tech",
    userGoal: "Capire quale console scegliere tra potenza hardware, portabilità ed ecosistema",
    items: [
      { query: "PlayStation 5" },
      { query: "Xbox Series X" },
      { query: "Nintendo Switch" },
    ],
  },
  {
    slug: "tesla-model-3-vs-porsche-taycan-vs-bmw-i4",
    domain: "auto",
    userGoal: "Confronto tra berline elettriche per autonomia, prestazioni e dimensioni",
    items: [
      { query: "Tesla Model 3" },
      { query: "Porsche Taycan" },
      { query: "BMW i4" },
    ],
  },
  {
    slug: "roma-vs-tokyo-vs-new-york",
    domain: "place",
    userGoal: "Confronto tra tre grandi metropoli mondiali per popolazione, territorio e storia",
    items: [
      { query: "Roma" },
      { query: "Tokyo" },
      { query: "New York" },
    ],
  },
  {
    slug: "sony-wh-1000xm5-vs-bose-quietcomfort-ultra-vs-apple-airpods-max",
    domain: "tech",
    userGoal: "Scegliere le migliori cuffie con cancellazione del rumore per viaggi e lavoro",
    items: [
      { query: "Sony WH-1000XM5" },
      { query: "Bose QuietComfort Ultra Headphones" },
      { query: "Apple AirPods Max" },
    ],
  },
  {
    slug: "macbook-air-m3-vs-dell-xps-13-vs-lenovo-thinkpad-x1-carbon",
    domain: "tech",
    userGoal: "Notebook leggeri per produttività, autonomia e qualità del display",
    items: [
      { query: "MacBook Air (M3)" },
      { query: "Dell XPS 13" },
      { query: "Lenovo ThinkPad X1 Carbon" },
    ],
  },
  {
    slug: "ipad-pro-vs-samsung-galaxy-tab-s9-vs-microsoft-surface-pro-9",
    domain: "tech",
    userGoal: "Tablet per disegno, appunti e lavoro con tastiera e stilo",
    items: [
      { query: "iPad Pro" },
      { query: "Samsung Galaxy Tab S9" },
      { query: "Microsoft Surface Pro 9" },
    ],
  },
  {
    slug: "toyota-yaris-vs-renault-clio-vs-volkswagen-polo",
    domain: "auto",
    userGoal: "Utilitaria per uso urbano: consumi, dimensioni e praticità",
    items: [
      { query: "Toyota Yaris" },
      { query: "Renault Clio" },
      { query: "Volkswagen Polo" },
    ],
  },
  {
    slug: "milano-vs-torino-vs-bologna",
    domain: "place",
    userGoal: "Confronto tra città italiane per vivibilità, dimensioni e costo della vita",
    items: [
      { query: "Milano" },
      { query: "Torino" },
      { query: "Bologna" },
    ],
  },
  {
    slug: "italia-vs-francia-vs-germania",
    domain: "place",
    userGoal: "Confronto tra grandi economie europee per popolazione, superficie e PIL",
    items: [
      { query: "Italia" },
      { query: "Francia" },
      { query: "Germania" },
    ],
  },
  {
    slug: "nutella-vs-kinder-bueno-vs-milka",
    domain: "food",
    userGoal: "Confronto nutrizionale tra snack dolci confezionati",
    items: [
      { query: "Nutella" },
      { query: "Kinder Bueno" },
      { query: "Milka" },
    ],
  },
  {
    slug: "parmigiano-reggiano-vs-grana-padano-vs-pecorino-romano",
    domain: "food",
    userGoal: "Differenze nutrizionali e di origine tra formaggi stagionati italiani",
    items: [
      { query: "Parmigiano Reggiano" },
      { query: "Grana Padano" },
      { query: "Pecorino Romano" },
    ],
  },
  {
    slug: "dune-vs-interstellar-vs-blade-runner-2049",
    domain: "media",
    userGoal: "Confronto tra film di fantascienza per durata, incassi e accoglienza",
    items: [
      { query: "Dune (film 2021)" },
      { query: "Interstellar" },
      { query: "Blade Runner 2049" },
    ],
  },
];

async function main() {
  console.log("[Kriteria Seed] Avvio popolamento con dati reali live...");

  const hasPaidOrCustomKey = Boolean(
    process.env.GROQ_API_KEY ||
      process.env.GEMINI_API_KEY ||
      process.env.OPENROUTER_API_KEY ||
      process.env.OPENAI_API_KEY ||
      process.env.POLLINATIONS_API_KEY
  );
  let lastAiCallAt = 0;

  for (const showcase of LIVE_SHOWCASES) {
    const existing = await db
      .select({ id: comparisons.id })
      .from(comparisons)
      .where(eq(comparisons.slug, showcase.slug))
      .limit(1);

    if (existing.length > 0) {
      console.log(`  [SKIP] ${showcase.slug} già presente nel database.`);
      continue;
    }

    // Respect Pollinations anonymous free-tier cooldown (45s) between consecutive seed runs
    if (!hasPaidOrCustomKey && lastAiCallAt > 0) {
      const elapsed = Date.now() - lastAiCallAt;
      const waitMs = Math.max(0, 47000 - elapsed);
      if (waitMs > 0) {
        console.log(`  [WAIT] Pausa di ${Math.ceil(waitMs / 1000)}s per limite free-tier Pollinations AI...`);
        await new Promise((r) => setTimeout(r, waitMs));
      }
    }

    console.log(`  [LIVE] Creazione dossier: ${showcase.items.map((i) => i.query).join(" vs ")}...`);
    try {
      const created = await createLiveComparison({
        items: showcase.items,
        domainHint: showcase.domain,
        userGoal: showcase.userGoal,
        isFeatured: true,
        customSlug: showcase.slug,
      });
      lastAiCallAt = Date.now();
      console.log(
        `  [OK]   ${created.slug} -> ${created.totalRawFacts} dati reali, ${created.matrixRows.length} righe, motore=${created.aiProvider}/${created.aiModel}, vincitore=${
          created.entities.find((e) => e.id === created.winnerEntityId)?.name ?? "N/D"
        }`
      );
    } catch (err) {
      console.error(`  [ERR]  ${showcase.slug}:`, err);
    }
  }

  console.log("[Kriteria Seed] Completato.");
}

main()
  .catch((err) => {
    console.error("[Kriteria Seed] Errore fatale:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
