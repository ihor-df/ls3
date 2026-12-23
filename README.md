This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Cookie consent

See [cookie consent configuration and manual GeoIP database updates](docs/cookie-consent.md).

## Animated logo

Use the shared `AnimatedLogo` inside a labeled link or button. See
[usage, behavior, and preview instructions](docs/animated-logo.md).

## Absolute page URLs

Use `generateUrl(locale, pathname)` from `src/lib/utils.ts` for absolute page URLs
in metadata, sharing, structured data, and future sitemap entries. Pass a pathname
without a locale prefix, query parameters, or fragment, such as `/blog/article`.
The helper also accepts a missing leading slash and treats `""` as `/`.

Locale prefixes come from `src/i18n/routing.ts`: English has no prefix,
Ukrainian uses `/ua`, Chinese uses `/ch`, and other languages use their locale code.
Only the site root ends with `/`; localized homepages and other paths do not:
`https://example.com/`, `https://example.com/ua`, `https://example.com/ch/blog/article`.
Normalization happens after localization, so `/` can be passed for every homepage.
`trailingSlash: false` in `next.config.ts` keeps page redirects consistent with this rule.

The origin uses `APP_DOMAIN` when set, otherwise `PRODUCTION_DOMAIN`.
`APP_DOMAIN` is a hostname with an optional port, without a protocol or trailing slash;
`localhost:3000` uses HTTP and other hosts use HTTPS.

## Blog pagination migration

The blog uses `/blog`, `/blog/page/N`, `/blog/category/{slug}`, and `/blog/category/{slug}/page/N`.
Listing routes are prerendered with webhook invalidation. Published content determines build-time paths;
new paths can be generated on their first request without rebuilding.

- `src/helpers/pagination.ts` validates page numbers and calculates counts, offsets, paths, and static page parameters.
- `src/app/[locale]/blog/data.ts` exposes `getArticlesData(locale, options)`, `getArticlesCount(locale, filters)`, and `getArticleCategories(locale)`.
- `src/app/[locale]/blog/listing.tsx` shares rendering and 404 checks across the four listing routes.
- Categories without articles in the selected language are hidden and return 404. Invalid page numbers and out-of-range pages also return 404. `/page/1` permanently redirects to the base catalogue or category URL through `src/proxy.ts`, preserving the language and query parameters.
- Articles and counts share the same language, category, and title/body search filters. Public data uses the published perspective, webhook invalidation.
- `ARTICLES_PER_PAGE` remains `1` for pagination testing. Set it to `12` after validating the new routes.

Run the focused pagination and GROQ checks with `npm run test:blog-pagination` (Node.js 22.6 or newer).

The reusable `PagePagination` component is available in `src/components/molecules/page-pagination.tsx`.
Pass `basePath` for localized, crawlable links, or `onPageChange` for client-side search results.
Button mode also accepts `disabled` while a request is pending. Zero or one page hides the component.
The `/ui` gallery includes first, middle, last, interactive, and disabled examples.

Server listing routes do not read query parameters. `BlogSearchProvider` shares the active query,
result page, and loading state between desktop search, mobile search, and the blog's `index.tsx`.
Search is submitted explicitly and does not modify the URL. Reloading or navigating to another
catalogue page, category, or language resets it. Emptying either search input immediately clears results,
aborts any pending request, and restores the original SSG catalogue without submitting the form.
The server passes the initial articles to the blog component. Initial article cards and pagination links
remain in the prerendered HTML; the CTA is passed as server-rendered children.

Results come from `GET /api/blog/search?locale=en&q=browser&page=2&category=proxy`.
The endpoint validates the locale, category, page, and query (up to 200 characters), and returns only
the current page's article data. The blog's `index.tsx` converts both initial articles and search results
to card data in one place, importing only the image URL builder, not the CMS client. Search covers titles
and Portable Text spans without sending article bodies to the browser. Requests are aborted when another
search starts, search is cleared, or the catalogue changes.
While a request is pending, the previous list and its current page remain visible. A successful response
replaces both together; an empty response replaces the list with a short message. Loading and result-count
messages are not displayed. Errors preserve the previous list and show a message above it.
The endpoint response is `no-store`; its published Sanity data retains webhook tags without a TTL.

Search does not create separate listing URLs. The catalogue remains indexable, and the search API
receives `X-Robots-Tag: noindex, follow`. Other SEO metadata is a later stage.
Legacy query-parameter redirects, sitemap, and robots.txt are outside the current scope.

## Partners pagination migration

The partners catalogue uses `/partners`, `/partners/page/N`, `/partners/category/{slug}`, and
`/partners/category/{slug}/page/N`, following the blog's routing and rendering architecture.
Listing routes are prerendered with webhook invalidation; new valid paths can be generated on their first request.
They do not read server-side query parameters. Pagination uses localized, crawlable `PagePagination` links.

`src/app/[locale]/partners/data.ts` follows the blog's data layer and exposes
`getPartnersData(locale, options)`, `getPartnersCount(locale, filters)`, and `getPartnerCategories(locale)`.
It uses the shared pagination calculations and the published perspective, with webhook invalidation.
List and count queries share language, category, and title/description/Portable Text search filters.
Category counts exclude partners without a URL and categories without partners in the selected language.

`src/app/[locale]/partners/listing.tsx` shares the server-rendered listing following `BlogListing`.
It resolves the active category, fetches a single page, and rejects missing/empty categories and pages
outside the available range. Invalid page numbers also return 404. `/page/1` permanently redirects
to the base catalogue or category URL through `src/proxy.ts`, preserving the language and query parameters.
The existing CTA section is passed as server-rendered children. Initial cards and navigation links remain in HTML.

`PartnersSearchProvider` shares search state between the two search inputs and the partners' `index.tsx`.
Search is submitted explicitly, stays in React state, and resets on reload or catalogue/category/language navigation.
Clearing the input immediately aborts a pending request and restores the original catalogue page.
The previous list remains while loading; successful responses replace both the list and pagination together.
Empty responses hide cards and pagination and show a short message. Errors preserve the previous list and show an error.
Loading text, result counts, and retry controls are not displayed.

Results come from `GET /api/partners/search?locale=en&q=proxy&page=2&category=proxy-services`.
The endpoint validates locale, page, category, and query (up to 200 characters), returns only card fields,
and uses `Cache-Control: no-store` and `X-Robots-Tag: noindex, follow`.
Its published Sanity data keeps webhook tags without a TTL. Search is scoped to the active category and language;
the page component transforms initial partners and search results in one place.
Search does not create listing URLs or change the catalogue's indexing.

`PARTNERS_PER_PAGE` remains `1` for testing. Set it to `12` after validating pagination.
Run the focused GROQ and search-path checks with `npm run test:partners-pagination`.
Legacy query-parameter redirects, sitemap, robots.txt, and further SEO metadata are outside the current scope.

## Query URL indexing and listing hreflang

Public page URLs with `utm_*`, `_gl`, `search`, `category` or `page` parameters
receive `X-Robots-Tag: noindex, follow` through `src/proxy.ts`. Other parameters,
including the internal Next.js `_rsc`, do not trigger this rule. Existing
version-history and publications rules still cover any query parameters on
those listings. Metadata helpers continue to produce clean canonical URLs
without reading page `searchParams`.

The header and metadata share one published Sanity query tagged `language-navigation`.
The header receives only the current locale's article, partner and category paths.
Each entry lists language codes and stores a path only when a translation has a different slug.
Switching language on a paginated listing opens the first page of the same catalogue or category.

Pagination metadata uses the same documents to count matching pages on the server.
Only locales with the same page number receive hreflang links. Partner hubs, categories and pagination
pass `pageLocales: ["en", "ru"]` to the metadata helpers, which advertise only
available alternatives; an English alternative adds
`x-default`. This does not restrict the user-facing language switcher.

Run the proxy and metadata regression checks with
`node --import tsx --test tests/seo-metadata.test.mjs`.

## Structured data

The locale root layout renders `SoftwareApplication` and `Organization` together
in a server-rendered JSON-LD `@graph`, following the previous landing site.
`src/app/[locale]/structured-data.tsx` contains the schemas; the shared `JsonLd`
component escapes `<` so CMS text cannot terminate the script tag.

Application name and description use the same localized site settings and message
fallbacks as root metadata. Application and pricing URLs use `generateUrl`, including
the `/ua` and `/ch` prefixes. Organization identity, logo, legal details and contacts
are retained from the reference site, with the application author linked by `@id`.

The five USD offers and the 0–300 price range are retained from the reference.
Update these values when the pricing model changes; they are not loaded from a pricing API.

Page-specific markup follows the reference as well:

- `/blog/{slug}` renders `Article` with the visible title, CMS author (or the publisher
  as fallback), cover image, publication/update dates, description and localized page URL.
  Its FAQ block already renders `FAQPage`; empty FAQ arrays do not emit a schema.
- `/blog/category/{slug}` and `/blog/category/{slug}/page/{N}` render `CollectionPage`
  with the category title, optional SEO description and the current pagination URL.
- `/faq` already renders one `FAQPage` covering all categories.

In the reference, the homepage and all solutions/use-case pages also render `FAQPage`
alongside visible FAQ blocks. Those routes are currently placeholders in this project;
add their FAQ blocks with the existing `FAQList` component when implementing their content.
The reference has no additional page-specific schemas for the blog hub, partners,
pricing, documentation, publications, video guides or version history.

Run the schema, locale URL and script-escaping checks with
`node --import tsx --test tests/structured-data.test.mjs`.

## Sanity TypeGen

Sanity Studio находится в отдельном репозитории. Сайт использует собственные
`src/sanity/schema.json` и `src/sanity/sanity.cli.ts`.

После изменения схем в репозитории CMS получить актуальный `schema.json` из CMS
и заменить им `src/sanity/schema.json`. Деплой Studio не обновляет эту копию
или сгенерированные типы автоматически. После обновления схемы или изменения
запросов `defineQuery` выполнить из корня репозитория:

```bash
npm run typegen
npx tsc --noEmit
```

Команда `npm run typegen` запускает CLI из `src/sanity/`, где расположена его
конфигурация. Типы генерируются в `src/sanity/sanity.types.ts`. Перед выпуском проверить diff
схемы и типов и сохранить изменения в репозитории сайта. Порядок подготовки
`schema.json` описан в README репозитория CMS. Для обычного запуска и сборки
сайта достаточно уже сохранённых схемы и типов.

## Sanity webhook

See [setup and cache rules](docs/sanity-webhook.md) for deployment, activation, and future CMS pages.

## Sanity dataset backup

LS2 and LS3 share the `production` dataset, so one export covers the content for
both sites. The archive contains published documents, drafts, images, and files.

Run these commands from the separate Sanity Studio repository containing
`sanity.cli.ts`. Replace `<SANITY_PROJECT_ID>` with the value of
`SANITY_STUDIO_PROJECT_ID` from the Studio's local `.env.production`.

```bash
mkdir -p "$HOME/Documents/Backups/sanity"
npx sanity login
npx sanity datasets export production \
  "$HOME/Documents/Backups/sanity/production-$(date +%Y-%m-%d-%H%M%S).tar.gz" \
  --project "<SANITY_PROJECT_ID>"
```

Keep the archive outside Git and check the export output for warnings about
skipped assets. For project recovery, keep the Studio schema in Git and retain
the webhook, CORS, and access settings separately. Test restoration by importing
the archive into an empty private dataset. See the [Sanity export guide](https://www.sanity.io/docs/content-lake/exporting-data).

## Sanity build request quota

Production builds read directly from Sanity. The running site uses the API CDN
with `cacheMode: "noStale"`. If build traffic is likely to exhaust the project's
direct API quota, move build queries to the API CDN as follows.

1. In `src/sanity/client.ts`, replace the `NEXT_PHASE` check with a
   `useCdn` option that defaults to `true`. Keep `cacheMode: "noStale"` and
   `next.revalidate: false` with the existing cache tags.
2. Pass `useCdn: false` to `ARTICLE_SLUGS_QUERY` and `PARTNER_SLUGS_QUERY` in
   the blog and partner detail pages' `generateStaticParams` functions.
3. Add an optional `retryOnNull` flag to `sanityFetch` and enable it for
   `getArticle` and `getPartner`. If the CDN returns `null`, retry once with
   `useCdn: false` and the same query, parameters, and cache tags. Return a 404
   only if the direct API also returns `null`.

A CDN response can still contain a previous version of an existing document
while publication changes propagate. Check both the API and API CDN counters in
Sanity Usage after switching.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
