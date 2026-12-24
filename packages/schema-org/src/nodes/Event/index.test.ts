import type { WebSite } from '../WebSite'
import { describe, expect, it } from 'vitest'
import { defineEvent, defineOffer, defineOrganization, definePerson, definePlace, defineWebSite, useSchemaOrg } from '../../'
import { findNode, injectSchemaOrg, useSetup } from '../../../test'
import { IdentityId, idReference } from '../../utils'
import { PrimaryWebSiteId } from '../WebSite'

describe('defineEvent', () => {
  it('can be registered', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'test',
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#event",
            "@type": "Event",
            "inLanguage": "en-AU",
            "name": "test",
          },
        ]
      `)
    })
  })

  it('handles performing group', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'test',
          organizer: defineOrganization({
            '@type': 'PerformingGroup',
            'name': 'My Organisation',
          }),
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#event",
            "@type": "Event",
            "inLanguage": "en-AU",
            "name": "test",
            "organizer": {
              "@id": "https://example.com/#/schema/organization/1",
            },
          },
          {
            "@id": "https://example.com/#/schema/organization/1",
            "@type": [
              "Organization",
              "PerformingGroup",
            ],
            "name": "My Organisation",
          },
        ]
      `)
    })
  })

  it('resolves person organizers without changing their type', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'Community meetup',
          organizer: definePerson({
            name: 'Ada Lovelace',
          }),
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes[0].organizer).toEqual({
        '@id': 'https://example.com/#/schema/person/1',
      })
      expect(graphNodes[1]).toMatchObject({
        '@type': 'Person',
        'name': 'Ada Lovelace',
      })
    })
  })

  it('keeps the identity as the website publisher when a third-party organizer is resolved first', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineOrganization({ name: 'My Site' }),
        defineWebSite({ name: 'My Site' }),
        defineEvent({
          name: 'A concert',
          startDate: '2026-11-06',
          organizer: { '@type': 'Organization', 'name': 'Third-party promoter' },
        }),
      ])

      const website = await findNode<WebSite>(head, PrimaryWebSiteId)
      const identity = await findNode<WebSite>(head, IdentityId)

      expect(website.publisher).toEqual(idReference(identity))
    })
  })

  it('resolves repeated previous dates and relative offer URLs', async () => {
    const previousStartDate = new Date(2025, 0, 1)

    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'Rescheduled event',
          previousStartDate: [
            previousStartDate,
            '2025-02-01',
          ],
          offers: {
            price: 10,
            url: '/tickets',
            validFrom: new Date(Date.UTC(2024, 11, 1)),
          },
        }),
      ])

      const [event] = await injectSchemaOrg(head)

      expect(event.previousStartDate).toEqual([
        previousStartDate.toISOString(),
        '2025-02-01',
      ])
      expect(event.offers).toMatchObject({
        url: 'https://example.com/tickets',
        validFrom: '2024-12-01T00:00:00.000Z',
      })
    })
  })

  it('preserves event instants at midnight in the server timezone', async () => {
    const startDate = new Date(2027, 0, 16)
    const endDate = new Date(startDate.getTime() + 3 * 60 * 60 * 1000)

    await useSetup(async (head) => {
      useSchemaOrg(head, [defineEvent({ name: 'Midnight event', startDate, endDate })])

      const [event] = await injectSchemaOrg(head)

      expect(event.startDate).toBe(startDate.toISOString())
      expect(event.endDate).toBe(endDate.toISOString())
    })
  })

  it('keeps Date instants when merging offline events with the same id', async () => {
    const firstStart = new Date(2027, 0, 15)
    const startDate = new Date(2027, 0, 16)
    const previousStartDate = new Date(2027, 0, 14)

    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({ name: 'Original', startDate: firstStart, previousStartDate: firstStart }),
        defineEvent({ name: 'Rescheduled', startDate, previousStartDate }),
      ])

      const graph = await injectSchemaOrg(head)

      expect(graph).toHaveLength(1)
      expect(graph[0]).toMatchObject({
        name: 'Rescheduled',
        startDate: startDate.toISOString(),
        endDate: startDate.toISOString(),
        previousStartDate: previousStartDate.toISOString(),
      })
    })
  })

  it('keeps offline previous-start instants and date strings in merged arrays', async () => {
    const previousStartDate = new Date(2027, 0, 14)
    const olderStartDate = new Date(2027, 0, 11)
    const calendarDate = '2027-01-13'
    const offsetDate = '2027-01-12T00:00:00-05:00'

    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({ name: 'Original', previousStartDate: [previousStartDate, calendarDate] }),
        defineEvent({ name: 'Rescheduled', previousStartDate: [olderStartDate, offsetDate] }),
      ])

      const [event] = await injectSchemaOrg(head)

      expect(event.previousStartDate).toEqual([
        previousStartDate.toISOString(),
        calendarDate,
        olderStartDate.toISOString(),
        offsetDate,
      ])
    })
  })

  it('uses the start instant for a missing end date', async () => {
    const startDate = new Date(2021, 10, 10, 0)

    await useSetup(async (head) => {
      useSchemaOrg(head, [defineEvent({ name: 'test', startDate })])

      const [event] = await injectSchemaOrg(head)

      expect(event.startDate).toBe(startDate.toISOString())
      expect(event.endDate).toBe(startDate.toISOString())
    })
  })

  it('keeps explicit offline calendar dates date-only', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'test',
          startDate: '2021-10-10',
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#event",
            "@type": "Event",
            "endDate": "2021-10-10",
            "inLanguage": "en-AU",
            "name": "test",
            "startDate": "2021-10-10",
          },
        ]
      `)
    })
  })

  it('preserves time data for online events', async () => {
    await useSetup(async (head) => {
      const startDate = new Date(2021, 10, 10, 0)
      useSchemaOrg(head, [
        defineEvent({
          name: 'Online event',
          eventAttendanceMode: 'OnlineEventAttendanceMode',
          startDate,
        }),
      ])

      const [event] = await injectSchemaOrg(head)

      expect(event.startDate).toBe(startDate.toISOString())
      expect(event.endDate).toBe(startDate.toISOString())
    })
  })

  it('handles virtual', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'test',
          location: 'https://operaonline.stream5.com/',
          startDate: '2021-10-10',
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#event",
            "@type": "Event",
            "endDate": "2021-10-10",
            "inLanguage": "en-AU",
            "location": {
              "@type": "VirtualLocation",
              "url": "https://operaonline.stream5.com/",
            },
            "name": "test",
            "startDate": "2021-10-10",
          },
        ]
      `)
    })
  })

  it('resolves relative location urls against the host', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'Hybrid event',
          location: [
            definePlace({
              name: 'Venue',
              url: '/venues/1',
              address: { addressLocality: 'Springfield', addressCountry: 'US' },
            }),
            { '@type': 'VirtualLocation', 'url': '/live' },
          ],
        }),
      ])

      const [event] = await injectSchemaOrg(head)
      expect(event.location).toMatchObject([
        { '@type': 'Place', 'url': 'https://example.com/venues/1' },
        { '@type': 'VirtualLocation', 'url': 'https://example.com/live' },
      ])
    })
  })

  it.each([
    ['/events/concert', 'https://example.com/events/concert'],
    ['#concert', 'https://example.com/#concert'],
    ['//events.example/concert', '//events.example/concert'],
    ['https://events.example/concert', 'https://events.example/concert'],
    ['concert', 'concert'],
  ])('resolves the event url against the host: %s', async (url, expected) => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineEvent({ name: 'Concert', url })])

      const [event] = await injectSchemaOrg(head)
      expect(event.url).toBe(expected)
    })
  })

  it('resolves the event url against a host with a base path', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [defineEvent({ name: 'Concert', url: '/events/concert' })])

      const [event] = await injectSchemaOrg(head)
      expect(event.url).toBe('https://example.com/app/events/concert')
    }, { host: 'https://example.com/app/' })
  })

  it.each([
    ['//locations.example/room', '//locations.example/room'],
    ['https://locations.example/room', 'https://locations.example/room'],
    ['#room', 'https://example.com/#room'],
    ['room', 'room'],
  ])('resolves location URL forms: %s', async (url, expected) => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'Hybrid event',
          location: [
            definePlace({
              name: 'Venue',
              url,
              address: { addressLocality: 'Springfield', addressCountry: 'US' },
            }),
            { '@type': 'VirtualLocation', url },
          ],
        }),
      ])

      const [event] = await injectSchemaOrg(head)
      expect(event.location).toMatchObject([
        { '@type': 'Place', 'url': expected },
        { '@type': 'VirtualLocation', 'url': expected },
      ])
    })
  })

  it('detects plain physical locations', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'In person event',
          location: {
            name: 'Town Hall',
            address: '1 Main Street',
          },
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)
      expect(graphNodes[0].location).toEqual({
        '@type': 'Place',
        'name': 'Town Hall',
        'address': '1 Main Street',
      })
    })
  })

  it('resolves a typed Place with a url as a Place', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'A concert',
          location: {
            '@type': 'Place',
            'name': 'Venue',
            'url': 'https://example.com/venues/venue',
            'address': { streetAddress: '1 Main Street', addressLocality: 'Springfield', addressCountry: 'US' },
          },
        }),
      ])

      const [event] = await injectSchemaOrg(head)
      expect(event.location).toEqual({
        '@type': 'Place',
        'name': 'Venue',
        'url': 'https://example.com/venues/venue',
        'address': {
          '@type': 'PostalAddress',
          'streetAddress': '1 Main Street',
          'addressLocality': 'Springfield',
          'addressCountry': 'US',
        },
      })
    })
  })

  it('resolves an untyped location with a url and an address as a Place', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'A concert',
          location: [
            { name: 'Venue', url: 'https://example.com/venues/venue', address: '1 Main Street' },
            { url: 'https://example.com/live' },
          ],
        }),
      ])

      const [event] = await injectSchemaOrg(head)
      expect(event.location).toMatchObject([
        { '@type': 'Place', 'name': 'Venue' },
        { '@type': 'VirtualLocation', 'url': 'https://example.com/live' },
      ])
    })
  })

  it('replicate google example', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'The Adventures of Kira and Morrison',
          location: [
            'https://operaonline.stream5.com/',
            {
              name: 'Snickerpark Stadium',
              address: {
                streetAddress: '100 West Snickerpark Dr',
                addressLocality: 'Snickertown',
                postalCode: '19019',
                addressRegion: 'PA',
                addressCountry: 'US',
              },
            },
          ],
          image: [
            'https://example.com/photos/1x1/photo.jpg',
            'https://example.com/photos/4x3/photo.jpg',
            'https://example.com/photos/16x9/photo.jpg',
          ],
          organizer: {
            name: 'Kira and Morrison Music',
            url: 'https://kiraandmorrisonmusic.com',
          },
          performer: {
            '@type': 'PerformingGroup',
            'name': 'Kira and Morrison',
          },
          offers: {
            price: 30,
            url: 'https://www.example.com/event_offer/12345_201803180430',
            priceValidUntil: '2023-12-30T00:00:00.000Z',
            validFrom: new Date(Date.UTC(2024, 5, 21, 12)),
          },
          description: 'The Adventures of Kira and Morrison is coming to Snickertown in a can\'t miss performance.',
          startDate: '2025-07-21T19:00-05:00',
          endDate: '2025-07-21T23:00-05:00',
          eventStatus: 'EventScheduled',
          eventAttendanceMode: 'MixedEventAttendanceMode',
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#event",
            "@type": "Event",
            "description": "The Adventures of Kira and Morrison is coming to Snickertown in a can't miss performance.",
            "endDate": "2025-07-21T23:00-05:00",
            "eventAttendanceMode": "https://schema.org/MixedEventAttendanceMode",
            "eventStatus": "https://schema.org/EventScheduled",
            "image": [
              "https://example.com/photos/1x1/photo.jpg",
              "https://example.com/photos/4x3/photo.jpg",
              "https://example.com/photos/16x9/photo.jpg",
            ],
            "inLanguage": "en-AU",
            "location": [
              {
                "@type": "VirtualLocation",
                "url": "https://operaonline.stream5.com/",
              },
              {
                "@type": "Place",
                "address": {
                  "@type": "PostalAddress",
                  "addressCountry": "US",
                  "addressLocality": "Snickertown",
                  "addressRegion": "PA",
                  "postalCode": "19019",
                  "streetAddress": "100 West Snickerpark Dr",
                },
                "name": "Snickerpark Stadium",
              },
            ],
            "name": "The Adventures of Kira and Morrison",
            "offers": {
              "@type": "Offer",
              "price": 30,
              "priceCurrency": "USD",
              "priceValidUntil": "2023-12-30T00:00:00.000Z",
              "url": "https://www.example.com/event_offer/12345_201803180430",
              "validFrom": "2024-06-21T12:00:00.000Z",
            },
            "organizer": {
              "@id": "https://example.com/#/schema/organization/1",
            },
            "performer": {
              "@id": "https://example.com/#/schema/performing-group/1",
            },
            "startDate": "2025-07-21T19:00-05:00",
          },
          {
            "@id": "https://example.com/#/schema/performing-group/1",
            "@type": "PerformingGroup",
            "name": "Kira and Morrison",
          },
          {
            "@id": "https://example.com/#/schema/organization/1",
            "@type": "Organization",
            "name": "Kira and Morrison Music",
            "url": "https://kiraandmorrisonmusic.com",
          },
        ]
      `)
    }, {
      currency: 'USD',
    })
  })

  it('handles short address', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'The Adventures of Kira and Morrison',
          location: [
            definePlace({
              name: 'Snickerpark Stadium',
              address: {
                name: 'test',
              },
            }),
          ],
        }),
      ])

      const graphNodes = await injectSchemaOrg(head)

      expect(graphNodes).toMatchInlineSnapshot(`
        [
          {
            "@id": "https://example.com/#event",
            "@type": "Event",
            "inLanguage": "en-AU",
            "location": {
              "@type": "Place",
              "address": {
                "@type": "PostalAddress",
                "name": "test",
              },
              "name": "Snickerpark Stadium",
            },
            "name": "The Adventures of Kira and Morrison",
          },
        ]
      `)
    }, {
      currency: 'USD',
    })
  })

  it('publishes only the offer facts the user passes', async () => {
    await useSetup(async (head) => {
      useSchemaOrg(head, [
        defineEvent({
          name: 'Summer Festival',
          startDate: '2028-06-01',
          offers: [
            { price: 25, priceCurrency: 'EUR' },
            defineOffer({ price: 40, validFrom: '2028-01-01' }),
          ],
        }),
      ])

      const event = (await injectSchemaOrg(head)).find((n: any) => n['@type'] === 'Event')
      expect(event!.offers).toEqual([
        { '@type': 'Offer', 'price': 25, 'priceCurrency': 'EUR' },
        { '@type': 'Offer', 'price': 40, 'priceCurrency': 'AUD', 'validFrom': '2028-01-01' },
      ])
    })
  })
})
