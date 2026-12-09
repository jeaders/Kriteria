"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Star, X } from "lucide-react";
import type { ComparisonSummaryCard } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ShowcaseGrid } from "./ShowcaseGrid";

interface ArchiveClientProps {
  initialItems: ComparisonSummaryCard[];
}

const DOMAIN_FILTERS = [
  { id: "all", label: "Tutti" },
  { id: "tech", label: "Tech & Console" },
  { id: "auto", label: "Auto & Veicoli" },
  { id: "place", label: "Città & Luoghi" },
  { id: "food", label: "Alimenti" },
  { id: "media", label: "Cultura & Media" },
];

export function ArchiveClient({ initialItems }: ArchiveClientProps) {
  const [domain, setDomain] = useState("all");
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return initialItems.filter((item) => {
      if (domain !== "all" && item.domain !== domain) return false;
      if (onlyFavs && !item.isFavorite) return false;
      if (q) {
        return (
          item.title.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.verdictHeadline.toLowerCase().includes(q) ||
          item.entities.some((e) => e.name.toLowerCase().includes(q))
        );
      }
      return true;
    });
  }, [initialItems, domain, onlyFavs, search]);

  return (
    <div className="space-y-7">
      {/* Filter & Search Bar */}
      <div className="kriteria-surface rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1.5">
          {DOMAIN_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setDomain(f.id)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-[12.5px] font-medium transition-colors cursor-pointer",
                domain === f.id
                  ? "bg-[#0E1116] text-white"
                  : "bg-[#F8F7F4] text-[#4B525E] hover:bg-[#F0EEE9] hover:text-[#0E1116]"
              )}
            >
              {f.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setOnlyFavs((v) => !v)}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12.5px] font-medium border transition-colors cursor-pointer",
              onlyFavs
                ? "border-amber-300 bg-amber-50 text-amber-800"
                : "border-[#0E1116]/[0.08] bg-white text-[#4B525E] hover:bg-[#F0EEE9]"
            )}
          >
            <Star className={cn("h-3.5 w-3.5", onlyFavs && "fill-amber-400 text-amber-500")} />
            Preferiti
          </button>
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#78808E]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca per oggetto o categoria..."
            className="w-full rounded-full border border-[#0E1116]/[0.1] bg-[#F8F7F4] pl-9 pr-8 py-2 text-[13px] text-[#0E1116] placeholder:text-[#8E95A2] focus:border-[#3B49DF] focus:bg-white focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-[#78808E] hover:text-[#0E1116]"
              aria-label="Azzera ricerca"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Results */}
      {filtered.length === 0 ? (
        <div className="kriteria-surface rounded-3xl p-12 text-center space-y-4">
          <p className="text-[16px] font-semibold text-[#0E1116]">
            Nessun confronto trovato con questi filtri
          </p>
          <p className="text-[13.5px] text-[#78808E] max-w-md mx-auto">
            {initialItems.length === 0
              ? "Crea il tuo primo confronto reale fino a 3 oggetti alla volta."
              : "Prova a rimuovere i filtri attivi oppure crea un nuovo confronto personalizzato."}
          </p>
          <Link
            href="/#confronta"
            className="inline-flex items-center gap-1.5 rounded-full bg-[#0E1116] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#232936] transition-colors"
          >
            <Plus className="h-4 w-4" />
            Nuovo confronto
          </Link>
        </div>
      ) : (
        <ShowcaseGrid items={filtered} />
      )}
    </div>
  );
}
