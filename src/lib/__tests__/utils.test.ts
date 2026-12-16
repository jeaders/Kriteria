import assert from "node:assert/strict";
import { test } from "node:test";
import {
  compareMeasures,
  computeWeightedScores,
  extractFirstNumber,
  formatProviderLabel,
  getInitials,
  proxyImageUrl,
  slugify,
  toBaseMeasure,
} from "../utils";
import type { ComparisonDimension } from "../types";

test("slugify normalizza accenti, maiuscole e simboli", () => {
  assert.equal(slugify("Sony WH-1000XM5"), "sony-wh-1000xm5");
  assert.equal(slugify("Città di Milano!"), "citta-di-milano");
  assert.equal(slugify("  --iPhone 16 Pro -- "), "iphone-16-pro");
});

test("extractFirstNumber gestisce formati italiani e internazionali", () => {
  assert.equal(extractFirstNumber("€ 1.299,99"), 1299.99);
  assert.equal(extractFirstNumber("7,4 pollici"), 7.4);
  assert.equal(extractFirstNumber("1,287,360 abitanti"), 1287360);
  assert.equal(extractFirstNumber("peso 250 g"), 250);
  assert.equal(extractFirstNumber("4694 mm"), 4694);
  assert.equal(extractFirstNumber(""), null);
  assert.equal(extractFirstNumber("nessun numero"), null);
});

test("toBaseMeasure riconduce unità omogenee alla stessa base", () => {
  assert.deepEqual(toBaseMeasure(1, "kg"), { value: 1000, dimension: "mass" });
  assert.deepEqual(toBaseMeasure(900, "g"), { value: 900, dimension: "mass" });
  assert.deepEqual(toBaseMeasure(5, null), { value: 5, dimension: "plain" });
  assert.equal(toBaseMeasure(null, "kg"), null);
});

test("compareMeasures confronta solo misure omogenee", () => {
  const kg = toBaseMeasure(1, "kg");
  const g = toBaseMeasure(900, "g");
  assert.equal(compareMeasures(kg, g), 1);
  assert.equal(compareMeasures(g, kg), -1);
  assert.equal(compareMeasures(toBaseMeasure(1000, "g"), kg), 0);
  assert.equal(compareMeasures(kg, toBaseMeasure(1, "m")), null);
});

test("computeWeightedScores applica i pesi e gestisce i dati mancanti", () => {
  const dims: ComparisonDimension[] = [
    {
      id: "d1",
      label: "Prestazioni",
      description: "",
      weight: 8,
      scores: { a: 90, b: 60 },
      rationale: "",
    },
    {
      id: "d2",
      label: "Portabilità",
      description: "",
      weight: 2,
      scores: { a: 50, b: 100 },
      rationale: "",
    },
  ];

  const scores = computeWeightedScores(["a", "b"], dims);
  // a = (90*8 + 50*2) / 10 = 82 ; b = (60*8 + 100*2) / 10 = 68
  assert.equal(scores.a, 82);
  assert.equal(scores.b, 68);

  const overridden = computeWeightedScores(["a", "b"], dims, { d2: 10 });
  assert.ok(overridden.a < scores.a);
  assert.ok(overridden.b > scores.b);

  assert.deepEqual(computeWeightedScores(["a"], []), { a: 0 });
});

test("formatProviderLabel distingue AI esterna e motore locale", () => {
  const ai = formatProviderLabel("pollinations", "openai-fast");
  assert.match(ai, /Pollinations/);
  assert.match(ai, /openai-fast/);
  const local = formatProviderLabel("analytical-engine", "multi-criteria-v1");
  assert.match(local, /Motore Analitico/);
});

test("proxyImageUrl accetta solo URL http(s) e li incapsula", () => {
  assert.equal(proxyImageUrl(null), null);
  assert.equal(proxyImageUrl("ftp://x/y.png"), null);
  assert.equal(
    proxyImageUrl("https://upload.wikimedia.org/a b.png"),
    "/api/image?url=https%3A%2F%2Fupload.wikimedia.org%2Fa%20b.png"
  );
});

test("getInitials produce al massimo due iniziali", () => {
  assert.equal(getInitials("Sony WH-1000XM5"), "SW");
  assert.equal(getInitials("Kriteria"), "KR");
  assert.equal(getInitials(""), "K");
});
