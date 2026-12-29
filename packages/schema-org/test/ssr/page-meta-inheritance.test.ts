import type { Event, ItemList, ListItem, Product } from '@unhead/schema-org'
import { defineEvent, defineItemList, defineListItem, defineProduct, useSchemaOrg } from '@unhead/schema-org'
import { describe, expect, it } from 'vitest'
import { findNode, injectSchemaOrg, useSetup } from '..'

const pageMeta = {
  title: 'Agenda',
  description: 'Page summary',
  image: '/agenda.jpg',
}

describe('page metadata for Events and Products', () => {
  it('does not inherit page metadata in list items', async () => {
    await useSetup((head) => {
      useSchemaOrg(head, [defineItemList({
        itemListElement: [
          defineListItem({ item: defineEvent({ name: 'Reading', startDate: '2027-02-18' }) }),
          defineListItem({ item: defineProduct() }),
          defineListItem({ item: defineProduct({ name: 'Print', description: 'Item description', image: '/print.jpg' }) }),
        ],
      })])

      const list = findNode<ItemList>(head, '#/schema/item-list/1')
      const [event, product, explicitProduct] = (list.itemListElement as ListItem[]).map(entry => entry.item)
      expect(event).toMatchObject({ '@type': 'Event', 'name': 'Reading', 'inLanguage': 'en-AU' })
      expect(event).not.toHaveProperty('description')
      expect(event).not.toHaveProperty('image')
      expect(product).toMatchObject({ '@type': 'Product' })
      expect(product).not.toHaveProperty('name')
      expect(product).not.toHaveProperty('description')
      expect(product).not.toHaveProperty('image')
      expect(explicitProduct).toMatchObject({ name: 'Print', description: 'Item description', image: '/print.jpg' })
    }, pageMeta)
  })

  it('does not inherit page metadata in product variants', async () => {
    await useSetup((head) => {
      useSchemaOrg(head, [defineProduct({
        name: 'Poster',
        image: '/poster.jpg',
        isVariantOf: { name: 'Posters', hasVariant: { name: 'Large poster', image: '/large-poster.jpg' } },
      })])
      const root = findNode<Product>(head, '#product')
      const nestedVariant = root.isVariantOf && 'hasVariant' in root.isVariantOf ? root.isVariantOf.hasVariant : undefined
      expect(nestedVariant).toMatchObject({ '@type': 'Product', 'name': 'Large poster', 'image': '/large-poster.jpg' })
      expect(nestedVariant).not.toHaveProperty('description')
    }, pageMeta)
  })

  it('keeps top-level Product inheritance', async () => {
    await useSetup((head) => {
      useSchemaOrg(head, [defineProduct()])
      const product = findNode<Product>(head, '#product')
      expect(product.name).toBe(pageMeta.title)
      expect(product.description).toBe(pageMeta.description)
      const image = injectSchemaOrg(head).find(node => node['@type'] === 'ImageObject')
      expect(image).toMatchObject({ '@id': expect.any(String), 'url': 'https://example.com/agenda.jpg' })
      expect(product.image).toEqual({ '@id': image?.['@id'] })
    }, pageMeta)
  })

  it('keeps root inheritance and honors explicit null opt-outs', async () => {
    await useSetup((head) => {
      useSchemaOrg(head, [
        defineEvent(),
        defineProduct({ name: 'Poster', image: null as unknown as Product['image'], description: null as unknown as Product['description'] }),
      ])
      const event = findNode<Event>(head, '#event')
      const product = findNode<Product>(head, '#product')
      expect(event.name).toBe(pageMeta.title)
      expect(event.description).toBe(pageMeta.description)
      expect(event.image).toHaveProperty('@id')
      expect(product).not.toHaveProperty('description')
      expect(product).not.toHaveProperty('image')
      expect(injectSchemaOrg(head).filter(node => node['@type'] === 'ImageObject')).toEqual([
        expect.objectContaining({ url: 'https://example.com/agenda.jpg' }),
      ])
    }, pageMeta)
  })
})
