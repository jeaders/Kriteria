import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getComparisonByIdOrSlug } from "@/lib/comparison-service";
import { ComparisonDossier } from "@/components/ComparisonDossier";

export const dynamic = "force-dynamic";

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const comparison = await getComparisonByIdOrSlug(slug, false);
  if (!comparison) {
    return { title: "Confronto non trovato — Kriteria" };
  }
  return {
    title: `${comparison.title} — Confronto reale | Kriteria`,
    description: comparison.verdictHeadline,
  };
}

export default async function ComparisonPage({ params }: PageProps) {
  const { slug } = await params;
  const comparison = await getComparisonByIdOrSlug(slug, true);

  if (!comparison) {
    notFound();
  }

  return <ComparisonDossier initialComparison={comparison} />;
}
