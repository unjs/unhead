import type { CompileTransformOptions } from './CompileTransform'
import type { InlineScriptTransformOptions, MinifyTransformOptions } from './MinifyTransform'
import type { ServerOnlyCrawlerTagsOptions } from './ServerOnlyCrawlerTags'
import type { TreeshakeServerComposablesOptions } from './TreeshakeServerComposables'
import type { UseSeoMetaTransformOptions } from './UseSeoMetaTransform'

export interface BaseTransformerTypes {
  sourcemap?: boolean
  filter?: {
    exclude?: RegExp[]
    include?: RegExp[]
  }
}

export interface UnpluginOptions extends BaseTransformerTypes {
  treeshake?: TreeshakeServerComposablesOptions | false
  transformSeoMeta?: UseSeoMetaTransformOptions | false
  /**
   * Remove crawler-only tags (`og:*`, `twitter:*`, `description`, canonical,
   * JSON-LD and others) from statically analysable `useHead()` and
   * `useSeoMeta()` calls in client builds. The server still renders them.
   *
   * Disabled by default.
   */
  serverOnlyCrawlerTags?: boolean | (ServerOnlyCrawlerTagsOptions & {
    /** Filter crawler tags from client entries at runtime. Disabled by default. */
    runtime?: boolean
  })
  minify?: MinifyTransformOptions | false
  /**
   * Transpile static inline scripts to the bundler's browser target.
   *
   * Enabled by default for Vite, where the resolved `build.target` is
   * inherited automatically. Set to `false` to opt out or provide an object
   * to override the target.
   */
  transformInlineScripts?: InlineScriptTransformOptions | false
  /**
   * Compile static `useHead` and `useSeoMeta` calls of `@unhead/vue` to compiled tags in
   * server builds. A call that cannot compile stays as written. The server head
   * must come from `@unhead/vue/compiled/server`.
   *
   * An auto-imported call compiles only when `autoImports` names it. Pass an object to set it.
   *
   * Applies to a Vite build with the `@unhead/vue` bundler plugin only. Another build warns once
   * and leaves every call as written. Off by default.
   *
   * @experimental
   */
  compile?: boolean | CompileTransformOptions
}

export interface VitePluginOptions extends UnpluginOptions {
  /** Preload the lazy head runtime at low priority in production Vite HTML. Defaults to true. */
  lazyHeadPreload?: boolean
  /** Vite DevTools integration (dev-only). Enabled by default, set `false` to disable. */
  devtools?: UnheadDevtoolsOptions | false
  /** Inject ValidatePlugin in dev to surface head tag warnings in the console. Enabled by default, set `false` to disable. */
  validate?: boolean
  /**
   * @internal
   * @deprecated Pass via the `internal` second argument of `Unhead()` instead.
   * Retained as a passthrough so existing framework wrappers keep working.
   */
  _framework?: string
}

/**
 * Internal extension carrying the framework package name (e.g. `@unhead/vue`)
 * so the base bundler factory can import runtime plugins from the right path.
 * Never exposed on public option types; framework wrappers pass this via
 * the factory helpers in `./framework`.
 *
 * @internal
 */
export interface InternalFrameworkContext {
  framework?: string
}

export interface UnheadDevtoolsOptions {}
