import { defineBook, defineEvent, defineImage, defineItemList, defineListItem, defineVideo, useSchemaOrg } from '@unhead/schema-org'
import { describe, expect, it } from 'vitest'
import { injectSchemaOrg, useSetup } from '../index'

describe.each(['https://example.com/', 'https://example.com/app/'])('schema.org URLs with host %s', (host) => {
  it('preserves protocol-relative book and performing group URLs', async () => {
    const url = '//cdn.example.org/media'
    await useSetup((head) => {
      useSchemaOrg(head, [
        defineBook({
          name: 'Book',
          url,
          workExample: { isbn: '9787543321724', bookFormat: 'Paperback' },
        }),
        defineEvent({
          name: 'Concert',
          eventAttendanceMode: 'OfflineEventAttendanceMode',
          performer: { '@type': 'PerformingGroup', 'name': 'Group', 'url': url },
        }),
      ])

      const graph = injectSchemaOrg(head)
      expect.soft(graph.find(node => node['@type'] === 'Book')).toMatchObject({
        url,
        workExample: { bookFormat: 'https://schema.org/Paperback' },
      })
      expect.soft(graph.find(node => node['@type'] === 'PerformingGroup')).toMatchObject({ url })
      expect(graph.find(node => node['@type'] === 'Event')).toMatchObject({
        eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
      })
    }, { host })
  })

  it.each([
    ['//cdn.example.org/media', '//cdn.example.org/media'],
    ['https://cdn.example.org/media', 'https://cdn.example.org/media'],
    ['/media', `${host}media`],
    ['#media', `${host}#media`],
    ['media', 'media'],
    ['data:text/plain,media', 'data:text/plain,media'],
  ])('preserves the destination of %s', async (url, expected) => {
    await useSetup((head) => {
      useSchemaOrg(head, [
        defineImage({
          url,
          contentUrl: url,
          license: url,
          acquireLicensePage: url,
        }),
        defineVideo({
          name: 'Video',
          url,
          contentUrl: url,
          embedUrl: url,
          thumbnailUrl: url,
          hasPart: { name: 'Clip', startOffset: 0, url },
          potentialAction: {
            'target': url,
            'startOffset-input': 'required name=seek_to_second_number',
          },
        }),
      ])

      const graph = injectSchemaOrg(head)
      expect.soft(graph.find(node => node['@type'] === 'ImageObject')).toMatchObject({
        url: expected,
        contentUrl: expected,
        license: expected,
        acquireLicensePage: expected,
      })
      expect(graph.find(node => node['@type'] === 'VideoObject')).toMatchObject({
        url: expected,
        contentUrl: expected,
        embedUrl: expected,
        thumbnailUrl: expected,
        hasPart: { url: expected },
        potentialAction: { target: expected },
      })
    }, { host })
  })

  it('resolves the images of a nested node', async () => {
    await useSetup((head) => {
      useSchemaOrg(head, [
        defineItemList({
          itemListElement: [
            defineListItem({ item: defineEvent({ name: 'One', image: '/one.jpg' }) }),
            defineListItem({ item: defineEvent({ name: 'Many', image: ['/a.jpg', 'https://cdn.example.org/b.jpg'] }) }),
            defineListItem({ item: defineEvent({ name: 'Object', image: { '@type': 'ImageObject', 'url': '/c.jpg' } }) }),
          ],
        }),
      ])

      const list = injectSchemaOrg(head).find(node => node['@type'] === 'ItemList')
      expect(list.itemListElement.map((element: any) => element.item.image)).toEqual([
        `${host}one.jpg`,
        [`${host}a.jpg`, 'https://cdn.example.org/b.jpg'],
        { '@type': 'ImageObject', 'url': `${host}c.jpg` },
      ])
    }, { host })
  })

  it('resolves every image of a root node', async () => {
    const image = ['/1x1.jpg', { '@type': 'ImageObject' as const, 'contentUrl': '/16x9.jpg' }]
    await useSetup((head) => {
      useSchemaOrg(head, [defineEvent({ name: 'Concert', image })])

      const event = injectSchemaOrg(head).find(node => node['@type'] === 'Event')
      expect(event.image).toEqual([
        `${host}1x1.jpg`,
        { '@type': 'ImageObject', 'contentUrl': `${host}16x9.jpg` },
      ])
      // the input is left as given
      expect(image).toEqual(['/1x1.jpg', { '@type': 'ImageObject', 'contentUrl': '/16x9.jpg' }])
    }, { host })
  })
})
