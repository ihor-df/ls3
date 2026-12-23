import { getPaginationPath } from "@/helpers/pagination";
import { getPaginationLocales } from "@/sanity/language-navigation";
import type { Metadata } from "next";
import { GenerateMetadataProps, generatePageMetadata } from "./generate-page-metadata";

type Props = GenerateMetadataProps & {
  page: number;
};

export async function generatePaginationPageMetadata({
  locale,
  pathname,
  page,
  pageLocales,
  title,
  description,
  ogImage,
  noIndex,
}: Props): Promise<Metadata> {
  const pagePath = getPaginationPath(pathname, page);
  const availableLocales = await getPaginationLocales(pathname, page, pageLocales);

  return generatePageMetadata({
    locale,
    pathname: pagePath,
    pageLocales: availableLocales,
    title,
    description,
    ogImage,
    noIndex,
  });
}
