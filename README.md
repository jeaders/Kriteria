<div align="center">

<img src="docs/banner.jpeg" alt="Kriteria – Confronta qualsiasi cosa. Scegli con certezza." width="560" />

# Kriteria

**Confronta qualsiasi cosa. Scegli con certezza.**

Dossier comparativi generati da dati pubblici reali (Wikidata, Wikipedia, Open Food Facts) e sintesi AI.

[![Next.js](https://img.shields.io/badge/Next.js-16.4-000000?logo=nextdotjs&logoColor=white)](https://nextjs.org)
[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.9-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)](https://www.postgresql.org)
[![Drizzle ORM](https://img.shields.io/badge/Drizzle_ORM-0.45-C5F74F?logo=drizzle&logoColor=black)](https://orm.drizzle.team)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)](https://tailwindcss.com)

</div>

---

## Indice

- [Cos'è Kriteria](#cosè-kriteria)
- [Screenshot](#screenshot)
- [Funzionalità](#funzionalità)
- [Come funziona la pipeline](#come-funziona-la-pipeline)
- [L'AI che ti aiuta a scegliere](#lai-che-ti-aiuta-a-scegliere)
- [Stack tecnologico](#stack-tecnologico)
- [Avvio locale](#avvio-locale)
- [Variabili d'ambiente](#variabili-dambiente)
- [Script npm](#script-npm)
- [API HTTP](#api-http)
- [Struttura del progetto](#struttura-del-progetto)
- [Qualità del codice](#qualità-del-codice)
- [Fonti dati](#fonti-dati)
- [Note e limiti](#note-e-limiti)
- [Roadmap](#roadmap)
- [Licenza](#licenza)

## Cos'è Kriteria

Kriteria è una web app che mette a confronto **2 o 3 oggetti qualsiasi** – smartphone, cuffie, notebook, console, auto, città, alimenti, film – e produce un **dossier comparativo** con:

- una **matrice di specifiche** allineate, cella per cella, con l'indicazione della fonte per ogni dato;
- un **verdetto AI** in italiano: vincitore, punteggi ponderati, pro/contro e raccomandazioni per profilo d'uso;
- un'**assistente conversazionale** per fare domande di follow-up sul confronto.

Nessun dato è inventato: le specifiche vengono estratte in tempo reale da fonti pubbliche ufficiali e l'AI deve citare solo ciò che è presente nel contesto fornito. Se un dato manca, viene dichiarato mancante.

## Screenshot

<table>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/home.jpeg" alt="Home page con il builder di confronti" />
      <p align="center"><sub><b>Home</b> – builder a 2/3 slot, ricerca live su Wikidata e Wikipedia</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/dossier.jpeg" alt="Dossier di confronto" />
      <p align="center"><sub><b>Dossier</b> – verdetto AI, punteggi, matrice e pro/contro</sub></p>
    </td>
  </tr>
  <tr>
    <td width="50%">
      <img src="docs/screenshots/archivio.jpeg" alt="Archivio dei confronti" />
      <p align="center"><sub><b>Archivio</b> – tutti i dossier salvati, filtrabili per dominio e testo</sub></p>
    </td>
    <td width="50%">
      <img src="docs/screenshots/fonti.jpeg" alt="Pagina delle fonti" />
      <p align="center"><sub><b>Fonti</b> – trasparenza su database pubblici e motore AI</sub></p>
    </td>
  </tr>
</table>

## Funzionalità

- **Confronto universale** – qualsiasi entità riconoscibile da Wikidata/Wikipedia, più i prodotti alimentari da Open Food Facts (anche via codice a barre).
- **Catalogo prodotti locale** – migliaia di prodotti elettronica reali (smartphone, notebook, tablet, cuffie, console, TV, smartwatch, fotocamere, altoparlanti, monitor) importati da Wikidata nel database e cercabili istantaneamente.
- **Ricerca con autocomplete** – suggerimenti live con immagine, categoria e identificativo (QID Wikidata / barcode OFF).
- **Dati 100% reali** – attributi estratti da più fonti, deduplicati e uniti in una matrice allineata per etichetta canonica.
- **Verdetto AI anti-allucinazione** – il modello riceve solo i fatti estratti e ha l'obbligo esplicito di non inventare prezzi, benchmark o numeri.
- **Pesi personalizzabili** – l'utente può cambiare l'importanza dei criteri e ricalcolare la spiegazione del verdetto.
- **Chat sul confronto** – domande libere ("quale sceglieresti per viaggiare?") con contesto della matrice e del verdetto.
- **Obiettivo personale** – campo opzionale ("priorità fotocamera e peso leggero") che l'AI deve tenere in forte considerazione.
- **Fallback deterministico** – se l'AI esterna non risponde, il motore multi-criterio locale produce comunque un'analisi onesta e spiegabile.
- **Trasparenza** – punteggio di confidenza, numero di fatti grezzi, fonti citate, dati mancanti dichiarati.
- **Archivio** – dossier persistiti in PostgreSQL, con preferiti, ricerca e filtro per dominio.

## Come funziona la pipeline

```
Utente: "Sony WH-1000XM5"  "AirPods Max"  "Bose QC Ultra"
        │
        ▼
1. RISOLUZIONE       Ricerca in parallelo su Wikidata + Wikipedia (IT/EN)
   (resolver.ts)     e Open Food Facts; ranking dei candidati; QID/barcode scelto
        │
        ▼
2. ESTRAZIONE        Fetch dettagli entità + infobox + articolo; merge e dedup
   (sources/*)       degli attributi con provenienza (label, valore, unità, URL)
        │
        ▼
3. ANALISI           Prompt AI con solo i fatti estratti → JSON strutturato
   (ai/analyzer.ts)  (dimensioni, punteggi, verdetto, pro/contro, domande)
        │            + motore deterministico multi-criterio come fallback
        ▼
4. SALVATAGGIO       Dossier completo in PostgreSQL (Drizzle ORM)
   (comparison-       → pagina /confronto/[slug] con matrice, radar,
    service.ts)         pesi interattivi e chat
```

Ogni oggetto viene messo in cache nel database (24 ore) per evitare richieste ripetute alle fonti pubbliche.

## L'AI che ti aiuta a scegliere

Kriteria usa **un solo servizio AI esterno: Pollinations** (endpoint compatibile OpenAI, gratuito e senza chiave obbligatoria; con `POLLINATIONS_API_KEY` si ottengono limiti più alti).

Nessun servizio gratuito può garantire disponibilità illimitata, quindi la disponibilità è garantita dall'architettura: se l'AI non risponde, entra in gioco il **motore analitico multi-criterio deterministico** (`analytical-engine/multi-criteria-v1`), che produce comunque verdetto, punteggi, pro/contro e matrice dai fatti reali estratti. Le risposte JSON troncate vengono riparate da un parser dedicato (`extractJsonObject`).

La AI viene usata in tre punti: **analisi iniziale**, **ricalcolo del verdetto** con nuovi pesi e **chat** sul confronto; in tutti e tre il fallback deterministico è attivo.

## Stack tecnologico

| Area | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router, Turbopack) |
| UI | React 19, Tailwind CSS 4, framer-motion, lucide-react, recharts |
| Linguaggio | TypeScript 5.9 |
| Database | PostgreSQL 16 |
| ORM | Drizzle ORM + drizzle-kit (`db:push`) |
| Validazione | Zod |
| Scraping/parsing | cheerio su endpoint pubblici ufficiali |
| AI | Pollinations (API compatibile OpenAI) + motore deterministico locale |

## Avvio locale

**Requisiti:** Node.js 20+ e un PostgreSQL raggiungibile (14+).

```bash
# 1. Dipendenze
npm install

# 2. Database (scegli una delle due opzioni)
docker compose up -d     # opzione A: PostgreSQL 16 in Docker (porta 5432)
createdb app_db          # opzione B: PostgreSQL locale già installato

# 3. Configurazione
cp .env.example .env
# modifica DATABASE_URL se necessario (5432 per Docker, 5433 per il cluster locale)

# 4. Schema
npm run db:migrate       # database nuovo: applica le migrazioni versionate
# npm run db:push       # alternativa: sincronizza direttamente lo schema

# 5. Avvio
npm run dev
# → http://localhost:3000
```

Popolare l'archivio con dossier dimostrativi (richiede rete internet):

```bash
npm run db:seed
```

> Nota: il seed interroga davvero Wikidata/Wikipedia/Open Food Facts e l'AI, quindi richiede connessione e può rispettare i limiti dei provider gratuiti.

## Variabili d'ambiente

| Variabile | Obbligatoria | Descrizione |
| --- | --- | --- |
| `DATABASE_URL` | ✅ | Stringa di connessione PostgreSQL |
| `POLLINATIONS_API_KEY` | ❌ | Chiave Pollinations per limiti più alti (senza chiave usa l'endpoint gratuito) |
| `POLLINATIONS_MODEL` | ❌ | Override del modello Pollinations (default `openai-fast`) |

## Script npm

| Comando | Cosa fa |
| --- | --- |
| `npm run dev` | Server di sviluppo Next.js |
| `npm run build` | Build di produzione |
| `npm start` | Avvia la build di produzione |
| `npm run lint` | ESLint su tutto il progetto |
| `npm run typecheck` | Controllo TypeScript (`tsc --noEmit`) |
| `npm run db:push` | Sincronizza lo schema Drizzle su PostgreSQL (DB esistente) |
| `npm run db:generate` | Genera una nuova migrazione SQL in `drizzle/` |
| `npm run db:migrate` | Applica le migrazioni versionate (DB nuovo) |
| `npm run db:seed` | Crea i dossier dimostrativi con dati live |
| `npm run db:ingest` | Importa il catalogo prodotti da Wikidata (`--limit=`, `--category=`, `--dry-run`) |
| `npm test` | Test unitari (node:test + tsx) |

## API HTTP

| Metodo | Endpoint | Descrizione |
| --- | --- | --- |
| `GET` | `/api/comparisons` | Lista dei dossier (`featured`, `favorites`, `domain`, `q`, `limit`) |
| `POST` | `/api/comparisons` | Crea un confronto (2–3 item, obiettivo, dominio) |
| `POST` | `/api/comparisons/stream` | Come sopra, ma in streaming SSE con avanzamento in tempo reale |
| `GET` | `/api/comparisons/[id]` | Dettaglio dossier per UUID o slug |
| `POST` | `/api/comparisons/[id]/reanalyze` | Ricalcola il verdetto con nuovi pesi/obiettivo |
| `POST` | `/api/comparisons/[id]/chat` | Domanda di follow-up all'assistente sul confronto |
| `GET` | `/api/search?q=&domain=` | Ricerca live nelle fonti pubbliche + catalogo locale |
| `GET` | `/api/products?q=&category=&limit=&offset=` | Catalogo prodotti (`categories=true` per le categorie) |
| `GET` | `/api/status` | Stato di database e motore AI |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/image?url=` | Proxy/validazione delle immagini delle entità |

## Struttura del progetto

```
Kriteria/
├── docs/                      # banner e screenshot per il README
├── public/images/             # asset statici (prisma ottico dell'hero)
├── src/
│   ├── app/
│   │   ├── page.tsx                    # home con builder
│   │   ├── archivio/                   # archivio dossier
│   │   ├── confronto/[slug]/           # dettaglio dossier
│   │   ├── fonti/                     # pagina trasparenza fonti
│   │   └── api/                       # route handlers (vedi tabella API)
│   ├── components/            # builder, matrice, radar, chat, dossier, ...
│   ├── db/
│   │   ├── schema.ts                  # tabelle Drizzle (entities, comparisons, messages, products)
│   │   ├── index.ts                   # pool PostgreSQL + client Drizzle
│   │   ├── migrate.ts                 # applica le migrazioni versionate
│   │   ├── ingest-products.ts         # importa il catalogo prodotti da Wikidata
│   │   └── seed.ts                    # seed con dati live
│   └── lib/
│       ├── ai/                        # client AI (Pollinations) + analyzer
│       ├── sources/                   # wikidata, wikipedia, openfoodfacts, resolver
│       ├── catalog*.ts                # catalogo prodotti, categorie, ranking
│       ├── comparison-service.ts      # orchestrazione e persistenza
│       ├── types.ts                   # tipi condivisi
│       ├── validators.ts              # schemi Zod
│       └── utils.ts                   # scoring, slugify, formattazione
├── drizzle/                   # migrazioni SQL versionate
├── docker-compose.yml         # PostgreSQL 16 per lo sviluppo
├── drizzle.config.ts
└── package.json
```

## Qualità del codice

Il progetto è verificato con:

```bash
npm run typecheck && npm run lint && npm run build
```

Tutti i controlli passano su `main`.

## Fonti dati

- [Wikidata](https://www.wikidata.org) – entità, claim strutturati e immagini (licenza CC0)
- [Wikipedia IT](https://it.wikipedia.org) / [Wikipedia EN](https://en.wikipedia.org) – infobox e testi (CC BY-SA)
- [Open Food Facts](https://world.openfoodfacts.org) – prodotti alimentari e valori nutrizionali (ODbL)
- [Wikimedia Commons](https://commons.wikimedia.org) – fotografie delle entità

Le immagini provengono da Wikimedia Commons / Open Food Facts e vengono mostrate tramite proxy interno.

## Note e limiti

- I dati sono enciclopedici: **i prezzi attuali di mercato non sono inclusi** (le fonti pubbliche non li forniscono in modo affidabile) e quando mancano l'app lo dichiara.
- Il catalogo prodotti è un indice di scoperta: quando avvii un confronto, le specifiche complete vengono comunque riscaricate dalle fonti live. Puoi aggiornarlo con `npm run db:ingest`.
- I provider AI gratuiti hanno rate limit e possono rallentare nelle ore di punta: il fallback deterministico garantisce comunque una risposta.
- La lingua dell'interfaccia e delle analisi è l'italiano.
- Le cache delle entità scadono dopo 24 ore.

## Roadmap

Il piano completo per migliorare l'app è in **[ROADMAP.md](ROADMAP.md)**. In sintesi, le prossime tappe:

1. **Fondamenta** – CI, test e migrations versionate sono attivi; restano e2e, logging e rate limiting.
2. **Catalogo prodotti** – ingestione da Wikidata attiva (10 categorie elettronica); restano ricerca ibrida, pagina prodotto e altre fonti.
3. **Vera AI di scelta** – wizard "Scegli per me", RAG su pgvector, function calling, prezzi, feedback e valutazione della fedeltà.
4. **Prodotto** – mobile-first, dark mode, PWA, account, condivisione, SEO.

## Licenza

Distribuito sotto licenza **MIT** – Copyright (c) 2026 **Alex Mirici Web Developer**. Vedi il file [LICENSE](LICENSE).
