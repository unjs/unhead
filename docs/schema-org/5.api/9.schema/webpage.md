---
title: WebPage Schema
description: Use defineWebPage() to add WebPage structured data. Connect page content to your site hierarchy with automatic page type detection.
---

## Schema.org WebPage

- **Type**: `defineWebPage<T extends Record<string, any>>(input?: WebPage & T)`{lang="ts"}

  Describes a single page, connects its content to the parent WebSite, and can contain nodes such as Article.

## Useful Links

- [Schema.org WebPage](https://schema.org/WebPage)
- [ProfilePage - Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/profile-page)
- [QAPage - Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/qapage)
- [Speakable - Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/speakable)
- [Paywalled content - Google Search Central](https://developers.google.com/search/docs/appearance/structured-data/paywalled-content)

## Recommended properties

- **name** `string`

  The title of the page.

  Route metadata on the `title` key can provide this value; see [Defaults](#defaults).

## Defaults

- **@type**: inferred from the final path segment; falls back to `WebPage`, see [resolves](#resolves)
- **@id**: `${canonicalUrl}#webpage`
- **url**: `canonicalUrl`
- **name**: page title from resolved metadata
- **isPartOf**: WebSite reference

- **about**: Identity reference on the homepage when an identity is registered
- **primaryImageOfPage**: Logo reference when an Organization logo is registered. Pass `false` to opt out.

## Sub-Types

- `AboutPage`
- `CheckoutPage`
- `CollectionPage`
- `ContactPage`
- `FAQPage`
- `ItemPage`
- `MedicalWebPage`
- `ProfilePage`
- `QAPage`
- `RealEstateListing`
- `SearchResultsPage`

::note
Google stopped showing FAQ rich results on May 7, 2026. `FAQPage` stays a valid Schema.org type. See the [FAQ recipe](/docs/schema-org/guides/recipes/faq) for details.
::

## Relation Transforms

[WebPage](/docs/schema-org/api/schema/webpage)

- sets `potentialAction` to `ReadAction` for a plain WebPage; Article also adds a ReadAction when connected
- copies an Article's `dateModified` and `datePublished` values to the WebPage when those page fields are empty

## Resolves

- `dateModified` or `datePublished` can be resolved from Date objects
- `dateCreated` can be resolved from a Date object
- ProfilePage `mainEntity` resolves a Person or Organization to a root node
- `speakable` resolves SpeakableSpecification objects
- paywalled `hasPart` sections resolve to WebPageElement objects

```ts
defineWebPage({
  // will resolve to ISO 8601 format
  datePublished: new Date(2020, 10, 1)
})
```

- providing a single `@type` other than `WebPage` converts it to an array: `AboutPage` becomes `['WebPage', 'AboutPage']`

```ts
defineWebPage({
  // will be resolved as ['WebPage', 'AboutPage']
  '@type': 'AboutPage',
})
```

### Types inferred from paths

Unhead can infer a page subtype from the final URL path segment:

- `/about`, `/about-us` → `AboutPage`
- `/search` → `SearchResultsPage`
- `/checkout` → `CheckoutPage`
- `/contact`, `/get-in-touch`, `/contact-us` → `ContactPage`
- `/faq` → `FAQPage` (only when `Question` nodes are present in the graph or page `mainEntity`)

A `/faq` path without `Question` nodes stays `WebPage` so it does not emit an `FAQPage` missing `mainEntity`. Google no longer shows a rich result for `FAQPage`.

## Example

```ts
defineWebPage({
  name: 'Page Title',
  primaryImageOfPage: '/image.jpg',
})
```

## Types

```ts
/**
 * A web page.
 * Every web page is implicitly assumed to be declared to be of type WebPage,
 * so the various properties about that webpage, such as breadcrumb may be used.
 */
type ValidSubTypes = 'WebPage' | 'AboutPage' | 'CheckoutPage' | 'CollectionPage' | 'ContactPage' | 'FAQPage' | 'ItemPage' | 'MedicalWebPage' | 'ProfilePage' | 'QAPage' | 'RealEstateListing' | 'SearchResultsPage'

/**
 * A web page.
 * Every web page is implicitly assumed to be declared to be of type WebPage,
 * so the various properties about that webpage, such as breadcrumb may be used.
 */
export interface WebPageSimple extends Thing {
  ['@type']?: Arrayable<ValidSubTypes>
  /**
   * The unmodified canonical URL of the page.
   */
  url?: string
  /**
   * The title of the page.
   */
  name?: string
  /**
   * The page's meta description content.
   */
  description?: string
  /**
   * A reference-by-ID to the WebSite node.
   */
  isPartOf?: NodeRelation<WebSite>
  /**
   * A reference-by-ID to the Organization node.
   * Note: Only for the home page.
   */
  about?: NodeRelation<Organization>
  /**
   * A reference-by-ID to the author of the web page.
   */
  author?: NodeRelation<Person | string>
  /**
   * The language code for the page; e.g., en-GB.
   */
  inLanguage?: Arrayable<string>
  /**
   * The time at which the page was originally published, in ISO 8601 format; e.g., 2015-10-31T16:10:29+00:00.
   */
  datePublished?: ResolvableDate
  /**
   * The time at which the page was created.
   */
  dateCreated?: ResolvableDate
  /**
   * The time at which the page was last modified, in ISO 8601 format; e.g., 2015-10-31T16:10:29+00:00.
   */
  dateModified?: ResolvableDate
  /**
   * A reference-by-ID to a node representing the page's featured image.
   *
   * Pass `false` to opt out of the automatic `primaryImageOfPage` logo inheritance.
   */
  primaryImageOfPage?: NodeRelation<ImageObject | string> | false | null
  /**
   * A reference-by-ID to a node representing the page's breadcrumb structure.
   */
  breadcrumb?: NodeRelation<BreadcrumbList>
  /**
   * An array of all videos in the page content, referenced by ID.
   */
  video?: NodeRelations<VideoObject>
  /**
   * A SpeakableSpecification object which identifies any content elements suitable for spoken results.
   */
  speakable?: NodeRelations<SpeakableSpecification>
  /**
   * Whether the page is available without a subscription or registration.
   */
  isAccessibleForFree?: boolean
  /**
   * Sections or creative works contained by this page.
   */
  hasPart?: NodeRelations<WebPageElement | Thing>
  /**
   * The time at which the page was last reviewed, in ISO 8601 format.
   */
  lastReviewed?: string
  /**
   * An array of keywords describing the page.
   */
  keywords?: string[]
  /**
   * Potential actions for this web page.
   *
   * Note it's on by default for most page types.
   */
  potentialAction?: Arrayable<ReadAction | Thing>
}
```
