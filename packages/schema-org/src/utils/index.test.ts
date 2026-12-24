import type { Thing } from '../types'
import { resolvableDateToIso, resolveDefaultType } from '.'

describe('resolveDefaultType', () => {
  it('uses the default when the node type is missing', () => {
    const node = {} as Thing

    resolveDefaultType(node, 'Organization')

    expect(node['@type']).toBe('Organization')
  })
})

describe('resolvableDateToIso', () => {
  it.each([
    '2024-05-21T12:00',
    '2024-05-21T12:00:30',
    '2024-05-21T12:00:30.123',
  ])('keeps %s as written because it has no UTC offset', (date) => {
    expect(resolvableDateToIso(date)).toBe(date)
  })

  it.each([
    '2024',
    '2024-05',
    '2024-05-21',
    '2024-05-21T12:00Z',
    '2024-05-21T12:00:30+02:00',
    '2024-05-21T12:00:30.123-05:00',
  ])('keeps %s as written', (date) => {
    expect(resolvableDateToIso(date)).toBe(date)
  })

  it('serializes Date objects and other parseable strings as UTC instants', () => {
    expect(resolvableDateToIso(new Date(Date.UTC(2024, 4, 21, 12)))).toBe('2024-05-21T12:00:00.000Z')
    expect(resolvableDateToIso('Tue, 21 May 2024 12:00:00 GMT')).toBe('2024-05-21T12:00:00.000Z')
  })

  it('returns unparseable strings unchanged', () => {
    expect(resolvableDateToIso('soon')).toBe('soon')
  })
})
