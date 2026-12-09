"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Loader2,
  Printer,
  RefreshCw,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
  Trash2,
  Trophy,
  X,
  XCircle,
} from "lucide-react";
import type { ComparisonDTO, ComparisonEntity } from "@/lib/types";
import {
  cn,
  computeWeightedScores,
  formatItalianDate,
  formatProviderLabel,
  getSlotTheme,
  proxyImageUrl,
} from "@/lib/utils";
import { EntityImage } from "./EntityImage";
import { RadarAndWeights } from "./RadarAndWeights";
import { ComparisonMatrix } from "./ComparisonMatrix";
import { ComparisonChat } from "./ComparisonChat";
import { RawDataAudit } from "./RawDataAudit";

interface ComparisonDossierProps {
  initialComparison: ComparisonDTO;
}

const SECTION_LINKS = [
  { id: "panoramica", label: "Panoramica" },
  { id: "verdetto", label: "Verdetto AI" },
  { id: "grafici", label: "Grafici & Pesi" },
  { id: "pro-contro", label: "Pro & Contro" },
  { id: "matrice", label: "Matrice" },
  { id: "chat", label: "Chiedi all'AI" },
  { id: "fonti", label: "Fonti" },
];

export function ComparisonDossier({ initialComparison }: ComparisonDossierProps) {
  const router = useRouter();
  const [comparison, setComparison] = useState<ComparisonDTO>(initialComparison);
  const [weights, setWeights] = useState<Record<string, number>>(() =>
    Object.fromEntries(initialComparison.dimensions.map((d) => [d.id, d.weight]))
  );
  const [goalDraft, setGoalDraft] = useState<string>(initialComparison.userGoal ?? "");
  const [isReanalyzing, setIsReanalyzing] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isTogglingFav, setIsTogglingFav] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [lightboxEntity, setLightboxEntity] = useState<ComparisonEntity | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((prev) => (prev === msg ? null : prev)), 3000);
  };

  const liveScores = useMemo(
    () => computeWeightedScores(comparison.entityIds, comparison.dimensions, weights),
    [comparison.entityIds, comparison.dimensions, weights]
  );

  const weightsChanged = useMemo(
    () => comparison.dimensions.some((d) => (weights[d.id] ?? d.weight) !== d.weight),
    [comparison.dimensions, weights]
  );

  const isDirty = useMemo(() => {
    const goalChanged = (goalDraft.trim() || "") !== (comparison.userGoal?.trim() || "");
    return goalChanged || weightsChanged;
  }, [comparison.userGoal, goalDraft, weightsChanged]);

  const liveWinnerId = useMemo(() => {
    if (!weightsChanged && comparison.winnerEntityId) {
      return comparison.winnerEntityId;
    }
    const sorted = [...comparison.entities].sort(
      (a, b) => (liveScores[b.id] ?? 0) - (liveScores[a.id] ?? 0)
    );
    return sorted[0]?.id ?? comparison.winnerEntityId;
  }, [comparison.entities, comparison.winnerEntityId, liveScores, weightsChanged]);

  const handleResetWeights = () => {
    setWeights(Object.fromEntries(comparison.dimensions.map((d) => [d.id, d.weight])));
    setGoalDraft(comparison.userGoal ?? "");
  };

  const handleReanalyze = async () => {
    setIsReanalyzing(true);
    try {
      const res = await fetch(`/api/comparisons/${comparison.id}/reanalyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weights,
          userGoal: goalDraft.trim() || null,
          refreshData: false,
        }),
      });
      const data = (await res.json()) as { comparison?: ComparisonDTO; error?: string };
      if (!res.ok || !data.comparison) {
        throw new Error(data.error || "Errore nel ricalcolo.");
      }
      setComparison(data.comparison);
      setWeights(Object.fromEntries(data.comparison.dimensions.map((d) => [d.id, d.weight])));
      setGoalDraft(data.comparison.userGoal ?? "");
      showToast("Verdetto AI aggiornato e salvato!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Errore durante il ricalcolo.");
    } finally {
      setIsReanalyzing(false);
    }
  };

  const handleRefreshLiveData = async () => {
    setIsRefreshing(true);
    try {
      const res = await fetch(`/api/comparisons/${comparison.id}/reanalyze`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weights,
          userGoal: goalDraft.trim() || null,
          refreshData: true,
        }),
      });
      const data = (await res.json()) as { comparison?: ComparisonDTO; error?: string };
      if (!res.ok || !data.comparison) {
        throw new Error(data.error || "Errore aggiornamento fonti.");
      }
      setComparison(data.comparison);
      setWeights(Object.fromEntries(data.comparison.dimensions.map((d) => [d.id, d.weight])));
      showToast("Dati live ri-estratti dalle fonti ufficiali!");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Impossibile aggiornare ora.");
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleToggleFavorite = async () => {
    if (isTogglingFav) return;
    setIsTogglingFav(true);
    const nextVal = !comparison.isFavorite;
    try {
      const res = await fetch(`/api/comparisons/${comparison.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isFavorite: nextVal }),
      });
      if (res.ok) {
        setComparison((prev) => ({ ...prev, isFavorite: nextVal }));
        showToast(nextVal ? "Aggiunto ai preferiti" : "Rimosso dai preferiti");
      }
    } finally {
      setIsTogglingFav(false);
    }
  };

  const handleShare = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      showToast("Link del dossier copiato negli appunti!");
    } catch {
      showToast("Copia l'URL dalla barra del browser.");
    }
  };

  const handleExportCSV = () => {
    const headers = ["Gruppo", "Parametro", ...comparison.entities.map((e) => e.name)];
    const escapeCell = (val: string) => `"${val.replace(/"/g, '""')}"`;
    const lines = [
      headers.map(escapeCell).join(","),
      ...comparison.matrixRows.map((row) =>
        [
          row.group,
          row.label,
          ...comparison.entities.map((e) => row.values[e.id]?.value ?? "Non disponibile"),
        ]
          .map(escapeCell)
          .join(",")
      ),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `kriteria-${comparison.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Tabella CSV esportata!");
  };

  const handleDelete = async () => {
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/comparisons/${comparison.id}`, { method: "DELETE" });
      if (res.ok) {
        router.push("/archivio");
        router.refresh();
      } else {
        showToast("Impossibile eliminare il confronto.");
        setIsDeleting(false);
      }
    } catch {
      showToast("Errore di rete.");
      setIsDeleting(false);
    }
  };

  const duplicateHref = useMemo(() => {
    const p = new URLSearchParams();
    if (comparison.entities[0]) p.set("a", comparison.entities[0].name);
    if (comparison.entities[1]) p.set("b", comparison.entities[1].name);
    if (comparison.entities[2]) p.set("c", comparison.entities[2].name);
    if (comparison.userGoal) p.set("goal", comparison.userGoal);
    p.set("domain", comparison.domain);
    return `/?${p.toString()}#confronta`;
  }, [comparison]);

  const winnerEntity =
    comparison.entities.find((e) => e.id === comparison.winnerEntityId) ?? comparison.entities[0];
  const winnerIdx = comparison.entities.findIndex((e) => e.id === winnerEntity?.id);
  const winnerTheme = getSlotTheme(Math.max(0, winnerIdx));

  return (
    <div className="relative">
      {/* Subtle floating toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            className="no-print fixed bottom-6 right-6 z-50 inline-flex items-center gap-2 rounded-full bg-[#0E1116] px-4 py-2.5 text-[13px] font-medium text-white shadow-xl"
          >
            <Check className="h-4 w-4 text-[#34D399]" />
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Subtle header aura */}
      <div className="relative border-b border-[#0E1116]/[0.06] bg-gradient-to-b from-white/70 to-[#F8F7F4]">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pt-7 pb-6">
          {/* Top Breadcrumb + Actions */}
          <div className="no-print flex flex-wrap items-center justify-between gap-3 mb-5">
            <Link
              href="/archivio"
              className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#4B525E] hover:text-[#0E1116] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Tutti i confronti
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleToggleFavorite}
                disabled={isTogglingFav}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer",
                  comparison.isFavorite
                    ? "border-amber-300 bg-amber-50 text-amber-800"
                    : "border-[#0E1116]/[0.1] bg-white text-[#4B525E] hover:bg-[#F0EEE9]"
                )}
              >
                <Star
                  className={cn(
                    "h-3.5 w-3.5",
                    comparison.isFavorite && "fill-amber-400 text-amber-500"
                  )}
                />
                {comparison.isFavorite ? "Preferito" : "Salva"}
              </button>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/[0.1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116] transition-colors cursor-pointer"
              >
                <Share2 className="h-3.5 w-3.5" />
                Condividi
              </button>

              <button
                type="button"
                onClick={handleExportCSV}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/[0.1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116] transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                CSV
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/[0.1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116] transition-colors cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Stampa
              </button>

              <Link
                href={duplicateHref}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/[0.1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116] transition-colors"
              >
                <Copy className="h-3.5 w-3.5" />
                Modifica
              </Link>

              <button
                type="button"
                onClick={handleRefreshLiveData}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/[0.1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116] disabled:opacity-50 transition-colors cursor-pointer"
                title="Riscarica dati aggiornati dalle fonti pubbliche"
              >
                <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin")} />
                {isRefreshing ? "Aggiorno..." : "Aggiorna dati"}
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#0E1116]/[0.1] bg-white text-[#78808E] hover:border-red-200 hover:bg-red-50 hover:text-red-600 transition-colors cursor-pointer"
                  title="Elimina confronto"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              ) : (
                <div className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2 py-0.5">
                  <button
                    type="button"
                    disabled={isDeleting}
                    onClick={handleDelete}
                    className="px-2 py-1 text-[11.5px] font-semibold text-red-700 hover:text-red-900 cursor-pointer"
                  >
                    {isDeleting ? <Loader2 className="h-3 w-3 animate-spin" /> : "Conferma"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="px-1.5 py-1 text-[11.5px] text-[#4B525E] hover:text-[#0E1116] cursor-pointer"
                  >
                    Annulla
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Dossier Headline & Meta */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-[12px]">
              <span className="inline-flex items-center rounded-full bg-[#0E1116] px-3 py-0.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-white">
                {comparison.category}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-white border border-[#0E1116]/[0.08] px-2.5 py-0.5 font-mono text-[11px] text-[#4B525E] tabular-nums">
                <Database className="h-3 w-3 text-[#3B49DF]" />
                {comparison.totalRawFacts} dati reali estratti
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-[#E7F7F1] border border-[#A9E5CE] px-2.5 py-0.5 text-[11px] font-semibold text-[#096E4D]">
                <ShieldCheck className="h-3 w-3" />
                Copertura {comparison.verdictConfidence}%
              </span>
              <span className="text-[#78808E]">
                Creato il {formatItalianDate(comparison.createdAt)}
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl lg:text-[2.35rem] font-extrabold tracking-[-0.03em] text-[#0E1116] leading-[1.15]">
              {comparison.entities.map((ent, idx) => (
                <span key={ent.id}>
                  <span>{ent.name}</span>
                  {idx < comparison.entities.length - 1 && (
                    <span className="mx-2.5 font-serif italic font-normal text-[#78808E] text-[0.95em]">
                      vs
                    </span>
                  )}
                </span>
              ))}
            </h1>

            {comparison.userGoal && (
              <p className="inline-flex items-center gap-2 text-[13.5px] text-[#4B525E] bg-[#F0EEE9]/80 rounded-xl px-3.5 py-1.5 border border-[#0E1116]/[0.06]">
                <Sparkles className="h-3.5 w-3.5 text-[#3B49DF] shrink-0" />
                <span>
                  <strong className="font-semibold text-[#0E1116]">Obiettivo:</strong>{" "}
                  {comparison.userGoal}
                </span>
              </p>
            )}
          </div>

          {/* Section Quick-Jump Strip */}
          <nav className="no-print mt-5 flex items-center gap-1.5 overflow-x-auto pb-1">
            {SECTION_LINKS.map((s) => (
              <a
                key={s.id}
                href={`#${s.id}`}
                className="shrink-0 rounded-full border border-[#0E1116]/[0.08] bg-white/80 px-3 py-1 text-[12px] font-medium text-[#4B525E] hover:border-[#0E1116]/25 hover:bg-white hover:text-[#0E1116] transition-colors"
              >
                {s.label}
              </a>
            ))}
          </nav>
        </div>
      </div>

      {/* Main Dossier Content */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        {/* 1. Side-by-Side Object Overview Cards */}
        <section id="panoramica" className="scroll-mt-20">
          <div
            className={cn(
              "grid gap-5",
              comparison.entities.length === 3
                ? "grid-cols-1 lg:grid-cols-3"
                : "grid-cols-1 md:grid-cols-2"
            )}
          >
            {comparison.entities.map((ent, idx) => {
              const theme = getSlotTheme(idx);
              const insight = comparison.itemInsights[ent.id];
              const score = liveScores[ent.id] ?? insight?.overallScore ?? 0;
              const isLeader = ent.id === liveWinnerId;

              return (
                <motion.article
                  key={ent.id}
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.36, delay: idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
                  className={cn(
                    "relative kriteria-surface rounded-[1.5rem] overflow-hidden flex flex-col justify-between transition-all duration-300",
                    isLeader && "ring-2 ring-[#0E1116]/12 shadow-[0_20px_48px_-22px_rgba(14,17,22,0.16)]"
                  )}
                >
                  {/* Top optical stripe */}
                  <div className="h-1.5 w-full" style={{ backgroundColor: theme.color }} />

                  <div>
                    {/* Real Photograph Container */}
                    <div className="relative aspect-[16/10] w-full border-b border-[#0E1116]/[0.06]">
                      <EntityImage
                        src={ent.imageUrl}
                        alt={ent.name}
                        slotIndex={idx}
                        showMissingLabel
                        className="h-full w-full"
                        onClick={ent.imageUrl ? () => setLightboxEntity(ent) : undefined}
                      />
                      <span
                        className="absolute left-3.5 top-3.5 inline-flex h-7 w-7 items-center justify-center rounded-xl font-mono text-xs font-bold text-white shadow-sm"
                        style={{ backgroundColor: theme.color }}
                      >
                        {theme.letter}
                      </span>

                      {isLeader && (
                        <span className="absolute right-3.5 top-3.5 inline-flex items-center gap-1.5 rounded-full bg-[#0E1116]/90 backdrop-blur-sm px-3 py-1 text-[11px] font-semibold text-white shadow-sm">
                          <Trophy className="h-3.5 w-3.5 text-amber-400" />
                          Migliore Scelta
                        </span>
                      )}

                      {ent.imageCredit && (
                        <span className="absolute right-2.5 bottom-2 rounded-md bg-black/55 backdrop-blur-xs px-2 py-0.5 text-[9.5px] font-medium text-white/90">
                          {ent.imageCredit}
                        </span>
                      )}
                    </div>

                    {/* Body */}
                    <div className="p-5 space-y-3.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h2 className="text-[19px] font-bold tracking-tight text-[#0E1116] leading-snug">
                            {ent.name}
                          </h2>
                          <p className="text-[12px] text-[#78808E] mt-0.5 line-clamp-1">
                            {ent.description || ent.category}
                          </p>
                        </div>

                        {/* Live Weighted Score Pill */}
                        <div className="shrink-0 text-right">
                          <div
                            className="inline-flex flex-col items-center justify-center rounded-2xl border px-3 py-1.5 min-w-[64px]"
                            style={{
                              backgroundColor: theme.softBg,
                              borderColor: theme.border,
                            }}
                          >
                            <span
                              className="font-mono text-[19px] font-bold leading-none tabular-nums"
                              style={{ color: theme.text }}
                            >
                              {score.toFixed(0)}
                            </span>
                            <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#78808E] mt-0.5">
                              / 100
                            </span>
                          </div>
                        </div>
                      </div>

                      <p className="text-[13.5px] leading-relaxed text-[#4B525E]">
                        {insight?.summaryIt || ent.summary.slice(0, 220)}
                      </p>

                      {insight?.keyHighlight && (
                        <div className="rounded-xl bg-[#F8F7F4] border border-[#0E1116]/[0.06] px-3.5 py-2.5 flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold uppercase tracking-[0.05em] text-[#78808E] shrink-0">
                            {insight.keyHighlight.label}
                          </span>
                          <span className="text-[12.5px] font-bold text-[#0E1116] truncate text-right tabular-nums">
                            {insight.keyHighlight.value}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Card Footer: Best For */}
                  <div className="px-5 py-3.5 border-t border-[#0E1116]/[0.06] bg-[#FCFBF9] flex items-center justify-between gap-2">
                    <p className="text-[12px] text-[#4B525E] line-clamp-2">
                      <strong className="font-semibold text-[#0E1116]">Ideale per:</strong>{" "}
                      {insight?.bestFor || ent.category}
                    </p>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>

        {/* 2. Signature Optical Prism AI Verdict Card */}
        <section id="verdetto" className="scroll-mt-20">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.4 }}
            className="verdict-prism-frame"
          >
            <div className="rounded-[calc(1.5rem-1.5px)] bg-white p-6 sm:p-8 lg:p-9">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#0E1116] px-3.5 py-1.5 text-[11.5px] font-semibold text-white">
                  <Sparkles className="h-3.5 w-3.5 text-[#7C8BFF]" />
                  Verdetto Ragionato Kriteria
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#F0EEE9] px-3 py-1 text-[11.5px] font-medium text-[#4B525E]">
                  {formatProviderLabel(comparison.aiProvider, comparison.aiModel)}
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 space-y-4">
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0E1116] leading-[1.2]">
                    {comparison.verdictHeadline}
                  </h2>

                  <div className="space-y-3 text-[14.5px] sm:text-[15px] leading-[1.7] text-[#353B46]">
                    {comparison.verdictSummary
                      .split(/\n\n+/)
                      .filter(Boolean)
                      .map((para, pIdx) => {
                        const lines = para.split("\n").map((l) => l.trimEnd());
                        const isBulletBlock = lines.every(
                          (l) => l.trim() === "" || /^[-•]\s+/.test(l.trim()) || /^\*\*.+\*\*:?\s*$/.test(l.trim())
                        );

                        const renderInline = (text: string) =>
                          text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
                            part.startsWith("**") && part.endsWith("**") ? (
                              <strong key={i} className="font-semibold text-[#0E1116]">
                                {part.slice(2, -2)}
                              </strong>
                            ) : (
                              <span key={i}>{part}</span>
                            )
                          );

                        if (isBulletBlock) {
                          return (
                            <div key={pIdx} className="space-y-1.5">
                              {lines.map((line, lIdx) => {
                                const t = line.trim();
                                if (!t) return null;
                                if (/^\*\*.+\*\*:?\s*$/.test(t)) {
                                  return (
                                    <p key={lIdx} className="font-semibold text-[#0E1116] mt-1">
                                      {renderInline(t.replace(/:$/, ""))}
                                    </p>
                                  );
                                }
                                if (/^[-•]\s+/.test(t)) {
                                  return (
                                    <p key={lIdx} className="pl-4 relative before:content-['•'] before:absolute before:left-0 before:text-[#3B49DF] before:font-bold">
                                      {renderInline(t.replace(/^[-•]\s+/, ""))}
                                    </p>
                                  );
                                }
                                return <p key={lIdx}>{renderInline(t)}</p>;
                              })}
                            </div>
                          );
                        }

                        return (
                          <p key={pIdx}>
                            {lines.map((line, lIdx) => (
                              <span key={lIdx}>
                                {lIdx > 0 && <br />}
                                {renderInline(line)}
                              </span>
                            ))}
                          </p>
                        );
                      })}
                  </div>
                </div>

                {/* Winner spotlight mini-dossier */}
                {winnerEntity && (
                  <div
                    className="lg:col-span-4 rounded-2xl border p-5 space-y-3.5"
                    style={{
                      backgroundColor: winnerTheme.softBg,
                      borderColor: winnerTheme.border,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.08em]"
                        style={{ color: winnerTheme.text }}
                      >
                        <Trophy className="h-3.5 w-3.5" />
                        Consigliato dall&apos;AI
                      </span>
                      <span
                        className="font-mono text-xs font-bold tabular-nums"
                        style={{ color: winnerTheme.text }}
                      >
                        {(liveScores[winnerEntity.id] ?? 0).toFixed(1)}/100
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <EntityImage
                        src={winnerEntity.imageUrl}
                        alt={winnerEntity.name}
                        slotIndex={winnerIdx}
                        className="h-14 w-14 shrink-0 rounded-xl border border-white shadow-xs"
                      />
                      <div className="min-w-0">
                        <p className="font-serif text-2xl leading-tight text-[#0E1116] truncate">
                          {winnerEntity.name}
                        </p>
                        <p className="text-[12px] text-[#4B525E] mt-0.5">
                          {winnerEntity.rawAttributes.length} specifiche verificate
                        </p>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-black/[0.08] space-y-1.5">
                      <div className="flex items-center justify-between text-[11.5px]">
                        <span className="text-[#4B525E] font-medium">Solidità dati reali</span>
                        <span className="font-mono font-bold text-[#0E1116] tabular-nums">
                          {comparison.verdictConfidence}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/80">
                        <div
                          className="h-full rounded-full transition-all duration-500"
                          style={{
                            width: `${comparison.verdictConfidence}%`,
                            backgroundColor: winnerTheme.color,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </motion.div>
        </section>

        {/* 3. Interactive Radar Chart & Priority Weight Equalizer */}
        <section id="grafici" className="scroll-mt-20">
          <RadarAndWeights
            entities={comparison.entities}
            dimensions={comparison.dimensions}
            weights={weights}
            liveScores={liveScores}
            liveWinnerId={liveWinnerId}
            originalWinnerId={comparison.winnerEntityId}
            goalDraft={goalDraft}
            isDirty={isDirty}
            isReanalyzing={isReanalyzing}
            onWeightChange={(dimId, value) =>
              setWeights((prev) => ({ ...prev, [dimId]: value }))
            }
            onGoalChange={setGoalDraft}
            onResetWeights={handleResetWeights}
            onReanalyze={handleReanalyze}
          />
        </section>

        {/* 4. Pro & Contro Verificati */}
        <section id="pro-contro" className="scroll-mt-20 space-y-4">
          <div>
            <h3 className="text-[20px] font-bold tracking-tight text-[#0E1116]">
              Punti di Forza &amp; Compromessi Reali
            </h3>
            <p className="text-[13px] text-[#78808E]">
              Pro e contro dedotti direttamente dal confronto delle specifiche verificate
            </p>
          </div>

          <div
            className={cn(
              "grid gap-5",
              comparison.entities.length === 3
                ? "grid-cols-1 lg:grid-cols-3"
                : "grid-cols-1 md:grid-cols-2"
            )}
          >
            {comparison.entities.map((ent, idx) => {
              const theme = getSlotTheme(idx);
              const insight = comparison.itemInsights[ent.id];
              return (
                <div
                  key={ent.id}
                  className="kriteria-surface rounded-[1.4rem] p-5 sm:p-6 space-y-5"
                >
                  <div className="flex items-center gap-2.5 pb-3 border-b border-[#0E1116]/[0.06]">
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center rounded-lg font-mono text-[11px] font-bold text-white"
                      style={{ backgroundColor: theme.color }}
                    >
                      {theme.letter}
                    </span>
                    <h4 className="text-[15.5px] font-bold text-[#0E1116] truncate">
                      {ent.name}
                    </h4>
                  </div>

                  {/* Pros */}
                  <div className="space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#096E4D]">
                      Punti di forza
                    </p>
                    <ul className="space-y-2">
                      {(insight?.pros ?? []).map((pro, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-[13px] leading-snug text-[#262B35]"
                        >
                          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#0D9468] mt-0.5" />
                          <span>{pro}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  {/* Cons */}
                  <div className="space-y-2 pt-3 border-t border-[#0E1116]/[0.06]">
                    <p className="text-[11px] font-bold uppercase tracking-[0.07em] text-[#9A410C]">
                      Limiti &amp; Compromessi
                    </p>
                    <ul className="space-y-2">
                      {(insight?.cons ?? []).map((con, i) => (
                        <li
                          key={i}
                          className="flex items-start gap-2 text-[13px] leading-snug text-[#4B525E]"
                        >
                          <XCircle className="h-4 w-4 shrink-0 text-[#C85A17]/80 mt-0.5" />
                          <span>{con}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 5. Complete Technical Comparison Matrix */}
        <section id="matrice" className="scroll-mt-20">
          <ComparisonMatrix
            entities={comparison.entities}
            rows={comparison.matrixRows}
            liveScores={liveScores}
          />
        </section>

        {/* 6. Grounded Follow-Up AI Chat */}
        <section id="chat" className="scroll-mt-20">
          <ComparisonChat
            comparisonId={comparison.id}
            initialMessages={comparison.messages ?? []}
            suggestedQuestions={comparison.suggestedQuestions}
          />
        </section>

        {/* 7. Official Sources & Raw Data Inspector */}
        <section id="fonti" className="scroll-mt-20">
          <RawDataAudit entities={comparison.entities} />
        </section>
      </div>

      {/* Photo Lightbox Modal */}
      <AnimatePresence>
        {lightboxEntity && lightboxEntity.imageUrl && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setLightboxEntity(null)}
            className="no-print fixed inset-0 z-50 flex items-center justify-center bg-[#0E1116]/75 backdrop-blur-md p-4"
          >
            <motion.div
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full rounded-3xl bg-white p-4 shadow-2xl"
            >
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-[#0E1116]/[0.07]">
                <div>
                  <h4 className="text-[15px] font-bold text-[#0E1116]">{lightboxEntity.name}</h4>
                  <p className="text-[11.5px] text-[#78808E]">
                    Fonte immagine: {lightboxEntity.imageCredit || "Archivio pubblico"}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <a
                    href={lightboxEntity.imageUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-full bg-[#F0EEE9] px-3 py-1 text-[11.5px] font-medium text-[#0E1116] hover:bg-[#E5E2DA]"
                  >
                    Originale <ExternalLink className="h-3 w-3" />
                  </a>
                  <button
                    type="button"
                    onClick={() => setLightboxEntity(null)}
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F0EEE9] text-[#0E1116] hover:bg-[#E5E2DA] cursor-pointer"
                    aria-label="Chiudi anteprima"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
              <div className="max-h-[70vh] overflow-hidden rounded-2xl bg-[#F8F7F4] flex items-center justify-center">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={proxyImageUrl(lightboxEntity.imageUrl) ?? ""}
                  alt={lightboxEntity.name}
                  className="max-h-[68vh] w-auto object-contain"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
