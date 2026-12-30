import { defineOpeningHours, defineOrganization, defineWebPage, useSchemaOrg } from '@unhead/schema-org'
import { createHead, renderSSRHead } from '@unhead/ssr'
import { useHead } from 'unhead'
import { describe, expect, it } from 'vitest'

describe('schema.org params', () => {
  it('formats substituted timestamps as calendar dates in opening hours', () => {
    const head = createHead()
    useHead(head, { templateParams: { start: '2010-05-01T12:00:00Z', schemaOrg: { host: 'https://example.com' } } })
    useSchemaOrg(head, [defineOpeningHours({ opens: '09:00', closes: '17:00', validFrom: '%start', validThrough: '%end' })])

    const { bodyTags } = renderSSRHead(head)
    expect(bodyTags).toContain('"validFrom": "2010-05-01"')
    expect(bodyTags).toContain('"validThrough": "%end"')
  })

  it('resolves template params in calendar dates during serialization', () => {
    const head = createHead()
    useHead(head, { templateParams: { founded: '2010-05-01', schemaOrg: { host: 'https://example.com' } } })
    useSchemaOrg(head, [defineOrganization({ name: 'Acme', foundingDate: '%founded' })])

    expect(renderSSRHead(head).bodyTags).toContain('"foundingDate": "2010-05-01"')
  })

  it('trailingSlash as a boolean through plain useHead (#819)', () => {
    const ssrHead = createHead()

    useHead(ssrHead, {
      templateParams: {
        schemaOrg: {
          host: 'https://example.com',
          path: '/blog',
          trailingSlash: true,
        },
      },
    })

    useSchemaOrg(ssrHead, [
      defineWebPage(),
    ])

    const data = renderSSRHead(ssrHead)
    expect(data.bodyTags).toContain('"url": "https://example.com/blog/"')
  })
})
