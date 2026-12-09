import Link from "next/link";
import { ShieldCheck } from "lucide-react";
import { KriteriaLogo } from "./KriteriaLogo";

export function Footer() {
  return (
    <footer className="no-print border-t border-[#0E1116]/[0.07] bg-[#F3F1EC]/70 mt-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2 max-w-md">
          <KriteriaLogo size="sm" />
          <p className="text-[13px] leading-relaxed text-[#4B525E]">
            Motore di comparazione universale basato esclusivamente su dati pubblici reali
            estratti in tempo reale da Wikidata, Wikipedia (IT/EN) e Open Food Facts,
            sintetizzati con AI gratuita e verificabile.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-7 text-[13px] text-[#4B525E]">
          <Link href="/" className="hover:text-[#0E1116] transition-colors">
            Confronta
          </Link>
          <Link href="/archivio" className="hover:text-[#0E1116] transition-colors">
            Archivio Dossier
          </Link>
          <Link href="/fonti" className="hover:text-[#0E1116] transition-colors">
            Stato Fonti & AI
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#096E4D] bg-[#E7F7F1] border border-[#A9E5CE] px-2.5 py-1 rounded-full">
            <ShieldCheck className="h-3.5 w-3.5" />
            Zero dati mock
          </span>
        </div>
      </div>
    </footer>
  );
}
