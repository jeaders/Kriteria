"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  BarChart3,
  Loader2,
  Radar as RadarIcon,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trophy,
} from "lucide-react";
import type { ComparisonDimension, ComparisonEntity } from "@/lib/types";
import { cn, getSlotTheme } from "@/lib/utils";

interface RadarAndWeightsProps {
  entities: ComparisonEntity[];
  dimensions: ComparisonDimension[];
  weights: Record<string, number>;
  liveScores: Record<string, number>;
  liveWinnerId: string | null;
  originalWinnerId: string | null;
  goalDraft: string;
  isDirty: boolean;
  isReanalyzing: boolean;
  onWeightChange: (dimId: string, value: number) => void;
  onGoalChange: (val: string) => void;
  onResetWeights: () => void;
  onReanalyze: () => void;
}

export function RadarAndWeights({
  entities,
  dimensions,
  weights,
  liveScores,
  liveWinnerId,
  originalWinnerId,
  goalDraft,
  isDirty,
  isReanalyzing,
  onWeightChange,
  onGoalChange,
  onResetWeights,
  onReanalyze,
}: RadarAndWeightsProps) {
  const [chartMode, setChartMode] = useState<"radar" | "bar">("radar");

  const chartData = dimensions.map((d) => {
    const row: Record<string, string | number> = {
      dimension: d.label.length > 18 ? `${d.label.slice(0, 17)}…` : d.label,
      fullLabel: d.label,
    };
    entities.forEach((ent) => {
      row[ent.id] = d.scores[ent.id] ?? 0;
    });
    return row;
  });

  const liveWinner = entities.find((e) => e.id === liveWinnerId) ?? entities[0];
  const winnerChanged =
    Boolean(originalWinnerId) && Boolean(liveWinnerId) && originalWinnerId !== liveWinnerId;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left 7 cols: Interactive Radar / Bar Visualization */}
      <div className="lg:col-span-7 kriteria-surface rounded-[1.5rem] p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-[17px] font-bold tracking-tight text-[#0E1116]">
                Profilo Multi-Criterio
              </h3>
              <p className="text-[12.5px] text-[#78808E]">
                Punteggi 0–100 derivati dai parametri reali estratti
              </p>
            </div>

            <div className="inline-flex items-center rounded-full bg-[#F0EEE9] p-0.5 border border-[#0E1116]/[0.06]">
              <button
                type="button"
                onClick={() => setChartMode("radar")}
                className={cn(
                  "relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer",
                  chartMode === "radar" ? "text-[#0E1116]" : "text-[#78808E] hover:text-[#0E1116]"
                )}
              >
                {chartMode === "radar" && (
                  <motion.span
                    layoutId="kriteria-chart-mode"
                    className="absolute inset-0 rounded-full bg-white shadow-xs"
                  />
                )}
                <RadarIcon className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">Radar</span>
              </button>
              <button
                type="button"
                onClick={() => setChartMode("bar")}
                className={cn(
                  "relative inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold transition-colors cursor-pointer",
                  chartMode === "bar" ? "text-[#0E1116]" : "text-[#78808E] hover:text-[#0E1116]"
                )}
              >
                {chartMode === "bar" && (
                  <motion.span
                    layoutId="kriteria-chart-mode"
                    className="absolute inset-0 rounded-full bg-white shadow-xs"
                  />
                )}
                <BarChart3 className="relative z-10 h-3.5 w-3.5" />
                <span className="relative z-10">Barre</span>
              </button>
            </div>
          </div>

          {/* Interactive Chart */}
          <div className="h-[320px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {chartMode === "radar" ? (
                <RadarChart cx="50%" cy="50%" outerRadius="72%" data={chartData}>
                  <PolarGrid stroke="rgba(14,17,22,0.10)" strokeDasharray="3 3" />
                  <PolarAngleAxis
                    dataKey="dimension"
                    tick={{ fill: "#4B525E", fontSize: 11.5, fontWeight: 500 }}
                  />
                  <PolarRadiusAxis
                    angle={90}
                    domain={[0, 100]}
                    tick={{ fill: "#8E95A2", fontSize: 10 }}
                    tickCount={5}
                  />
                  {entities.map((ent, idx) => {
                    const theme = getSlotTheme(idx);
                    return (
                      <Radar
                        key={ent.id}
                        name={ent.name}
                        dataKey={ent.id}
                        stroke={theme.color}
                        strokeWidth={2.2}
                        fill={theme.color}
                        fillOpacity={0.14}
                      />
                    );
                  })}
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(255,255,255,0.97)",
                      borderColor: "rgba(14,17,22,0.1)",
                      borderRadius: "14px",
                      boxShadow: "0 12px 30px -10px rgba(14,17,22,0.18)",
                      fontSize: "12.5px",
                    }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullLabel || ""
                    }
                  />
                </RadarChart>
              ) : (
                <BarChart
                  data={chartData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 8 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(14,17,22,0.08)" vertical={false} />
                  <XAxis
                    dataKey="dimension"
                    tick={{ fill: "#4B525E", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fill: "#78808E", fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "rgba(255,255,255,0.97)",
                      borderColor: "rgba(14,17,22,0.1)",
                      borderRadius: "14px",
                      boxShadow: "0 12px 30px -10px rgba(14,17,22,0.18)",
                      fontSize: "12.5px",
                    }}
                    labelFormatter={(_, payload) =>
                      payload?.[0]?.payload?.fullLabel || ""
                    }
                  />
                  {entities.map((ent, idx) => {
                    const theme = getSlotTheme(idx);
                    return (
                      <Bar
                        key={ent.id}
                        name={ent.name}
                        dataKey={ent.id}
                        fill={theme.color}
                        radius={[6, 6, 0, 0]}
                        maxBarSize={28}
                      />
                    );
                  })}
                </BarChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Weighted Score Comparison Bars */}
        <div className="mt-4 pt-4 border-t border-[#0E1116]/[0.06] space-y-2.5">
          <div className="flex items-center justify-between text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#78808E]">
            <span>Punteggio ponderato in tempo reale</span>
            <span>Scala / 100</span>
          </div>
          {entities.map((ent, idx) => {
            const theme = getSlotTheme(idx);
            const score = liveScores[ent.id] ?? 0;
            const isTop = ent.id === liveWinnerId;
            return (
              <div key={ent.id} className="space-y-1">
                <div className="flex items-center justify-between text-[13px]">
                  <span className="inline-flex items-center gap-2 font-semibold text-[#0E1116] truncate">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: theme.color }}
                    />
                    <span className="truncate">{ent.name}</span>
                    {isTop && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-[#E7F7F1] border border-[#A9E5CE] px-1.5 py-0.5 text-[10px] font-semibold text-[#096E4D]">
                        <Trophy className="h-2.5 w-2.5" />
                        Leader
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-[13.5px] font-bold text-[#0E1116] tabular-nums">
                    {score.toFixed(1)}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F0EEE9]">
                  <motion.div
                    className="h-full rounded-full"
                    initial={false}
                    animate={{ width: `${Math.min(100, Math.max(0, score))}%` }}
                    transition={{ type: "spring", stiffness: 220, damping: 26 }}
                    style={{ backgroundColor: theme.color }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Right 5 cols: Equalizzatore Priorità (Interactive Weight Sliders) */}
      <div className="lg:col-span-5 kriteria-surface rounded-[1.5rem] p-5 sm:p-6 flex flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-[#F0EEE9] text-[#0E1116]">
                <SlidersHorizontal className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-[16px] font-bold tracking-tight text-[#0E1116]">
                  Le tue priorità
                </h3>
                <p className="text-[11.5px] text-[#78808E]">
                  Sposta i cursori per ricalcolare subito il migliore
                </p>
              </div>
            </div>
            {isDirty && (
              <button
                type="button"
                onClick={onResetWeights}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11.5px] font-medium text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116] transition-colors cursor-pointer"
                title="Ripristina pesi salvati"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>

          {/* Sliders list */}
          <div className="space-y-3.5">
            {dimensions.map((dim) => {
              const w = weights[dim.id] ?? dim.weight;
              return (
                <div key={dim.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`weight-${dim.id}`}
                      className="text-[13px] font-semibold text-[#0E1116]"
                    >
                      {dim.label}
                    </label>
                    <span className="font-mono text-[12px] font-semibold text-[#3B49DF] tabular-nums bg-[#EEF0FF] px-2 py-0.5 rounded-md">
                      {w}/10
                    </span>
                  </div>
                  <input
                    id={`weight-${dim.id}`}
                    type="range"
                    min={0}
                    max={10}
                    step={1}
                    value={w}
                    onChange={(e) => onWeightChange(dim.id, Number(e.target.value))}
                    className="kriteria-slider"
                    style={{
                      background: `linear-gradient(to right, #0E1116 0%, #0E1116 ${w * 10}%, #E8E5DE ${w * 10}%, #E8E5DE 100%)`,
                    }}
                  />
                  {dim.rationale && (
                    <p className="text-[11px] leading-snug text-[#78808E] line-clamp-1">
                      {dim.rationale}
                    </p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Goal editor */}
          <div className="mt-4 pt-3.5 border-t border-[#0E1116]/[0.06]">
            <label
              htmlFor="dossier-goal-input"
              className="block text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#78808E] mb-1.5"
            >
              Contesto o esigenza personale
            </label>
            <input
              id="dossier-goal-input"
              type="text"
              value={goalDraft}
              onChange={(e) => onGoalChange(e.target.value)}
              placeholder="Es. Priorità compattezza e lunga durata..."
              className="w-full rounded-xl border border-[#0E1116]/[0.1] bg-[#F8F7F4] px-3 py-2 text-[13px] text-[#0E1116] placeholder:text-[#8E95A2] focus:border-[#3B49DF] focus:bg-white focus:outline-none transition-colors"
            />
          </div>
        </div>

        {/* Dynamic winner change hint + Reanalyze button */}
        <div className="mt-4 space-y-2.5 no-print">
          {winnerChanged && liveWinner && (
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="rounded-xl bg-[#EEF0FF] border border-[#C9CFFF] px-3 py-2 text-[12px] text-[#2A36B8] font-medium"
            >
              Con i tuoi pesi il nuovo leader è <strong>{liveWinner.name}</strong>!
            </motion.div>
          )}
          <button
            type="button"
            disabled={isReanalyzing}
            onClick={onReanalyze}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0E1116] px-4 py-2.5 text-[13px] font-semibold text-white transition-all hover:bg-[#232936] disabled:opacity-60 cursor-pointer"
          >
            {isReanalyzing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Aggiornamento verdetto AI...
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4 text-[#7C8BFF]" />
                {isDirty ? "Salva pesi e ricalcola verdetto AI" : "Ricalcola spiegazione AI"}
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
