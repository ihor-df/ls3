import { evaluate, parse } from "groq-js";
import assert from "node:assert/strict";
import { test } from "node:test";
import { routing } from "../src/i18n/routing.ts";
import { getLocaleHrefs } from "../src/sanity/helpers.ts";
import { buildLanguageNavigation, LANGUAGE_NAVIGATION_QUERY } from "../src/sanity/language-navigation.ts";

const content = {
  documents: [
    { _type: "article", _id: "a", language: "en", slug: "original", categories: ["news"] },
    { _type: "article", _id: "b", language: "ru", slug: "perevod", categories: ["news", "ru-only"] },
    { _type: "article", _id: "c", language: "en", slug: "untranslated", categories: ["news"] },
    { _type: "article", _id: "d", language: "ru", slug: "untranslated", categories: null },
    { _type: "partner", _id: "e", language: "en", slug: "partner", categories: ["proxies"] },
    { _type: "partner", _id: "f", language: "ru", slug: "partner-ru", categories: ["proxies"] },
    { _type: "partner", _id: "g", language: "en", slug: "untranslated-partner", categories: ["en-only"] },
    { _type: "partner", _id: "h", language: "de", slug: "partner", categories: ["news"] },
    { _type: "article", _id: "i", language: "xx", slug: "unsupported", categories: ["news"] },
  ],
  groups: [{ ids: ["a", "b", "i", null] }, { ids: ["e", "f", "h"] }],
};

const navigation = buildLanguageNavigation(content, "en");

test("the map contains only local content paths and stores overrides only for different slugs", () => {
  assert.deepEqual(navigation, {
    "/blog/original": ["en", ["ru", "/blog/perevod"]],
    "/blog/untranslated": ["en"],
    "/blog/category/news": ["en", "ru"],
    "/partners/partner": ["en", ["ru", "/partners/partner-ru"], "de"],
    "/partners/untranslated-partner": ["en"],
    "/partners/category/proxies": ["en", "ru"],
    "/partners/category/en-only": ["en"],
  });
});

test("static pages keep their corresponding path for every configured locale", () => {
  const links = getLocaleHrefs("/faq", navigation);
  assert.deepEqual(Object.keys(links), routing.locales);
  assert.ok(Object.values(links).every((href) => href === "/faq"));
});

test("articles and partners use actual translation slugs in both directions", () => {
  assert.deepEqual(getLocaleHrefs("/blog/original", navigation), { en: "/blog/original", ru: "/blog/perevod" });
  const russianNavigation = buildLanguageNavigation(content, "ru");
  assert.deepEqual(getLocaleHrefs("/blog/perevod", russianNavigation), { ru: "/blog/perevod", en: "/blog/original" });
  assert.deepEqual(getLocaleHrefs("/partners/partner", navigation), {
    en: "/partners/partner",
    ru: "/partners/partner-ru",
    de: "/partners/partner",
  });
  assert.deepEqual(getLocaleHrefs("/partners/partner-ru", russianNavigation), {
    ru: "/partners/partner-ru",
    en: "/partners/partner",
    de: "/partners/partner",
  });
});

test("untranslated documents never infer equivalents from matching slugs", () => {
  assert.deepEqual(getLocaleHrefs("/blog/untranslated", navigation), { en: "/blog/untranslated" });
  assert.deepEqual(getLocaleHrefs("/partners/untranslated-partner", navigation), {
    en: "/partners/untranslated-partner",
  });
});

test("switching languages opens the first page of the same catalogue or category", () => {
  for (const base of ["/blog", "/partners"]) {
    assert.deepEqual(Object.keys(getLocaleHrefs(`${base}/page/2`, navigation)), routing.locales);
    assert.ok(Object.values(getLocaleHrefs(`${base}/page/2`, navigation)).every((href) => href === base));
    assert.deepEqual(getLocaleHrefs(`${base}/category/empty/page/2`, navigation), {});
  }
  for (const base of ["/blog/category/news", "/partners/category/proxies"]) {
    assert.deepEqual(getLocaleHrefs(`${base}/page/11`, navigation), { en: base, ru: base });
  }
  assert.deepEqual(getLocaleHrefs("/partners/category/en-only/page/2", navigation), {
    en: "/partners/category/en-only",
  });
  assert.deepEqual(getLocaleHrefs("/blog/category/ru-only", navigation), {});
  assert.equal(getLocaleHrefs("/docs/page/2", navigation).ru, "/docs/page/2");
});

test("existing English-only restrictions remain in effect", () => {
  for (const pathname of ["/privacy-policy", "/license-agreement"]) {
    assert.deepEqual(getLocaleHrefs(pathname, navigation), { en: pathname });
  }
});

for (const [documentType, categoryType, section] of [
  ["article", "articleCategory", "blog"],
  ["partner", "partnerCategory", "partners"],
]) {
  test(`the CMS query resolves ${documentType} translations and excludes unpublished or URL-less targets`, async () => {
    const dataset = [
      {
        _id: "en-post",
        _type: documentType,
        language: "en",
        slug: { current: "original" },
        categories: [{ _ref: "news" }],
      },
      {
        _id: "ru-post",
        _type: documentType,
        language: "ru",
        slug: { current: "perevod" },
        categories: [{ _ref: "news" }],
      },
      { _id: "no-url", _type: documentType, language: "uk" },
      { _id: "news", _type: categoryType, slug: { current: "news" } },
      {
        _id: "metadata",
        _type: "translation.metadata",
        translations: [
          { value: { _ref: "en-post" } },
          { value: { _ref: "ru-post" } },
          { value: { _ref: "unpublished-post", _weak: true } },
          { value: { _ref: "no-url" } },
        ],
      },
    ];
    const result = await (await evaluate(parse(LANGUAGE_NAVIGATION_QUERY), { dataset })).get();
    const map = buildLanguageNavigation(result, "en");
    assert.deepEqual(getLocaleHrefs(`/${section}/original`, map), {
      en: `/${section}/original`,
      ru: `/${section}/perevod`,
    });
    assert.deepEqual(getLocaleHrefs(`/${section}/category/news`, map), {
      en: `/${section}/category/news`,
      ru: `/${section}/category/news`,
    });
  });
}
