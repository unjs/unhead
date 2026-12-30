import type { HeadPlugin, HeadTag, Unhead } from 'unhead/types'
import type { SchemaOrgGraph } from './core/graph'
import type { MetaInput, ResolvedMeta } from './types'
import { defineHeadPlugin, TemplateParamsPlugin } from 'unhead/plugins'
import { hasOwn, processTemplateParams } from 'unhead/utils'
import {
  createSchemaOrgGraph,
} from './core/graph'
import { resolvableDateToDate } from './utils'

// Simple merge utility that recursively merges objects
function mergeObjects(target: any, source: any): any {
  const result = { ...target }
  for (const key in source) {
    if (!hasOwn(source, key) || source[key] === undefined || key === '__proto__' || key === 'constructor' || key === 'prototype')
      continue

    const isNestedObject = result[key]
      && typeof result[key] === 'object'
      && typeof source[key] === 'object'
      && !Array.isArray(result[key])
      && !Array.isArray(source[key])

    if (isNestedObject)
      result[key] = mergeObjects(result[key], source[key])
    else if (!result[key])
      result[key] = source[key]
  }
  return result
}

function isSchemaOrgTag(tag: HeadTag) {
  return (tag.tag === 'script' && tag.props.type === 'application/ld+json' && tag.props.nodes) || tag.key === 'schema-org-graph'
}

export interface PluginSchemaOrgOptions {
  minify?: boolean
  trailingSlash?: boolean
}

export function UnheadSchemaOrg(config: MetaInput = {} as MetaInput, meta: () => Partial<MetaInput> = () => ({}), options?: PluginSchemaOrgOptions) {
  let graph: SchemaOrgGraph
  let resolvedMeta: Partial<ResolvedMeta> = {}
  return defineHeadPlugin((head: Unhead): HeadPlugin => {
    head.use(TemplateParamsPlugin)
    function collectMeta(props: Record<string, unknown>) {
      if (typeof props.content !== 'string')
        return
      if (props.name === 'description')
        resolvedMeta.description = props.content
      else if (props.property === 'og:image')
        resolvedMeta.image = props.content
    }
    function collectFlatMeta(props: Record<string, unknown>) {
      if (typeof props.description === 'string')
        resolvedMeta.description = props.description
      // Match unpackMeta ordering: array/object ogImage entries resolve before primitive strings,
      // and primitive ogImage/ogImageUrl strings resolve in property insertion order.
      const ogImage = props.ogImage
      if (Array.isArray(ogImage)) {
        for (const item of ogImage) {
          const url = typeof item === 'string' ? item : (item as Record<string, unknown> | null)?.url
          if (typeof url === 'string')
            resolvedMeta.image = url
        }
      }
      else if (ogImage && typeof ogImage === 'object' && typeof (ogImage as Record<string, unknown>).url === 'string' && (ogImage as Record<string, unknown>).url !== '') {
        resolvedMeta.image = (ogImage as Record<string, unknown>).url as string
      }
      for (const key in props) {
        if ((key === 'ogImage' || key === 'ogImageUrl') && typeof props[key] === 'string')
          resolvedMeta.image = props[key] as string
      }
    }
    function collectTag(tag: HeadTag) {
      if (isSchemaOrgTag(tag)) {
        // this is a bit expensive, load in seperate chunk
        const nodes = tag.props.nodes
        if (nodes) {
          for (const node of Array.isArray(nodes) ? nodes : [nodes]) {
            // malformed input - skip null/undefined but allow empty objects
            if (typeof node !== 'object' || node === null) {
              continue
            }

            const newNode = {
              ...node,
              _dedupeStrategy: tag.tagDuplicateStrategy,
            }
            // Push node (it already has _resolver if it came from a defineXXX function)
            graph.push(newNode)
          }
        }
        tag.tagPosition = tag.tagPosition || (config.tagPosition === 'head' ? 'head' : 'bodyClose')
      }
      if (tag.tag === 'meta') {
        collectMeta(tag.props)
      }
      // useSeoMeta() packs its meta into one `_flatMeta` tag. FlatMetaPlugin may
      // unpack it before or after this hook, so read both shapes.
      else if (tag.tag === '_flatMeta') {
        collectFlatMeta(tag.props as Record<string, unknown>)
      }
      else if (tag.tag === 'htmlAttrs' && typeof tag.props.lang === 'string') {
        resolvedMeta.inLanguage = tag.props.lang
      }
      else if (tag.tag === 'title' && tag.textContent != null && typeof tag.textContent !== 'function') {
        resolvedMeta.title = String(tag.textContent)
      }
      // use template params
      else if (tag.tag === 'templateParams' && tag.props.schemaOrg) {
        resolvedMeta = {
          ...resolvedMeta,
          ...(tag.props.schemaOrg as unknown as Record<string, any>),
        }
      }
    }
    return {
      key: 'schema-org',
      hooks: {
        'entries:resolve': (ctx) => {
          graph = graph || createSchemaOrgGraph()
          // Reset graph nodes each cycle so disposed entries don't leave stale nodes.
          graph.nodes = []
          graph.nodeIndex.clear()
          resolvedMeta = {}
          for (const entry of ctx.entries) {
            if (entry._tags) {
              if (entry._tags.some(isSchemaOrgTag)) {
                delete entry._tags
                continue
              }
              for (const tag of entry._tags)
                collectTag(tag)
            }
          }
        },
        'entries:normalize': ({ tags }) => {
          for (const tag of tags)
            collectTag(tag)
        },
        'tags:resolve': (ctx) => {
          // Read after dedupe, so it is the canonical link that renders. It only fills `url` when no source sets one.
          const canonical = ctx.tags.find((tag: HeadTag) => tag.tag === 'link' && tag.props.rel === 'canonical' && typeof tag.props.href === 'string')?.props.href as string | undefined
          // find the schema.org node, should be a single instance
          for (const k in ctx.tags) {
            const tag = ctx.tags[k]
            // nodes can resolve to nullish at runtime (reactive no-op input), match by key too
            if (isSchemaOrgTag(tag)) {
              delete tag.props.nodes
              const graphMeta = { ...(meta?.() || {}), ...config, ...resolvedMeta }
              if (canonical && !graphMeta.url)
                graphMeta.url = processTemplateParams(canonical, head._templateParams!, head._separator!)
              const resolvedGraph = graph.resolveGraph(graphMeta)
              if (!resolvedGraph.length) {
                // removes the tag
                tag.props = {}
                return
              }
              // eslint-disable-next-line node/prefer-global/process
              const minify = options?.minify || process.env.NODE_ENV === 'production'
              const payload = {
                '@context': 'https://schema.org',
                '@graph': resolvedGraph,
              }
              const space = minify ? 0 : 2
              const raw = JSON.stringify(payload, undefined, space)
              tag.innerHTML = raw.includes('%')
                ? JSON.stringify(payload, function (key, value) {
                    if (typeof value !== 'string' || !value.includes('%'))
                      return value
                    const resolved = processTemplateParams(value, head._templateParams!, head._separator!)
                    // The opening-hours resolver ran before substitution.
                    if ((key === 'validFrom' || key === 'validThrough') && this['@type'] === 'OpeningHoursSpecification')
                      return resolvableDateToDate(resolved)
                    return resolved
                  }, space)
                : raw
              return
            }
          }
        },
        'tags:afterResolve': (ctx) => {
          let firstNodeIdx: number | undefined
          let toRemove: Set<number> | undefined
          for (let i = 0; i < ctx.tags.length; i++) {
            const tag = ctx.tags[i]
            if (!tag?.props)
              continue
            if (isSchemaOrgTag(tag)) {
              delete tag.props.nodes
              if (typeof firstNodeIdx === 'undefined') {
                firstNodeIdx = i
                continue
              }
              // merge props on to first node and delete
              ctx.tags[firstNodeIdx].props = mergeObjects(ctx.tags[firstNodeIdx].props, tag.props)
              delete ctx.tags[firstNodeIdx].props.nodes
              ;(toRemove ||= new Set()).add(i)
            }
          }
          // there may be multiple script nodes within the same entry
          if (toRemove)
            ctx.tags = ctx.tags.filter((_: unknown, i: number) => !toRemove.has(i))
        },
      },
    }
  }, 'schema-org')
}
