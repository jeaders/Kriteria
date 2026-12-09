import assert from "node:assert/strict";
import { test } from "node:test";
import { extractJsonObject } from "../ai/client";

test("extractJsonObject legge JSON valido", () => {
  assert.deepEqual(extractJsonObject<{ a: number }>('{"a":1}'), { a: 1 });
});

test("extractJsonObject rimuove i code fence markdown", () => {
  const raw = '```json\n{"winner":"A","score":82}\n```';
  assert.deepEqual(extractJsonObject(raw), { winner: "A", score: 82 });
});

test("extractJsonObject isola il JSON da testo di contorno", () => {
  const raw = 'Ecco il risultato: {"ok":true} spero vada bene';
  assert.deepEqual(extractJsonObject(raw), { ok: true });
});

test("extractJsonObject ripara un oggetto troncato", () => {
  const raw = '{"verdictHeadline":"Vince A","dimensions":[{"id":"d1","label":"Prestazioni"';
  const parsed = extractJsonObject<{ verdictHeadline: string; dimensions: unknown[] }>(raw);
  assert.ok(parsed);
  assert.equal(parsed.verdictHeadline, "Vince A");
  assert.equal(parsed.dimensions.length, 1);
});

test("extractJsonObject restituisce null senza JSON", () => {
  assert.equal(extractJsonObject("nessun oggetto qui"), null);
  assert.equal(extractJsonObject(""), null);
});
