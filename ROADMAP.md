# Roadmap di Kriteria

> Obiettivo: trasformare Kriteria da "confronto tra ciò che conosci" a **motore di decisione** che ti aiuta a capire cosa comprare, scegliendo dal catalogo completo dei prodotti e spiegando il perché con dati verificati.

**Stato attuale (v0.1):** confronto live 2/3 oggetti da Wikidata/Wikipedia/Open Food Facts, dossier AI multi-provider con fallback deterministico, matrice specifiche, pesi personalizzati, chat, archivio su PostgreSQL.

**Legenda:** 🟢 pronto · 🟡 in corso · ⚪ da fare · impatto 🔥 / sforzo 🛠

---

## M1 – Fondamenta e qualità · 🟡

*Perché:* oggi niente test né CI: ogni modifica è un rischio. Prima di costruire, blindare.

- [x] **CI GitHub Actions**: `typecheck`, `lint`, test e `build` a ogni push/PR
- [x] **Migrations Drizzle versionate** (`db:generate` + `db:migrate`) oltre a `db:push`
- [x] **Test unitari** su scoring, misure, slug, parsing JSON e formattazione
- [x] **docker-compose** con PostgreSQL 16 pronto all'uso
- [ ] **Test e2e Playwright** sui flussi: crea confronto → dossier → chat
- [ ] Gestione errori uniforme + logging strutturato (pino) e request-id
- [ ] **Header di sicurezza** (CSP) e **rate limiting** sulle API pubbliche
- [ ] Health-check arricchito (DB, provider AI, spazio disco)

## M2 – Catalogo prodotti nel database · 🟡

*Perché:* è la base per una vera AI di scelta: senza un catalogo l'AI può solo confrontare ciò che l'utente scrive.

- [x] Nuova tabella `products`: nome, brand, categoria, `attributes JSONB`, `sources JSONB`, `popularity`, `image_url`, anno di uscita
- [x] Tabella `product_categories` con conteggio prodotti per categoria
- [ ] Tabelle di supporto: `product_aliases` (nomi alternativi) e `product_relations` (successore/predecessore)
- [x] **Ingestione da Wikidata SPARQL** per 10 categorie elettronica: smartphone, notebook, tablet, cuffie, console, TV, smartwatch, fotocamere, altoparlanti, monitor
- [ ] Ingestione anche da Open Food / Open Products / Open Beauty Facts per il resto del catalogo
- [x] Script `db:ingest` incrementale con dedup, upsert e log di copertura
- [ ] **Ricerca ibrida** completa: `pg_trgm` + full-text italiano (oggi: ILIKE + ranking in memoria)
- [ ] Pagina `/prodotto/[slug]` con scheda, specifiche e confronti correlati
- [x] Integrazione nel builder: i risultati del catalogo locale compaiono prima di quelli live
- [x] Misura della copertura: conteggio per categoria e popolarità

## M3 – La vera AI che ti aiuta a scegliere · ⚪

*Perché:* è la richiesta centrale: un consulente che ti fa le domande giuste e propone la scelta, non un semplice confrontatore.

- [ ] **Wizard "Scegli per me"**: domande adattive (budget, uso, priorità, vincoli come "silenzioso", "piccolo", "compatibile Apple")
- [ ] L'AI seleziona dal catalogo **3 candidati** e spiega perché, con pro/contro e dati citati
- [ ] **RAG sul catalogo**: embeddings con `pgvector` per recupero semantico dei prodotti
- [ ] **Function calling** per interrogare il catalogo (filtri per prezzo/categoria/specifiche) invece di "immaginare"
- [ ] **Prezzi**: feed opzionali (Amazon PAAPI, Keepa) con chiavi; badge prezzo + storico quando disponibile
- [ ] **Feedback loop**: 👍/👎 per confronti e raccomandazioni; pesi appresi per utente
- [ ] **Evaluation harness**: golden set di ~100 confronti, misure di fedeltà ai fatti, copertura, latenza
- [ ] **Guardrails**: ogni affermazione del verdetto deve citare un fatto della matrice; altrimenti l'AI dichiara il limite
- [ ] Cache delle risposte AI per ridurre latenza e costi
- [ ] Chat proattiva: l'assistente propone le domande che contano ("lo userai in viaggio?")

## M4 – Esperienza di prodotto · ⚪

- [ ] Layout **mobile-first** rifinito (oggi è ottimizzato per desktop)
- [ ] **Dark mode** con design token coerenti
- [ ] **PWA** installabile + offline per l'archivio
- [ ] **Condivisione**: card Open Graph dinamiche per ogni dossier e link corti
- [ ] **Account utente** (magic link) con sincronizzazione preferiti e confronti
- [ ] **Internazionalizzazione** (IT default, EN)
- [ ] Accessibilità WCAG AA: focus visibile, contrasti, aria-label, tastiera
- [ ] Skeleton loading e streaming ancora più fluidi
- [ ] Onboarding guidato alla home con esempi per dominio

## M5 – SEO e crescita · ⚪

- [ ] Pagine pre-renderizzate per i confronti popolari ("iPhone 16 Pro vs Galaxy S24 Ultra")
- [ ] `sitemap.xml` + `robots.txt` + JSON-LD (`Product`, `FAQPage`, `BreadcrumbList`)
- [ ] Contenuti editoriali: guide "come scegliere", spiegazioni dei criteri
- [ ] Analytics privacy-friendly (Umami/Plausible) e misura delle conversioni

## M6 – Scala e operazioni · ⚪

- [ ] Coda background per ingestion e analisi AI (pg-boss / BullMQ)
- [ ] Caching HTTP e ISR per le pagine pubbliche
- [ ] Monitoraggio (OpenTelemetry / Sentry) + metriche e dashboard
- [ ] Backup automatici del database e restore testato
- [ ] Deploy containerizzato (Dockerfile) + ambiente staging
- [ ] Routing intelligente dei provider AI e budget guard (costi/limiti)

## M7 – Funzioni avanzate (dopo) · ⚪

- [ ] Confronti a 4+ oggetti
- [ ] Storico prezzi e alert ("avvisami se scende sotto X")
- [ ] Community: correzioni alle schede, recensioni verificate
- [ ] API pubblica documentata (OpenAPI) per developers
- [ ] Modalità offline con catalogo locale

---

## Backlog prioritizzato

| Priorità | Area | Miglioramento | Impatto | Sforzo |
| --- | --- | --- | --- | --- |
| P0 | Qualità | CI + test + migrations | 🔥🔥🔥 | 🛠🛠 |
| P0 | Catalogo | Tabella `products` + ingestione Wikidata | 🔥🔥🔥 | 🛠🛠🛠 |
| P0 | AI | Wizard "Scegli per me" con 3 candidati | 🔥🔥🔥 | 🛠🛠🛠 |
| P1 | AI | RAG con pgvector + function calling | 🔥🔥🔥 | 🛠🛠🛠 |
| P1 | Dati | Ricerca ibrida (trigram + full-text) | 🔥🔥 | 🛠🛠 |
| P1 | AI | Evaluation harness + guardrails | 🔥🔥 | 🛠🛠 |
| P1 | UX | Mobile-first + dark mode | 🔥🔥 | 🛠🛠 |
| P2 | Dati | Prezzi da feed opzionali | 🔥🔥 | 🛠🛠🛠 |
| P2 | UX | Account e sincronizzazione | 🔥🔥 | 🛠🛠🛠 |
| P2 | SEO | Pagine confronti popolari + OG dinamiche | 🔥🔥 | 🛠🛠 |
| P3 | Ops | Coda, monitoraggio, deploy | 🔥 | 🛠🛠 |
| P3 | Extra | API pubblica, community, alert prezzi | 🔥 | 🛠🛠🛠 |

---

## Metriche di successo

- **Copertura catalogo**: ≥ 5.000 prodotti elettronica con ≥ 8 attributi e immagine
- **Qualità AI**: ≥ 90% dei verdetti fedeli ai fatti della matrice (eval harness)
- **Latenza**: dossier completo in < 20 s con provider gratuiti, < 8 s con chiave
- **Decisione**: l'utente arriva a una scelta in ≤ 3 passaggi dal "Scegli per me"
- **Affidabilità**: < 1% di errori 5xx; 100% delle fonti citate nelle pagine

## Come contribuire

1. Apri una issue scegliendo una voce della roadmap.
2. Branch `feat/<area>-<nome>`, PR piccola con test.
3. La CI deve essere verde; una review approvata prima del merge.
