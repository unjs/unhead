import type { ListItem } from '.'
import type { SchemaOrgGraph } from '../../core/graph'
import type { NodeRelations } from '../../types'
import { listItemResolver } from '.'
import { resolveRelation } from '../../core'

/**
 * Resolves list items, giving items without a `position` the lowest one that no other item uses.
 */
export function resolveListItems(input: NodeRelations<ListItem>, ctx: SchemaOrgGraph) {
  const items: ListItem[] = []
  const itemListElement = resolveRelation(input, ctx, listItemResolver, {
    array: true,
    afterResolve(node) {
      items.push(node)
    },
  })
  // positions from untyped data can be numeric strings
  const used = new Set(items.map(item => Number(item.position)))
  let position = 1
  for (const item of items) {
    if (item.position !== undefined)
      continue
    while (used.has(position))
      position++
    item.position = position++
  }
  return itemListElement
}
