import { evaluate, parse } from "groq-js";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { sanityTags } from "../src/sanity/cache-tags.ts";
import { getRevalidationPlan } from "../src/sanity/revalidation.ts";

const empty = { language: null, slug: null, pageKey: null, categories: null };
const address = { ...empty, language: "ru", slug: "article", categories: ["news"] };
const article = { id: "published-article", type: "article", before: address, after: address };
const planFor = (overrides, operation = "update") => getRevalidationPlan({ ...article, ...overrides }, operation);

test("documented webhook filter and projection work for both publication and deletion", async () => {
  const docs = await readFile(new URL("../docs/sanity-webhook.md", import.meta.url), "utf8");
  const [filter, projection] = [...docs.matchAll(/```groq\n([\s\S]*?)\n```/g)].map((match) =>
    parse(match[1], { mode: "delta" }),
  );
  const document = {
    _id: article.id,
    _type: "article",
    language: "ru",
    slug: { current: "article" },
    categories: [{ _ref: "news" }],
  };
  for (const [operation, context] of [
    ["create", { before: null, after: document }],
    ["delete", { before: document, after: null }],
  ]) {
    assert.equal(await (await evaluate(filter, context)).get(), true);
    const payload = await (await evaluate(projection, context)).get();
    const plan = getRevalidationPlan(payload, operation);
    assert.ok(plan.tags.includes("article:ru:article"));
    assert.deepEqual(plan.paths, ["/ru/blog/article"]);
  }
});

test("documented webhook projects page keys without slugs for pages and marketing pages", async () => {
  const docs = await readFile(new URL("../docs/sanity-webhook.md", import.meta.url), "utf8");
  const [filter, projection] = [...docs.matchAll(/```groq\n([\s\S]*?)\n```/g)].map((match) =>
    parse(match[1], { mode: "delta" }),
  );
  for (const type of ["page", "marketingPage"]) {
    const document = { _id: `published-${type}`, _type: type, language: "uk", pageKey: "faq" };
    for (const [operation, context] of [
      ["create", { before: null, after: document }],
      ["delete", { before: document, after: null }],
    ]) {
      assert.equal(await (await evaluate(filter, context)).get(), true);
      const payload = await (await evaluate(projection, context)).get();
      assert.deepEqual(payload[operation === "create" ? "after" : "before"], {
        ...empty,
        language: "uk",
        pageKey: "faq",
      });
      const plan = getRevalidationPlan(payload, operation);
      const tag = type === "page" ? sanityTags.page : sanityTags.marketingPage;
      assert.deepEqual(plan.tags, [tag("uk", "faq")]);
      assert.deepEqual(plan.paths, ["/uk/faq"]);
    }
  }
});

test("page queries resolve pageKey without requiring a slug, including the version-history page", async () => {
  const source = await readFile(new URL("../src/app/[locale]/api.ts", import.meta.url), "utf8");
  const query = source.match(/export const PAGE_QUERY = defineQuery\(`([\s\S]*?)`\);/)[1];
  const versionsSource = await readFile(new URL("../src/app/[locale]/version-history/api.ts", import.meta.url), "utf8");
  const versionsQuery = versionsSource.match(/export const VERSION_HISTORY_QUERY = defineQuery\(`([\s\S]*?)`\);/)[1];
  const dataset = [
    { _id: "faq-ru", _type: "page", language: "ru", pageKey: "faq", mainTitle: "FAQ" },
    { _id: "versions-ru", _type: "page", language: "ru", pageKey: "version-history", mainTitle: "Releases" },
    { _id: "faq-en", _type: "page", language: "en", pageKey: "faq", mainTitle: "English FAQ" },
    { _id: "legacy-slug", _type: "page", language: "ru", slug: { current: "faq" }, mainTitle: "Wrong page" },
    { _id: "version", _type: "version", language: "ru", version: "v2.0.0", releaseDate: "2026-01-01" },
  ];
  const page = await (await evaluate(parse(query), { dataset, params: { locale: "ru", pageKey: "faq" } })).get();
  assert.equal(page.mainTitle, "FAQ");
  const versions = await (await evaluate(parse(versionsQuery), { dataset, params: { locale: "ru" } })).get();
  assert.equal(versions.page.mainTitle, "Releases");
  assert.equal(versions.versions[0].version, "v2.0.0");
});

test("sanityFetch caches without TTL, rejects stale CDN responses and bypasses CDN during builds", async () => {
  const keys = ["NEXT_PUBLIC_SANITY_PROJECT_ID", "NEXT_PUBLIC_SANITY_DATASET", "NEXT_PUBLIC_APP_DOMAIN", "NEXT_PHASE"];
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  process.env.NEXT_PUBLIC_SANITY_PROJECT_ID = "testproject";
  process.env.NEXT_PUBLIC_SANITY_DATASET = "production";
  delete process.env.NEXT_PHASE;
  const { client, sanityFetch } = await import("../src/sanity/client.ts");
  const originalFetch = client.fetch;
  const calls = [];
  client.fetch = async (_query, _params, options) => {
    calls.push(options);
    return null;
  };
  try {
    await sanityFetch({ query: "*[0]", tags: ["page:ru:faq"] });
    assert.deepEqual(calls[0].next, { revalidate: false, tags: ["page:ru:faq"] });
    assert.equal(calls[0].perspective, "published");
    assert.equal(calls[0].useCdn, true);
    assert.equal(calls[0].cacheMode, "noStale");
    process.env.NEXT_PHASE = "phase-production-build";
    await sanityFetch({ query: "*[0]", tags: ["page:ru:faq"] });
    assert.equal(calls[1].next.revalidate, false);
    assert.equal(calls[1].useCdn, false);
    for (const domain of [undefined, "localhost:3000", "ls3x.vercel.app", "ls.app"]) {
      if (domain === undefined) delete process.env.NEXT_PUBLIC_APP_DOMAIN;
      else process.env.NEXT_PUBLIC_APP_DOMAIN = domain;
      await sanityFetch({ query: "*[0]" });
      const stega = calls.at(-1).stega;
      assert.equal(typeof stega === "boolean" ? stega : stega.enabled, false);
    }
    const stega = { enabled: true, studioUrl: "http://localhost:3333" };
    await sanityFetch({ query: "*[0]", stega });
    assert.deepEqual(calls.at(-1).stega, stega);
  } finally {
    client.fetch = originalFetch;
    for (const key of keys) {
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
    }
  }
});

test("body edits refresh one document and its language's lists without invalidating navigation", () => {
  const plan = planFor({});
  assert.deepEqual(plan.tags.sort(), ["article:ru:article", "blog:list:ru"]);
  assert.deepEqual(plan.paths, []);
  assert.equal(plan.immediate, false);
});

test("publication expires a cached missing document; unpublish expires its previous address", () => {
  for (const [operation, overrides] of [
    ["create", { before: empty }],
    ["delete", { after: empty }],
  ]) {
    const plan = planFor(overrides, operation);
    assert.ok(plan.tags.includes(sanityTags.article("ru", "article")));
    assert.ok(plan.tags.includes(sanityTags.languageNavigation));
    assert.deepEqual(plan.paths, ["/ru/blog/article"]);
    assert.equal(plan.immediate, true);
  }
});

test("renaming and moving between languages clears old and new addresses with internal locale paths", () => {
  const plan = planFor({
    type: "partner",
    before: { ...address, language: "uk", slug: "old" },
    after: { ...address, language: "zh", slug: "new" },
  });
  assert.deepEqual(plan.paths, ["/uk/partners/old", "/zh/partners/new"]);
  for (const tag of ["partner:uk:old", "partner:zh:new", "partners:list:uk", "partners:list:zh"])
    assert.ok(plan.tags.includes(tag));
  assert.ok(plan.tags.includes(sanityTags.languageNavigation));
});

test("category membership changes refresh navigation but reordering the same references does not", () => {
  assert.ok(planFor({ after: { ...address, categories: ["guides"] } }).tags.includes(sanityTags.languageNavigation));
  assert.equal(
    planFor({
      before: { ...address, categories: ["news", "guides"] },
      after: { ...address, categories: ["guides", "news"] },
    }).tags.includes(sanityTags.languageNavigation),
    false,
  );
});

test("shared category fields invalidate dependent details and lists in all languages", () => {
  const plan = planFor({
    type: "articleCategory",
    before: { ...empty, slug: "news" },
    after: { ...empty, slug: "news" },
  });
  assert.ok(plan.tags.includes(sanityTags.articleCategories));
  assert.ok(plan.tags.includes("blog:list:en"));
  assert.ok(plan.tags.includes("blog:list:ru"));
  assert.equal(plan.tags.includes(sanityTags.languageNavigation), false);
  const renamed = planFor({
    type: "partnerCategory",
    before: { ...empty, slug: "old" },
    after: { ...empty, slug: "new" },
  });
  assert.ok(renamed.paths.includes("/uk/partners/category/old"));
  assert.ok(renamed.paths.includes("/zh/partners/category/new"));
  assert.ok(renamed.tags.includes(sanityTags.languageNavigation));
});

test("referenced authors, translation metadata, versions and publications target their dependencies", () => {
  for (const [type, expected] of [
    ["author", sanityTags.articleAuthors],
    ["translation.metadata", sanityTags.languageNavigation],
    ["version", sanityTags.versionHistory("ru")],
    ["publication", sanityTags.publications("ru")],
  ]) {
    assert.deepEqual(planFor({ type }).tags, [expected]);
  }
});

test("page documents use pageKey tags; the version-history page also targets the combined query", () => {
  const plan = planFor({ type: "page", before: empty, after: { ...empty, language: "ru", pageKey: "faq" } }, "create");
  assert.ok(plan.tags.includes(sanityTags.page("ru", "faq")));
  assert.deepEqual(plan.paths, ["/ru/faq"]);
  assert.ok(
    planFor({ type: "page", after: { ...empty, language: "ru", pageKey: "version-history" } }).tags.includes(
      "version-history:ru",
    ),
  );
});

test("changing a page key or language expires both page addresses; legacy slug edits do not", () => {
  for (const type of ["page", "marketingPage"]) {
    const tag = type === "page" ? sanityTags.page : sanityTags.marketingPage;
    const before = { ...empty, language: "uk", pageKey: "faq", slug: "legacy" };
    const unchanged = planFor({ type, before, after: { ...before, slug: "changed-legacy-slug" } });
    assert.deepEqual(unchanged.tags, [tag("uk", "faq")]);
    assert.deepEqual(unchanged.paths, []);
    assert.equal(unchanged.immediate, false);
    for (const after of [
      { ...before, pageKey: "guide-videos" },
      { ...before, language: "zh" },
      { ...before, language: "zh", pageKey: "guide-videos" },
    ]) {
      const plan = planFor({ type, before, after });
      assert.deepEqual(plan.tags, [tag("uk", "faq"), tag(after.language, after.pageKey)]);
      assert.deepEqual(plan.paths, ["/uk/faq", `/${after.language}/${after.pageKey}`]);
      assert.equal(plan.immediate, true);
    }
    const home = planFor({ type, before: empty, after: { ...empty, language: "en", pageKey: "home" } }, "create");
    assert.deepEqual(home.paths, ["/en"]);
    assert.deepEqual(planFor({ type, before: empty, after: { ...address, pageKey: null } }, "create").tags, []);
  }
});
