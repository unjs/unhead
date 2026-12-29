import type { HeadTag, PropResolver, Unhead } from '../types'
import type { Diagnostic, RulesConfig, RuleSeverity, ValidationRuleId, ValidationRuleOptions } from '../validate'
import { unpackMeta } from '../utils/meta'
import {
  headInputPredicates,
  inputShapeFromRuntime,
  inputShapePredicates,
  tagInputFromRuntime,
  tagPredicates,
  titleInputFromRuntime,
  URL_META_KEYS,
} from '../validate'
import { defineHeadPlugin } from './defineHeadPlugin'

export type {
  RuleConfig,
  RulesConfig,
  RuleSeverity,
  ValidationRuleId,
  ValidationRuleOptions,
} from '../validate'

export interface HeadValidationRule {
  id: ValidationRuleId
  message: string
  severity: 'warn' | 'info'
  source?: string
  tag?: HeadTag
}

export interface ValidatePluginOptions {
  /**
   * Callback to handle validation results. Receives all rules found per resolve cycle.
   * Defaults to `console.warn` for each rule.
   */
  onReport?: (rules: HeadValidationRule[]) => void
  /**
   * Configure rule severity and options. Accepts a severity string or an ESLint-style
   * `[severity, options]` tuple for rules that support configuration.
   *
   * @example
   * ```ts
   * rules: {
   *   'missing-description': 'off',
   *   'too-many-preloads': ['warn', { max: 10 }],
   *   'too-many-prefetches': ['info', { max: 100 }],
   *   'inline-style-size': ['info', { maxKB: 20 }],
   * }
   * ```
   */
  rules?: RulesConfig
  /**
   * Project root path. When set, source locations are displayed as relative paths.
   */
  root?: string
  /**
   * Run only these rules. Every other rule is off, even when `rules` enables it.
   *
   * Use `['streamed-tag-hidden-from-bots']` for a focused streaming server instance.
   */
  only?: readonly ValidationRuleId[]
  /**
   * Key used to deduplicate plugin registrations.
   *
   * Use a unique key when one head needs more than one validator instance.
   *
   * @default 'validate'
   */
  key?: string
}

const TEMPLATE_PARAM_RE = /%\w+(?:\.\w+)?%/
// Mirrors the token syntax TemplateParamsPlugin substitutes (`%siteName`,
// `%site.name`); a trailing `%` is not part of the syntax.
const TEMPLATE_PARAM_TOKEN_RE = /%\w+(?:\.\w+)?/
// Matches valid UTF-8 percent-encoded sequences (RFC 3629 / RFC 3986):
// 1-byte ASCII (%00-%7F) and 2/3/4-byte UTF-8 sequences (e.g. %C3%A9, %E2%80%94, %F0%9F%98%80).
// Non-ASCII hex prefixes without valid continuation bytes (e.g. %de in `%description%`) stay intact.
const PERCENT_ENCODED_RE = /%(?:[0-7][0-9a-f]|(?:c[2-9a-f]|d[0-9a-f])%[89ab][0-9a-f]|(?:e0%[ab][0-9a-f]|e[1-9abcef]%[89ab][0-9a-f]|ed%[89][0-9a-f])%[89ab][0-9a-f]|(?:f0%[9ab][0-9a-f]|f[1-3]%[89ab][0-9a-f]|f4%8[0-9a-f])(?:%[89ab][0-9a-f]){2})/gi
const AT_PREFIX_RE = /^at\s+/
// Data blocks, import maps, and speculation rules must stay inline.
const JAVASCRIPT_TYPES = new Set([
  'application/ecmascript',
  'application/javascript',
  'application/x-ecmascript',
  'application/x-javascript',
  'text/ecmascript',
  'text/javascript',
  'text/javascript1.0',
  'text/javascript1.1',
  'text/javascript1.2',
  'text/javascript1.3',
  'text/javascript1.4',
  'text/javascript1.5',
  'text/jscript',
  'text/livescript',
  'text/x-ecmascript',
  'text/x-javascript',
])
const SLACK_TWITTER_META_NAMES = /* @__PURE__ */ new Set([
  'twitter:data1',
  'twitter:data2',
  'twitter:label1',
  'twitter:label2',
])
const SOCIAL_IMAGE_META_KEYS = /* @__PURE__ */ new Set([
  'og:image',
  'og:image:url',
  'og:image:secure_url',
  'twitter:image',
  'twitter:image:src',
])
const UNSUPPORTED_SOCIAL_IMAGE_DATA_RE = /^data:\s*image\/(svg\+xml|avif)\s*(?:[;,]|$)/i
const UNSUPPORTED_SOCIAL_IMAGE_EXT_RE = /\.(svg|avif)$/i
const SCHEME_HOST_RE = /^(?:https?:)?\/\/[^/]+/i
const QUERY_OR_HASH_RE = /[?#]/

function getUnsupportedSocialImageFormat(content: string): string | undefined {
  const trimmed = content.trim()
  if (!trimmed)
    return undefined
  const dataMatch = UNSUPPORTED_SOCIAL_IMAGE_DATA_RE.exec(trimmed)
  if (dataMatch)
    return dataMatch[1].toLowerCase() === 'svg+xml' ? 'SVG' : 'AVIF'
  const pathOnly = trimmed.split(QUERY_OR_HASH_RE, 1)[0]!.replace(SCHEME_HOST_RE, '')
  const extMatch = UNSUPPORTED_SOCIAL_IMAGE_EXT_RE.exec(pathOnly)
  if (extMatch)
    return extMatch[1].toUpperCase()
  return undefined
}

function isExecutableScript(type: unknown): boolean {
  const value = typeof type === 'boolean' ? '' : String(type ?? '')
  if (!value)
    return true
  const normalized = value.replace(/^[\t\n\f\r ]+|[\t\n\f\r ]+$/g, '').toLowerCase()
  return normalized === 'module' || JAVASCRIPT_TYPES.has(normalized)
}

/**
 * Per-rule severity used by the runtime ValidatePlugin path that runs through
 * shared predicates. ValidatePlugin historically classifies a few rules as
 * `'info'` (lower-noise dev hints) while the source-level eslint-plugin and
 * CLI treat them as `'warn'` — that legacy split is preserved here. Every
 * predicate-emitted ruleId is listed explicitly so a new predicate's default
 * is a deliberate decision, not a `'warn'` fall-through.
 */
const PREDICATE_SEVERITY: Record<string, 'warn' | 'info'> = {
  'defer-on-module-script': 'info',
  'deprecated-prop-body': 'warn',
  'deprecated-prop-children': 'warn',
  'deprecated-prop-hid-vmid': 'warn',
  'empty-meta-content': 'warn',
  'html-in-title': 'warn',
  'invalid-input-shape': 'warn',
  'non-absolute-canonical': 'warn',
  'numeric-tag-priority': 'info',
  'possible-typo': 'warn',
  'preload-font-crossorigin': 'warn',
  'preload-missing-as': 'warn',
  'robots-conflict': 'warn',
  'script-src-with-content': 'warn',
  'streamed-tag-hidden-from-bots': 'warn',
  'twitter-handle-missing-at': 'warn',
  'viewport-user-scalable': 'info',
}

function isAbsoluteUrl(url: string): boolean {
  return url.startsWith('http://') || url.startsWith('https://')
}

function stripPercentEncoded(value: string): string {
  return value.includes('%') ? value.replace(PERCENT_ENCODED_RE, ' ') : value
}

function hasUnresolvedTemplateParam(value: string): boolean {
  return value.includes('%') && TEMPLATE_PARAM_RE.test(stripPercentEncoded(value))
}

function findTemplateParamToken(value: string): string | undefined {
  if (!value.includes('%'))
    return undefined
  return TEMPLATE_PARAM_TOKEN_RE.exec(stripPercentEncoded(value))?.[0]
}

function extractOrigin(url: string): string | undefined {
  if (!isAbsoluteUrl(url))
    return undefined
  const slash = url.indexOf('/', url.indexOf('//') + 2)
  return slash === -1 ? url : url.slice(0, slash)
}

function resolveSeverity(config: RuleSeverity | [RuleSeverity, unknown] | undefined, fallback: RuleSeverity): RuleSeverity {
  if (config == null)
    return fallback
  return Array.isArray(config) ? config[0] : config
}

function resolveOptions<Id extends keyof ValidationRuleOptions>(
  config: RulesConfig,
  id: Id,
  defaults: ValidationRuleOptions[Id],
): ValidationRuleOptions[Id] {
  const entry = config[id]
  if (Array.isArray(entry))
    return { ...defaults, ...entry[1] }
  return defaults
}

function captureSource(root?: string): string | undefined {
  const stack = new Error('source').stack
  if (!stack)
    return undefined
  const lines = stack.split('\n')
  for (let i = 4; i < lines.length; i++) {
    const line = lines[i].trim()
    if (line && !line.includes('node_modules') && !line.includes('unhead/src/')) {
      let source = line.replace(AT_PREFIX_RE, '')
      if (root) {
        const prefix = root.endsWith('/') ? root : `${root}/`
        source = source.replace(prefix, './')
      }
      return source
    }
  }
  return undefined
}

/**
 * Observe top-level values after preceding framework resolvers in the same walk.
 */
function createInputShapeObserver(): {
  resolver: PropResolver
  take: () => Record<string, unknown> | undefined
} {
  let remainingRootKeys: Set<string> | undefined
  let resolvedValues: Map<string, unknown> | undefined

  const resolver: PropResolver = (key, value) => {
    if (key === undefined) {
      if (value?.constructor === Object) {
        remainingRootKeys = new Set(Object.keys(value))
        resolvedValues = new Map()
      }
      else {
        remainingRootKeys = undefined
        resolvedValues = undefined
      }
    }
    else if (remainingRootKeys?.delete(key)) {
      resolvedValues?.set(key, value)
    }
    return value
  }

  return {
    resolver,
    take() {
      const input = resolvedValues
        ? Object.fromEntries(resolvedValues)
        : undefined
      remainingRootKeys = undefined
      resolvedValues = undefined
      return input
    },
  }
}

/**
 * Tags bots must receive in server HTML.
 *
 * Most must stay in `<head>`. JSON-LD can appear anywhere in the response.
 * Streaming SSR delivers late registrations through a DOM patch. Browsers
 * apply it. Many bots only read server HTML.
 */
const BOT_HEAD_META_NAMES = /* @__PURE__ */ new Set(['description', 'robots', 'googlebot', 'bingbot', 'slurp', 'keywords'])
const BOT_HEAD_META_EQUIVS = /* @__PURE__ */ new Set(['refresh', 'content-language'])
const BOT_HEAD_LINK_RELS = /* @__PURE__ */ new Set(['canonical', 'alternate', 'amphtml', 'prev', 'next', 'author', 'license'])
const BOT_HEAD_META_PREFIX_RE = /^(?:og|twitter|article|book|profile|fb|al|music|video|place|product):/
const JSON_LD_TYPE_RE = /^[\t\n\f\r ]*application\/ld\+json[\t\n\f\r ]*(?:;|$)/i
const REL_SEPARATOR_RE = /[\t\n\f\r ]+/
// Mirrors `BlockedLinkRels` in plugins/safe.ts: rels `useHeadSafe` strips.
const SAFE_BLOCKED_RELS = /* @__PURE__ */ new Set(['canonical', 'modulepreload', 'prerender', 'preload', 'prefetch', 'dns-prefetch', 'preconnect', 'manifest', 'pingback'])

function relTokens(value: unknown): string[] {
  return String(value || '').toLowerCase().split(REL_SEPARATOR_RE)
}

/**
 * Resolves the plugin-owned shapes `renderSSRHeadSuspenseChunk` leaves alone:
 * a `useSeoMeta` entry, and the legacy `body` prop DeprecationsPlugin rewrites.
 */
function* expandPendingTag(tag: HeadTag): Generator<HeadTag> {
  // `useHeadSafe` drops these outright, so reporting one as "a browser gets
  // it, a bot does not" would be wrong twice over.
  if (tag._safe && tag.tag === 'link' && relTokens(tag.props.rel).some(rel => SAFE_BLOCKED_RELS.has(rel)))
    return
  if (tag.props.body)
    tag.tagPosition = 'bodyClose'
  if (tag.tag !== '_flatMeta') {
    yield tag
    return
  }
  for (const props of unpackMeta(tag.props))
    yield { ...tag, tag: 'meta', props: props as unknown as HeadTag['props'] }
}

function isHiddenFromBots(tag: HeadTag, writesBodyTags: boolean): boolean {
  const props = tag.props
  // Served JSON-LD remains visible as streamed body tags.
  if (tag.tag === 'script')
    return !writesBodyTags && JSON_LD_TYPE_RE.test(String(props.type || ''))
  // Other reported tags only carry meaning from the head.
  if (tag.tagPosition?.startsWith('body'))
    return false
  switch (tag.tag) {
    case 'title':
    case 'titleTemplate':
    case 'base':
      return true
    case 'meta': {
      if (BOT_HEAD_META_NAMES.has(String(props.name || '').toLowerCase()))
        return true
      if (BOT_HEAD_META_EQUIVS.has(String(props['http-equiv'] || '').toLowerCase()))
        return true
      return BOT_HEAD_META_PREFIX_RE.test(String(props.property || props.name || '').toLowerCase())
    }
    case 'link':
      return relTokens(props.rel).some(rel => BOT_HEAD_LINK_RELS.has(rel))
    default:
      return false
  }
}

function describeTag(tag: HeadTag): string {
  const props = tag.props
  if (tag.tag === 'meta')
    return `meta[${props.property ? `property="${props.property}"` : props['http-equiv'] ? `http-equiv="${props['http-equiv']}"` : `name="${props.name}"`}]`
  if (tag.tag === 'link')
    return `link[rel="${props.rel}"]`
  if (tag.tag === 'script')
    return 'script[type="application/ld+json"]'
  return tag.tag
}

export function ValidatePlugin(options: ValidatePluginOptions = {}) {
  const ruleConfig = options.rules || {}
  const root = options.root
  const only = options.only && new Set<string>(options.only)
  const pluginKey = options.key || 'validate'
  const { minLength: inlineKeyMinLength } = resolveOptions(ruleConfig, 'large-inline-content-without-key', { minLength: 32_768 })

  function severityFor(id: ValidationRuleId, fallback: RuleSeverity): RuleSeverity {
    if (only && !only.has(id))
      return 'off'
    return resolveSeverity(ruleConfig[id] as RuleSeverity | [RuleSeverity, unknown] | undefined, fallback)
  }

  return defineHeadPlugin((head: Unhead) => {
    // Per head, not per plugin: entry indexes restart at 1 for every head, so
    // one instance shared across requests would cross-attribute their sources
    // and never release them.
    const stacks = new Map<number, string>()
    const pendingInputDiagnostics: { diagnostic: Diagnostic, entryIndex: number }[] = []
    const inputShapeObserver = createInputShapeObserver()
    head.resolvedOptions.propResolvers = [
      ...(head.resolvedOptions.propResolvers || []),
      inputShapeObserver.resolver,
    ]
    const hooks = head.hooks as any
    if (hooks?.callHook) {
      const _callHook = hooks.callHook.bind(hooks)
      let warnedAsyncHook = false
      hooks.callHook = (name: string, ...args: any[]) => {
        const result = _callHook(name, ...args)
        if (result?.then && !warnedAsyncHook && !only) {
          warnedAsyncHook = true
          console.warn(`[unhead] promise ignored: ${name}`)
        }
        return result
      }
    }

    const _push = head.push.bind(head)
    head.push = (input, opts) => {
      if ((opts as any)?.mode && severityFor('deprecated-option-mode', 'warn') !== 'off') {
        console.warn(`[unhead] "mode: '${(opts as any).mode}'" option was removed in v3. Use the appropriate createHead import (unhead/client or unhead/server) instead.`)
      }
      const source = captureSource(root)
      const active = _push(input, opts)
      if (source)
        stacks.set(active._i, source)
      const _dispose = active.dispose
      active.dispose = () => {
        stacks.delete(active._i)
        _dispose()
      }
      return active
    }

    /**
     * `replace` is for a full resolve, which recomputes every rule. Stream
     * chunks are incremental events, so they append: overwriting would drop
     * the resolve's rules, and an empty chunk would clear the snapshot
     * devtools reads.
     */
    function dispatch(rules: HeadValidationRule[], mode: 'replace' | 'append') {
      const head_ = head as any
      head_._validationRules = mode === 'replace'
        ? rules
        : [...(head_._validationRules || []), ...rules]
      if (!rules.length)
        return
      if (options.onReport) {
        options.onReport(rules)
        return
      }
      for (const rule of rules) {
        const loc = rule.source ? ` (${rule.source})` : ''
        console.warn(`[unhead] ${rule.message}${loc}`)
      }
    }

    return {
      key: pluginKey,
      hooks: {
        'ssr:streamChunk': ({ tags }) => {
          const severity = severityFor('streamed-tag-hidden-from-bots', 'warn')
          if (severity === 'off')
            return
          const rules: HeadValidationRule[] = []
          for (const pending of tags) {
            for (const tag of expandPendingTag(pending)) {
              if (!isHiddenFromBots(tag, !!head._stream?.writesBodyTags))
                continue
              const entryIndex = tag._p != null ? tag._p >> 10 : undefined
              rules.push({
                id: 'streamed-tag-hidden-from-bots',
                message: `Bots will not see ${describeTag(tag)}. It arrived after the shell, so it ships as a client patch. Register it before the shell.`,
                severity,
                source: entryIndex != null ? stacks.get(entryIndex) : undefined,
                tag,
              })
            }
          }
          dispatch(rules, 'append')
        },
        'entries:normalize': ({ entry }) => {
          const input = inputShapeObserver.take()
          if (!input || input.constructor !== Object)
            return
          const shape = inputShapeFromRuntime('head', input)
          for (const predicate of Object.values(inputShapePredicates)) {
            for (const diagnostic of predicate(shape))
              pendingInputDiagnostics.push({ diagnostic, entryIndex: entry._i })
          }
        },
        'tags:afterResolve': ({ tags }) => {
          const rules: HeadValidationRule[] = []

          function report(id: ValidationRuleId, message: string, defaultSeverity: RuleSeverity, tag?: HeadTag, inputEntryIndex?: number) {
            const severity = severityFor(id, defaultSeverity)
            if (severity === 'off')
              return
            const entryIndex = inputEntryIndex ?? (tag?._p != null ? tag._p >> 10 : undefined)
            const source = entryIndex != null ? stacks.get(entryIndex) : undefined
            rules.push({ id, message, severity, source, tag })
          }

          for (const { diagnostic, entryIndex } of pendingInputDiagnostics) {
            const severity = PREDICATE_SEVERITY[diagnostic.ruleId] ?? 'warn'
            report(diagnostic.ruleId, diagnostic.message, severity, undefined, entryIndex)
          }
          pendingInputDiagnostics.length = 0

          // Build lookup maps for cross-tag checks
          const metaByKey = new Map<string, HeadTag>()
          let canonicalHref: string | undefined
          let hasOgTags = false
          let hasTitle = false
          let hasDescription = false
          let isIndexable = true

          for (const tag of tags) {
            if (tag.tag === 'title')
              hasTitle = true

            if (tag.tag === 'meta') {
              // HTML `meta[name]` is case-insensitive; normalize for cross-tag lookups.
              const key = tag.props.property || (tag.props.name ? String(tag.props.name).toLowerCase() : undefined)
              if (key) {
                metaByKey.set(key, tag)
                if (key.startsWith('og:'))
                  hasOgTags = true
                if (key === 'description')
                  hasDescription = true
                if (key === 'robots' && String(tag.props.content ?? '').toLowerCase().includes('noindex'))
                  isIndexable = false
              }
            }

            if (tag.tag === 'link' && tag.props.rel === 'canonical')
              canonicalHref = tag.props.href
          }

          // Predicate dispatch: per-tag rules whose logic is shared with the
          // source-level eslint-plugin / CLI. Adapt each runtime tag into a
          // predicate-friendly TagInput, run every predicate, and translate
          // each Diagnostic back into a `report()` call. Cross-tag and
          // runtime-only checks (URL_META_KEYS, render-blocking, content size,
          // template-param interpolation) stay inline below.
          function emitFromPredicates(diagnostics: Diagnostic[], tag: HeadTag) {
            for (const diag of diagnostics) {
              const sev = PREDICATE_SEVERITY[diag.ruleId] ?? 'warn'
              report(diag.ruleId as ValidationRuleId, diag.message, sev, tag)
            }
          }

          // Per-tag validation
          for (const tag of tags) {
            const { props } = tag
            const metaKey = props.property || (props.name ? String(props.name).toLowerCase() : undefined)

            // Shared predicates (covers: empty-meta-content, robots-conflict,
            // viewport-user-scalable, twitter-handle-missing-at, possible-typo,
            // non-absolute-canonical, preload-missing-as, preload-font-crossorigin,
            // script-src-with-content, defer-on-module-script,
            // deprecated-prop-* via no-deprecated-props).
            const tagInput = tagInputFromRuntime(tag)
            if (tagInput) {
              for (const predicate of Object.values(tagPredicates))
                emitFromPredicates(predicate(tagInput), tag)
            }
            if (tag.tag === 'htmlAttrs' || tag.tag === 'bodyAttrs') {
              const inputShape = inputShapeFromRuntime(tag.tag, tag.props)
              for (const predicate of Object.values(inputShapePredicates))
                emitFromPredicates(predicate(inputShape), tag)
            }

            if (tag.tag === 'meta' && typeof metaKey === 'string') {
              const normalizedMetaKey = metaKey.toLowerCase()
              if (normalizedMetaKey.startsWith('twitter:') && !SLACK_TWITTER_META_NAMES.has(normalizedMetaKey))
                report('deprecated-twitter-meta', `${normalizedMetaKey} is deprecated. Use Open Graph metadata instead.`, 'warn', tag)
            }

            // === URL Validity (runtime-only: depends on URL_META_KEYS lookup) ===

            // OG/Twitter URL meta
            if (tag.tag === 'meta' && metaKey && URL_META_KEYS.has(metaKey)) {
              const content = String(props.content ?? '')
              if (content && !isAbsoluteUrl(content))
                report('non-absolute-og-url', `${metaKey} should be an absolute URL, received "${content}".`, 'warn', tag)
              if (content && SOCIAL_IMAGE_META_KEYS.has(metaKey)) {
                const unsupportedFormat = getUnsupportedSocialImageFormat(content)
                if (unsupportedFormat)
                  report('unsupported-og-image-format', `${metaKey} uses unsupported ${unsupportedFormat} image format ("${content}"). Use a widely supported format such as PNG, JPEG, or WebP for X, Facebook, Slack, and LinkedIn.`, 'warn', tag)
              }
            }

            // === Template-param interpolation (runtime-only: needs resolved string) ===

            if (tag.tag === 'meta' && metaKey) {
              const content = String(props.content ?? '')
              if (content && hasUnresolvedTemplateParam(content))
                report('unresolved-template-param', `Unresolved template param in ${metaKey}: "${content}".`, 'warn', tag)
            }

            // Title checks. `html-in-title` is shared via the HeadInputPredicate
            // path; `unresolved-template-param` and `empty-title` are
            // runtime-only (need the resolved text) so stay inline.
            if (tag.tag === 'title') {
              const titleInput = titleInputFromRuntime(tag)
              if (titleInput) {
                for (const diag of headInputPredicates['no-html-in-title'](titleInput))
                  report(diag.ruleId as ValidationRuleId, diag.message, 'warn', tag)
              }
              const text = String(tag.textContent ?? '')
              if (hasUnresolvedTemplateParam(text))
                report('unresolved-template-param', `Unresolved template param in title: "${text}".`, 'warn', tag)
              if (!text.trim())
                report('empty-title', `Title tag is empty. If using titleTemplate, ensure it produces output.`, 'warn', tag)
            }

            // === Render-blocking script (runtime-only: needs tagPosition) ===

            // Render-blocking script in head without async/defer/module
            if (tag.tag === 'script' && props.src && !props.async && !props.defer && props.type !== 'module' && (!tag.tagPosition || tag.tagPosition === 'head'))
              report('render-blocking-script', `Script "${props.src}" is render-blocking. Add "async", "defer", or use type="module" to avoid blocking the critical rendering path.`, 'warn', tag)

            // === Performance Hints ===
            // Inspired by webperf-snippets (https://webperf-snippets.nucliweb.net/)

            // Early discovery and fetch priority are independent. Keep this heuristic opt-in.
            if (tag.tag === 'link' && props.rel === 'preload' && props.fetchpriority === 'low' && props.as !== 'script')
              report('preload-fetchpriority-conflict', `This preload uses fetchpriority="low". Check whether the resource needs a higher priority.`, 'off', tag)

            const content = tag.innerHTML || tag.textContent
            if (content && (tag.tag === 'style' || (tag.tag === 'script' && !props.src && isExecutableScript(props.type)))) {
              const sizeKB = new TextEncoder().encode(content).byteLength / 1024
              if (tag.tag === 'style') {
                const { maxKB: styleMaxKB } = resolveOptions(ruleConfig, 'inline-style-size', { maxKB: 14 })
                if (sizeKB > styleMaxKB)
                  report('inline-style-size', `Inline <style> is ${sizeKB.toFixed(1)}KB — exceeds ${styleMaxKB}KB critical CSS budget. Consider moving to an external stylesheet for cacheability.`, 'info', tag)
              }
              else {
                const { maxKB: scriptMaxKB } = resolveOptions(ruleConfig, 'inline-script-size', { maxKB: 2 })
                if (sizeKB > scriptMaxKB)
                  report('inline-script-size', `Inline <script> is ${sizeKB.toFixed(1)}KB — consider moving to an external file for cacheability.`, 'info', tag)
              }
              if (content.length >= inlineKeyMinLength && !tag.key && !props.id)
                report('large-inline-content-without-key', `Large inline <${tag.tag}> has no key or ID. If it represents one logical tag, add a stable key. This skips the body read during hydration lookup.`, 'info', tag)
            }
          }

          // === Cross-tag Validation ===

          // Canonical vs og:url mismatch
          const ogUrl = metaByKey.get('og:url')
          if (canonicalHref && ogUrl?.props.content && canonicalHref !== ogUrl.props.content)
            report('canonical-og-url-mismatch', `Canonical URL "${canonicalHref}" differs from og:url "${ogUrl.props.content}".`, 'warn', ogUrl)

          // og:image without dimensions
          if (metaByKey.has('og:image') && (!metaByKey.has('og:image:width') || !metaByKey.has('og:image:height')))
            report('og-image-missing-dimensions', `og:image is set but og:image:width and/or og:image:height are missing — social platforms may not display the image.`, 'warn', metaByKey.get('og:image'))

          // OG tags without og:title or og:description
          if (hasOgTags) {
            if (!metaByKey.has('og:title'))
              report('og-missing-title', `Open Graph tags are present but og:title is missing.`, 'warn')
            if (!metaByKey.has('og:description'))
              report('og-missing-description', `Open Graph tags are present but og:description is missing.`, 'warn')
          }

          // Missing title (always warn)
          if (!hasTitle)
            report('missing-title', `Page is missing a <title> tag.`, 'warn')

          // Missing description (only when indexable)
          if (!hasDescription && isIndexable)
            report('missing-description', `Page is missing a meta description and is indexable by search engines.`, 'warn')

          // === Performance Cross-tag Checks ===
          // Inspired by webperf-snippets (https://webperf-snippets.nucliweb.net/)

          // Too many preloads compete for bandwidth
          const { max: maxPreloads } = resolveOptions(ruleConfig, 'too-many-preloads', { max: 6 })
          const preloadCount = tags.filter((t: HeadTag) => t.tag === 'link' && t.props.rel === 'preload').length
          if (preloadCount > maxPreloads)
            report('too-many-preloads', `Found ${preloadCount} preload links — more than ${maxPreloads} preloads compete for bandwidth and can hurt performance.`, 'warn')

          // Large prefetch sets may consume speculative bandwidth and cache capacity
          const { max: maxPrefetches } = resolveOptions(ruleConfig, 'too-many-prefetches', { max: 50 })
          const prefetchCount = tags.filter((t: HeadTag) => t.tag === 'link' && t.props.rel === 'prefetch').length
          if (prefetchCount > maxPrefetches)
            report('too-many-prefetches', `Found ${prefetchCount} prefetch links. The configured maximum of ${maxPrefetches} is an advisory guardrail, not a standards limit. Large speculative fetch sets can consume bandwidth and cache capacity.`, 'info')

          // Too many preconnects waste connections
          const { max: maxPreconnects } = resolveOptions(ruleConfig, 'too-many-preconnects', { max: 4 })
          const preconnectCount = tags.filter((t: HeadTag) => t.tag === 'link' && t.props.rel === 'preconnect').length
          if (preconnectCount > maxPreconnects)
            report('too-many-preconnects', `Found ${preconnectCount} preconnect links — each initiates a TCP+TLS handshake, more than ${maxPreconnects} compete for limited connections.`, 'warn')

          // Redundant dns-prefetch when preconnect exists for same origin
          const preconnectOrigins = new Set<string>()
          const dnsPrefetchTags: HeadTag[] = []
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.href) {
              if (tag.props.rel === 'preconnect')
                preconnectOrigins.add(tag.props.href)
              else if (tag.props.rel === 'dns-prefetch')
                dnsPrefetchTags.push(tag)
            }
          }
          for (const tag of dnsPrefetchTags) {
            if (preconnectOrigins.has(tag.props.href))
              report('redundant-dns-prefetch', `dns-prefetch for "${tag.props.href}" is redundant — preconnect already includes DNS resolution.`, 'info', tag)
          }

          // Preloading deferred application entries is valid. Keep priority advice opt-in.
          // Skip when the preload has fetchpriority="low" as this is a valid warmup pattern (used by useScript)
          const preloadScriptHrefs = new Map<string, HeadTag>()
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.rel === 'preload' && tag.props.as === 'script' && tag.props.href && tag.props.fetchpriority !== 'low')
              preloadScriptHrefs.set(tag.props.href, tag)
          }
          for (const tag of tags) {
            if (tag.tag === 'script' && tag.props.src && (tag.props.async || tag.props.defer)) {
              const preloadTag = preloadScriptHrefs.get(tag.props.src)
              if (preloadTag) {
                const attr = tag.props.async ? 'async' : 'defer'
                report('preload-async-defer-conflict', `Script "${tag.props.src}" is preloaded with "${attr}". Check whether early fetching is intentional.`, 'off', preloadTag)
              }
            }
          }

          // Prefetch + preload conflict (should be one or the other)
          const preloadHrefs = new Set<string>()
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.rel === 'preload' && tag.props.href)
              preloadHrefs.add(tag.props.href)
          }
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.rel === 'prefetch' && tag.props.href && preloadHrefs.has(tag.props.href))
              report('prefetch-preload-conflict', `"${tag.props.href}" has both preload and prefetch — use preload for current page resources, prefetch for future navigation.`, 'warn', tag)
          }

          // === v2 → v3 Migration Checks ===

          // Missing TemplateParamsPlugin (silent breakage — %params appear literally)
          if (!head.plugins.has('template-params')) {
            const tpTag = tags.find((t: HeadTag) => t.tag === 'templateParams')
            if (tpTag) {
              report('missing-template-params-plugin', `templateParams are set but TemplateParamsPlugin is not registered. In v3, this plugin is opt-in. Add it to createHead({ plugins: [TemplateParamsPlugin] }).`, 'warn', tpTag)
            }
            else {
              for (const t of tags) {
                const raw = t.tag === 'title' || t.tag === 'titleTemplate'
                  ? t.textContent
                  : t.tag === 'meta'
                    ? t.props.content
                    : undefined
                if (raw == null)
                  continue
                const token = findTemplateParamToken(String(raw))
                if (token) {
                  report('missing-template-params-plugin', `A template param "${token}" is used but TemplateParamsPlugin is not registered, so it renders literally. In v3, this plugin is opt-in. Add it to createHead({ plugins: [TemplateParamsPlugin] }).`, 'warn', t)
                  break
                }
              }
            }
          }

          // Missing AliasSortingPlugin (silent breakage — before:/after: priorities ignored)
          if (!head.plugins.has('aliasSorting')) {
            for (const tag of tags) {
              const p = typeof tag.tagPriority === 'string' ? tag.tagPriority : ''
              if (p.startsWith('before:') || p.startsWith('after:')) {
                report('missing-alias-sorting-plugin', `Tag priority alias "${p}" requires AliasSortingPlugin. In v3, this plugin is opt-in. Add it to createHead({ plugins: [AliasSortingPlugin] }).`, 'warn', tag)
                break
              }
            }
          }

          // `no-deprecated-props` and `numeric-tag-priority` are dispatched
          // through the per-tag shared-predicate path above (the runtime
          // adapter surfaces `tag.tagPriority` as `props.tagPriority` so the
          // predicate fires on resolved tags).

          // Too many fetchpriority="high" dilutes the signal
          const { max: maxHighPriority } = resolveOptions(ruleConfig, 'too-many-fetchpriority-high', { max: 2 })
          const highPriorityCount = tags.filter((t: HeadTag) => t.props.fetchpriority === 'high').length
          if (highPriorityCount > maxHighPriority)
            report('too-many-fetchpriority-high', `Found ${highPriorityCount} resources with fetchpriority="high". When everything is high priority, nothing is. Limit to ${maxHighPriority} for the signal to be effective.`, 'warn')

          // Duplicate resource hints (same href in multiple preload/preconnect/prefetch)
          const resourceHintsSeen = new Map<string, HeadTag>()
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.href && (tag.props.rel === 'preload' || tag.props.rel === 'prefetch' || tag.props.rel === 'preconnect')) {
              const crossoriginSuffix = tag.props.rel === 'preconnect' && 'crossorigin' in tag.props ? ':cors' : ''
              const key = `${tag.props.rel}:${tag.props.href}${crossoriginSuffix}`
              if (resourceHintsSeen.has(key))
                report('duplicate-resource-hint', `Duplicate ${tag.props.rel} for "${tag.props.href}".`, 'warn', tag)
              else
                resourceHintsSeen.set(key, tag)
            }
          }

          // charset meta should appear early in head
          // Only check on SSR where we control the render order; on the client the DOM order
          // is already set by SSR and capo weights ensure charset is placed early.
          if (head.ssr) {
            const { maxPosition: charsetMaxPos } = resolveOptions(ruleConfig, 'charset-not-early', { maxPosition: 3 })
            const headElementTags = new Set(['title', 'base', 'meta', 'link', 'style', 'script', 'noscript'])
            const sortedHeadTags = tags
              .filter((t: any) => headElementTags.has(t.tag) && (!t.tagPosition || t.tagPosition === 'head'))
              .sort((a: any, b: any) => (a._w ?? 100) === (b._w ?? 100) ? (a._p ?? 0) - (b._p ?? 0) : (a._w ?? 100) - (b._w ?? 100))
            let charsetTag: HeadTag | undefined
            let charsetPosition = -1
            for (let i = 0; i < sortedHeadTags.length; i++) {
              const tag = sortedHeadTags[i]
              if (tag.tag === 'meta' && ('charset' in tag.props || tag.props['http-equiv']?.toLowerCase() === 'content-type')) {
                charsetTag = tag
                charsetPosition = i + 1
                break
              }
            }
            if (charsetTag && charsetPosition > charsetMaxPos)
              report('charset-not-early', `<meta charset> is at position ${charsetPosition} in <head>. It should be within the first ${charsetMaxPos} tags so the browser doesn't need to re-parse.`, 'warn', charsetTag)
          }

          // preload as="script" when the actual script is type="module" should use modulepreload
          const moduleScriptSrcs = new Set<string>()
          for (const tag of tags) {
            if (tag.tag === 'script' && tag.props.type === 'module' && tag.props.src)
              moduleScriptSrcs.add(tag.props.src)
          }
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.rel === 'preload' && tag.props.as === 'script' && tag.props.href && moduleScriptSrcs.has(tag.props.href))
              report('preload-not-modulepreload', `"${tag.props.href}" is a module script but uses rel="preload". Use rel="modulepreload" instead to also trigger module parsing.`, 'warn', tag)
          }

          // Preconnect missing crossorigin for origins that serve CORS resources
          const corsOrigins = new Set<string>()
          const preconnectCorsOrigins = new Set<string>()
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.href && 'crossorigin' in tag.props) {
              const origin = extractOrigin(tag.props.href)
              if (origin) {
                corsOrigins.add(origin)
                if (tag.props.rel === 'preconnect')
                  preconnectCorsOrigins.add(origin)
              }
            }
          }
          for (const tag of tags) {
            if (tag.tag === 'link' && tag.props.rel === 'preconnect' && tag.props.href && !('crossorigin' in tag.props)) {
              const origin = extractOrigin(tag.props.href)
              // Skip if a CORS preconnect already exists for this origin (intentional dual connection pool)
              if (origin && corsOrigins.has(origin) && !preconnectCorsOrigins.has(origin))
                report('preconnect-missing-crossorigin', `Preconnect to "${tag.props.href}" is missing "crossorigin" but CORS resources are loaded from this origin. Without it, the browser opens a separate connection for CORS requests.`, 'warn', tag)
            }
          }

          // Meta tags rendered after the crawler byte limit (default 1MB)
          // Social crawlers (Facebook, Twitter) only parse the first ~1MB of HTML.
          // Large inline styles can push SEO/OG meta tags past this limit.
          const { maxBytes: crawlerMaxBytes } = resolveOptions(ruleConfig, 'meta-beyond-1mb', { maxBytes: 1_048_576 })
          let byteOffset = 0
          for (const tag of tags) {
            if (tag.tagPosition && tag.tagPosition !== 'head')
              continue
            // Estimate rendered tag size
            const props = Object.entries(tag.props)
              .filter(([, v]) => v !== false && v != null)
              .map(([k, v]) => v === true || v === '' ? ` ${k}` : ` ${k}="${v}"`)
              .join('')
            const content = tag.innerHTML || tag.textContent || ''
            // <tag props>content</tag> + newline
            const tagSize = `<${tag.tag}${props}>${content}</${tag.tag}>\n`.length
            byteOffset += tagSize
            if (byteOffset > crawlerMaxBytes && tag.tag === 'meta') {
              const key = tag.props.property || tag.props.name || 'unknown'
              report(
                'meta-beyond-1mb',
                `Meta tag "${key}" is rendered ~${(byteOffset / 1024).toFixed(0)}KB into <head>, beyond the ${(crawlerMaxBytes / 1_048_576).toFixed(0)}MB crawler parsing limit. Social crawlers (Facebook, Twitter) may not see it. Use \`tagPriority\` to promote it, or configure a custom \`tagWeight\` to reorder tags for bot requests.`,
                'warn',
                tag,
              )
            }
          }

          // Store rules on the head instance for devtools integration
          dispatch(rules, 'replace')
        },
      },
    }
  }, pluginKey)
}
