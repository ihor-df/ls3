// Requests and webhook rules share these factories, including queries that return null.
export const sanityTags = {
  article: (locale: string, slug: string) => `article:${locale}:${slug}`,
  partner: (locale: string, slug: string) => `partner:${locale}:${slug}`,
  page: (locale: string, pageKey: string) => `page:${locale}:${pageKey}`,
  marketingPage: (locale: string, pageKey: string) => `marketing-page:${locale}:${pageKey}`,
  discountBanner: (locale: string) => `discount-banner:${locale}`,
  blogList: (locale: string) => `blog:list:${locale}`,
  partnersList: (locale: string) => `partners:list:${locale}`,
  publications: (locale: string) => `publications:${locale}`,
  versionHistory: (locale: string) => `version-history:${locale}`,
  articleCategories: "article-categories",
  partnerCategories: "partner-categories",
  articleAuthors: "article-authors",
  languageNavigation: "language-navigation",
  siteSettings: "site-settings",
};
