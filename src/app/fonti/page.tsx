import type { Metadata } from "next";
import { BookOpen, ExternalLink, Globe2, ShieldCheck, Sparkles, Utensils } from "lucide-react";
import { SourcesStatusClient } from "@/components/SourcesStatusClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Fonti Reali & AI Gratuita — Kriteria",
  description:
    "Trasparenza completa sulle fonti di dati pubblici reali (Wikidata, Wikipedia, Open Food Facts) e sul motore AI gratuito usato da Kriteria.",
};

const SOURCE_DOCS = [
  {
    name: "Wikidata Knowledge Graph",
    icon: Globe2,
    url: "https://www.wikidata.org",
    role: "Identificazione univoca (QID), relazioni strutturate, produttori, date di lancio, misure, popolazione, PIL e fotografie Wikimedia Commons.",
  },
  {
    name: "Wikipedia Infobox (IT & EN)",
    icon: BookOpen,
    url: "https://it.wikipedia.org",
    role: "Estrazione in tempo reale delle tabelle tecniche sinottiche in italiano e in inglese (CPU, RAM, display, batteria, motori, autonomia, geografia, libri, film).",
  },
  {
    name: "Open Food Facts",
    icon: Utensils,
    url: "https://world.openfoodfacts.org",
    role: "Valori nutrizionali reali per 100g (kcal, grassi, zuccheri, proteine, fibre, sale), Nutri-Score, gruppo NOVA, ingredienti, allergeni e codici a barre EAN.",
  },
  {
    name: "Pollinations Free AI (+ LLM opzionali)",
    icon: Sparkles,
    url: "https://pollinations.ai",
    role: "Motore AI gratuito senza chiave obbligatoria per allineare le tabelle in italiano, spiegare i compromessi e rispondere alle domande basandosi solo sui fatti estratti.",
  },
];

export default function SourcesPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
      <div className="max-w-3xl space-y-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E7F7F1] border border-[#A9E5CE] px-3 py-1 text-[11.5px] font-semibold text-[#096E4D]">
          <ShieldCheck className="h-3.5 w-3.5" />
          Politica Zero Dati Mock
        </span>
        <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#0E1116]">
          Fonti ufficiali, trasparenza &amp;{" "}
          <span className="font-serif italic font-normal text-[#3B49DF]">stato AI</span>
        </h1>
        <p className="text-[15px] leading-relaxed text-[#4B525E]">
          Kriteria non usa mai database fittizi né specifiche inventate. Ogni confronto viene
          costruito interrogando API pubbliche aperte e vincolando l&apos;intelligenza artificiale
          a citare esclusivamente i valori recuperati. Se un dato manca, viene indicato
          esplicitamente come <em>Non disponibile</em>.
        </p>
      </div>

      {/* Real-time status checker */}
      <SourcesStatusClient />

      {/* Source cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SOURCE_DOCS.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.name} className="kriteria-surface rounded-2xl p-5 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#F0EEE9] text-[#0E1116]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <h3 className="text-[15px] font-bold text-[#0E1116]">{s.name}</h3>
                </div>
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#78808E] hover:text-[#3B49DF] transition-colors"
                  aria-label={`Apri ${s.name}`}
                >
                  <ExternalLink className="h-4 w-4" />
                </a>
              </div>
              <p className="text-[13px] leading-relaxed text-[#4B525E]">{s.role}</p>
            </div>
          );
        })}
      </div>

      {/* Optional provider notice */}
      <div className="rounded-2xl border border-[#0E1116]/[0.08] bg-[#F2F0EB]/80 p-5 text-[13px] leading-relaxed text-[#4B525E]">
        <strong className="text-[#0E1116]">Provider AI opzionali lato server:</strong> di default
        Kriteria funziona subito con il motore gratuito <strong>Pollinations AI</strong> (e con un
        motore analitico multi-criterio deterministico di sicurezza in caso di indisponibilità
        temporanea). In produzione è possibile collegare opzionalmente chiavi API gratuite o
        personali tramite variabili d&apos;ambiente:{" "}
        <code className="font-mono text-[12px] bg-white px-1.5 py-0.5 rounded border border-[#0E1116]/10">
          GROQ_API_KEY
        </code>
        ,{" "}
        <code className="font-mono text-[12px] bg-white px-1.5 py-0.5 rounded border border-[#0E1116]/10">
          GEMINI_API_KEY
        </code>
        ,{" "}
        <code className="font-mono text-[12px] bg-white px-1.5 py-0.5 rounded border border-[#0E1116]/10">
          OPENROUTER_API_KEY
        </code>{" "}
        o{" "}
        <code className="font-mono text-[12px] bg-white px-1.5 py-0.5 rounded border border-[#0E1116]/10">
          OPENAI_API_KEY
        </code>
        .
      </div>
    </div>
  );
}
