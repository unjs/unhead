import { describe, expect, it } from 'vitest'
import { defineItemList, defineListItem, defineMovie, useSchemaOrg } from '../..'
import { injectSchemaOrg, useSetup } from '../../../test'

describe('defineItemList', () => {
  it('movie example', async () => {
    await useSetup(async (head) => {
      // see https://developers.google.com/search/docs/appearance/structured-data/movie#single
      useSchemaOrg(head, [
        defineItemList({
          itemListElement: [
            {
              item: defineMovie({
                url: 'https://example.com/2019-best-picture-noms#a-star-is-born',
                name: 'A Star Is Born',
                image: 'https://example.com/a-star-is-born.jpg',
                dateCreated: '2018-09-05',
                director: 'Bradley Cooper',
                review: {
                  reviewRating: 5,
                  author: 'John D.',
                  reviewBody: 'Heartbreaking, inpsiring, moving. Bradley Cooper is a triple threat.',
                },
                aggregateRating: {
                  ratingValue: 4.5,
                  bestRating: 5,
                  ratingCount: 1000,
                },
              }),
            },
            defineListItem({
              item: defineMovie({
                url: 'https://example.com/2019-best-picture-noms#a-star-is-born',
                name: 'Bohemian Rhapsody',
                image: 'https://example.com/a-star-is-born.jpg',
              }),
            }),
          ],
        }),
      ])

      const nodes = await injectSchemaOrg(head)

      expect(nodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#/schema/item-list/1",
            "@type": "ItemList",
            "itemListElement": [
              {
                "@type": "ListItem",
                "item": {
                  "@type": "Movie",
                  "aggregateRating": {
                    "@type": "AggregateRating",
                    "bestRating": 5,
                    "ratingCount": 1000,
                    "ratingValue": 4.5,
                  },
                  "dateCreated": "2018-09-05",
                  "director": {
                    "@type": "Person",
                    "name": "Bradley Cooper",
                  },
                  "image": "https://example.com/a-star-is-born.jpg",
                  "name": "A Star Is Born",
                  "review": {
                    "@type": "Review",
                    "author": {
                      "@type": "Person",
                      "name": "John D.",
                    },
                    "inLanguage": "en-AU",
                    "reviewBody": "Heartbreaking, inpsiring, moving. Bradley Cooper is a triple threat.",
                    "reviewRating": {
                      "@type": "Rating",
                      "bestRating": 5,
                      "ratingValue": 5,
                      "worstRating": 1,
                    },
                  },
                  "url": "https://example.com/2019-best-picture-noms#a-star-is-born",
                },
                "position": 1,
              },
              {
                "@type": "ListItem",
                "item": {
                  "@type": "Movie",
                  "image": "https://example.com/a-star-is-born.jpg",
                  "name": "Bohemian Rhapsody",
                  "url": "https://example.com/2019-best-picture-noms#a-star-is-born",
                },
                "position": 2,
              },
            ],
          },
        ]
      `)
    })
  })

  it('expands the list order to a schema.org value', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineItemList({
        itemListOrder: 'ItemListOrderDescending',
        itemListElement: [defineListItem({ name: 'First', url: '/first' })],
      })])
      const list = (await injectSchemaOrg(head)).find((n: any) => n['@type'] === 'ItemList')
      expect(list!.itemListOrder).toBe('https://schema.org/ItemListOrderDescending')
    })
  })

  it('keeps a free text list order', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineItemList({
        itemListOrder: 'Ranked by popularity',
        itemListElement: [defineListItem({ name: 'First', url: '/first' })],
      })])
      const list = (await injectSchemaOrg(head)).find((n: any) => n['@type'] === 'ItemList')
      expect(list!.itemListOrder).toBe('Ranked by popularity')
    })
  })

  it.each([
    ['one explicit position', [undefined, 1, undefined], [2, 1, 3]],
    ['sparse explicit positions', [undefined, 3, undefined, 10, undefined], [1, 3, 2, 10, 4]],
    ['no explicit position', [undefined, undefined], [1, 2]],
  ])('numbers items around explicit positions: %s', async (_, positions, expected) => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineItemList({
        itemListElement: positions.map((position, i) => ({ name: `Item ${i}`, item: `/${i}`, position })),
      })])
      const list = injectSchemaOrg(head).find((n: any) => n['@type'] === 'ItemList') as any
      expect(list.itemListElement.map((item: any) => item.position)).toEqual(expected)
    })
  })

  it('does not reuse a position given as a numeric string', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineItemList({
        itemListElement: [
          { name: 'First' },
          { name: 'Second', position: '2' as unknown as number },
          { name: 'Third' },
        ],
      })])
      const list = injectSchemaOrg(head).find((n: any) => n['@type'] === 'ItemList') as any
      expect(list.itemListElement.map((item: any) => item.position)).toEqual([1, '2', 3])
    })
  })
})
