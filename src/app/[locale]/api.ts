import { sanityTags } from "@/sanity/cache-tags";
import { sanityFetch } from "@/sanity/client";
import { defineQuery } from "next-sanity";

export const SITE_SETTINGS_QUERY = defineQuery(`
  *[
    _type == "siteSettings" && _id == "siteSettings"][0]{
      "title": coalesce(
        title[language == $locale && value match "*"][0].value,
        title[language == "en" && value match "*"][0].value
      ),
      "description": coalesce(
        description[language == $locale && value match "*"][0].value,
        description[language == "en" && value match "*"][0].value
      )
    }
`);

export const PAGE_QUERY = defineQuery(`
  *[
    _type == "page" &&
      language == $locale &&
      pageKey == $pageKey
    ][0] {
      mainTitle,
      seo {
        title,
        description,
        ogImage,
        noIndex
      }
    }
`);

export const getPageQuery = async (pageKey: string, locale: string) => {
  return sanityFetch({
    query: PAGE_QUERY,
    params: { locale, pageKey },
    tags: [sanityTags.page(locale, pageKey)],
  });
};
