import type { WebPage } from './index'
import { expect } from 'vitest'
import { defineImage, defineOrganization, definePerson, defineQuestion, defineReadAction, defineWebPage, defineWebSite, useSchemaOrg } from '../../'
import { findNode, injectSchemaOrg, useSetup } from '../../../test'
import { IdentityId, idReference, prefixId } from '../../utils'
import { PrimaryWebSiteId } from '../WebSite'
import { PrimaryWebPageId } from './index'

const mockDate = new Date(Date.UTC(2021, 10, 10, 10, 10, 10, 0))

describe('defineWebPage', () => {
  it('can be registered', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          name: 'test',
          datePublished: mockDate,
          dateModified: mockDate,
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage).toMatchInlineSnapshot(`
        {
          "@id": "https://example.com/#webpage",
          "@type": "WebPage",
          "dateModified": "2021-11-10T10:10:10.000Z",
          "datePublished": "2021-11-10T10:10:10.000Z",
          "name": "test",
          "potentialAction": [
            {
              "@type": "ReadAction",
              "target": [
                "https://example.com/",
              ],
            },
          ],
          "url": "https://example.com/",
        }
      `)
    })
  })

  it('inherits attributes from useRoute()', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)

      expect(webPage?.name).toEqual('headline')

      expect(webPage).toMatchInlineSnapshot(`
        {
          "@id": "https://example.com/test#webpage",
          "@type": "WebPage",
          "description": "description",
          "name": "headline",
          "potentialAction": [
            {
              "@type": "ReadAction",
              "target": [
                "https://example.com/test",
              ],
            },
          ],
          "url": "https://example.com/test",
        }
      `)
    }, {
      path: '/test',
      title: 'headline',
      description: 'description',
    })
  })

  it('passes Date objects into iso string', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          name: 'test',
          datePublished: new Date(Date.UTC(2021, 10, 1, 0, 0, 0)),
          dateModified: new Date(Date.UTC(2022, 1, 1, 0, 0, 0)),
        }),
      ])

      const webPage = await findNode<WebPage>(head, '#webpage')

      expect(webPage?.datePublished).toEqual('2021-11-01T00:00:00.000Z')
      expect(webPage?.dateModified).toEqual('2022-02-01T00:00:00.000Z')
    })
  })

  it('allows overriding the type', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          '@type': 'FAQPage',
          'name': 'FAQ',
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)

      expect(webPage?.['@type']).toEqual(['WebPage', 'FAQPage'])
    })
  })

  it('resolves ProfilePage entities and feature properties', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          '@type': 'ProfilePage',
          'dateCreated': new Date(Date.UTC(2025, 0, 1)),
          'mainEntity': definePerson({
            name: 'Ada Lovelace',
            alternateName: 'ada',
            identifier: {
              name: 'Profile ID',
              value: 'profile-1',
            },
            interactionStatistic: {
              interactionType: 'FollowAction',
              userInteractionCount: 42,
            },
          }),
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes[0]).toMatchObject({
        '@type': ['WebPage', 'ProfilePage'],
        'dateCreated': '2025-01-01T00:00:00.000Z',
        'mainEntity': {
          '@id': 'https://example.com/#/schema/person/1',
        },
      })
      expect(graphNodes[1]).toMatchObject({
        '@type': 'Person',
        'alternateName': 'ada',
        'identifier': {
          '@type': 'PropertyValue',
          'name': 'Profile ID',
          'value': 'profile-1',
        },
        'interactionStatistic': {
          '@type': 'InteractionCounter',
        },
        'name': 'Ada Lovelace',
      })
    })
  })

  it('adds read action to home page', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
      ])

      const webpage = await findNode<WebPage>(head, PrimaryWebPageId)

      expect(webpage).toMatchInlineSnapshot(`
        {
          "@id": "https://example.com/#webpage",
          "@type": "WebPage",
          "description": "description",
          "name": "headline",
          "potentialAction": [
            {
              "@type": "ReadAction",
              "target": [
                "https://example.com/",
              ],
            },
          ],
          "url": "https://example.com/",
        }
      `)
    }, {
      path: '/',
      title: 'headline',
      description: 'description',
    })
  })

  it('can add readAction', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          name: 'Webpage',
          potentialAction: defineReadAction({
            target: [
              'test',
            ],
          }),
        }),
      ])

      const webpage = await findNode<WebPage>(head, PrimaryWebPageId)

      expect(webpage).toMatchInlineSnapshot(`
        {
          "@id": "https://example.com/our-pages/about-us#webpage",
          "@type": [
            "WebPage",
            "AboutPage",
          ],
          "name": "Webpage",
          "potentialAction": {
            "@type": "ReadAction",
            "target": [
              "https://example.com/our-pages/about-us",
              "test",
            ],
          },
          "url": "https://example.com/our-pages/about-us",
        }
      `)
    }, {
      path: '/our-pages/about-us',
    })
  })

  it('preserves potentialAction arrays and generic actions', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          potentialAction: [
            {
              '@type': 'ReadAction',
              'target': ['/article'],
            },
            {
              '@type': 'LikeAction',
              'name': 'Like this article',
            },
          ],
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)

      expect(webPage?.potentialAction).toEqual([
        {
          '@type': 'ReadAction',
          'target': ['https://example.com/', '/article'],
        },
        {
          '@type': 'LikeAction',
          'name': 'Like this article',
        },
      ])
    })
  })

  it('handles targetless read actions and primitive runtime values', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          potentialAction: [
            { '@type': 'ReadAction' },
            '#external-action' as unknown as WebPage,
          ],
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)

      expect(webPage?.potentialAction).toEqual([
        {
          '@type': 'ReadAction',
          'target': ['https://example.com/'],
        },
        '#external-action',
      ])
    })
  })

  it('can infer @type from path', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
      ])
      const webpage = await findNode<WebPage>(head, PrimaryWebPageId)

      expect(webpage?.['@type']).toMatchInlineSnapshot(`
        [
          "WebPage",
          "AboutPage",
        ]
      `)
    }, {
      path: '/our-pages/about-us',
    })
  })

  it('has default @type WebPage', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual('WebPage')
    })
  })

  it.each([
    ['/contact', 'ContactPage'],
    ['/Contact', 'ContactPage'],
    ['/en/info/Contact', 'ContactPage'],
    ['/CONTACT-US', 'ContactPage'],
    ['/Get-In-Touch', 'ContactPage'],
    ['/About', 'AboutPage'],
    ['/our-pages/ABOUT-US', 'AboutPage'],
    ['/Search', 'SearchResultsPage'],
    ['/CHECKOUT', 'CheckoutPage'],
  ])('infers @type from %s without changing the URL', async (path, type) => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineWebPage()])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual(['WebPage', type])
      expect(webPage?.url).toEqual(`https://example.com${path}`)
      expect(webPage?.['@id']).toEqual(`https://example.com${path}#webpage`)
    }, { path })
  })

  it.each(['/kontakt', '/Unknown', '/Contact/details', '/faq', '/Faq'])('keeps %s as a WebPage', async (path) => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineWebPage()])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual('WebPage')
    }, { path })
  })

  it.each(['/faq', '/Faq', '/help/faq'])('infers FAQPage from %s when Question nodes are registered', async (path) => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
        defineQuestion({
          name: 'How does shipping work?',
          acceptedAnswer: 'Orders ship within two business days.',
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual(['WebPage', 'FAQPage'])
      expect(webPage?.url).toEqual(`https://example.com${path}`)
      expect(webPage?.['@id']).toEqual(`https://example.com${path}#webpage`)
      expect(webPage?.mainEntity).toEqual([
        { '@id': `https://example.com${path}#/schema/question/1` },
      ])
    }, { path })
  })

  it('infers FAQPage on /faq when defineQuestion is registered before defineWebPage', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineQuestion({
          name: 'How does shipping work?',
          acceptedAnswer: 'Orders ship within two business days.',
        }),
        defineWebPage(),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual(['WebPage', 'FAQPage'])
      expect(webPage?.mainEntity).toEqual([
        { '@id': 'https://example.com/faq#/schema/question/1' },
      ])
    }, { path: '/faq' })
  })

  it('infers FAQPage on /faq when mainEntity contains inline Question nodes', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          mainEntity: [
            defineQuestion({
              name: 'How does shipping work?',
              acceptedAnswer: 'Orders ship within two business days.',
            }),
          ],
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual(['WebPage', 'FAQPage'])
    }, { path: '/faq' })
  })

  it('infers FAQPage on /faq when mainEntity references a root Question by @id', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          mainEntity: [
            { '@id': 'https://example.com/faq#q1' },
          ],
        }),
        {
          '@type': 'Question',
          '@id': 'https://example.com/faq#q1',
          'name': 'How does shipping work?',
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': 'Orders ship within two business days.',
          },
        },
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual(['WebPage', 'FAQPage'])
    }, { path: '/faq' })
  })

  it('keeps /faq as a WebPage when mainEntity is empty or @type is explicitly WebPage', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({ mainEntity: [] }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual('WebPage')
    }, { path: '/faq' })

    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({ '@type': 'WebPage' }),
        defineQuestion({
          name: 'How does shipping work?',
          acceptedAnswer: 'Orders ship within two business days.',
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual('WebPage')
    }, { path: '/faq' })

    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
        {
          '@type': 'Question',
          'name': 'Unlinked raw question',
          'acceptedAnswer': {
            '@type': 'Answer',
            'text': 'Raw root nodes do not attach to WebPage.mainEntity.',
          },
        },
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual('WebPage')
    }, { path: '/faq' })
  })

  it.each<{ type: WebPage['@type'], expected: WebPage['@type'] }>([
    { type: 'WebPage', expected: 'WebPage' },
    { type: 'AboutPage', expected: ['WebPage', 'AboutPage'] },
    { type: ['CollectionPage', 'SearchResultsPage'], expected: ['WebPage', 'CollectionPage', 'SearchResultsPage'] },
  ])(
    'preserves explicit @type $type on a matching path',
    async ({ type, expected }) => {
      await useSetup(async (head) => {
        useSchemaOrg(head, [defineWebPage({ '@type': type })])

        const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
        expect(webPage?.['@type']).toEqual(expected)
      }, { path: '/Contact' })
    },
  )

  it('supports augmentation with defaults', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          '@type': ['CollectionPage', 'SearchResultsPage'],
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.['@type']).toEqual(['WebPage', 'CollectionPage', 'SearchResultsPage'])
    })
  })

  it('relation resolving works both ways', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
      ])

      useSchemaOrg(head, [
        defineOrganization({
          name: 'Harlan Wilton',
          logo: '/logo.png',
        }),
      ])

      useSchemaOrg(head, [
        defineWebSite({
          name: 'Harlan Wilton',
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)!
      expect(webPage.about).toEqual(idReference(prefixId('https://example.com/', IdentityId)))
      expect(webPage.isPartOf).toEqual(idReference(prefixId('https://example.com/', PrimaryWebSiteId)))
      expect(webPage.primaryImageOfPage).toEqual(idReference(prefixId('https://example.com/', '#logo')))

      expect(await injectSchemaOrg(head)).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#webpage",
            "@type": "WebPage",
            "about": {
              "@id": "https://example.com/#identity",
            },
            "isPartOf": {
              "@id": "https://example.com/#website",
            },
            "potentialAction": [
              {
                "@type": "ReadAction",
                "target": [
                  "https://example.com/",
                ],
              },
            ],
            "primaryImageOfPage": {
              "@id": "https://example.com/#logo",
            },
            "url": "https://example.com/",
          },
          {
            "@id": "https://example.com/#identity",
            "@type": "Organization",
            "logo": {
              "@id": "https://example.com/#logo",
            },
            "name": "Harlan Wilton",
            "url": "https://example.com/",
          },
          {
            "@id": "https://example.com/#website",
            "@type": "WebSite",
            "inLanguage": "en-AU",
            "name": "Harlan Wilton",
            "publisher": {
              "@id": "https://example.com/#identity",
            },
            "url": "https://example.com/",
          },
          {
            "@id": "https://example.com/#logo",
            "@type": "ImageObject",
            "caption": "Harlan Wilton",
            "contentUrl": "https://example.com/logo.png",
            "inLanguage": "en-AU",
            "url": "https://example.com/logo.png",
          },
        ]
      `)
      expect(webPage).toMatchInlineSnapshot(`
        {
          "@id": "https://example.com/#webpage",
          "@type": "WebPage",
          "about": {
            "@id": "https://example.com/#identity",
          },
          "isPartOf": {
            "@id": "https://example.com/#website",
          },
          "potentialAction": [
            {
              "@type": "ReadAction",
              "target": [
                "https://example.com/",
              ],
            },
          ],
          "primaryImageOfPage": {
            "@id": "https://example.com/#logo",
          },
          "url": "https://example.com/",
        }
      `)
    })
  })

  it('relation resolving works both ways #2', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineOrganization({
          name: 'Harlan Wilton',
          logo: '/logo.png',
        }),
      ])

      useSchemaOrg(head, [
        defineWebPage(),
      ])

      useSchemaOrg(head, [
        defineWebSite({
          name: 'Harlan Wilton',
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.about).toEqual(idReference(prefixId('https://example.com/', IdentityId)))
      expect(webPage?.isPartOf).toEqual(idReference(prefixId('https://example.com/', PrimaryWebSiteId)))
      expect(webPage?.primaryImageOfPage).toEqual(idReference(prefixId('https://example.com/', '#logo')))
    })
  })

  it('relation resolving works both ways #3', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebSite({
          name: 'Harlan Wilton',
        }),
      ])

      useSchemaOrg(head, [
        defineOrganization({
          name: 'Harlan Wilton',
          logo: '/logo.png',
        }),
      ])

      useSchemaOrg(head, [
        defineWebPage(),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage?.about).toEqual(idReference(prefixId('https://example.com/', IdentityId)))
      expect(webPage?.isPartOf).toEqual(idReference(prefixId('https://example.com/', PrimaryWebSiteId)))
      expect(webPage?.primaryImageOfPage).toEqual(idReference(prefixId('https://example.com/', '#logo')))
    })
  })

  it('primaryImageOfPage: false opts out of logo inheritance', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({
          primaryImageOfPage: false,
        }),
        defineOrganization({
          name: 'Harlan Wilton',
          logo: '/logo.png',
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage).not.toHaveProperty('primaryImageOfPage')
    })
  })

  it('primaryImageOfPage: false opts out of logo inheritance when the organization resolves first', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineOrganization({
          name: 'Harlan Wilton',
          logo: '/logo.png',
        }),
        defineWebPage({
          primaryImageOfPage: false,
        }),
      ])

      const webPage = await findNode<WebPage>(head, PrimaryWebPageId)
      expect(webPage).not.toHaveProperty('primaryImageOfPage')
    })
  })

  it('duplicate entries resolve as single', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage(),
      ])

      useSchemaOrg(head, [
        defineWebPage({
          name: 'Harlan Wilton',
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#webpage",
            "@type": "WebPage",
            "name": "Harlan Wilton",
            "potentialAction": [
              {
                "@type": "ReadAction",
                "target": [
                  "https://example.com/",
                ],
              },
            ],
            "url": "https://example.com/",
          },
        ]
      `)
    })
  })

  it('arbitrary resolves', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        // @ts-expect-error untyped
        defineWebPage({ name: defineImage({ url: '/logo.png' }) }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#webpage",
            "@type": "WebPage",
            "name": {
              "@type": "ImageObject",
              "contentUrl": "https://example.com/logo.png",
              "inLanguage": "en-AU",
              "url": "https://example.com/logo.png",
            },
            "potentialAction": [
              {
                "@type": "ReadAction",
                "target": [
                  "https://example.com/",
                ],
              },
            ],
            "url": "https://example.com/",
          },
        ]
      `)
    })
  })

  it('arbitrary resolves trailing', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineWebPage({ image: defineImage({ url: '/logo.png' }) }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/about/#webpage",
            "@type": "WebPage",
            "image": {
              "@type": "ImageObject",
              "contentUrl": "https://example.com/logo.png",
              "inLanguage": "en-AU",
              "url": "https://example.com/logo.png",
            },
            "potentialAction": [
              {
                "@type": "ReadAction",
                "target": [
                  "https://example.com/about/",
                ],
              },
            ],
            "url": "https://example.com/about/",
          },
        ]
      `)
    }, {
      path: '/about',
      trailingSlash: true,
      host: 'https://example.com',
    })
  })
})
