"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowUpRight, Database, Star, Trophy } from "lucide-react";
import type { ComparisonSummaryCard } from "@/lib/types";
import { cn, formatItalianDate, getSlotTheme } from "@/lib/utils";
import { EntityImage } from "./EntityImage";

interface ShowcaseGridProps {
  items: ComparisonSummaryCard[];
  className?: string;
}

export function ShowcaseGrid({ items, className }: ShowcaseGridProps) {
  if (items.length === 0) return null;

  return (
    <div className={cn("grid grid-cols-1 md:grid-cols-2 gap-5", className)}>
      {items.map((comp, idx) => (
        <motion.div
          key={comp.id}
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-40px" }}
          transition={{ duration: 0.38, delay: Math.min(idx * 0.06, 0.24), ease: [0.22, 1, 0.36, 1] }}
        >
          <Link
            href={`/confronto/${comp.slug}`}
            className="group kriteria-surface flex h-full flex-col justify-between rounded-[1.4rem] p-5 sm:p-6 transition-all duration-300 hover:-translate-y-1 hover:border-[#0E1116]/[0.16] hover:shadow-[0_22px_48px_-22px_rgba(14,17,22,0.16)]"
          >
            <div>
              {/* Category & metadata header */}
              <div className="flex items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#F0EEE9] px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.05em] text-[#4B525E]">
                    {comp.category}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#78808E] tabular-nums">
                    <Database className="h-3 w-3" />
                    {comp.totalRawFacts} dati
                  </span>
                  {comp.isFavorite && (
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-500" />
                  )}
                </div>
                <span className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-[#0E1116]/[0.08] bg-[#F8F7F4] text-[#4B525E] transition-all duration-200 group-hover:bg-[#0E1116] group-hover:text-white group-hover:border-[#0E1116]">
                  <ArrowUpRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </span>
              </div>

              {/* 3-entity visual strip with real verified photos */}
              <div
                className={cn(
                  "grid gap-2.5 mb-4",
                  comp.entities.length === 3 ? "grid-cols-3" : "grid-cols-2"
                )}
              >
                {comp.entities.map((ent, eIdx) => {
                  const theme = getSlotTheme(eIdx);
                  const isWinner = ent.id === comp.winnerEntityId;
                  return (
                    <div
                      key={ent.id}
                      className={cn(
                        "relative rounded-xl border bg-[#FBFBF9] p-2 transition-colors",
                        isWinner ? "border-[#0E1116]/20 bg-white" : "border-[#0E1116]/[0.06]"
                      )}
                    >
                      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg mb-2">
                        <EntityImage
                          src={ent.imageUrl}
                          alt={ent.name}
                          slotIndex={eIdx}
                          className="h-full w-full"
                          imgClassName="group-hover:scale-[1.04]"
                        />
                        <span
                          className="absolute left-1.5 top-1.5 inline-flex h-5 w-5 items-center justify-center rounded-md font-mono text-[10px] font-bold text-white shadow-xs"
                          style={{ backgroundColor: theme.color }}
                        >
                          {theme.letter}
                        </span>
                        {ent.score > 0 && (
                          <span className="absolute right-1.5 bottom-1.5 rounded-md bg-[#0E1116]/80 backdrop-blur-xs px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white tabular-nums">
                            {Math.round(ent.score)}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[12px] font-semibold text-[#0E1116]">
                        {ent.name}
                      </p>
                    </div>
                  );
                })}
              </div>

              {/* Verdict headline */}
              <h3 className="text-[16.5px] font-bold tracking-[-0.015em] text-[#0E1116] leading-snug line-clamp-2 group-hover:text-[#2A36B8] transition-colors">
                {comp.verdictHeadline}
              </h3>
            </div>

            {/* Footer winner badge & date */}
            <div className="mt-4 pt-3.5 border-t border-[#0E1116]/[0.06] flex items-center justify-between gap-2 text-[12px]">
              {comp.winnerName ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-[#096E4D] truncate">
                  <Trophy className="h-3.5 w-3.5 shrink-0 text-[#0D9468]" />
                  <span className="truncate">Scelta AI: {comp.winnerName}</span>
                </span>
              ) : (
                <span className="text-[#78808E]">{comp.matrixRowCount} parametri confrontati</span>
              )}
              <span className="shrink-0 text-[#78808E]">{formatItalianDate(comp.createdAt)}</span>
            </div>
          </Link>
        </motion.div>
      ))}
    </div>
  );
}
