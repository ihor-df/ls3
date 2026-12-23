import { hasLocale, type Locale } from "next-intl";
import { defineQuery } from "next-sanity";
import { cache } from "react";
import { getPageCount } from "../helpers/pagination.ts";
import { routing } from "../i18n/routing.ts";
import { ARTICLES_PER_PAGE, PARTNERS_PER_PAGE } from "../lib/constants.ts";
import { sanityTags } from "./cache-tags.ts";
import type { LanguageNavigation } from "./helpers.ts";
import type { LANGUAGE_NAVIGATION_QUERY_RESULT } from "./sanity.types.ts";

export const LANGUAGE_NAVIGATION_QUERY = defineQuery(`{
  "documents": *[_type in ["article", "partner"] && defined(language) && defined(slug.current)]{
    _id, _type, language,
    "slug": slug.current,
    "categories": categories[]->slug.current
  },
  "groups": *[_type == "translation.metadata"]{
    "ids": translations[].value._ref
  }
}`);

export function buildLanguageNavigation({ documents, groups }: LANGUAGE_NAVIGATION_QUERY_RESULT, locale: Locale) {
  const navigation: LanguageNavigation = {};
  const categories = new Map<string, Set<string>>();
  const byId = new Map<string, { language: string; path: string }>();

  for (const doc of documents) {
    if (!doc.language || !hasLocale(routing.locales, doc.language) || !doc.slug) continue;
    const section = doc._type === "article" ? "/blog" : "/partners";
    const path = `${section}/${doc.slug}`;
    byId.set(doc._id, { language: doc.language, path });
    if (doc.language === locale) navigation[path] = [locale];

    for (const slug of doc.categories ?? []) {
      if (!slug) continue;
      const category = `${section}/category/${slug}`;
      const languages = categories.get(category) ?? new Set<string>();
      languages.add(doc.language);
      categories.set(category, languages);
    }
  }

  for (const [path, languages] of categories) {
    if (languages.has(locale)) navigation[path] = [...languages];
  }

  // Only published documents linked by translation metadata are equivalents.
  for (const { ids } of groups) {
    const translations = (ids ?? []).flatMap((id) => byId.get(id ?? "") ?? []);
    const source = translations.find((doc) => doc.language === locale);
    if (!source) continue;
    navigation[source.path] = translations.map(({ language, path }) =>
      path === source.path ? language : [language, path],
    );
  }

  return navigation;
}

const getNavigationContent = cache(async () => {
  const { sanityFetch } = await import("./client.ts");
  return sanityFetch({
    query: LANGUAGE_NAVIGATION_QUERY,
    tags: [sanityTags.languageNavigation],
  });
});

export const getLanguageNavigation = cache(async (locale: Locale) =>
  buildLanguageNavigation(await getNavigationContent(), locale),
);

// Hreflang needs matching page numbers even though the switcher opens the first page.
export async function getPaginationLocales(
  pathname: string,
  page: number,
  locales: readonly Locale[] = routing.locales,
) {
  const { documents } = await getNavigationContent();
  const [section, category] = pathname.split("/category/");
  const type = section === "/blog" ? "article" : "partner";
  const pageSize = type === "article" ? ARTICLES_PER_PAGE : PARTNERS_PER_PAGE;
  const counts = new Map<string, number>();

  for (const doc of documents) {
    if (doc._type !== type || !doc.language || !doc.slug) continue;
    if (category && !doc.categories?.includes(category)) continue;
    counts.set(doc.language, (counts.get(doc.language) ?? 0) + 1);
  }

  return locales.filter((language) => getPageCount(counts.get(language) ?? 0, pageSize) >= page);
}
