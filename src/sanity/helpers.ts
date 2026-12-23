import { createImageUrlBuilder, type SanityImageSource } from "@sanity/image-url";
import type { Locale } from "next-intl";
import { routing } from "../i18n/routing.ts";

const projectId = process.env.NEXT_PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.NEXT_PUBLIC_SANITY_DATASET;

export const imageBuilder = (source: SanityImageSource) =>
  projectId && dataset ? createImageUrlBuilder({ projectId, dataset }).image(source) : null;

// Store a path override only when the translation has a different slug.
export type LanguageNavigation = Record<string, (Locale | [Locale, string])[]>;
export type LocaleHrefs = Partial<Record<Locale, string>>;

export function getLocaleHrefs(pathname: string, navigation: LanguageNavigation): LocaleHrefs {
  const path = pathname.replace(/^(\/(?:blog|partners)(?:\/category\/[^/]+)?)\/page\/\d+$/, "$1");
  if (path === "/privacy-policy" || path === "/license-agreement") return { en: path };

  if (path.startsWith("/blog/") || path.startsWith("/partners/")) {
    return Object.fromEntries((navigation[path] ?? []).map((item) => (typeof item === "string" ? [item, path] : item)));
  }

  return Object.fromEntries(routing.locales.map((locale) => [locale, path]));
}
