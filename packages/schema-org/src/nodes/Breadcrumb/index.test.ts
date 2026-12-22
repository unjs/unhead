import { expect } from 'vitest'
import { defineBreadcrumb, useSchemaOrg } from '../../'
import { injectSchemaOrg, useSetup } from '../../../test'

describe('defineBreadcrumb', async () => {
  it('can be registered', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineBreadcrumb({
          itemListElement: [
            { name: 'Home', item: '/' },
            { name: 'Blog', item: '/blog' },
            { name: 'My Article' },
          ],
        }),
      ])

      const breadcrumbs = await injectSchemaOrg(head)

      expect(breadcrumbs).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#breadcrumb",
            "@type": "BreadcrumbList",
            "itemListElement": [
              {
                "@type": "ListItem",
                "item": "https://example.com",
                "name": "Home",
                "position": 1,
              },
              {
                "@type": "ListItem",
                "item": "https://example.com/blog",
                "name": "Blog",
                "position": 2,
              },
              {
                "@type": "ListItem",
                "name": "My Article",
                "position": 3,
              },
            ],
          },
        ]
      `)
    })
  })

  it('can handle duplicate', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineBreadcrumb({
          itemListElement: [
            { name: 'Home', item: '/', position: 1 },
            { name: 'Blog', item: '/blog', position: 2 },
            { name: 'My Article', position: 4 },
          ],
        }),

        defineBreadcrumb({
          itemListElement: [
            { name: 'Some joining page', item: '/blog/test', position: 3 },
          ],
        }),

        defineBreadcrumb({
          '@id': '#subbreadcrumb',
          'itemListElement': [
            { name: 'Some other link', item: '/blog/foo' },
          ],
        }),

        defineBreadcrumb({
          '@id': '#subbreadcrumb',
          'custom': 'test',
          'itemListElement': [
            { name: 'Some other link', item: '/blog/bar' },
          ],
        }),
      ])

      const client = await injectSchemaOrg(head)

      expect(client).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#breadcrumb",
            "@type": "BreadcrumbList",
            "itemListElement": [
              {
                "@type": "ListItem",
                "item": "https://example.com",
                "name": "Home",
                "position": 1,
              },
              {
                "@type": "ListItem",
                "item": "https://example.com/blog",
                "name": "Blog",
                "position": 2,
              },
              {
                "@type": "ListItem",
                "item": "https://example.com/blog/test",
                "name": "Some joining page",
                "position": 3,
              },
              {
                "@type": "ListItem",
                "name": "My Article",
                "position": 4,
              },
            ],
          },
          {
            "@id": "https://example.com/#/schema/breadcrumb-list/#subbreadcrumb",
            "@type": "BreadcrumbList",
            "custom": "test",
            "itemListElement": [
              {
                "@type": "ListItem",
                "item": "https://example.com/blog/foo",
                "name": "Some other link",
                "position": 1,
              },
              {
                "@type": "ListItem",
                "item": "https://example.com/blog/bar",
                "name": "Some other link",
                "position": 2,
              },
            ],
          },
        ]
      `)
    })
  })

  it.each([
    ['one explicit position', [undefined, 1, undefined], [2, 1, 3]],
    ['sparse explicit positions', [undefined, 3, undefined, 10, undefined], [1, 3, 2, 10, 4]],
    ['no explicit position', [undefined, undefined], [1, 2]],
  ])('numbers items around explicit positions: %s', async (_, positions, expected) => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineBreadcrumb({
        itemListElement: positions.map((position, i) => ({ name: `Item ${i}`, item: `/${i}`, position })),
      })])
      const list = injectSchemaOrg(head).find((n: any) => n['@type'] === 'BreadcrumbList') as any
      expect(list.itemListElement.map((item: any) => item.position)).toEqual(expected)
    })
  })
})
