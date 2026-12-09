import type { Metadata } from "next";
import Link from "next/link";
import { Plus } from "lucide-react";
import { listComparisonSummaries } from "@/lib/comparison-service";
import { ArchiveClient } from "@/components/ArchiveClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Archivio Confronti — Kriteria",
  description: "Tutti i confronti verificati salvati su Kriteria con dati reali e verdetti AI.",
};

export default async function ArchivePage() {
  const items = await listComparisonSummaries({ limit: 60 }).catch(() => []);

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 py-10 sm:py-14">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <p className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#78808E] mb-1.5">
            Archivio Dossier
          </p>
          <h1 className="text-3xl sm:text-4xl font-extrabold tracking-[-0.03em] text-[#0E1116]">
            Confronti salvati{" "}
            <span className="font-serif italic font-normal text-[#78808E]">
              ({items.length})
            </span>
          </h1>
          <p className="text-[14.5px] text-[#4B525E] mt-1.5">
            Ogni dossier è salvato in PostgreSQL con specifiche originali, link alle fonti e
            cronologia delle domande all&apos;AI.
          </p>
        </div>

        <Link
          href="/#confronta"
          className="inline-flex items-center gap-1.5 self-start sm:self-auto rounded-full bg-[#0E1116] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#232936] transition-colors shrink-0"
        >
          <Plus className="h-4 w-4" />
          Nuovo confronto
        </Link>
      </div>

      <ArchiveClient initialItems={items} />
    </div>
  );
}
