"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Database, RefreshCw, Sparkles, XCircle } from "lucide-react";
import { cn, formatItalianDateTime, formatProviderLabel } from "@/lib/utils";

interface StatusResponse {
  checkedAt: string;
  database: {
    ok: boolean;
    entitiesCount: number;
    comparisonsCount: number;
  };
  activeAI: {
    provider: string;
    model: string;
    isFreeKeyless: boolean;
  };
  services: Array<{
    name: string;
    ok: boolean;
    status: number;
    latencyMs: number;
  }>;
}

export function SourcesStatusClient() {
  const [data, setData] = useState<StatusResponse | null>(null);
  const [loading, setLoading] = useState(true);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (res.ok) {
        const json = (await res.json()) as StatusResponse;
        setData(json);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    fetch("/api/status", { cache: "no-store" })
      .then(async (res) => {
        if (!res.ok) return null;
        return (await res.json()) as StatusResponse;
      })
      .then((json) => {
        if (!cancelled && json) setData(json);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="space-y-6">
      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="kriteria-surface rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#78808E]">
              Oggetti reali in cache
            </span>
            <Database className="h-4 w-4 text-[#3B49DF]" />
          </div>
          <p className="font-mono text-3xl font-bold text-[#0E1116] tabular-nums">
            {data ? data.database.entitiesCount : "—"}
          </p>
          <p className="text-[12px] text-[#78808E] mt-1">
            Schede verificate in PostgreSQL
          </p>
        </div>

        <div className="kriteria-surface rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#78808E]">
              Dossier salvati
            </span>
            <CheckCircle2 className="h-4 w-4 text-[#0D9468]" />
          </div>
          <p className="font-mono text-3xl font-bold text-[#0E1116] tabular-nums">
            {data ? data.database.comparisonsCount : "—"}
          </p>
          <p className="text-[12px] text-[#78808E] mt-1">
            Confronti completi consultabili
          </p>
        </div>

        <div className="kriteria-surface rounded-2xl p-5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.06em] text-[#78808E]">
              Motore AI attivo
            </span>
            <Sparkles className="h-4 w-4 text-[#C85A17]" />
          </div>
          <p className="text-[16px] font-bold text-[#0E1116] leading-snug mt-1">
            {data
              ? formatProviderLabel(data.activeAI.provider, data.activeAI.model)
              : "Verifica in corso..."}
          </p>
          <p className="text-[12px] text-[#78808E] mt-1">
            {data?.activeAI.isFreeKeyless
              ? "Gratuito, zero API key richiesta"
              : "Configurato via variabile d'ambiente"}
          </p>
        </div>
      </div>

      {/* Live Endpoint Diagnostics */}
      <div className="kriteria-surface rounded-[1.5rem] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-[18px] font-bold text-[#0E1116]">
              Stato in tempo reale delle API esterne
            </h2>
            <p className="text-[12.5px] text-[#78808E]">
              {data
                ? `Ultimo controllo live: ${formatItalianDateTime(data.checkedAt)}`
                : "Ping dei servizi pubblici in corso..."}
            </p>
          </div>
          <button
            type="button"
            onClick={loadStatus}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0E1116]/[0.1] bg-[#F8F7F4] px-3.5 py-1.5 text-[12.5px] font-semibold text-[#0E1116] hover:bg-[#F0EEE9] disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
            Ricontrolla ora
          </button>
        </div>

        <div className="divide-y divide-[#0E1116]/[0.06]">
          {loading && !data
            ? Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="py-3.5 flex items-center justify-between">
                  <div className="h-4 w-40 rounded skeleton-shimmer" />
                  <div className="h-4 w-24 rounded skeleton-shimmer" />
                </div>
              ))
            : data?.services.map((svc) => (
                <div
                  key={svc.name}
                  className="py-3.5 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-2.5">
                    {svc.ok ? (
                      <CheckCircle2 className="h-4 w-4 text-[#0D9468]" />
                    ) : (
                      <XCircle className="h-4 w-4 text-red-600" />
                    )}
                    <span className="text-[14px] font-semibold text-[#0E1116]">
                      {svc.name}
                    </span>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="font-mono text-[12px] text-[#78808E] tabular-nums">
                      {svc.latencyMs} ms
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-[11px] font-semibold border",
                        svc.ok
                          ? "bg-[#E7F7F1] text-[#096E4D] border-[#A9E5CE]"
                          : "bg-red-50 text-red-700 border-red-200"
                      )}
                    >
                      {svc.ok ? "Operativo" : "Non raggiungibile"}
                    </span>
                  </div>
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}
