import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-28 text-center space-y-5">
      <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-[#78808E]">
        Errore 404
      </p>
      <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-[#0E1116]">
        Dossier non trovato
      </h1>
      <p className="text-[14.5px] text-[#4B525E]">
        Il confronto che stai cercando potrebbe essere stato eliminato o l&apos;indirizzo non è
        corretto.
      </p>
      <div className="pt-2 flex items-center justify-center gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full bg-[#0E1116] px-5 py-2.5 text-[13.5px] font-semibold text-white hover:bg-[#232936] transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Torna a Kriteria
        </Link>
        <Link
          href="/archivio"
          className="inline-flex items-center rounded-full border border-[#0E1116]/[0.12] bg-white px-5 py-2.5 text-[13.5px] font-semibold text-[#0E1116] hover:bg-[#F0EEE9] transition-colors"
        >
          Esplora Archivio
        </Link>
      </div>
    </div>
  );
}
