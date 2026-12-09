import type {
  ComparisonDimension,
  ComparisonEntity,
  DomainMode,
  ItemInsight,
  MatrixCell,
  MatrixRow,
} from "@/lib/types";
import { computeWeightedScores, extractFirstNumber, toBaseMeasure } from "@/lib/utils";
import { extractJsonObject, generateAICompletion } from "./client";

const SLOT_KEYS = ["A", "B", "C"] as const;
type SlotKey = (typeof SLOT_KEYS)[number];

export interface AnalysisOutput {
  category: string;
  domain: DomainMode;
  winnerEntityId: string | null;
  verdictHeadline: string;
  verdictSummary: string;
  verdictConfidence: number;
  aiProvider: string;
  aiModel: string;
  dimensions: ComparisonDimension[];
  matrixRows: MatrixRow[];
  itemInsights: Record<string, ItemInsight>;
  suggestedQuestions: string[];
}

interface RawAIAnalysisJSON {
  category?: string;
  winnerSlot?: string | null;
  verdictHeadline?: string;
  verdictSummary?: string;
  dimensions?: Array<{
    id?: string;
    label?: string;
    description?: string;
    weight?: number;
    scores?: Record<string, number>;
    rationale?: string;
  }>;
  matrixRows?: Array<{
    group?: string;
    g?: string;
    label?: string;
    l?: string;
    values?: Record<string, string | null>;
    v?: Record<string, string | null>;
    bestSlot?: string | null;
    b?: string | null;
    numericValues?: Record<string, number | null>;
    unit?: string | null;
    higherIsBetter?: boolean | null;
  }>;
  insights?: Record<
    string,
    {
      summaryIt?: string;
      bestFor?: string;
      pros?: string[];
      cons?: string[];
      keyHighlightLabel?: string;
      keyHighlightValue?: string;
    }
  >;
  suggestedQuestions?: string[];
}

function buildCompactEntityPayload(entity: ComparisonEntity, slot: SlotKey): string {
  // Keep prompt focused and high-signal so free LLMs synthesize complete JSON without truncation
  const prioritized = entity.rawAttributes.slice(0, 26).map((a) => {
    const val = a.value.length > 105 ? `${a.value.slice(0, 102)}...` : a.value;
    return `- ${a.label}: ${val}`;
  });

  const summaryShort =
    entity.summary.length > 340 ? `${entity.summary.slice(0, 337)}...` : entity.summary;

  return [
    `### OGGETTO ${slot}: ${entity.name}`,
    `Categoria: ${entity.category} | Descrizione: ${entity.description || "N/D"}`,
    `Estratto (${entity.summaryLang}): ${summaryShort || "Non disponibile"}`,
    `Attributi reali (${prioritized.length}/${entity.rawAttributes.length}):`,
    prioritized.length > 0 ? prioritized.join("\n") : "- Nessun attributo tabellare disponibile",
  ].join("\n");
}



function computeConfidence(entities: ComparisonEntity[], matrixRows: MatrixRow[]): number {
  const totalFacts = entities.reduce((acc, e) => acc + e.rawAttributes.length, 0);
  const avgFacts = totalFacts / Math.max(1, entities.length);
  const comparableRows = matrixRows.filter((r) => {
    const filled = Object.values(r.values).filter((c) => c.value !== null).length;
    return filled >= 2;
  }).length;

  const factScore = Math.min(48, Math.round((avgFacts / 24) * 48));
  const overlapScore = Math.min(42, Math.round((comparableRows / 14) * 42));
  const sourceScore = entities.every((e) => e.sources.length >= 2) ? 8 : 4;

  return Math.max(35, Math.min(98, factScore + overlapScore + sourceScore));
}

function inferSharedDomain(entities: ComparisonEntity[], hint?: DomainMode): DomainMode {
  const counts = new Map<DomainMode, number>();
  for (const e of entities) {
    if (e.domain !== "general") {
      counts.set(e.domain, (counts.get(e.domain) ?? 0) + 1);
    }
  }
  let best: DomainMode = hint && hint !== "general" ? hint : "general";
  let bestCount = 0;
  for (const [d, c] of counts.entries()) {
    if (c > bestCount) {
      best = d;
      bestCount = c;
    }
  }
  return best;
}

export async function analyzeComparison(
  entities: ComparisonEntity[],
  options: {
    userGoal?: string | null;
    domainHint?: DomainMode;
    customWeights?: Record<string, number>;
  } = {}
): Promise<AnalysisOutput> {
  const activeSlots = entities.map((_, idx) => SLOT_KEYS[idx]);
  const slotToEntity = new Map<string, ComparisonEntity>();
  entities.forEach((e, idx) => slotToEntity.set(SLOT_KEYS[idx], e));

  const sharedDomain = inferSharedDomain(entities, options.domainHint);
  const payload = entities.map((e, idx) => buildCompactEntityPayload(e, SLOT_KEYS[idx])).join("\n\n");
  const goalText = options.userGoal?.trim()
    ? `OBIETTIVO / PRIORITÀ DELL'UTENTE: "${options.userGoal.trim()}". Tieni fortemente conto di questa esigenza nel verdetto e nei pesi dei criteri.`
    : "OBIETTIVO DELL'UTENTE: Valutazione oggettiva, equilibrata e completa per capire quale opzione è la migliore e per quale tipo di utente conviene ciascuna.";

  const slotList = activeSlots.join(", ");
  // Build 100% factual, provenance-backed specification matrix directly from real extracted data
  const { matrixRows: verifiedMatrixRows } = buildAlignedMatrixRows(entities);

  const scoreExample = activeSlots.map((s) => `"${s}":82`).join(",");
  const insightsExample = activeSlots
    .map(
      (s) =>
        `"${s}":{"summaryIt":"2-3 frasi chiare e dettagliate basate sui dati reali","bestFor":"Profilo utente ideale (max 14 parole)","pros":["Pro 1 con dato reale specifico","Pro 2 con dato reale specifico","Pro 3 con dato reale specifico","Pro 4 con dato reale specifico"],"cons":["Limite 1 reale o dato mancante","Limite 2 reale o compromesso","Limite 3 reale o compromesso"],"keyHighlightLabel":"Dato distintivo","keyHighlightValue":"Valore reale"}`
    )
    .join(",");

  const systemPrompt = `Sei Kriteria, un analista comparativo esperto, rigoroso e trasparente. Scrivi in italiano naturale, professionale e ben strutturato.
REGOLE ASSOLUTE (ZERO DATI INVENTATI):
1. Usa ESCLUSIVAMENTE i dati reali forniti nel contesto. NON inventare MAI prezzi, specifiche, benchmark, recensioni, date o numeri non presenti. Se un dato importante manca, dichiaralo esplicitamente.
2. Produci un confronto ORDINATO e DETTAGLIATO: spiega differenze concrete, cita numeri/unità reali, evidenzia compromessi e indica per chi conviene ogni opzione.
3. Scegli 4 criteri di valutazione pertinenti al dominio degli oggetti (punteggi realistici 45-96 coerenti coi dati). Ogni "rationale" deve citare almeno un dato reale.
4. Il "verdictSummary" deve essere ordinato e concreto in 3 paragrafi separati da \\n\\n (150-220 parole totali): (1) sintesi con vincitore e motivazione basata sui dati; (2) differenziali chiave con numeri reali; (3) per quali profili conviene ciascuna alternativa e raccomandazione finale. Se mancano dati cruciali (es. prezzo attuale, test indipendenti), segnalalo onestamente.
5. Per ogni oggetto fornisci 4 pro e 3 contro concreti e specifici, un "summaryIt" di 2-3 frasi, e un "keyHighlight" rappresentativo.
6. Rispondi SOLO con JSON valido, senza markdown e senza testo fuori dal JSON.`;

  const userPrompt = `Analizza e confronta in modo dettagliato e ordinato questi ${entities.length} oggetti (${slotList}) usando esclusivamente i dati reali verificati:
${goalText}

${payload}

Restituisci questo JSON:
{
  "category": "Categoria comune precisa in italiano",
  "winnerSlot": "A",
  "verdictHeadline": "Titolo chiaro e incisivo (max 14 parole)",
  "verdictSummary": "3 paragrafi (150-220 parole totali) separati da \\n\\n con analisi ordinata, dati reali citati e raccomandazioni per profili d'uso",
  "dimensions": [
    {
      "id": "d1",
      "label": "Nome criterio",
      "description": "Breve descrizione del criterio",
      "weight": 5,
      "scores": {${scoreExample}},
      "rationale": "1-2 frasi che giustificano i punteggi citando dati reali"
    }
  ],
  "insights": {
    ${insightsExample}
  },
  "suggestedQuestions": [
    "Domanda specifica e utile 1?",
    "Domanda specifica e utile 2?",
    "Domanda specifica e utile 3?"
  ]
}

Genera esattamente 4 criteri in "dimensions" e 3 domande in "suggestedQuestions".`;

  const aiRes = await generateAICompletion(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    { jsonMode: true, temperature: 0.24, timeoutMs: 55000, maxTokens: 3600 }
  );

  if (aiRes) {
    const parsed = extractJsonObject<RawAIAnalysisJSON>(aiRes.content);
    if (
      parsed &&
      parsed.verdictSummary &&
      Array.isArray(parsed.dimensions) &&
      parsed.dimensions.length >= 3
    ) {
      return normalizeAIOutput(
        parsed,
        entities,
        slotToEntity,
        sharedDomain,
        aiRes.provider,
        aiRes.model,
        verifiedMatrixRows,
        options.customWeights
      );
    }
    console.warn(
      `[Kriteria Analyzer] AI JSON validation failed (${aiRes.provider}/${aiRes.model}), len=${aiRes.content.length}, tail=${aiRes.content.slice(-140)}`
    );
  }

  // Honest, deterministic, 100% real-data fallback if external AI times out or returns invalid JSON
  return buildDeterministicAnalysis(entities, sharedDomain, options.userGoal);
}

function normalizeAIOutput(
  parsed: RawAIAnalysisJSON,
  entities: ComparisonEntity[],
  slotToEntity: Map<string, ComparisonEntity>,
  sharedDomain: DomainMode,
  aiProvider: string,
  aiModel: string,
  verifiedMatrixRows: MatrixRow[],
  customWeights?: Record<string, number>
): AnalysisOutput {
  const entityIds = entities.map((e) => e.id);

  // 1. Normalize dimensions
  const dimensions: ComparisonDimension[] = (parsed.dimensions ?? [])
    .slice(0, 6)
    .map((d, idx) => {
      const id = (d.id || `dim_${idx + 1}`).toLowerCase().replace(/[^a-z0-9_]/g, "_");
      const scores: Record<string, number> = {};
      entities.forEach((ent, eIdx) => {
        const slot = SLOT_KEYS[eIdx];
        const rawScore = d.scores?.[slot] ?? d.scores?.[ent.name] ?? 70;
        const num = typeof rawScore === "number" ? rawScore : Number.parseFloat(String(rawScore));
        scores[ent.id] = Number.isFinite(num) ? Math.max(20, Math.min(99, Math.round(num))) : 70;
      });
      const rawWeight = customWeights?.[id] ?? d.weight ?? 5;
      const weight = Number.isFinite(Number(rawWeight))
        ? Math.max(1, Math.min(10, Math.round(Number(rawWeight))))
        : 5;
      return {
        id,
        label: (d.label || `Criterio ${idx + 1}`).trim().slice(0, 36),
        description: (d.description || "").trim().slice(0, 120),
        weight,
        scores,
        rationale: (d.rationale || "").trim().slice(0, 240),
      };
    });

  // 2. Compute exact weighted totals mathematically
  const weightedScores = computeWeightedScores(entityIds, dimensions);

  // 3. Use verbatim provenance-backed matrix rows (zero hallucination, complete coverage)
  const matrixRows = verifiedMatrixRows;

  // 4. Normalize item insights
  const itemInsights: Record<string, ItemInsight> = {};
  entities.forEach((ent, eIdx) => {
    const slot = SLOT_KEYS[eIdx];
    const ins = parsed.insights?.[slot];
    const pros = Array.isArray(ins?.pros)
      ? ins.pros.map((p) => String(p).trim()).filter(Boolean).slice(0, 5)
      : [];
    const cons = Array.isArray(ins?.cons)
      ? ins.cons.map((c) => String(c).trim()).filter(Boolean).slice(0, 4)
      : [];

    const firstAttr = ent.rawAttributes[0];
    const keyHighlight =
      ins?.keyHighlightLabel && ins?.keyHighlightValue
        ? {
            label: ins.keyHighlightLabel.trim().slice(0, 32),
            value: ins.keyHighlightValue.trim().slice(0, 50),
          }
        : firstAttr
        ? { label: firstAttr.label.slice(0, 32), value: firstAttr.value.slice(0, 50) }
        : null;

    itemInsights[ent.id] = {
      overallScore: weightedScores[ent.id] ?? 70,
      summaryIt:
        ins?.summaryIt?.trim() ||
        ent.summary.slice(0, 260) ||
        ent.description ||
        `${ent.name} (${ent.category}).`,
      bestFor:
        ins?.bestFor?.trim() ||
        `Chi cerca un'opzione nel segmento ${ent.category.toLowerCase()}.`,
      pros:
        pros.length > 0
          ? pros
          : [`${ent.rawAttributes.length} specifiche pubbliche verificate disponibili.`],
      cons:
        cons.length > 0
          ? cons
          : ["Alcuni parametri di mercato in tempo reale non sono riportati dalle fonti enciclopediche."],
      keyHighlight,
    };
  });

  // 5. Determine winner strictly consistent with highest weighted score (or AI pick on near-tie)
  const sortedByScore = [...entities].sort(
    (a, b) => (weightedScores[b.id] ?? 0) - (weightedScores[a.id] ?? 0)
  );
  let winnerEntityId: string | null = sortedByScore[0]?.id ?? null;
  if (parsed.winnerSlot && slotToEntity.has(parsed.winnerSlot.toUpperCase())) {
    const aiWinner = slotToEntity.get(parsed.winnerSlot.toUpperCase())!;
    const topScore = weightedScores[sortedByScore[0].id] ?? 0;
    const aiScore = weightedScores[aiWinner.id] ?? 0;
    if (topScore - aiScore <= 1.5) {
      winnerEntityId = aiWinner.id;
    }
  }

  const suggestedQuestions =
    Array.isArray(parsed.suggestedQuestions) && parsed.suggestedQuestions.length > 0
      ? parsed.suggestedQuestions.map((q) => String(q).trim()).filter(Boolean).slice(0, 4)
      : [
          `Qual è la differenza più importante tra ${entities.map((e) => e.name).join(" e ")}?`,
          `Quale tra questi offre il miglior equilibrio complessivo?`,
          `In quale caso specifico conviene scegliere la seconda opzione?`,
          `Quali dati mancano dalle fonti ufficiali prima di decidere?`,
        ];

  const winnerName = entities.find((e) => e.id === winnerEntityId)?.name ?? entities[0].name;

  return {
    category: (parsed.category || entities[0].category || "Confronto").trim().slice(0, 42),
    domain: sharedDomain,
    winnerEntityId,
    verdictHeadline:
      parsed.verdictHeadline?.trim() ||
      `${winnerName} risulta la scelta più equilibrata sui dati verificati`,
    verdictSummary: parsed.verdictSummary?.trim() || "",
    verdictConfidence: computeConfidence(entities, matrixRows),
    aiProvider,
    aiModel,
    dimensions,
    matrixRows,
    itemInsights,
    suggestedQuestions,
  };
}

// Deterministic 100% real-data fallback if free AI is temporarily unavailable
const LABEL_SYNONYMS: Array<{ canonical: string; group: string; patterns: RegExp[]; higherIsBetter?: boolean }> = [
  { canonical: "Produttore / Marca", group: "Informazioni Generali", patterns: [/^(developer|manufacturer|produttore|sviluppatore|marchio|brand|marca)/i] },
  { canonical: "Tipologia", group: "Informazioni Generali", patterns: [/^(type|tipologia|tipo|class|classe|form factor)$/i] },
  { canonical: "Paese d'origine / Stato", group: "Informazioni Generali", patterns: [/^(stato|country|paese d'origine|origin)/i] },
  { canonical: "Data di uscita / lancio", group: "Informazioni Generali", patterns: [/^(first released|release date|data di pubblicazione|data di uscita|data di lancio|introductory date|anno)$/i], higherIsBetter: true },
  { canonical: "Data di fondazione", group: "Informazioni Generali", patterns: [/^(inception|data di fondazione|data di istituzione|founded)/i] },
  { canonical: "Prezzo di listino (riferimento)", group: "Informazioni Generali", patterns: [/^(introductory price|prezzo|price|msrp)/i], higherIsBetter: false },
  { canonical: "Generazione", group: "Informazioni Generali", patterns: [/^(generation|generazione)$/i] },
  { canonical: "Unità vendute", group: "Informazioni Generali", patterns: [/^(units sold|unità vendute|vendite)/i], higherIsBetter: true },
  { canonical: "Predecessore", group: "Informazioni Generali", patterns: [/^(predecessor|predecessore|preceduto da)$/i] },
  { canonical: "Successore", group: "Informazioni Generali", patterns: [/^(successor|successore|seguito da)$/i] },
  { canonical: "Carrozzeria", group: "Informazioni Generali", patterns: [/^(body style|carrozzeria)$/i] },
  { canonical: "Trazione / Layout", group: "Specifiche Tecniche", patterns: [/^(layout|trazione)$/i] },
  { canonical: "Colori disponibili", group: "Informazioni Generali", patterns: [/^(colors|colori)$/i] },
  { canonical: "Sistema operativo", group: "Specifiche Tecniche", patterns: [/^(operating system|sistema operativo|os)$/i] },
  { canonical: "Processore (CPU / SoC)", group: "Specifiche Tecniche", patterns: [/^(system on a chip|cpu|processore|soc|processor)/i] },
  { canonical: "Scheda grafica (GPU)", group: "Specifiche Tecniche", patterns: [/^(gpu|graphics|grafica)/i] },
  { canonical: "Memoria RAM", group: "Specifiche Tecniche", patterns: [/^(memory|memoria|ram|memoria\s+ram|ram\s*installata)$/i], higherIsBetter: true },
  { canonical: "Archiviazione", group: "Specifiche Tecniche", patterns: [/^(storage|archiviazione|memoria interna)/i], higherIsBetter: true },
  { canonical: "Display / Schermo", group: "Specifiche Tecniche", patterns: [/^(display|schermo)$/i] },
  { canonical: "Fotocamera posteriore", group: "Specifiche Tecniche", patterns: [/^(rear camera|fotocamera posteriore|camera|fotocamera)$/i] },
  { canonical: "Fotocamera frontale", group: "Specifiche Tecniche", patterns: [/^(front camera|fotocamera frontale|fotocamera anteriore)$/i] },
  { canonical: "Batteria", group: "Specifiche Tecniche", patterns: [/^(battery|batteria|alimentazione)$/i], higherIsBetter: true },
  { canonical: "Connettività", group: "Specifiche Tecniche", patterns: [/^(connectivity|connettività|compatible networks|reti)$/i] },
  { canonical: "Dimensioni", group: "Dimensioni e Peso", patterns: [/^(dimensions|dimensioni)$/i] },
  { canonical: "Peso / Massa", group: "Dimensioni e Peso", patterns: [/^(mass|weight|peso|peso \/ massa|curb weight)$/i], higherIsBetter: false },
  { canonical: "Lunghezza", group: "Dimensioni e Peso", patterns: [/^(length|lunghezza)$/i] },
  { canonical: "Larghezza", group: "Dimensioni e Peso", patterns: [/^(width|larghezza)$/i] },
  { canonical: "Altezza", group: "Dimensioni e Peso", patterns: [/^(height|altezza)$/i] },
  { canonical: "Potenza", group: "Prestazioni", patterns: [/^(power output|potenza|potenza nominale|engine|motore)/i], higherIsBetter: true },
  { canonical: "Velocità massima", group: "Prestazioni", patterns: [/^(velocità massima|top speed)$/i], higherIsBetter: true },
  { canonical: "Autonomia", group: "Prestazioni", patterns: [/^(range|autonomia|electric range)/i], higherIsBetter: true },
  { canonical: "Popolazione", group: "Dati Geografici & Demografici", patterns: [/^(popolazione|abitanti|population)/i], higherIsBetter: true },
  { canonical: "Superficie", group: "Dati Geografici & Demografici", patterns: [/^(superficie|area \(total\)|area \(city\)|area)$/i], higherIsBetter: true },
  { canonical: "Densità abitativa", group: "Dati Geografici & Demografici", patterns: [/^(densità|density)/i] },
  { canonical: "Altitudine", group: "Dati Geografici & Demografici", patterns: [/^(altitudine|elevation)/i] },
  { canonical: "Valuta", group: "Dati Geografici & Demografici", patterns: [/^(valuta|currency)$/i] },
  { canonical: "Fuso orario", group: "Dati Geografici & Demografici", patterns: [/^(fuso orario|time zone)$/i] },
  { canonical: "Energia (per 100g)", group: "Valori Nutrizionali", patterns: [/^energia/i], higherIsBetter: false },
  { canonical: "Grassi (per 100g)", group: "Valori Nutrizionali", patterns: [/^grassi \(/i], higherIsBetter: false },
  { canonical: "Grassi saturi (per 100g)", group: "Valori Nutrizionali", patterns: [/^grassi saturi/i], higherIsBetter: false },
  { canonical: "Carboidrati (per 100g)", group: "Valori Nutrizionali", patterns: [/^carboidrati/i] },
  { canonical: "Zuccheri (per 100g)", group: "Valori Nutrizionali", patterns: [/^zuccheri/i], higherIsBetter: false },
  { canonical: "Fibre (per 100g)", group: "Valori Nutrizionali", patterns: [/^fibre/i], higherIsBetter: true },
  { canonical: "Proteine (per 100g)", group: "Valori Nutrizionali", patterns: [/^proteine/i], higherIsBetter: true },
  { canonical: "Sale (per 100g)", group: "Valori Nutrizionali", patterns: [/^sale/i], higherIsBetter: false },
  { canonical: "Nutri-Score", group: "Valori Nutrizionali", patterns: [/^nutri-?score/i] },
  { canonical: "Gruppo NOVA", group: "Valori Nutrizionali", patterns: [/^gruppo nova/i], higherIsBetter: false },
  { canonical: "Ingredienti dichiarati", group: "Valori Nutrizionali", patterns: [/^ingredienti/i] },
  { canonical: "Allergeni", group: "Valori Nutrizionali", patterns: [/^allergeni/i] },
  { canonical: "Formato / Quantità", group: "Informazioni Generali", patterns: [/^(formato|quantità|quantity)/i] },
  { canonical: "Supporto / Media", group: "Specifiche Tecniche", patterns: [/^(media|supporto|supporti)$/i] },
  { canonical: "Controller / Input", group: "Specifiche Tecniche", patterns: [/^(controller|controller input|periferiche di input|input)$/i] },
  { canonical: "Gioco più venduto", group: "Informazioni Generali", patterns: [/^(best-selling game|gioco più venduto)$/i] },
  { canonical: "Ricarica / Alimentazione", group: "Specifiche Tecniche", patterns: [/^(charging|power|ricarica|alimentazione)$/i] },
  { canonical: "Passo (interasse)", group: "Dimensioni e Peso", patterns: [/^(wheelbase|passo)/i] },
  { canonical: "Spessore", group: "Dimensioni e Peso", patterns: [/^(spessore|thickness)$/i], higherIsBetter: false },
  { canonical: "Diametro", group: "Dimensioni e Peso", patterns: [/^(diametro|diameter)$/i] },
  { canonical: "Produzione / Assemblaggio", group: "Informazioni Generali", patterns: [/^(assembly|production|produzione|assemblaggio|inizio produzione)$/i] },
  { canonical: "Trasmissione", group: "Specifiche Tecniche", patterns: [/^(transmission|cambio|trasmissione)$/i] },
  { canonical: "Continente", group: "Dati Geografici & Demografici", patterns: [/^(continente|continent)$/i] },
  { canonical: "Regione / Suddivisione", group: "Dati Geografici & Demografici", patterns: [/^(regione|region|state)$/i] },
  { canonical: "Capitale", group: "Dati Geografici & Demografici", patterns: [/^(capitale|capital)$/i] },
  { canonical: "Lingua ufficiale", group: "Dati Geografici & Demografici", patterns: [/^(lingua|lingua ufficiale|official language)/i] },
  { canonical: "PIL nominale", group: "Dati Geografici & Demografici", patterns: [/^(pil nominale|gdp \(nominal\)|gdp)/i], higherIsBetter: true },
  { canonical: "Sindaco / Governo", group: "Dati Geografici & Demografici", patterns: [/^(sindaco|mayor|governatore|governor)/i] },
  { canonical: "Autore / Creatore", group: "Informazioni Generali", patterns: [/^(autore|author|designed by|creatore)/i] },
  { canonical: "Regista", group: "Informazioni Generali", patterns: [/^(regista|directed by|director)$/i] },
  { canonical: "Genere", group: "Informazioni Generali", patterns: [/^(genere|genre)$/i] },
  { canonical: "Numero di pagine", group: "Specifiche Tecniche", patterns: [/^(numero di pagine|pages|pagine)$/i] },
  { canonical: "Durata", group: "Specifiche Tecniche", patterns: [/^(durata|running time|duration)$/i] },
  { canonical: "Licenza", group: "Informazioni Generali", patterns: [/^(licenza|license)$/i] },
  { canonical: "Resistenza acqua / IP", group: "Specifiche Tecniche", patterns: [/^(water resistance|resistenza|protezione|ip rating)/i] },
  { canonical: "Audio / Suono", group: "Specifiche Tecniche", patterns: [/^(sound|audio|altoparlanti|speakers)$/i] },
];

const DATE_LIKE_VALUE =
  /\b(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre|january|february|march|april|june|july|august|september|october|november|december)\b|^\s*\d{4}-\d{2}-\d{2}/i;
const DATE_LIKE_LABEL = /data di (uscita|pubblicazione|lancio)|release date|introduzione/i;

function countNumericTokens(text: string): number {
  const matches = text.replace(/\u00a0/g, " ").match(/\d+(?:[.,]\d+)*/g);
  return matches ? matches.length : 0;
}

/**
 * Preferisce, per lo stesso parametro, il valore più confrontabile:
 * unità esplicita, una sola misura, testo breve (tipicamente Wikidata).
 */
function cellPreferenceScore(cell: MatrixCell): number {
  const value = (cell.value ?? "").trim();
  if (!value) return -100;
  let score = 0;
  if (cell.unit) score += 40;
  const tokens = countNumericTokens(value);
  if (tokens === 1) score += 25;
  else if (tokens === 2) score += 10;
  else if (tokens > 2) score -= 12 * (tokens - 2);
  if (!value.includes("·")) score += 6;
  if (value.length > 140) score -= 15;
  if (value.length < 4) score -= 5;
  return score;
}

/**
 * Individua il miglior valore numerico di una riga confrontando solo misure omogenee
 * (stessa dimensione fisica, es. g/kg): evita che "1 kg" perda contro "900 g".
 */
function pickNumericBest(
  cells: Record<string, MatrixCell>,
  entities: ComparisonEntity[],
  higherIsBetter: boolean
): string | null {
  const measures: Array<{ id: string; value: number; dimension: string }> = [];

  for (const ent of entities) {
    const cell = cells[ent.id];
    if (!cell?.value) continue;
    // Le date non sono numeri confrontabili (il primo numero sarebbe il giorno)
    if (DATE_LIKE_VALUE.test(cell.value)) continue;
    // Valori senza unità che elencano più misure/varianti (es. "Pixel 9: 7.0 oz (198 g) · ...")
    // non hanno un numero rappresentativo affidabile: nessun vincitore dichiarato.
    if (!cell.unit && countNumericTokens(cell.value) > 2) continue;
    const numeric = cell.numericValue ?? extractFirstNumber(cell.value);
    const base = toBaseMeasure(numeric, cell.unit ?? null);
    if (base) measures.push({ id: ent.id, value: base.value, dimension: base.dimension });
  }

  if (measures.length < 2) return null;

  // Usa la dimensione con il maggior numero di valori realmente confrontabili
  const byDimension = new Map<string, typeof measures>();
  for (const m of measures) {
    const list = byDimension.get(m.dimension) ?? [];
    list.push(m);
    byDimension.set(m.dimension, list);
  }
  const comparable = [...byDimension.values()].sort((a, b) => b.length - a.length)[0];
  if (!comparable || comparable.length < 2) return null;

  const sorted = [...comparable].sort((x, y) =>
    higherIsBetter ? y.value - x.value : x.value - y.value
  );
  const [best, runnerUp] = sorted;
  const tolerance = Math.max(Math.abs(best.value), Math.abs(runnerUp.value)) * 0.005;
  if (Math.abs(best.value - runnerUp.value) <= tolerance) return null;
  return best.id;
}

function buildAlignedMatrixRows(entities: ComparisonEntity[]): {
  matrixRows: MatrixRow[];
  winCounts: Map<string, number>;
} {
  const rowBuckets = new Map<
    string,
    {
      group: string;
      label: string;
      higherIsBetter?: boolean;
      isCanonical: boolean;
      values: Record<string, MatrixCell>;
    }
  >();

  for (const ent of entities) {
    for (const attr of ent.rawAttributes) {
      let canonical = attr.label;
      let group = "Specifiche Aggiuntive";
      let higherIsBetter: boolean | undefined;
      let isCanonical = false;

      for (const syn of LABEL_SYNONYMS) {
        if (syn.patterns.some((re) => re.test(attr.label.trim()))) {
          canonical = syn.canonical;
          group = syn.group;
          higherIsBetter = syn.higherIsBetter;
          isCanonical = true;
          break;
        }
      }

      const key = canonical.toLowerCase();
      if (!rowBuckets.has(key)) {
        rowBuckets.set(key, { group, label: canonical, higherIsBetter, isCanonical, values: {} });
      }
      const bucket = rowBuckets.get(key)!;
      const existingCell = bucket.values[ent.id];
      const candidate: MatrixCell = {
        value: attr.value.length > 190 ? `${attr.value.slice(0, 187)}…` : attr.value,
        numericValue: attr.numericValue ?? extractFirstNumber(attr.value),
        unit: attr.unit ?? null,
        source: attr.source,
        sourceUrl: attr.sourceUrl,
      };
      // Mantiene il valore più confrontabile (unità esplicita, misura singola)
      if (!existingCell || cellPreferenceScore(candidate) > cellPreferenceScore(existingCell)) {
        bucket.values[ent.id] = candidate;
      }
    }
  }

  const groupPriority: Record<string, number> = {
    "Informazioni Generali": 1,
    "Specifiche Tecniche": 2,
    "Prestazioni": 3,
    "Valori Nutrizionali": 2,
    "Dati Geografici & Demografici": 2,
    "Dimensioni e Peso": 4,
    "Specifiche Aggiuntive": 5,
  };

  // Prioritize high-coverage, canonical Italian rows
  const sortedBuckets = [...rowBuckets.values()]
    .filter((b) => Object.keys(b.values).length >= (entities.length >= 2 ? 2 : 1) || b.isCanonical)
    .sort((a, b) => {
      const countA = Object.keys(a.values).length;
      const countB = Object.keys(b.values).length;
      if (countB !== countA) return countB - countA;
      if (a.isCanonical !== b.isCanonical) return a.isCanonical ? -1 : 1;
      return (groupPriority[a.group] ?? 9) - (groupPriority[b.group] ?? 9);
    })
    .slice(0, 24)
    .sort((a, b) => (groupPriority[a.group] ?? 9) - (groupPriority[b.group] ?? 9));

  const matrixRows: MatrixRow[] = [];
  const winCounts = new Map<string, number>();
  entities.forEach((e) => winCounts.set(e.id, 0));

  sortedBuckets.forEach((b, idx) => {
    const values: Record<string, MatrixCell> = {};
    const nonNull: string[] = [];
    const nums: Array<{ id: string; num: number }> = [];

    for (const ent of entities) {
      const cell = b.values[ent.id];
      if (cell && cell.value) {
        values[ent.id] = cell;
        nonNull.push(cell.value.toLowerCase());
        if (typeof cell.numericValue === "number" && Number.isFinite(cell.numericValue)) {
          nums.push({ id: ent.id, num: cell.numericValue });
        }
      } else {
        values[ent.id] = { value: null };
      }
    }

    let bestEntityId: string | null = null;
    if (typeof b.higherIsBetter === "boolean") {
      bestEntityId = pickNumericBest(values, entities, b.higherIsBetter);

      // Date di uscita/pubblicazione: il confronto è sull'anno, mai sul giorno del mese
      if (!bestEntityId && DATE_LIKE_LABEL.test(b.label)) {
        const years = entities
          .map((e) => {
            const m = (values[e.id]?.value ?? "").match(/\b(19|20)\d{2}\b/);
            return m ? { id: e.id, year: Number(m[0]) } : null;
          })
          .filter((x): x is { id: string; year: number } => Boolean(x));
        if (years.length >= 2) {
          years.sort((x, y) => y.year - x.year);
          if (years[0].year > years[1].year) {
            bestEntityId = years[0].id;
          }
        }
      }
    }

    if (bestEntityId) {
      winCounts.set(bestEntityId, (winCounts.get(bestEntityId) ?? 0) + 1);
    }

    matrixRows.push({
      id: `row_${idx + 1}_${b.label.toLowerCase().replace(/[^a-z0-9]+/g, "_").slice(0, 20)}`,
      group: b.group,
      label: b.label,
      values,
      bestEntityId,
      higherIsBetter: b.higherIsBetter ?? null,
      isNumeric: nums.length >= 2,
      isDifferent: new Set(nonNull).size > 1 || nonNull.length < entities.length,
    });
  });

  return { matrixRows, winCounts };
}

function buildDeterministicAnalysis(
  entities: ComparisonEntity[],
  sharedDomain: DomainMode,
  userGoal?: string | null
): AnalysisOutput {
  const { matrixRows, winCounts } = buildAlignedMatrixRows(entities);

  // Compute transparent, honest data-driven dimensions
  const maxFacts = Math.max(1, ...entities.map((e) => e.rawAttributes.length));
  const maxWins = Math.max(1, ...entities.map((e) => winCounts.get(e.id) ?? 0));
  const maxSummary = Math.max(1, ...entities.map((e) => e.summary.length));
  const comparableCount = matrixRows.filter((r) => {
    const filled = Object.values(r.values).filter((c) => c.value !== null).length;
    return filled >= 2;
  }).length;

  const dimLabelsByDomain: Record<DomainMode, [string, string]> = {
    tech: ["Prestazioni & Specifiche", "Design & Portabilità"],
    auto: ["Prestazioni & Meccanica", "Dimensioni & Efficienza"],
    place: ["Scala & Demografia", "Territorio & Geografia"],
    food: ["Profilo Nutrizionale", "Qualità & Ingredienti"],
    media: ["Impatto & Rilevanza", "Contenuto & Dettagli"],
    general: ["Caratteristiche Chiave", "Profilo & Contesto"],
  };
  const [dim1Label, dim2Label] = dimLabelsByDomain[sharedDomain] ?? dimLabelsByDomain.general;

  const numericScore = (entId: string) =>
    Math.round(50 + ((winCounts.get(entId) ?? 0) / maxWins) * 42);
  const factsScore = (entId: string) =>
    Math.round(50 + (entities.find((e) => e.id === entId)!.rawAttributes.length / maxFacts) * 42);
  const sourcesScore = (ent: ComparisonEntity) => Math.min(96, 52 + ent.sources.length * 14);
  const docScore = (entId: string) =>
    Math.round(48 + (entities.find((e) => e.id === entId)!.summary.length / maxSummary) * 42);

  const dimensions: ComparisonDimension[] = [
    {
      id: "primary_strength",
      label: dim1Label,
      description: "Vantaggio sui parametri quantitativi e tecnici confrontabili.",
      weight: 6,
      scores: Object.fromEntries(entities.map((e) => [e.id, numericScore(e.id)])),
      rationale: "Basato sul numero di metriche numeriche in cui l'oggetto risulta superiore.",
    },
    {
      id: "secondary_profile",
      label: dim2Label,
      description: "Completezza e qualità delle caratteristiche documentate.",
      weight: 5,
      scores: Object.fromEntries(
        entities.map((e) => [
          e.id,
          Math.round(numericScore(e.id) * 0.35 + factsScore(e.id) * 0.65),
        ])
      ),
      rationale: "Combinazione di primati specifici e ricchezza dei dati tecnici estratti.",
    },
    {
      id: "data_depth",
      label: "Completezza Dati",
      description: "Numero di attributi reali verificati disponibili.",
      weight: 5,
      scores: Object.fromEntries(entities.map((e) => [e.id, factsScore(e.id)])),
      rationale: `Calcolato sui campi estratti da fonti pubbliche (${comparableCount} parametri comparabili).`,
    },
    {
      id: "source_coverage",
      label: "Affidabilità Fonti",
      description: "Copertura e incrocio tra database pubblici indipendenti.",
      weight: 4,
      scores: Object.fromEntries(entities.map((e) => [e.id, sourcesScore(e)])),
      rationale: "Valuta la verifica multi-fonte tra Wikidata, Wikipedia e Open Food Facts.",
    },
    {
      id: "documentation",
      label: "Documentazione",
      description: "Dettaglio descrittivo ufficiale disponibile.",
      weight: 3,
      scores: Object.fromEntries(entities.map((e) => [e.id, docScore(e.id)])),
      rationale: "Misura la profondità delle informazioni enciclopediche estratte.",
    },
  ];

  const entityIds = entities.map((e) => e.id);
  const weightedScores = computeWeightedScores(entityIds, dimensions);
  const sorted = [...entities].sort(
    (a, b) => (weightedScores[b.id] ?? 0) - (weightedScores[a.id] ?? 0)
  );
  const winner = sorted[0];
  const runners = sorted.slice(1);

  const rowValStr = (r: MatrixRow, eid: string) => r.values[eid]?.value ?? "Non disponibile";

  const itemInsights: Record<string, ItemInsight> = {};
  for (const ent of entities) {
    const entWins = matrixRows.filter((r) => r.bestEntityId === ent.id);
    const entMissing = matrixRows.filter((r) => !r.values[ent.id]?.value);

    const pros: string[] = entWins
      .slice(0, 4)
      .map((r) => `Vantaggio su "${r.label}": ${rowValStr(r, ent.id)}`);
    if (pros.length < 4) {
      const winLabels = new Set(entWins.map((r) => r.label.toLowerCase()));
      for (const attr of ent.rawAttributes) {
        if (pros.length >= 4) break;
        if (winLabels.has(attr.label.toLowerCase())) continue;
        if (attr.value && attr.value.length >= 2 && attr.value.length <= 80) {
          pros.push(`${attr.label}: ${attr.value}`);
        }
      }
    }
    if (pros.length === 0) {
      pros.push(
        `${ent.rawAttributes.length} attributi reali verificati da ${ent.sources.length} fonti pubbliche`
      );
    }

    const cons: string[] = [];
    for (const r of matrixRows) {
      if (cons.length >= 3) break;
      if (r.bestEntityId && r.bestEntityId !== ent.id && r.values[ent.id]?.value) {
        const winnerEnt = entities.find((e) => e.id === r.bestEntityId);
        if (winnerEnt) {
          cons.push(
            `Inferiore su "${r.label}": ${rowValStr(r, ent.id)} vs ${rowValStr(r, winnerEnt.id)} (${winnerEnt.name})`
          );
        }
      }
    }
    if (cons.length < 3) {
      for (const r of entMissing.slice(0, 3 - cons.length)) {
        cons.push(`Dato non disponibile nelle fonti per "${r.label}"`);
      }
    }
    if (cons.length === 0) {
      cons.push("Verificare prezzo e disponibilità attuale presso canali ufficiali");
    }

    let keyHighlight: { label: string; value: string } | null = null;
    const bestWin = entWins[0];
    if (bestWin) {
      keyHighlight = {
        label: bestWin.label.slice(0, 30),
        value: rowValStr(bestWin, ent.id).slice(0, 48),
      };
    } else {
      const firstInteresting =
        ent.rawAttributes.find((a) => a.value.length <= 50) || ent.rawAttributes[0];
      if (firstInteresting) {
        keyHighlight = {
          label: firstInteresting.label.slice(0, 30),
          value: firstInteresting.value.slice(0, 48),
        };
      }
    }

    const entTopFacts = entWins
      .slice(0, 2)
      .map((r) => `${r.label.toLowerCase()} (${rowValStr(r, ent.id)})`);
    const entDesc = ent.description || ent.category;
    let summaryIt = "";
    if (entTopFacts.length > 0) {
      summaryIt =
        `${ent.name} (${entDesc}) si distingue per ${entTopFacts.join(" e ")}. ` +
        `Scheda basata su ${ent.rawAttributes.length} attributi reali verificati da ${ent.sources.length} fonti pubbliche.`;
    } else {
      summaryIt =
        (ent.summary || "").slice(0, 260) ||
        `${ent.name} è un/una ${entDesc} con ${ent.rawAttributes.length} attributi reali estratti da ${ent.sources.length} fonti.`;
    }

    itemInsights[ent.id] = {
      overallScore: weightedScores[ent.id] ?? 70,
      summaryIt,
      bestFor:
        ent.id === winner.id
          ? `Chi cerca il miglior equilibrio complessivo secondo i dati disponibili${userGoal ? " in linea con l'obiettivo indicato" : ""}.`
          : entWins.length > 0
          ? `Chi dà priorità a ${entWins[0].label.toLowerCase()} e alle caratteristiche specifiche di ${ent.name}.`
          : `Chi preferisce le caratteristiche distintive di ${ent.name} rispetto alle alternative.`,
      pros: pros.slice(0, 4),
      cons: cons.slice(0, 3),
      keyHighlight,
    };
  }

  const sharedDiffs = matrixRows
    .filter((r) => r.isDifferent && entities.every((e) => Boolean(r.values[e.id]?.value)))
    .slice(0, 6);

  const diffBullets = sharedDiffs
    .map(
      (r) =>
        `• ${r.label}: ${entities.map((e) => `${e.name} ${rowValStr(r, e.id)}`).join(" | ")}`
    )
    .join("\n");

  const perEntityLines = entities
    .map((e) => {
      const eWins = matrixRows.filter((r) => r.bestEntityId === e.id).slice(0, 3);
      const winText =
        eWins.length > 0
          ? `primeggia in ${eWins
              .map((r) => `${r.label} (${rowValStr(r, e.id)})`)
              .join(", ")}`
          : `offre un profilo con ${e.rawAttributes.length} attributi verificati`;
      return `- ${e.name} (${weightedScores[e.id]}/100): ${winText}.`;
    })
    .join("\n");

  const runnerNames = runners
    .map((e) => `${e.name} (${weightedScores[e.id]}/100)`)
    .join(" e ");
  const missingDataNote = matrixRows.some((r) =>
    Object.values(r.values).some((v) => !v.value)
  )
    ? " Alcuni parametri non sono disponibili in tutte le fonti pubbliche e sono stati indicati come non disponibili."
    : "";

  const comparisonSummary =
    `**Sintesi del confronto (dati reali verificati)**\n` +
    `Analizzando ${matrixRows.length} parametri allineati da fonti pubbliche ufficiali (${entities
      .map((e) => `${e.name}: ${e.rawAttributes.length} attributi`)
      .join(", ")}), ${winner.name} ottiene il punteggio complessivo più alto (${
      weightedScores[winner.id]
    }/100) con ${winCounts.get(winner.id) ?? 0} primati quantitativi, seguito da ${runnerNames}.` +
    (userGoal ? ` Valutazione considerata rispetto all'obiettivo: "${userGoal}".` : "") +
    `\n\n**Confronto analitico per differenze chiave**\n` +
    (diffBullets || "I principali parametri disponibili risultano coerenti tra le opzioni confrontate.") +
    `\n\n**Profilo per ciascuna opzione**\n` +
    perEntityLines +
    `\n\n**Raccomandazione**\n` +
    `Scegli ${winner.name} se cerchi l'opzione più solida in base ai dati complessivi emersi dal confronto. ` +
    (runners[0]
      ? `Valuta ${runners[0].name} se le sue caratteristiche specifiche (vedi matrice e pro/contro) si adattano meglio alle tue priorità`
      : `Verifica comunque la matrice completa`) +
    `; le alternative restano preferibili in scenari d'uso mirati.${missingDataNote} ` +
    `Nota: questa analisi è generata dal motore multi-criterio di Kriteria su dati reali; clicca su "Ricalcola spiegazione AI" per ottenere una sintesi discorsiva ancora più approfondita dall'AI gratuita.`;

  return {
    category: entities[0].category || "Confronto",
    domain: sharedDomain,
    winnerEntityId: winner.id,
    verdictHeadline: `${winner.name}: scelta più solida nel confronto tra ${entities.length} opzioni`,
    verdictSummary: comparisonSummary,
    verdictConfidence: computeConfidence(entities, matrixRows),
    aiProvider: "analytical-engine",
    aiModel: "multi-criteria-v1",
    dimensions,
    matrixRows,
    itemInsights,
    suggestedQuestions: [
      `Quali sono le 3 differenze più importanti tra ${entities.map((e) => e.name).join(", ")}?`,
      `In quali casi specifici conviene scegliere ${runners[0]?.name ?? entities[0].name} invece di ${winner.name}?`,
      `Quali dati mancano per una decisione definitiva e dove verificarli?`,
      `Qual è il miglior rapporto tra i punti di forza emersi per il mio uso?`,
    ],
  };
}

export async function reanalyzeVerdictWithAI(params: {
  entities: ComparisonEntity[];
  dimensions: ComparisonDimension[];
  matrixRows: MatrixRow[];
  userGoal: string | null;
}): Promise<{
  winnerEntityId: string;
  verdictHeadline: string;
  verdictSummary: string;
  aiProvider: string;
  aiModel: string;
  weightedScores: Record<string, number>;
}> {
  const { entities, dimensions, matrixRows, userGoal } = params;
  const entityIds = entities.map((e) => e.id);
  const weightedScores = computeWeightedScores(entityIds, dimensions);
  const sorted = [...entities].sort(
    (a, b) => (weightedScores[b.id] ?? 0) - (weightedScores[a.id] ?? 0)
  );
  const mathWinner = sorted[0];

  const weightsDesc = dimensions
    .map(
      (d) =>
        `- ${d.label} (peso ${d.weight}/10): ${entities
          .map((e) => `${e.name}=${d.scores[e.id] ?? 0}`)
          .join(", ")}`
    )
    .join("\n");

  const keyFacts = matrixRows
    .slice(0, 16)
    .map(
      (r) =>
        `- ${r.label}: ${entities
          .map((e) => `${e.name}: ${r.values[e.id]?.value ?? "Non disponibile"}`)
          .join(" | ")}`
    )
    .join("\n");

  const systemPrompt = `Sei Kriteria, analista comparativo esperto in italiano. Devi aggiornare il verdetto di un confronto reale in base ai nuovi pesi/priorità e all'obiettivo dell'utente.
REGOLE: usa SOLO fatti e numeri presenti nella tabella fornita, senza inventare nulla; produci un'analisi ordinata e dettagliata; segnala eventuali dati mancanti. Rispondi SOLO in JSON valido: {"verdictHeadline": "...", "verdictSummary": "..."}.`;

  const userPrompt = `Oggetti e punteggi ponderati attuali:
${entities.map((e) => `- ${e.name}: ${weightedScores[e.id]}/100`).join("\n")}
Vincitore matematico con i pesi scelti: ${mathWinner.name} (${weightedScores[mathWinner.id]}/100).

Pesi impostati dall'utente:
${weightsDesc}

Obiettivo personale dell'utente: ${userGoal?.trim() || "Nessun obiettivo aggiuntivo specificato"}

Dati reali della matrice:
${keyFacts}

Scrivi:
- "verdictHeadline": titolo incisivo e preciso (max 14 parole) coerente con le priorità e il vincitore ${mathWinner.name}.
- "verdictSummary": 3-4 paragrafi ben strutturati e dettagliati in italiano (circa 200-300 parole totali, separati da \\n\\n): (1) sintesi e impatto dei pesi scelti; (2) analisi comparativa dei dati reali più rilevanti per le priorità; (3) raccomandazione chiara su quando preferire ${mathWinner.name} e quando invece convengono le alternative. Cita valori reali specifici.`;

  const aiRes = await generateAICompletion(
    [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    { jsonMode: true, temperature: 0.3, timeoutMs: 45000, maxTokens: 3200 }
  );

  if (aiRes) {
    const parsed = extractJsonObject<{ verdictHeadline?: string; verdictSummary?: string }>(
      aiRes.content
    );
    if (parsed?.verdictHeadline && parsed?.verdictSummary) {
      return {
        winnerEntityId: mathWinner.id,
        verdictHeadline: parsed.verdictHeadline.trim(),
        verdictSummary: parsed.verdictSummary.trim(),
        aiProvider: aiRes.provider,
        aiModel: aiRes.model,
        weightedScores,
      };
    }
  }

  const topDim = [...dimensions].sort((a, b) => b.weight - a.weight)[0];
  return {
    winnerEntityId: mathWinner.id,
    verdictHeadline: `Con le tue priorità vince ${mathWinner.name} (${weightedScores[mathWinner.id]}/100)`,
    verdictSummary: `Applicando i pesi personalizzati (con priorità massima su "${topDim?.label ?? "criteri selezionati"}"), ${mathWinner.name} raggiunge ${weightedScores[mathWinner.id]}/100, superando ${sorted
      .slice(1)
      .map((e) => `${e.name} (${weightedScores[e.id]}/100)`)
      .join(" e ")}.${userGoal ? ` Valutazione aggiornata per l'obiettivo: "${userGoal}".` : ""}`,
    aiProvider: "analytical-engine",
    aiModel: "multi-criteria-v1",
    weightedScores,
  };
}

export async function answerFollowUpQuestion(params: {
  question: string;
  entities: ComparisonEntity[];
  matrixRows: MatrixRow[];
  verdictSummary: string;
  userGoal: string | null;
  history: Array<{ role: "user" | "assistant"; content: string }>;
}): Promise<{ answer: string; aiModel: string }> {
  const { question, entities, matrixRows, verdictSummary, userGoal, history } = params;

  const matrixContext = matrixRows
    .slice(0, 22)
    .map(
      (r) =>
        `- ${r.label}: ${entities
          .map((e) => `${e.name} = ${r.values[e.id]?.value ?? "Non disponibile"}`)
          .join(" | ")}`
    )
    .join("\n");

  const rawExtra = entities
    .map(
      (e) =>
        `[${e.name}] Estratto: ${e.summary.slice(0, 360)} | Fonti: ${e.sources.map((s) => s.name).join(", ")}`
    )
    .join("\n");

  const systemPrompt = `Sei l'assistente AI di Kriteria, un analista comparativo esperto. Rispondi in italiano chiaro, ordinato, plausibile e utile alle domande sul confronto tra: ${entities.map((e) => e.name).join(", ")}.
REGOLE FONDAMENTALI:
1. Basati ESCLUSIVAMENTE sui dati reali verificati riportati qui sotto. NON inventare prezzi, test, opinioni o numeri assenti.
2. Se l'utente chiede un dato non presente (es. prezzo attuale in negozio, benchmark non riportati), dichiaralo onestamente e suggerisci dove verificarlo.
3. Struttura la risposta in modo ordinato (brevi paragrafi e/o elenchi puntati) evidenziando differenze concrete e citando valori reali.
4. Risposta dettagliata ma focalizzata (circa 120-220 parole), con raccomandazione pratica quando pertinente.

CONTESTO DATI REALI VERIFICATI:
${rawExtra}

MATRICE COMPARATIVA:
${matrixContext}

VERDETTO ATTUALE:
${verdictSummary}
${userGoal ? `OBIETTIVO UTENTE: ${userGoal}` : ""}`;

  const messages = [
    { role: "system" as const, content: systemPrompt },
    ...history.slice(-6),
    { role: "user" as const, content: question },
  ];

  const res = await generateAICompletion(messages, {
    jsonMode: false,
    temperature: 0.3,
    maxTokens: 1100,
    timeoutMs: 35000,
  });

  if (res?.content) {
    return { answer: res.content.trim(), aiModel: `${res.provider}/${res.model}` };
  }

  // Honest factual fallback
  const qLower = question.toLowerCase();
  const matchedRows = matrixRows
    .filter((r) => r.label.toLowerCase().split(/\s+/).some((w) => w.length > 3 && qLower.includes(w)))
    .slice(0, 5);

  const fallbackRows = matchedRows.length > 0 ? matchedRows : matrixRows.slice(0, 5);
  const lines = fallbackRows.map(
    (r) =>
      `• **${r.label}**: ${entities
        .map((e) => `${e.name}: ${r.values[e.id]?.value ?? "Non disponibile"}`)
        .join(" | ")}`
  );

  return {
    answer: `Il servizio AI esterno è momentaneamente non raggiungibile. Ecco i dati reali verificati più pertinenti dalla matrice:\n\n${lines.join("\n")}\n\nRiprova tra qualche istante per l'analisi discorsiva completa.`,
    aiModel: "analytical-engine",
  };
}
