import { Suspense } from "react";
import Link from "next/link";
import { ArrowRight, ShieldCheck } from "lucide-react";
import { listComparisonSummaries } from "@/lib/comparison-service";
import { ComparisonBuilder } from "@/components/ComparisonBuilder";
import { ShowcaseGrid } from "@/components/ShowcaseGrid";
import { HowItWorksStrip } from "@/components/HowItWorksStrip";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let recentComparisons = [] as Awaited<ReturnType<typeof listComparisonSummaries>>;
  try {
    recentComparisons = await listComparisonSummaries({ limit: 6 });
  } catch {
    recentComparisons = [];
  }

  return (
    <div className="relative">
      {/* Hero Section with Bespoke Optical Prism Backdrop */}
      <section className="relative overflow-x-clip pt-10 sm:pt-14 pb-16">
        {/* Bespoke 3-prism caustic background image fading smoothly into #F8F7F4 */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 -top-16 h-[540px] overflow-hidden"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/hero-prism.svg"
            alt=""
            className="h-full w-full object-cover object-top opacity-55 select-none"
            style={{
              maskImage:
                "linear-gradient(to bottom, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0) 100%)",
              WebkitMaskImage:
                "linear-gradient(to bottom, rgba(0,0,0,0.9) 0%, rgba(0,0,0,0.45) 55%, rgba(0,0,0,0) 100%)",
            }}
          />
          <div className="absolute inset-0 bg-archival-grid opacity-45 [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_78%)]" />
        </div>

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Editorial Hero Header */}
          <div className="mx-auto max-w-3xl text-center mb-8 sm:mb-10">
            <div className="inline-flex items-center gap-2 rounded-full border border-[#0E1116]/[0.09] bg-white/85 backdrop-blur-md px-3.5 py-1.5 text-[12px] font-medium text-[#4B525E] shadow-[0_2px_10px_-4px_rgba(14,17,22,0.08)] mb-5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#0D9468]" />
              <span>100% dati reali verificati · AI gratuita · Fino a 3 oggetti</span>
            </div>

            <h1 className="text-[2.45rem] sm:text-[3.4rem] lg:text-[3.9rem] font-extrabold tracking-[-0.035em] text-[#0E1116] leading-[1.05]">
              Confronta{" "}
              <span className="font-serif italic font-normal text-[1.12em] tracking-[-0.01em] bg-gradient-to-r from-[#3B49DF] via-[#0D9468] to-[#C85A17] bg-clip-text text-transparent pr-1">
                qualsiasi cosa.
              </span>
              <br />
              Scegli con certezza.
            </h1>

            <p className="mt-4 text-[15.5px] sm:text-[17px] leading-relaxed text-[#4B525E] max-w-2xl mx-auto">
              Smartphone, auto, città, alimenti, libri o console: Kriteria raccoglie specifiche
              ufficiali in tempo reale e ti spiega in modo plausibile e trasparente qual è la
              scelta migliore per te.
            </p>
          </div>

          {/* Interactive 3-Slot Comparison Builder */}
          <Suspense
            fallback={
              <div className="mx-auto max-w-5xl h-[270px] rounded-[1.75rem] skeleton-shimmer border border-[#0E1116]/[0.07]" />
            }
          >
            <ComparisonBuilder />
          </Suspense>
        </div>
      </section>

      {/* Real Saved & Showcase Comparisons */}
      {recentComparisons.length > 0 && (
        <section className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
            <div>
              <p className="font-mono text-[11.5px] font-semibold uppercase tracking-[0.12em] text-[#78808E] mb-1.5">
                Dossier Verificati
              </p>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[#0E1116]">
                Confronti recenti con dati reali
              </h2>
            </div>

            <Link
              href="/archivio"
              className="group inline-flex items-center gap-1.5 text-[13.5px] font-semibold text-[#0E1116] hover:text-[#3B49DF] transition-colors"
            >
              Vedi tutto l&apos;archivio
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>

          <ShowcaseGrid items={recentComparisons.slice(0, 4)} />
        </section>
      )}

      {/* How It Works & Transparency Strip */}
      <HowItWorksStrip />
    </div>
  );
}
