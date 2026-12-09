"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeftRight,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Database,
  Globe2,
  Loader2,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Utensils,
  Car,
  BookOpen,
  X,
  AlertCircle,
  Minus,
} from "lucide-react";
import type {
  ComparisonInputItem,
  DomainMode,
  SearchCandidate,
  StreamEventPayload,
} from "@/lib/types";
import { cn, formatProviderLabel, getSlotTheme } from "@/lib/utils";
import { EntityImage } from "./EntityImage";

interface SlotState {
  query: string;
  selected: SearchCandidate | null;
}

interface TelemetrySlot {
  status: "idle" | "resolving" | "resolved" | "extracted";
  name: string;
  category?: string;
  wikidataId?: string | null;
  imageUrl?: string | null;
  factCount?: number;
  sources?: string[];
}

const DOMAIN_TABS: Array<{ id: DomainMode; label: string; icon: typeof Globe2; placeholder: string[] }> = [
  {
    id: "general",
    label: "Universale",
    icon: Globe2,
    placeholder: ["Es. iPhone 16 Pro, Roma, Nutella...", "Es. Galaxy S24 Ultra, Tokyo...", "Es. Pixel 9 Pro (opzionale)"],
  },
  {
    id: "tech",
    label: "Tech",
    icon: Cpu,
    placeholder: ["Es. MacBook Air M3", "Es. Dell XPS 13", "Es. ThinkPad X1 Carbon"],
  },
  {
    id: "auto",
    label: "Auto",
    icon: Car,
    placeholder: ["Es. Tesla Model 3", "Es. Porsche Taycan", "Es. BMW i4"],
  },
  {
    id: "place",
    label: "Luoghi",
    icon: Globe2,
    placeholder: ["Es. Milano", "Es. Barcellona", "Es. Amsterdam"],
  },
  {
    id: "food",
    label: "Alimenti",
    icon: Utensils,
    placeholder: ["Es. Nutella Ferrero", "Es. Crema Novi", "Es. Crema Pan di Stelle"],
  },
  {
    id: "media",
    label: "Cultura",
    icon: BookOpen,
    placeholder: ["Es. Dune", "Es. Il Signore degli Anelli", "Es. Fondazione"],
  },
];

const QUICK_IDEAS: Array<{
  label: string;
  domain: DomainMode;
  items: [string, string, string];
  goal: string;
}> = [
  {
    label: "Cuffie ANC",
    domain: "tech",
    items: ["Sony WH-1000XM5", "AirPods Max", "Bose QuietComfort 45"],
    goal: "Migliore per comfort, viaggi e qualità audio",
  },
  {
    label: "Formaggi DOP",
    domain: "food",
    items: ["Parmigiano Reggiano", "Grana Padano", "Pecorino Romano"],
    goal: "Confronto valori nutrizionali, proteine e sale",
  },
  {
    label: "Linguaggi",
    domain: "tech",
    items: ["Python", "JavaScript", "Rust"],
    goal: "Scegliere il miglior linguaggio da imparare per versatilità e prestazioni",
  },
  {
    label: "Pianeti",
    domain: "general",
    items: ["Marte", "Venere", "Giove"],
    goal: "Confronto scientifico su massa, orbita, atmosfera e gravità",
  },
  {
    label: "Capitali EU",
    domain: "place",
    items: ["Parigi", "Berlino", "Madrid"],
    goal: "Confronto geografico, demografico e culturale per un viaggio",
  },
];

function SlotInputCard({
  index,
  slot,
  domain,
  placeholder,
  isOptional,
  onChangeQuery,
  onSelectCandidate,
  onClear,
  onRemoveSlot,
  disabled,
}: {
  index: number;
  slot: SlotState;
  domain: DomainMode;
  placeholder: string;
  isOptional: boolean;
  onChangeQuery: (q: string) => void;
  onSelectCandidate: (c: SearchCandidate) => void;
  onClear: () => void;
  onRemoveSlot?: () => void;
  disabled: boolean;
}) {
  const theme = getSlotTheme(index);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [candidates, setCandidates] = useState<SearchCandidate[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [focused, setFocused] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, []);

  useEffect(() => {
    if (slot.selected || !open) return;
    const trimmed = slot.query.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(trimmed)}&domain=${encodeURIComponent(domain)}`,
          { signal: controller.signal }
        );
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchCandidate[] };
          setCandidates(data.results ?? []);
          setActiveIndex(-1);
        }
      } catch {
        // aborted or transient network error
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }, 260);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [slot.query, slot.selected, domain, open]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open || candidates.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % candidates.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((prev) => (prev <= 0 ? candidates.length - 1 : prev - 1));
    } else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      onSelectCandidate(candidates[activeIndex]);
      setOpen(false);
    } else if (e.key === "Escape") {
      setOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative flex-1 min-w-0">
      <div
        className={cn(
          "relative rounded-2xl border bg-white p-3.5 transition-all duration-200 min-h-[118px] flex flex-col justify-between",
          slot.selected
            ? "shadow-[0_6px_20px_-10px_rgba(14,17,22,0.12)]"
            : focused
            ? "shadow-[0_10px_28px_-14px_rgba(14,17,22,0.16)]"
            : "border-[#0E1116]/[0.09] hover:border-[#0E1116]/[0.18]"
        )}
        style={{
          borderColor: slot.selected || focused ? theme.border : undefined,
          boxShadow: focused
            ? `0 0 0 3px rgba(${theme.colorRgb}, 0.12), 0 10px 26px -14px rgba(14,17,22,0.12)`
            : undefined,
        }}
      >
        {/* Top optical accent bar */}
        <div
          className="absolute inset-x-4 top-0 h-[2.5px] rounded-b-full transition-opacity duration-300"
          style={{
            backgroundColor: theme.color,
            opacity: slot.selected || slot.query.trim().length > 0 || focused ? 0.95 : 0.25,
          }}
        />

        {/* Slot header */}
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <span
              className="inline-flex h-5 w-5 items-center justify-center rounded-md font-mono text-[11px] font-bold text-white"
              style={{ backgroundColor: theme.color }}
            >
              {theme.letter}
            </span>
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#4B525E]">
              {theme.name}
              {isOptional && !slot.selected && !slot.query && (
                <span className="ml-1 font-normal normal-case tracking-normal text-[#78808E]">
                  · opz.
                </span>
              )}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {(slot.selected || slot.query) && !disabled && (
              <button
                type="button"
                onClick={() => {
                  onClear();
                  setCandidates([]);
                  setTimeout(() => inputRef.current?.focus(), 20);
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[#78808E] hover:bg-[#F0EEE9] hover:text-[#0E1116] transition-colors"
                title="Svuota slot"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
            {onRemoveSlot && !disabled && (
              <button
                type="button"
                onClick={onRemoveSlot}
                className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-[#78808E] hover:bg-[#F0EEE9] hover:text-[#0E1116] transition-colors"
                title="Rimuovi terzo oggetto"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Selected Entity Preview OR Search Input */}
        {slot.selected ? (
          <motion.div
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            className="flex items-center gap-3 pt-0.5"
          >
            <EntityImage
              src={slot.selected.imageUrl}
              alt={slot.selected.name}
              slotIndex={index}
              className="h-14 w-14 shrink-0 rounded-xl border border-[#0E1116]/[0.08]"
            />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[14.5px] font-bold text-[#0E1116] leading-snug">
                {slot.selected.name}
              </p>
              <p className="line-clamp-1 text-[12px] text-[#4B525E] mt-0.5">
                {slot.selected.description || slot.selected.category}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                <span
                  className="inline-flex items-center rounded-md px-1.5 py-0.5 text-[10.5px] font-semibold border"
                  style={{
                    backgroundColor: theme.softBg,
                    color: theme.text,
                    borderColor: theme.border,
                  }}
                >
                  {slot.selected.category}
                </span>
                <span className="font-mono text-[10px] text-[#78808E]">
                  {slot.selected.wikidataId || slot.selected.barcode || slot.selected.sourceLabel}
                </span>
              </div>
            </div>
          </motion.div>
        ) : (
          <div className="space-y-1.5">
            <div className="relative flex items-center">
              <Search className="pointer-events-none absolute left-0 h-4 w-4 text-[#78808E]" />
              <input
                ref={inputRef}
                type="text"
                value={slot.query}
                disabled={disabled}
                onFocus={() => {
                  setFocused(true);
                  setOpen(true);
                }}
                onBlur={() => setFocused(false)}
                onChange={(e) => {
                  const val = e.target.value;
                  onChangeQuery(val);
                  if (val.trim().length < 2) {
                    setCandidates([]);
                    setLoading(false);
                  } else {
                    setLoading(true);
                  }
                  setOpen(true);
                }}
                onKeyDown={handleKeyDown}
                placeholder={placeholder}
                className="w-full bg-transparent pl-6 pr-6 py-1.5 text-[14.5px] font-medium text-[#0E1116] placeholder:text-[#969DA9] placeholder:font-normal focus:outline-none"
                aria-label={`Cerca ${theme.name}`}
              />
              {loading && (
                <Loader2 className="absolute right-0 h-3.5 w-3.5 animate-spin text-[#4B525E]" />
              )}
            </div>
            <p className="text-[11px] text-[#78808E] truncate">
              {slot.query.trim().length >= 2
                ? "Scegli dal menu o avvia direttamente"
                : domain === "food"
                ? "Ricerca live su Open Food Facts e Wikidata"
                : "Ricerca live su Wikidata e Wikipedia"}
            </p>
          </div>
        )}
      </div>

      {/* Live Autocomplete Dropdown */}
      <AnimatePresence>
        {open && !slot.selected && slot.query.trim().length >= 2 && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.985 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="absolute left-0 right-0 top-[calc(100%+8px)] z-50 overflow-hidden rounded-2xl border border-[#0E1116]/[0.1] bg-white shadow-[0_20px_50px_-14px_rgba(14,17,22,0.22)]"
          >
            {loading && candidates.length === 0 ? (
              <div className="flex items-center gap-2.5 px-4 py-4 text-[13px] text-[#4B525E]">
                <Loader2 className="h-4 w-4 animate-spin text-[#3B49DF]" />
                Ricerca nei database pubblici in corso...
              </div>
            ) : candidates.length === 0 ? (
              <div className="px-4 py-4 text-[12.5px] text-[#4B525E]">
                Nessun suggerimento immediato per{" "}
                <span className="font-semibold text-[#0E1116]">&ldquo;{slot.query}&rdquo;</span>.
                Puoi comunque avviare il confronto per la ricerca estesa.
              </div>
            ) : (
              <ul className="max-h-[300px] overflow-y-auto py-1.5 divide-y divide-[#0E1116]/[0.04]">
                {candidates.map((c, cIdx) => (
                  <li key={c.sourceKey}>
                    <button
                      type="button"
                      onMouseDown={(e) => {
                        e.preventDefault();
                        onSelectCandidate(c);
                        setOpen(false);
                      }}
                      className={cn(
                        "w-full flex items-center gap-3 px-3.5 py-2.5 text-left transition-colors",
                        activeIndex === cIdx ? "bg-[#F0EEE9]" : "hover:bg-[#F8F7F4]"
                      )}
                    >
                      <EntityImage
                        src={c.imageUrl}
                        alt={c.name}
                        slotIndex={index}
                        className="h-10 w-10 shrink-0 rounded-lg border border-[#0E1116]/[0.07]"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-semibold text-[#0E1116]">
                            {c.name}
                          </span>
                          <span className="shrink-0 rounded-md bg-[#F0EEE9] px-1.5 py-0.5 text-[10px] font-medium text-[#4B525E]">
                            {c.category}
                          </span>
                        </div>
                        <p className="truncate text-[11.5px] text-[#78808E] mt-0.5">
                          {c.description || c.sourceLabel}
                        </p>
                      </div>
                      <span className="shrink-0 font-mono text-[10px] text-[#78808E] hidden sm:inline">
                        {c.sourceLabel === "Open Food Facts" ? "OFF" : c.wikidataId || "Wiki"}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ComparisonBuilder() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialA = searchParams.get("a")?.trim() ?? "";
  const initialB = searchParams.get("b")?.trim() ?? "";
  const initialC = searchParams.get("c")?.trim() ?? "";
  const initialGoal = searchParams.get("goal")?.trim() ?? "";
  const initialDomainParam = searchParams.get("domain")?.trim() as DomainMode | undefined;

  const [domain, setDomain] = useState<DomainMode>(() =>
    initialDomainParam && DOMAIN_TABS.some((t) => t.id === initialDomainParam)
      ? initialDomainParam
      : "general"
  );
  const [slotCount, setSlotCount] = useState<2 | 3>(() =>
    (initialA || initialB) && !initialC ? 2 : 3
  );
  const [slots, setSlots] = useState<[SlotState, SlotState, SlotState]>(() => [
    { query: initialA, selected: null },
    { query: initialB, selected: null },
    { query: initialC, selected: null },
  ]);
  const [userGoal, setUserGoal] = useState(() => initialGoal);
  const [showGoal, setShowGoal] = useState(() => Boolean(initialGoal));

  // Live streaming telemetry state
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [statusMessage, setStatusMessage] = useState("");
  const [activeStage, setActiveStage] = useState<string>("resolving");
  const [aiBadge, setAiBadge] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [telemetrySlots, setTelemetrySlots] = useState<TelemetrySlot[]>([]);

  const activeTab = DOMAIN_TABS.find((t) => t.id === domain) ?? DOMAIN_TABS[0];

  const updateSlot = useCallback((idx: number, next: SlotState) => {
    setSlots((prev) => {
      const copy: [SlotState, SlotState, SlotState] = [...prev] as [SlotState, SlotState, SlotState];
      copy[idx] = next;
      return copy;
    });
    setErrorMsg(null);
  }, []);

  const swapSlots = (i: number, j: number) => {
    if (isRunning) return;
    setSlots((prev) => {
      const copy: [SlotState, SlotState, SlotState] = [...prev] as [SlotState, SlotState, SlotState];
      const temp = copy[i];
      copy[i] = copy[j];
      copy[j] = temp;
      return copy;
    });
  };

  const filledSlots = slots
    .slice(0, slotCount)
    .filter((s) => s.selected !== null || s.query.trim().length >= 2);

  const canCompare = filledSlots.length >= 2 && !isRunning;

  const handleQuickIdea = (idea: (typeof QUICK_IDEAS)[number]) => {
    setDomain(idea.domain);
    setSlotCount(3);
    setSlots([
      { query: idea.items[0], selected: null },
      { query: idea.items[1], selected: null },
      { query: idea.items[2], selected: null },
    ]);
    setUserGoal(idea.goal);
    setShowGoal(true);
    setErrorMsg(null);
  };

  const handleStartComparison = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!canCompare) {
      setErrorMsg("Inserisci almeno 2 oggetti reali per avviare il confronto.");
      return;
    }

    const activeInputs: ComparisonInputItem[] = filledSlots.map((s) => {
      if (s.selected) {
        return {
          query: s.selected.name,
          sourceKey: s.selected.sourceKey,
          sourceType: s.selected.sourceType,
          wikidataId: s.selected.wikidataId ?? null,
          barcode: s.selected.barcode ?? null,
          wikiTitle: s.selected.wikiTitle ?? null,
          wikiLang: s.selected.wikiLang ?? null,
          domain: s.selected.domain,
        };
      }
      return { query: s.query.trim(), domain };
    });

    setErrorMsg(null);
    setIsRunning(true);
    setProgress(6);
    setActiveStage("resolving");
    setAiBadge(null);
    setStatusMessage("Connessione ai database pubblici verificati...");
    setTelemetrySlots(
      activeInputs.map((inp) => ({
        status: "resolving",
        name: inp.query,
      }))
    );

    try {
      const res = await fetch("/api/comparisons/stream", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: activeInputs,
          userGoal: userGoal.trim() || null,
          domainHint: domain,
        }),
      });

      if (!res.ok || !res.body) {
        const errData = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || "Errore durante l'avvio del confronto.");
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let completedSlug: string | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const parts = buffer.split("\n\n");
        buffer = parts.pop() ?? "";

        for (const chunk of parts) {
          const line = chunk.trim();
          if (!line.startsWith("data:")) continue;
          const jsonStr = line.slice(5).trim();
          if (!jsonStr) continue;

          let evt: StreamEventPayload;
          try {
            evt = JSON.parse(jsonStr) as StreamEventPayload;
          } catch {
            continue;
          }

          if (typeof evt.progress === "number") {
            setProgress((prev) => Math.max(prev, evt.progress!));
          }
          if (evt.message) {
            setStatusMessage(evt.message);
          }
          if (evt.stage) {
            setActiveStage(evt.stage);
          }

          if (evt.type === "entity_resolved" && typeof evt.slotIndex === "number" && evt.entity) {
            setTelemetrySlots((prev) =>
              prev.map((ts, i) =>
                i === evt.slotIndex
                  ? {
                      ...ts,
                      status: "resolved",
                      name: evt.entity!.name,
                      category: evt.entity!.category,
                      wikidataId: evt.entity!.wikidataId,
                    }
                  : ts
              )
            );
          } else if (
            evt.type === "entity_extracted" &&
            typeof evt.slotIndex === "number" &&
            evt.entity
          ) {
            setTelemetrySlots((prev) =>
              prev.map((ts, i) =>
                i === evt.slotIndex
                  ? {
                      ...ts,
                      status: "extracted",
                      name: evt.entity!.name,
                      category: evt.entity!.category,
                      wikidataId: evt.entity!.wikidataId,
                      imageUrl: evt.entity!.imageUrl,
                      factCount: evt.entity!.factCount,
                      sources: evt.entity!.sources,
                    }
                  : ts
              )
            );
          } else if (evt.type === "ai_status" && evt.aiProvider) {
            setAiBadge(formatProviderLabel(evt.aiProvider, evt.aiModel));
          } else if (evt.type === "complete" && evt.slug) {
            completedSlug = evt.slug;
            setProgress(100);
          } else if (evt.type === "error") {
            throw new Error(evt.message || "Errore durante l'analisi dei dati.");
          }
        }
      }

      if (completedSlug) {
        await new Promise((r) => setTimeout(r, 350));
        router.push(`/confronto/${completedSlug}`);
      } else {
        throw new Error("Connessione interrotta prima del completamento del dossier.");
      }
    } catch (err) {
      setIsRunning(false);
      setErrorMsg(
        err instanceof Error ? err.message : "Errore imprevisto. Riprova tra qualche istante."
      );
    }
  };

  return (
    <div id="confronta" className="w-full max-w-5xl mx-auto">
      <div className="kriteria-surface-elevated rounded-[1.75rem] p-4 sm:p-6 lg:p-7 backdrop-blur-xl">
        <AnimatePresence mode="wait">
          {!isRunning ? (
            <motion.form
              key="builder-form"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              onSubmit={handleStartComparison}
              className="space-y-5"
            >
              {/* Top control bar: Domain switcher + 2/3 Slot toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0 no-scrollbar">
                  {DOMAIN_TABS.map((tab) => {
                    const active = domain === tab.id;
                    const Icon = tab.icon;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setDomain(tab.id)}
                        className={cn(
                          "relative inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12.5px] font-medium transition-colors whitespace-nowrap shrink-0",
                          active ? "text-white" : "text-[#4B525E] hover:text-[#0E1116] hover:bg-[#F0EEE9]"
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="kriteria-domain-pill"
                            transition={{ type: "spring", stiffness: 460, damping: 34 }}
                            className="absolute inset-0 rounded-full bg-[#0E1116]"
                          />
                        )}
                        <Icon className="relative z-10 h-3.5 w-3.5" />
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 2 vs 3 slots switcher */}
                <div className="inline-flex items-center self-start sm:self-auto rounded-full bg-[#F0EEE9] p-0.5 border border-[#0E1116]/[0.06] shrink-0">
                  {([2, 3] as const).map((count) => (
                    <button
                      key={count}
                      type="button"
                      onClick={() => setSlotCount(count)}
                      className={cn(
                        "relative rounded-full px-3 py-1 text-[12px] font-semibold transition-colors",
                        slotCount === count ? "text-[#0E1116]" : "text-[#78808E] hover:text-[#0E1116]"
                      )}
                    >
                      {slotCount === count && (
                        <motion.span
                          layoutId="kriteria-slot-count"
                          transition={{ type: "spring", stiffness: 460, damping: 34 }}
                          className="absolute inset-0 rounded-full bg-white shadow-xs"
                        />
                      )}
                      <span className="relative z-10">{count} oggetti</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* 2 or 3 Interactive Optical Slots separated by VS swap medallions */}
              <div
                className={cn(
                  "grid gap-3 items-stretch",
                  slotCount === 3
                    ? "grid-cols-1 lg:grid-cols-[1fr_auto_1fr_auto_1fr]"
                    : "grid-cols-1 md:grid-cols-[1fr_auto_1fr]"
                )}
              >
                <SlotInputCard
                  index={0}
                  slot={slots[0]}
                  domain={domain}
                  placeholder={activeTab.placeholder[0]}
                  isOptional={false}
                  disabled={isRunning}
                  onChangeQuery={(q) => updateSlot(0, { query: q, selected: null })}
                  onSelectCandidate={(c) => updateSlot(0, { query: c.name, selected: c })}
                  onClear={() => updateSlot(0, { query: "", selected: null })}
                />

                {/* VS Medallion 1 (Swap A <-> B) */}
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => swapSlots(0, 1)}
                    title="Scambia Oggetto A e Oggetto B"
                    className={cn(
                      "group relative flex h-9 w-9 items-center justify-center rounded-full border text-[10.5px] font-bold tracking-wider transition-all duration-200",
                      filledSlots.length >= 2
                        ? "border-[#3B49DF]/30 bg-[#EEF0FF]/70 text-[#2A36B8] hover:scale-110 hover:bg-[#3B49DF] hover:text-white"
                        : "border-[#0E1116]/[0.09] bg-[#F8F7F4] text-[#78808E] hover:border-[#0E1116]/25 hover:text-[#0E1116]"
                    )}
                  >
                    <span className="group-hover:hidden">VS</span>
                    <ArrowLeftRight className="hidden group-hover:block h-3.5 w-3.5" />
                  </button>
                </div>

                <SlotInputCard
                  index={1}
                  slot={slots[1]}
                  domain={domain}
                  placeholder={activeTab.placeholder[1]}
                  isOptional={false}
                  disabled={isRunning}
                  onChangeQuery={(q) => updateSlot(1, { query: q, selected: null })}
                  onSelectCandidate={(c) => updateSlot(1, { query: c.name, selected: c })}
                  onClear={() => updateSlot(1, { query: "", selected: null })}
                />

                {slotCount === 3 && (
                  <>
                    {/* VS Medallion 2 (Swap B <-> C) */}
                    <div className="flex items-center justify-center">
                      <button
                        type="button"
                        onClick={() => swapSlots(1, 2)}
                        title="Scambia Oggetto B e Oggetto C"
                        className={cn(
                          "group relative flex h-9 w-9 items-center justify-center rounded-full border text-[10.5px] font-bold tracking-wider transition-all duration-200",
                          filledSlots.length === 3
                            ? "border-[#C85A17]/30 bg-[#FEF0E6]/80 text-[#9A410C] hover:scale-110 hover:bg-[#C85A17] hover:text-white"
                            : "border-[#0E1116]/[0.09] bg-[#F8F7F4] text-[#78808E] hover:border-[#0E1116]/25 hover:text-[#0E1116]"
                        )}
                      >
                        <span className="group-hover:hidden">VS</span>
                        <ArrowLeftRight className="hidden group-hover:block h-3.5 w-3.5" />
                      </button>
                    </div>

                    <SlotInputCard
                      index={2}
                      slot={slots[2]}
                      domain={domain}
                      placeholder={activeTab.placeholder[2]}
                      isOptional={true}
                      disabled={isRunning}
                      onChangeQuery={(q) => updateSlot(2, { query: q, selected: null })}
                      onSelectCandidate={(c) => updateSlot(2, { query: c.name, selected: c })}
                      onClear={() => updateSlot(2, { query: "", selected: null })}
                      onRemoveSlot={() => {
                        setSlotCount(2);
                        updateSlot(2, { query: "", selected: null });
                      }}
                    />
                  </>
                )}
              </div>

              {/* Optional Personal Goal Expandable Field */}
              <AnimatePresence initial={false}>
                {showGoal && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="rounded-xl bg-[#F8F7F4] border border-[#0E1116]/[0.08] px-3.5 py-2.5 flex items-center gap-3">
                      <Sparkles className="h-4 w-4 text-[#3B49DF] shrink-0" />
                      <input
                        type="text"
                        value={userGoal}
                        onChange={(e) => setUserGoal(e.target.value)}
                        placeholder="Obiettivo personale per l'AI (es. 'Priorità fotocamera e peso leggero', 'Meno zuccheri e più proteine'...)"
                        maxLength={350}
                        className="w-full bg-transparent text-[13.5px] text-[#0E1116] placeholder:text-[#78808E] focus:outline-none"
                      />
                      {userGoal && (
                        <button
                          type="button"
                          onClick={() => setUserGoal("")}
                          className="text-[#78808E] hover:text-[#0E1116]"
                          aria-label="Cancella obiettivo"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Error feedback */}
              {errorMsg && (
                <motion.div
                  initial={{ opacity: 0, y: -4 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-[13px] text-red-800"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600" />
                  <span>{errorMsg}</span>
                </motion.div>
              )}

              {/* Bottom Action Row */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGoal((v) => !v)}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3.5 py-2 text-[12.5px] font-medium transition-colors",
                      showGoal || userGoal
                        ? "border-[#3B49DF]/30 bg-[#EEF0FF] text-[#2A36B8]"
                        : "border-[#0E1116]/[0.1] bg-white text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116]"
                    )}
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    {userGoal ? "Obiettivo attivo" : "Aggiungi criterio personale"}
                  </button>

                  {slotCount === 2 && (
                    <button
                      type="button"
                      onClick={() => setSlotCount(3)}
                      className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-[#0E1116]/20 px-3.5 py-2 text-[12.5px] font-medium text-[#4B525E] hover:border-[#C85A17]/50 hover:text-[#9A410C] hover:bg-[#FEF0E6]/60 transition-colors"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Aggiungi 3° oggetto
                    </button>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!canCompare}
                  className={cn(
                    "group relative inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-[14px] font-semibold transition-all duration-200",
                    canCompare
                      ? "bg-[#0E1116] text-white shadow-[0_10px_25px_-8px_rgba(14,17,22,0.45)] hover:bg-[#232936] hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                      : "bg-[#E7E4DD] text-[#8E95A2] cursor-not-allowed"
                  )}
                >
                  <Sparkles className={cn("h-4 w-4", canCompare && "text-[#7C8BFF]")} />
                  <span>
                    {filledSlots.length === 3
                      ? "Confronta 3 oggetti con AI"
                      : "Avvia Confronto Reale"}
                  </span>
                  <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </motion.form>
          ) : (
            /* Signature Real-Time 3-Lane Telemetry Pipeline */
            <motion.div
              key="telemetry-panel"
              initial={{ opacity: 0, scale: 0.985 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.985 }}
              transition={{ duration: 0.28 }}
              className="py-3 space-y-6"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-[#0E1116] text-white shadow-sm">
                    <Sparkles className="h-5 w-5 text-[#7C8BFF] animate-pulse" />
                  </div>
                  <div>
                    <h3 className="text-[16px] font-bold text-[#0E1116] tracking-tight">
                      {activeStage === "analyzing"
                        ? "Sintesi comparativa e verdetto AI in corso"
                        : "Estrazione dati reali in parallelo"}
                    </h3>
                    <p className="text-[13px] text-[#4B525E]">{statusMessage}</p>
                  </div>
                </div>
                <span className="font-mono text-xl font-semibold text-[#0E1116] tabular-nums">
                  {progress}%
                </span>
              </div>

              {/* Optical animated progress bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE5]">
                <motion.div
                  className="h-full rounded-full"
                  initial={{ width: "5%" }}
                  animate={{ width: `${progress}%` }}
                  transition={{ type: "spring", stiffness: 120, damping: 22 }}
                  style={{
                    background: "linear-gradient(90deg, #3B49DF 0%, #0D9468 50%, #C85A17 100%)",
                  }}
                />
              </div>

              {/* Per-slot live telemetry cards */}
              <div
                className={cn(
                  "grid gap-3",
                  telemetrySlots.length === 3 ? "grid-cols-1 md:grid-cols-3" : "grid-cols-1 md:grid-cols-2"
                )}
              >
                {telemetrySlots.map((ts, idx) => {
                  const theme = getSlotTheme(idx);
                  return (
                    <motion.div
                      key={idx}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: idx * 0.08 }}
                      className="rounded-2xl border bg-[#FBFBF9] p-3.5 flex items-start gap-3"
                      style={{
                        borderColor: ts.status === "extracted" ? theme.border : "rgba(14,17,22,0.08)",
                      }}
                    >
                      {ts.imageUrl ? (
                        <EntityImage
                          src={ts.imageUrl}
                          alt={ts.name}
                          slotIndex={idx}
                          className="h-12 w-12 shrink-0 rounded-xl border border-[#0E1116]/[0.08]"
                        />
                      ) : (
                        <div
                          className="h-12 w-12 shrink-0 rounded-xl flex items-center justify-center font-mono text-sm font-bold"
                          style={{ backgroundColor: theme.softBg, color: theme.text }}
                        >
                          {theme.letter}
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <p className="truncate text-[13.5px] font-bold text-[#0E1116]">
                            {ts.name}
                          </p>
                          {ts.status === "extracted" ? (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9468]" />
                          ) : (
                            <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#4B525E]" />
                          )}
                        </div>

                        {ts.status === "extracted" ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10.5px] font-semibold"
                              style={{ backgroundColor: theme.softBg, color: theme.text }}
                            >
                              <Database className="h-2.5 w-2.5" />
                              {ts.factCount ?? 0} dati reali
                            </span>
                            {ts.wikidataId && (
                              <span className="font-mono text-[10px] text-[#78808E]">
                                {ts.wikidataId}
                              </span>
                            )}
                          </div>
                        ) : ts.status === "resolved" ? (
                          <p className="text-[11.5px] text-[#4B525E]">
                            Lettura scheda tecnica ({ts.category})...
                          </p>
                        ) : (
                          <p className="text-[11.5px] text-[#78808E]">
                            Ricerca entità ufficiale...
                          </p>
                        )}
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#78808E] pt-1 border-t border-[#0E1116]/[0.06]">
                <span>Fonti interrogate: Wikidata · Wikipedia IT/EN · Open Food Facts</span>
                <span className="font-medium text-[#4B525E]">
                  {aiBadge || (activeStage === "analyzing" ? "Elaborazione AI gratuita in corso..." : "In attesa dei dati grezzi")}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Quick-fill inspiration chips */}
      {!isRunning && (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 px-2">
          <span className="text-[12px] font-medium text-[#78808E] mr-1">
            Prova subito:
          </span>
          {QUICK_IDEAS.map((idea) => (
            <button
              key={idea.label}
              type="button"
              onClick={() => handleQuickIdea(idea)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/[0.08] bg-white/75 backdrop-blur-sm px-3 py-1 text-[12px] font-medium text-[#4B525E] transition-all hover:bg-white hover:text-[#0E1116] hover:border-[#0E1116]/[0.18] hover:-translate-y-0.5 cursor-pointer"
            >
              <span>{idea.label}</span>
              <span className="text-[10.5px] text-[#78808E]">· 3x</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
