import assert from "node:assert/strict";
import { test } from "node:test";
import { CATALOG_CATEGORIES } from "../catalog-categories";
import { normalizeCatalogText, scoreProductMatch } from "../catalog-ranking";
import { buildCatalogSparqlQuery, parseCatalogBindings } from "../catalog-wikidata";

const PHONE = { name: "iPhone 16 Pro", brand: "Apple", popularity: 10 };

test("normalizeCatalogText uniforma maiuscole, accenti e simboli", () => {
  assert.equal(normalizeCatalogText("Sony WH-1000XM5"), "sony wh 1000xm5");
  assert.equal(normalizeCatalogText("Cuffie Città"), "cuffie citta");
});

test("scoreProductMatch ordina match esatto > prefisso > contenuto > marca > estraneo", () => {
  const exact = scoreProductMatch("iPhone 16 Pro", PHONE);
  const prefix = scoreProductMatch("iPhone 16", PHONE);
  const includes = scoreProductMatch("16 Pro", PHONE);
  const brand = scoreProductMatch("Apple", PHONE);
  const unrelated = scoreProductMatch("Frigorifero", PHONE);

  assert.ok(exact > prefix, `exact ${exact} > prefix ${prefix}`);
  assert.ok(prefix > includes, `prefix ${prefix} > includes ${includes}`);
  assert.ok(includes > brand, `includes ${includes} > brand ${brand}`);
  assert.ok(brand > unrelated, `brand ${brand} > unrelated ${unrelated}`);
  assert.equal(scoreProductMatch("", PHONE), 0);
});

test("scoreProductMatch premia la popolarità a parità di nome", () => {
  const base = { name: "Galaxy S24", brand: "Samsung" };
  assert.ok(
    scoreProductMatch("Galaxy S24", { ...base, popularity: 40 }) >
      scoreProductMatch("Galaxy S24", { ...base, popularity: 0 })
  );
});

test("parseCatalogBindings estrae prodotti reali e scarta righe senza etichetta", () => {
  const parsed = parseCatalogBindings([
    {
      item: { value: "http://www.wikidata.org/entity/Q123" },
      itemLabel: { value: "Xiaomi 13T Pro" },
      itemDescription: { value: "Android smartphone by Xiaomi" },
      brandLabel: { value: "Xiaomi" },
      image: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/x.jpg" },
      date: { value: "2023-09-26T00:00:00Z" },
      sitelinks: { value: "12" },
    },
    {
      item: { value: "http://www.wikidata.org/entity/Q456" },
      itemLabel: { value: "Q456" },
      sitelinks: { value: "3" },
    },
    {
      itemLabel: { value: "Senza item" },
    },
  ]);

  assert.equal(parsed.length, 1);
  const p = parsed[0];
  assert.equal(p.wikidataId, "Q123");
  assert.equal(p.sourceKey, "wd:Q123");
  assert.equal(p.name, "Xiaomi 13T Pro");
  assert.equal(p.brand, "Xiaomi");
  assert.equal(p.releaseYear, 2023);
  assert.equal(p.popularity, 12);
  assert.ok(p.imageUrl?.startsWith("https://commons.wikimedia.org"));
});

test("parseCatalogBindings unisce le righe duplicate dello stesso item", () => {
  const parsed = parseCatalogBindings([
    {
      item: { value: "http://www.wikidata.org/entity/Q777" },
      itemLabel: { value: "Galaxy TriFold" },
      brandLabel: { value: "Samsung Group" },
      image: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/a.jpg" },
      sitelinks: { value: "3" },
    },
    {
      item: { value: "http://www.wikidata.org/entity/Q777" },
      itemLabel: { value: "Galaxy TriFold" },
      brandLabel: { value: "Samsung Electronics" },
      image: { value: "http://commons.wikimedia.org/wiki/Special:FilePath/b.jpg" },
      sitelinks: { value: "5" },
    },
  ]);

  assert.equal(parsed.length, 1);
  assert.equal(parsed[0].brand, "Samsung Group");
  assert.equal(parsed[0].popularity, 5);
  assert.match(parsed[0].imageUrl ?? "", /a\.jpg$/);
});

test("buildCatalogSparqlQuery include la classe e rispetta il limite", () => {
  const cat = CATALOG_CATEGORIES[0];
  const query = buildCatalogSparqlQuery(cat, 42);
  assert.match(query, new RegExp(`wd:${cat.wikidataClassId}`));
  assert.match(query, /LIMIT 42/);
  assert.match(buildCatalogSparqlQuery(cat, 0), /LIMIT 1/);
  assert.match(buildCatalogSparqlQuery(cat, 99_999), /LIMIT 2000/);
});

test("buildCatalogSparqlQuery unisce le classi model quando fornite", () => {
  const cat = CATALOG_CATEGORIES[0];
  const plain = buildCatalogSparqlQuery(cat, 10);
  assert.doesNotMatch(plain, /UNION/);
  const withModels = buildCatalogSparqlQuery(cat, 10, ["Q19723451", "Q127604337"]);
  assert.equal((withModels.match(/UNION/g) ?? []).length, 2);
  assert.match(withModels, /wd:Q19723451/);
  assert.match(withModels, /wd:Q127604337/);
  assert.match(withModels, new RegExp(`wd:${cat.wikidataClassId}`));
});
