import type { Thing } from '../types'
import { resolveDefaultType, resolveWithBase } from '.'

describe('resolveDefaultType', () => {
  it('uses the default when the node type is missing', () => {
    const node = {} as Thing

    resolveDefaultType(node, 'Organization')

    expect(node['@type']).toBe('Organization')
  })
})

describe('resolveWithBase', () => {
  it('does not resolve fragment-only values against the site root', () => {
    expect(resolveWithBase('https://example.com/', '#team')).toBe('#team')
    expect(resolveWithBase('https://example.com/', '/about')).toBe('https://example.com/about')
  })
})
