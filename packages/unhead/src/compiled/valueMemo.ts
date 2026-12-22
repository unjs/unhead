import type { SSRHeadPayload } from '../types'
import type { CompiledEntry, CompiledRenderer, CompiledTagsHead, Memo, RuntimeTag } from './core'
import type { CompiledTag } from './types'
import { escapeHtml } from '../server/util/tagToString'
import { renderTags } from './core'
import { copyValue, DYNAMIC_VALUE_CLOSE, DYNAMIC_VALUE_OPEN, DYNAMIC_VALUE_RE, FLAG_CONTENT_IDENTITY } from './tags'

type EntryValues = (readonly unknown[] | undefined)[]

const DOUBLE_QUOTE_RE = /"/g
const LT_RE = /</g
const JSON_TYPE_RE = /json$|^importmap$|^speculationrules$/
const TOKEN_MARKED_RE = /\uE000(\d+)\.(\d+)\.(\d)\uE001/
const TOKEN_ENTRY_RE = /\uE000(\d+)\.(\d+)\uE001/g
// a static prefix of a closing tag or a template param next to a dynamic value
const RAW_NEIGHBOUR_RE = /<\/?[a-z]*\uE000/i
const PARAM_NEIGHBOUR_RE = /%[\w.]*\uE000/
const TITLE_PATTERN_RE = /\$\uE000/
const PARAM_UNSAFE_RE = /%|^\s|\s$/
const NOT_BLANK_RE = /\S/

const MODE_ATTR = 0
const MODE_TITLE = 1
const MODE_RAW = 2
const MODE_JSON = 3
const MODE_ROOT_ATTR = 4

function markMode(value: string, mode: number): string {
  return value.replace(TOKEN_ENTRY_RE, `${DYNAMIC_VALUE_OPEN}$1.$2.${mode}${DYNAMIC_VALUE_CLOSE}`)
}

/**
 * Runs the sequence of compiled tags through the v3 rules with tokens for its values, then
 * stores the result as text pieces. A token holds its entry position, its value
 * index, and how the place it landed in escapes.
 */
export function buildValueMemo(head: CompiledTagsHead, omitLineBreaks: boolean | undefined, renderer: CompiledRenderer, revive: (compiledTag: CompiledTag, p: number, resolve: (value: string) => string) => RuntimeTag): Memo {
  const tags: RuntimeTag[] = []
  const tp = !!head._tp
  // keyless JSON scripts whose identity holds a value, and every other identity
  const contentIds: string[] = []
  const ids = new Set<string>()
  // With a tag transform, every value of the sequence. A transform may replace the text that
  // holds one, and the tag of that text may be one that v3 omits for some values.
  const gone = head._tt ? new Set<string>() : undefined
  let unsafe = false
  let index = 0
  for (const entry of head.entries.values() as Iterable<CompiledEntry>) {
    const position = index++
    const positioned = (value: string) => value.replace(DYNAMIC_VALUE_RE, (_, valueIndex: string) => {
      gone?.add(`${position}.${valueIndex}`)
      return `${DYNAMIC_VALUE_OPEN}${position}.${valueIndex}${DYNAMIC_VALUE_CLOSE}`
    })
    entry._compiled!.forEach((compiledTag, i) => {
      const tag = revive(compiledTag, (entry._i << 10) + i, (value) => {
        unsafe ||= tp && PARAM_NEIGHBOUR_RE.test(value)
        return positioned(value)
      })
      if (compiledTag[5]! & FLAG_CONTENT_IDENTITY)
        contentIds.push(tag._d = positioned(tag._d))
      else
        ids.add(tag._d)
      tags.push(tag)
    })
  }
  const previousTemplate = head._titleTemplate
  head._titleTemplate = undefined
  const buckets: Memo['b'] = renderTags(renderer.r(tags, head), omitLineBreaks, renderer, (tag) => {
    // A tag transform can copy a value into the position of a tag. The memo has no place for
    // a tag that moves with its value, so the sequence takes the slow path.
    unsafe ||= !!tag.tagPosition?.includes?.(DYNAMIC_VALUE_OPEN)
    // The type of a script decides how v3 escapes its text. A tag transform can copy a value
    // into the type, and the memo holds text escaped for the token, so the same applies.
    unsafe ||= tag.tag === 'script' && !!tag.props.type?.includes?.(DYNAMIC_VALUE_OPEN)
    // a value is a scalar, or nested JSON in template params, which holds no dynamic value
    for (const key in tag.props) {
      if (tag.props[key]?.includes?.(DYNAMIC_VALUE_OPEN))
        tag.props[key] = markMode(tag.props[key], tag.tag === 'htmlAttrs' || tag.tag === 'bodyAttrs' ? MODE_ROOT_ATTR : MODE_ATTR)
    }
    for (const key of ['textContent', 'innerHTML']) {
      if (tag[key]?.includes?.(DYNAMIC_VALUE_OPEN)) {
        // a param expansion escapes JSON values, which a raw value would not. A `$`
        // before a title value can start a replacement pattern in the title template
        unsafe ||= !!tag.processTemplateParams || (tag.tag === 'title' && TITLE_PATTERN_RE.test(tag[key]))
        tag[key] = markMode(tag[key], tag.tag === 'title' ? MODE_TITLE : tag.tag === 'script' && JSON_TYPE_RE.test(String(tag.props.type)) ? MODE_JSON : MODE_RAW)
      }
    }
  }) as any
  for (const key in buckets) {
    const bucket = buckets[key] as string
    if (bucket.includes(DYNAMIC_VALUE_OPEN)) {
      unsafe ||= RAW_NEIGHBOUR_RE.test(bucket) || (tp && PARAM_NEIGHBOUR_RE.test(bucket))
      const pieces = buckets[key] = bucket.split(TOKEN_MARKED_RE).map((piece, i) => i % 4 ? +piece : piece)
      for (let i = 1; i < pieces.length; i += 4)
        gone?.delete(`${pieces[i]}.${pieces[i + 1]}`)
      // A token with no mode sits where the marks do not reach, such as a class Set that a
      // tag transform filled. The memo cannot fill it, so the sequence takes the slow path.
      for (let i = 0; i < pieces.length; i += 4)
        unsafe ||= (pieces[i] as string).includes(DYNAMIC_VALUE_OPEN)
    }
  }
  // a compiled title is never a `useHeadSafe()` title
  const state: Memo['s'] = { _title: head._title, _titleSafe: undefined }
  if (head._titleTemplate === undefined)
    head._titleTemplate = previousTemplate
  else
    state._titleTemplate = head._titleTemplate
  if (tp) {
    state._templateParams = head._templateParams
    state._separator = head._separator
  }
  return {
    b: buckets,
    x: unsafe,
    s: state,
    ...contentIds.length && { i: { d: contentIds, k: ids } },
    ...gone?.size && { g: [...gone].flatMap(token => token.split('.').map(Number)) },
  }
}

// Returns undefined when the value could change a v3 decision. Escaping matches
// v3: `escapeHtml` for title text, `encodeAttribute` for attributes, a `\u003C`
// escape for each `<` of JSON script text, and other raw text holds no `<`, so no closing
// tag rule applies. Raw text holds no `@import` either, which would change a style weight, and
// it does not end in a part of one that the next text could finish. Template params never reach script text, because the build
// sends a tag that opts in to the slow path. So a large payload costs one
// `includes` scan, and a regex only when it holds a `<`.
// With `InferSeoMetaPlugin` or a tag transform, a blank value takes the slow path: either may tell
// blank text from other text, as the plugin does for an image, and the memo holds a token that is never blank.
// A tag transform can also move text that takes template params into raw text, so `moved` gives raw text the param check.
function endsInImportStart(value: string): boolean {
  const tail = value.slice(-6)
  const at = tail.lastIndexOf('@')
  return at >= 0 && '@import'.startsWith(tail.slice(at))
}

function escapeValue(entryValue: unknown, mode: number, tp: boolean, transforms?: boolean, moved?: boolean): string | undefined {
  if (typeof entryValue === 'number' && entryValue && Number.isFinite(entryValue))
    return String(entryValue)
  if (typeof entryValue !== 'string' || !entryValue || entryValue === 'true')
    return
  if (mode === MODE_RAW || mode === MODE_JSON) {
    if ((moved && PARAM_UNSAFE_RE.test(entryValue)) || entryValue.includes('@import') || (mode === MODE_RAW && endsInImportStart(entryValue)))
      return
    return !entryValue.includes('<') ? entryValue : mode === MODE_JSON ? entryValue.replace(LT_RE, '\\u003C') : undefined
  }
  if ((tp && PARAM_UNSAFE_RE.test(entryValue)) || (transforms && !NOT_BLANK_RE.test(entryValue)))
    return
  const value = mode === MODE_ROOT_ATTR ? entryValue.replaceAll('&', '&amp;') : entryValue
  return mode === MODE_ATTR || mode === MODE_ROOT_ATTR
    ? value.includes('"') ? value.replace(DOUBLE_QUOTE_RE, '&quot;') : value
    : value.includes('$') ? undefined : escapeHtml(value)
}

/**
 * Restores the head fields of a memo and joins its pieces with escaped values.
 */
export function renderValueMemo(memo: Memo, head: CompiledTagsHead, transforms: boolean): SSRHeadPayload | undefined {
  const state = memo.s!
  const tp = !!state._templateParams
  const moved = tp && transforms
  transforms ||= !!head._infer
  const html: Record<string, unknown> = { ...memo.b }
  const values: EntryValues = []
  let safe = true
  for (const entry of head.entries.values() as Iterable<CompiledEntry>)
    values.push(entry._values)
  // v3 dedupes a keyless JSON script by its content, so a value that gives it the identity of another tag takes the slow path
  if (memo.i) {
    const seen: string[] = []
    for (const id of memo.i.d) {
      const resolved = id.replace(TOKEN_ENTRY_RE, (_, entry: string, index: string) => String(values[+entry]?.[+index]))
      if (memo.i.k.has(resolved) || seen.includes(resolved))
        return
      seen.push(resolved)
    }
  }
  // A title value sets the title state even when a title template hides it from the
  // HTML, so it passes the title checks either way. A value that is the whole title
  // keeps its type, as in v3.
  const resolveState = (value: any): any => {
    let whole: unknown
    const out = value?.includes?.(DYNAMIC_VALUE_OPEN) && value.replace(TOKEN_ENTRY_RE, (token: string, entry: string, index: string) => {
      const entryValue = values[+entry]?.[+index]
      safe &&= escapeValue(entryValue, MODE_TITLE, tp) !== undefined
      if (token === value)
        whole = entryValue
      return entryValue
    })
    return out ? whole ?? out : value
  }
  for (const key in html) {
    const bucket = html[key]
    if (typeof bucket !== 'string') {
      const pieces = bucket as (string | number)[]
      let out = pieces[0] as string
      for (let i = 1; i < pieces.length; i += 4) {
        const text = escapeValue(values[pieces[i] as number]?.[pieces[i + 1] as number], pieces[i + 2] as number, tp, transforms, moved)
        if (text === undefined)
          return
        out += text + (pieces[i + 3] as string)
      }
      html[key] = out
    }
  }
  // a value that left the payload still decides whether v3 keeps its tag
  for (let i = 0; memo.g && i < memo.g.length; i += 2) {
    if (escapeValue(values[memo.g[i]!]?.[memo.g[i + 1]!], MODE_ATTR, tp, true) === undefined)
      return
  }
  const title = resolveState(state._title)
  const params = copyValue(state._templateParams)
  if (params)
    params.pageTitle = resolveState(params.pageTitle)
  if (!safe)
    return
  Object.assign(head, state)
  head._title = title
  if (params)
    head._templateParams = params
  return html as unknown as SSRHeadPayload
}
