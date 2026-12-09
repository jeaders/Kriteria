export interface RankableProduct {
  name: string;
  brand: string | null;
  popularity: number;
}

export function normalizeCatalogText(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Punteggio di pertinenza di un prodotto del catalogo rispetto alla query:
 * match esatto > prefisso > contenuto > marca > tutti i token presenti.
 * La popolarità (numero di sitelink Wikidata) aggiunge al massimo 20 punti.
 */
export function scoreProductMatch(query: string, product: RankableProduct): number {
  const q = normalizeCatalogText(query);
  if (!q) return 0;
  const name = normalizeCatalogText(product.name);
  const brand = normalizeCatalogText(product.brand ?? "");
  const hay = `${name} ${brand}`;

  let score = 0;
  if (name === q) score += 100;
  else if (name.startsWith(q)) score += 70;
  else if (name.includes(q)) score += 45;
  else if (brand && brand.includes(q)) score += 30;

  const tokens = q.split(" ").filter(Boolean);
  if (tokens.length > 0 && tokens.every((t) => hay.includes(t))) {
    score += 20 + tokens.length * 5;
  }

  score += Math.min(20, Math.round(Math.log2(Math.max(0, product.popularity) + 1) * 3));
  return score;
}
