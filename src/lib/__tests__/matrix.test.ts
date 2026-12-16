import assert from "node:assert/strict";
import { test } from "node:test";
import { buildAlignedMatrixRows } from "../ai/analyzer";
import type { ComparisonEntity, RawAttribute } from "../types";

function attr(label: string, value: string, unit: string | null = null): RawAttribute {
  return {
    key: label.toLowerCase(),
    label,
    value,
    source: "Test",
    sourceType: "wikidata",
    sourceUrl: "https://example.test",
    numericValue: null,
    unit,
  };
}

function entity(id: string, name: string, attrs: RawAttribute[]): ComparisonEntity {
  const now = new Date().toISOString();
  return {
    id,
    sourceKey: `test:${id}`,
    sourceType: "wikidata",
    wikidataId: null,
    name,
    originalName: null,
    category: "Cibo",
    domain: "food",
    description: "",
    summary: "",
    summaryLang: "it",
    imageUrl: null,
    imageCredit: null,
    rawAttributes: attrs,
    sources: [],
    fetchedAt: now,
    updatedAt: now,
  };
}

function rowFor(entities: ComparisonEntity[], label: string) {
  const { matrixRows } = buildAlignedMatrixRows(entities);
  const row = matrixRows.find((r) => r.label === label);
  assert.ok(row, `riga "${label}" non trovata`);
  return row;
}

test("Top con un solo numero e stessa unità: vince il valore migliore", () => {
  const entities = [
    entity("a", "A", [attr("Proteine (per 100g)", "7,69 g", "g")]),
    entity("b", "B", [attr("Proteine (per 100g)", "9,09 g", "g")]),
  ];

  const row = rowFor(entities, "Proteine (per 100g)");
  assert.equal(row.bestEntityId, "b");
  assert.equal(row.higherIsBetter, true);
  assert.equal(row.isNumeric, true);
});

test("nessun Top se manca il valore di un oggetto", () => {
  const entities = [
    entity("a", "A", [attr("Proteine (per 100g)", "7,69 g", "g")]),
    entity("b", "B", []),
  ];

  const row = rowFor(entities, "Proteine (per 100g)");
  assert.equal(row.bestEntityId, null);
  assert.equal(row.values.b.value, null);
});

test("nessun Top con unità non omogenee", () => {
  const entities = [
    entity("a", "A", [attr("Popolazione", "800 g", "g")]),
    entity("b", "B", [attr("Popolazione", "5 km", "km")]),
  ];

  const row = rowFor(entities, "Popolazione");
  assert.equal(row.bestEntityId, null);
});

test("Top con unità convertibili della stessa dimensione", () => {
  const entities = [
    entity("a", "A", [attr("Peso / Massa", "1 kg", "kg")]),
    entity("b", "B", [attr("Peso / Massa", "900 g", "g")]),
  ];

  const row = rowFor(entities, "Peso / Massa");
  // Il peso è una metrica "meno è meglio": 900 g batte 1 kg.
  assert.equal(row.bestEntityId, "b");
});

test("nessun Top in caso di parità", () => {
  const entities = [
    entity("a", "A", [attr("Proteine (per 100g)", "8 g", "g")]),
    entity("b", "B", [attr("Proteine (per 100g)", "8 g", "g")]),
  ];

  const row = rowFor(entities, "Proteine (per 100g)");
  assert.equal(row.bestEntityId, null);
});

test("nessun Top se un valore contiene più di un numero", () => {
  const entities = [
    entity("a", "A", [attr("Proteine (per 100g)", "9 g (0,32 oz)", "g")]),
    entity("b", "B", [attr("Proteine (per 100g)", "7 g", "g")]),
  ];

  const row = rowFor(entities, "Proteine (per 100g)");
  assert.equal(row.bestEntityId, null);
});
