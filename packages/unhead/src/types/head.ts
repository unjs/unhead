import type { HookableCore } from 'hookable'
import type { ClientHeadHooks, DomRenderTagContext, HeadHooks, ServerHeadHooks } from './hooks'
import type { ResolvableHead } from './schema'
import type { HeadTag, ProcessesTemplateParams, ResolvesDuplicates, TagPosition, TagPriority, TemplateParams } from './tags'

/**
 * Side effects are mapped with a key and their cleanup function.
 *
 * For example, `meta:data-h-4h46h465`: () => { document.querySelector('meta[data-h-4h46h465]').remove() }
 */
export type SideEffectsRecord = Record<string, () => void>

export interface HeadEntry<Input> {
  /**
   * User provided input for the entry.
   */
  input: Input
  options?: Omit<HeadEntryOptions, 'head' | 'onRendered'>
  /**
   * Head entry index
   *
   * @internal
   */
  _i: number
  /** Sort order when it differs from the stable entry index. @internal */
  _order?: number
  /**
   * Resolved tags
   *
   * @internal
   */
  _tags?: HeadTag[]
  /**
   * Precomputed normalized tags shared across head instances (SSR default and
   * prepared init entries, prepared templates). Only used when no entry hooks,
   * tag weight overrides or entry options could observe or alter
   * normalization, see `resolveTags`.
   *
   * @internal
   */
  _precomputedTags?: HeadTag[]
  /**
   * Pending patch to apply on next render (client-only)
   * @internal
   */
  _pending?: Input
  /**
   * @internal
   */
  _o?: Input
  /** @internal */
  _streamed?: true
  /**
   * Set from the `seoMeta` entry option by a head that takes compiled tags, so the option
   * stays out of the entry options. `readEntry` reports it.
   *
   * @internal
   */
  _seoMeta?: true
}

/**
 * @experimental
 */
export interface TagTransformContext {
  /** True on the server. */
  ssr: boolean
}

export interface HeadPluginOptions extends CreateHeadOptions {
  hooks?: Record<string, (...args: any[]) => any>
  /**
   * Changes the resolved tags: dedupe, sort, the title template, and template params ran.
   * It must read nothing outside `tags` and `ctx`. The tags are copies for that render, so it
   * may change a tag in place or return a new one.
   *
   * Define the plugin with `defineTagTransform`, which adds the `tags:afterResolve` hook that runs it on
   * the full runtime. The compiled server head runs it itself, so a head stays off the full
   * runtime. It uses the server memo only when the plugin has a `memoKey`.
   *
   * @experimental
   */
  transform?: (tags: HeadTag[], ctx: TagTransformContext) => HeadTag[]
  /**
   * Lets the server memo hold the output of `transform`. With no `memoKey`, each render runs
   * the transform on the real values.
   *
   * It returns anything else the output depends on, such as the site URL, or `''` when the
   * output depends on the tags only. The server memo keys the output on it. `null` keeps the
   * memo from holding the output for that head.
   *
   * A `memoKey` states that the transform copies or drops text it did not make, and never
   * tests it. The server memo runs the transform once per sequence of compiled tags, with a
   * token in place of each dynamic value.
   *
   * @experimental
   */
  memoKey?: (ctx: TagTransformContext) => string | null
  /**
   * Frozen hook identities of a built-in plugin that the compiled server head runs natively.
   *
   * @internal
   */
  _native?: Readonly<Record<string, (...args: any[]) => any>>
  /**
   * Filter safe entries before they are streamed.
   * @internal
   */
  _filterStreamInput?: (input: ResolvableHead) => Record<string, unknown> | undefined
}

export type HeadPluginInput = HeadPluginOptions & { key: string } | (((head: Unhead) => HeadPluginOptions & { key: string }) & { key?: string })
export type HeadPlugin = HeadPluginOptions & { key: string }

/**
 * An active head entry provides an API to manipulate it.
 */
export interface ActiveHeadEntry<Input> {
  /**
   * Updates the entry with new input.
   *
   * Will first clear any side effects for previous input.
   */
  patch: (input: Input) => void
  /**
   * Dispose the entry, removing it from the active head.
   *
   * Will queue side effects for removal.
   */
  dispose: () => void
  /**
   * @internal
   */
  _i: number
}

export type PropResolver = ((key?: string, value?: any, tag?: HeadTag) => any) & {
  /**
   * Marks the resolver as the identity function for plain non-reactive JSON
   * values (strings/numbers/booleans/plain objects/arrays). When every
   * configured resolver is static, SSR init entries can use the precomputed
   * fast path (see `server/createHead.ts`).
   *
   * @internal
   */
  _static?: boolean
}

export interface CreateHeadOptions {
  document?: Document
  /**
   * Initial head input that should be added.
   *
   * Any tags here are added with low priority.
   */
  init?: (ResolvableHead | undefined | false)[]
  /**
   * Prop resolvers for tags.
   */
  propResolvers?: PropResolver[]
  /**
   * @experimental
   * Key used for window attachment during streaming SSR.
   * Allows multiple Unhead instances on the same page.
   * @default '__unhead__'
   */
  experimentalStreamKey?: string
  /**
   * @internal
   */
  _tagWeight?: (tag: HeadTag) => number
  /**
   * Returns the shared precomputed tags of an entry while they are valid, so the
   * resolve skips normalizing it. Only the server head sets it.
   * @internal
   */
  _precomputed?: (entry: HeadEntry<any>, tagWeight: (tag: HeadTag) => number, hooks: Record<string, unknown[] | undefined>) => HeadTag[] | undefined
  /**
   * Server-only content key factory so client bundles tree-shake SSR content deduplication.
   * @internal
   */
  _contentKey?: () => (tag: HeadTag) => string | undefined
}

export interface CreateServerHeadOptions extends CreateHeadOptions {
  plugins?: HeadPluginInput[]
  hooks?: Partial<ServerHeadHooks>
  /**
   * Custom tag weight function for controlling `<head>` tag ordering.
   *
   * By default, tags are sorted using CAPO weights optimised for the browser preload scanner.
   * Override this to change the ordering — for example, to prioritise SEO meta tags for bot requests.
   *
   * @example
   * ```ts
   * import { capoTagWeight } from 'unhead/server'
   *
   * createHead({
   *   tagWeight(tag) {
   *     // Promote SEO meta above styles for bots
   *     if (isBot && tag.tag === 'meta' && tag.props.property?.startsWith('og:'))
   *       return 55 // just above styles (60)
   *     return capoTagWeight(tag)
   *   }
   * })
   * ```
   */
  tagWeight?: (tag: HeadTag) => number
  /**
   * Should default important tags be skipped.
   *
   * Adds the following tags with low priority:
   * - <html lang="en">
   * - <meta charset="utf-8">
   * - <meta name="viewport" content="width=device-width, initial-scale=1">
   */
  disableDefaults?: boolean
  /**
   * Omit line breaks between rendered tags, producing a single line of output.
   *
   * Only removes the separators *between* tags; newlines inside inline
   * `<script>`/`<style>`/JSON-LD content are preserved.
   *
   * @deprecated Prefer `MinifyPlugin` from `unhead/plugins`, which minifies the
   * inline content itself (where the real bytes are) rather than only dropping
   * separators.
   */
  omitLineBreaks?: boolean
}

export interface CreateStreamableServerHeadOptions extends Omit<CreateServerHeadOptions, 'experimentalStreamKey'> {
  /**
   * Key used for window attachment during streaming SSR.
   * Allows multiple Unhead instances on the same page.
   * @default '__unhead__'
   */
  streamKey?: string
  /**
   * Request CSP nonce for the bootstrap and Unhead patch scripts.
   * Apply the same nonce to application scripts and the response CSP header.
   */
  nonce?: string
  /**
   * Set when the driver writes streamed body tags before `</body>`.
   *
   * Use `renderStreamBodyTags()` or `renderStreamEnd()` to write them.
   * `wrapStream()` enables this option automatically.
   *
   * @default false
   */
  writesBodyTags?: boolean
}

export interface CreateClientHeadOptions extends CreateHeadOptions {
  plugins?: HeadPluginInput[]
  hooks?: Partial<ClientHeadHooks>
  /**
   * Custom render function for DOM updates.
   */
  render?: (head: Unhead<any>) => boolean | void
}

export interface HeadEntryOptions extends TagPosition, TagPriority, ProcessesTemplateParams, ResolvesDuplicates {
  head?: Unhead
  /**
   * Marks the input of a `useSeoMeta` call, such as its compiled tags, so `readEntry` reports `seoMeta`.
   *
   * @experimental
   */
  seoMeta?: boolean
  /**
   * Called after unhead has finished applying DOM updates.
   *
   * Useful for synchronising external tools (e.g. analytics) with the current document head.
   *
   * Only called on the client — ignored during SSR.
   *
   * @example
   * useHead({ title: 'My Page' }, {
   *   onRendered({ renders }) {
   *     amplitude.track('Page View', { title: document.title })
   *   }
   * })
   */
  onRendered?: (ctx: { renders: DomRenderTagContext[] }) => void | Promise<void>
  /**
   * @internal
   */
  _safe?: boolean
  /**
   * @internal
   */
  _index?: number
  /**
   * Entry arrived through the server stream.
   * @internal
   */
  _streamed?: true
  /**
   * Source location for devtools tracing.
   * @internal
   */
  _source?: string
}

export type HeadRenderer<T = unknown> = (head: Unhead<any, any>) => T

export interface Unhead<Input = ResolvableHead, RenderResult = unknown> {
  /**
   * Render the head tags using the configured renderer.
   */
  render: () => RenderResult
  /**
   * Registered plugins.
   */
  plugins: Map<string, HeadPlugin>
  /**
   * The head entries.
   */
  entries: Map<number, HeadEntry<Input>>
  /**
   * Create a new head entry.
   */
  push: (entry: Input, options?: HeadEntryOptions) => ActiveHeadEntry<Input>
  /**
   * Exposed hooks for easier extension.
   */
  hooks?: HookableCore<HeadHooks>
  /**
   * Resolved options
   */
  resolvedOptions: CreateHeadOptions
  /**
   * Use a head plugin, loads the plugins hooks.
   */
  use: (plugin: HeadPluginInput) => void
  /**
   * Is it a server-side render context.
   */
  ssr: boolean
  /**
   * @internal
   */
  _entryCount: number
  /**
   * Number of entry hooks included in cached normalization.
   *
   * @internal
   */
  _h: number
  /**
   * Set after the first SSR resolve so repeated renders on the same head cache entry tags.
   *
   * @internal
   */
  _r?: true
  // client-specific (optional)
  /**
   * @internal
   */
  dirty?: boolean
  /**
   * Invalidate all entries and re-queue them for normalization.
   * @internal
   */
  invalidate?: () => void
  // dom specific runtime state
  /**
   * @internal
   */
  _dom?: DomState
  /**
   * @internal
   */
  _du?: boolean
  /**
   * Batches client pushes into one render.
   *
   * @internal
   */
  _b?: boolean
  /**
   * @internal
   */
  _scripts?: Record<string, any>
  /** @internal */
  _load?: () => Promise<void>
  /**
   * @internal
   */
  _templateParams?: TemplateParams
  /**
   * @internal
   */
  _separator?: string
  /**
   * @internal
   */
  _title?: string
  /** Safety provenance of the raw title, before title template resolution. @internal */
  _titleSafe?: boolean
  /**
   * @internal
   */
  _titleTemplate?: string
  /**
   * Per-response state for shell rendering and streamed body tags.
   *
   * @internal
   */
  _stream?: {
    shellRendered?: true
    bodyTags?: [input: ResolvableHead, safe?: boolean][]
    seen?: Set<string>
    writesBodyTags?: boolean
    nonce?: string
  }
}

export interface DomState {
  /**
   * @internal
   */
  _t: string
  /**
   * @internal
   */
  _p: SideEffectsRecord
  /**
   * @internal
   */
  _s: SideEffectsRecord
  /**
   * @internal
   */
  _e: Map<string, Element>
}
