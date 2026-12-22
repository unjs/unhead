import type {
  ResolvableTitleTemplate as _ResolvableTitleTemplate,
  Base,
  BodyAttributesWithoutEvents,
  BodyEvents,
  DataKeys,
  HeadEntryOptions,
  HtmlAttributes,
  Link,
  LinkHttpEvents,
  MaybeArray,
  MaybeEventFnHandlers,
  MetaFlat,
  Noscript,
  ResolvableHead,
  ResolvableTemplateParams,
  SchemaAugmentations,
  Script,
  ScriptHttpEvents,
  Stringable,
  Style,
  Unhead,
  UnheadMeta,
} from 'unhead/types'
import type { CSSProperties, Plugin, Ref } from 'vue'
import type { HeadInput, TitleTag } from './head-input'
import type { ResolvableArray, ResolvableProperties, ResolvableValue } from './util'

export interface HtmlAttr extends Omit<HtmlAttributes, 'class' | 'style'> {
  /**
   * The class global attribute is a space-separated list of the case-sensitive classes of the element.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/class
   */
  class?: MaybeArray<ResolvableValue<Stringable> | Record<string, ResolvableValue<boolean>>>
  /**
   * The style attribute contains CSS styling declarations to be applied to the element.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/style
   */
  style?: MaybeArray<ResolvableValue<Stringable> | ResolvableProperties<CSSProperties>>
}

export interface BodyAttr extends Omit<BodyAttributesWithoutEvents, 'class' | 'style'> {
  /**
   * The class global attribute is a space-separated list of the case-sensitive classes of the element.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/class
   */
  class?: MaybeArray<ResolvableValue<Stringable> | Record<string, ResolvableValue<boolean>>>
  /**
   * The style attribute contains CSS styling declarations to be applied to the element.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Global_attributes/style
   */
  style?: MaybeArray<ResolvableValue<Stringable> | ResolvableProperties<CSSProperties>>
}

export type ResolvableTitle = ResolvableValue<Stringable> | TitleTag
export type ResolvableTitleTemplate = _ResolvableTitleTemplate | Ref<string>
export type ResolvableBase = DistributeResolvable<Base, SchemaAugmentations['base']>
type DistributeResolvable<T, Aug> = T extends any ? ResolvableProperties<T & Aug> : never
type DistributeResolvableWithEvents<T, Aug, Events> = T extends any
  ? T extends Events
    ? ResolvableProperties<Omit<T, keyof Events> & Aug> & MaybeEventFnHandlers<Events>
    : ResolvableProperties<T & Aug>
  : never
export type ResolvableLink = DistributeResolvableWithEvents<Link, SchemaAugmentations['link'], LinkHttpEvents>
export type ResolvableMeta = DistributeResolvable<UnheadMeta, SchemaAugmentations['meta']>
export type ResolvableStyle = ResolvableProperties<Style & DataKeys & SchemaAugmentations['style']>
export type ResolvableScript = DistributeResolvableWithEvents<Script, SchemaAugmentations['script'], ScriptHttpEvents>
export type ResolvableNoscript = ResolvableProperties<Noscript & DataKeys & SchemaAugmentations['noscript']>
export type ResolvableHtmlAttributes = ResolvableProperties<HtmlAttr & DataKeys & SchemaAugmentations['htmlAttrs']>
export type ResolvableBodyAttributes = ResolvableProperties<BodyAttr & DataKeys & SchemaAugmentations['bodyAttrs']> & MaybeEventFnHandlers<BodyEvents>

export interface ReactiveHead {
  /**
   * The `<title>` HTML element defines the document's title that is shown in a browser's title bar or a page's tab.
   * It only contains text; tags within the element are ignored.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/title
   */
  title?: ResolvableTitle
  /**
   * Generate the title from a template.
   */
  titleTemplate?: ResolvableTitleTemplate
  /**
   * Variables used to substitute in the title and meta content.
   */
  templateParams?: ResolvableProperties<ResolvableTemplateParams>
  /**
   * The `<base>` HTML element specifies the base URL to use for all relative URLs in a document.
   * There can be only one <base> element in a document.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/base
   */
  base?: ResolvableBase
  /**
   * The `<link>` HTML element specifies relationships between the current document and an external resource.
   * This element is most commonly used to link to stylesheets, but is also used to establish site icons
   * (both "favicon" style icons and icons for the home screen and apps on mobile devices) among other things.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/link#attr-as
   */
  link?: ResolvableArray<ResolvableLink>
  /**
   * The `<meta>` element represents metadata that cannot be expressed in other HTML elements, like `<link>` or `<script>`.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/meta
   */
  meta?: ResolvableArray<ResolvableMeta>
  /**
   * The `<style>` HTML element contains style information for a document, or part of a document.
   * It contains CSS, which is applied to the contents of the document containing the `<style>` element.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/style
   */
  style?: ResolvableArray<(ResolvableStyle | string)>
  /**
   * The `<script>` HTML element is used to embed executable code or data; this is typically used to embed or refer to JavaScript code.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/script
   */
  script?: ResolvableArray<(ResolvableScript | string)>
  /**
   * The `<noscript>` HTML element defines a section of HTML to be inserted if a script type on the page is unsupported
   * or if scripting is currently turned off in the browser.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/noscript
   */
  noscript?: ResolvableArray<(ResolvableNoscript | string)>
  /**
   * Attributes for the `<html>` HTML element.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/html
   */
  htmlAttrs?: ResolvableHtmlAttributes
  /**
   * Attributes for the `<body>` HTML element.
   *
   * @see https://developer.mozilla.org/en-US/docs/Web/HTML/Element/body
   */
  bodyAttrs?: ResolvableBodyAttributes
}

export type UseHeadOptions = Omit<HeadEntryOptions, 'head'> & { head?: Pick<VueHeadClient<any>, 'push' | 'ssr' | 'use'> }

export type UseHeadInput<_Deprecated = never> = HeadInput<ReactiveHead>
export type UseSeoMetaInput = ResolvableProperties<MetaFlat> & { title?: ReactiveHead['title'], titleTemplate?: ReactiveHead['titleTemplate'] }
/**
 * Client heads accept core-resolvable input by default. Pass Vue reactive input
 * through useHead(), which owns dependency tracking and lifecycle cleanup.
 */
export type VueHeadClient<I = ResolvableHead, R = unknown> = Unhead<I, R> & Plugin
