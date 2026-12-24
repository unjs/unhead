// @vitest-environment jsdom
import { useScript } from '@unhead/vue'
import { createHead } from '@unhead/vue/client'
import { createHead as createServerHead, renderSSRHead } from '@unhead/vue/server'
import { createUnhead } from 'unhead'
import { ValidatePlugin } from 'unhead/plugins'
import { createServerRenderer } from 'unhead/server'

import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { createApp, effectScope, h, ref, watch } from 'vue'
import { useDom } from '../../../unhead/test/util'

describe('vue e2e scripts', () => {
  it('dispatches plugin hooks registered on a bare createUnhead fallback registry', () => {
    const head = createUnhead(createServerRenderer())
    useScript('/fallback.js', { head, trigger: 'server' })
    let resolved = false
    head.use({
      key: 'probe',
      hooks: {
        'tags:resolve': ({ tags }) => {
          resolved = true
          tags.push({ tag: 'link', props: { rel: 'canonical', href: '/original' } })
        },
      },
    })
    head.hooks!.hook('tags:resolve', ({ tags }) => {
      tags.find(tag => tag.tag === 'link')!.attrs!.href = '/replacement'
    })
    const { headTags } = head.render()
    expect(resolved).toBe(true)
    expect(headTags).toContain('/fallback.js')
    expect(headTags).toContain('<link rel="canonical" href="/replacement">')
  })

  it('supports ValidatePlugin and idempotent unsubscribe on a bare createUnhead fallback registry', () => {
    const head = createUnhead(createServerRenderer())
    useScript('/fallback.js', { head, trigger: 'server' })
    expect(() => head.use(ValidatePlugin())).not.toThrow()

    const fn = vi.fn()
    const off1 = head.hooks!.hook('tags:resolve', fn)
    const off2 = head.hooks!.hook('tags:resolve', fn)
    const offBad = head.hooks!.hook('tags:resolve', undefined as any)
    offBad()
    off1()
    off1()
    head.render()
    expect(fn).toHaveBeenCalledOnce()
    off2()
  })

  it.each(['promise', 'callback'] as const)('keeps another consumer\'s %s trigger when a manual consumer stops', async (kind) => {
    const head = createHead({ document })
    const owner = effectScope()
    const manualOwner = effectScope()
    const pending = Promise.withResolvers<void>()
    let load!: () => void
    const script = owner.run(() => useScript('/shared-trigger.js', {
      head,
      trigger: kind === 'promise'
        ? pending.promise
        : (start) => {
            load = start
            return () => {
              load = () => {}
            }
          },
    }))!
    manualOwner.run(() => useScript('/shared-trigger.js', { head, trigger: 'manual' }))
    try {
      manualOwner.stop()
      if (kind === 'promise')
        pending.resolve()
      else
        load()
      await vi.waitFor(() => expect(script.status.value).toBe('loading'))
    }
    finally {
      owner.stop()
      manualOwner.stop()
      script.remove()
    }
  })

  it.each(['standalone', 'app context'] as const)('disposes a consumer in an %s effect scope without component warnings', (context) => {
    const head = createHead({ document })
    const scope = effectScope()
    const app = createApp({})
    app.use(head)
    const warn = vi.spyOn(console, 'warn')
    const createConsumer = () => scope.run(() => useScript('/effect-scope.js', {
      ...(context === 'standalone' ? { head } : {}),
      scope: true,
    }))!
    const script = context === 'standalone' ? createConsumer() : app.runWithContext(createConsumer)
    try {
      expect(script.signal.aborted).toBe(false)
      scope.stop()
      expect(script.signal.aborted).toBe(true)
      expect(warn).not.toHaveBeenCalled()
    }
    finally {
      scope.stop()
      script.script.remove()
      warn.mockRestore()
    }
  })

  it('loads a source-less SDK', async () => {
    const head = createHead()
    const api = { ready: true as const }
    const script = useScript({ key: 'module-sdk', loader: async () => api }, {
      head,
      trigger: 'manual',
    })

    expect(await script.load()).toBe(api)
    expect(script.status.value).toBe('loaded')
    expect(script.entry).toBeUndefined()

    if (false) {
      // @ts-expect-error source-less loaders own API resolution
      useScript({ key: 'invalid-module-sdk', loader: () => api }, { head, resolve: () => api })
    }
  })

  it('supports lifecycle-aware API resolution', () => {
    const head = createHead()
    const api = { ready: true as const, method: (value: string) => value.length }
    let resolverSignal!: AbortSignal
    const script = useScript('//resolve-api.js', {
      head,
      trigger: 'manual',
      resolve: ({ signal, waitFor }) => {
        resolverSignal = signal
        return waitFor(resolve => resolve(api))
      },
    })

    const checkInference = async () => {
      const inferred: typeof api = await script.load()
      inferred.method('ok')
    }
    type Loaded = Awaited<ReturnType<typeof script.load>>
    expectTypeOf<Loaded>().toEqualTypeOf<typeof api>()
    const notAny: 0 extends (1 & Loaded) ? never : true = true
    void checkInference
    void notAny
    expect(resolverSignal).toBeInstanceOf(AbortSignal)
  })

  it('does not mutate caller-owned options', () => {
    const dom = useDom()
    const head = createHead({ document: dom.window.document })
    const options = {
      eventContext: { caller: true },
      head,
      trigger: 'manual' as const,
    }
    const original = { ...options }
    const app = createApp({
      setup() {
        useScript('//immutable-options.js', options)
        return () => h('div')
      },
    })

    app.mount(dom.window.document.createElement('div'))

    expect(options).toEqual(original)
    app.unmount()
  })

  it('multiple active promise handles', async () => {
    const dom = useDom()
    const head = createHead({
      document: dom.window.document,
    })

    const isTrigger1Active = ref(false)
    const trigger1 = new Promise<void>((resolve) => {
      watch(isTrigger1Active, (val) => {
        if (val) {
          resolve()
        }
      })
    })

    const isTrigger2Active = ref(false)
    const trigger2 = new Promise<void>((resolve) => {
      watch(isTrigger2Active, (val) => {
        if (val) {
          resolve()
        }
      })
    })

    const { status } = useScript({
      src: '//duplicate.script',
    }, {
      // leaving the page will stop the trigger from activating
      trigger: trigger1,
      head,
    })

    const { status: status2, _triggerPromises } = useScript({
      src: '//duplicate.script',
    }, {
      // leaving the page will stop the trigger from activating
      trigger: trigger2,
      head,
    })

    // two promises pending
    expect(_triggerPromises).toMatchInlineSnapshot(`
      [
        Promise {},
        Promise {},
      ]
    `)

    // trigger using the first promise
    isTrigger1Active.value = true
    // wait next tick
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        resolve()
      }, 25)
    })

    // both should be loaded
    expect(status.value).toEqual('loading')
    expect(status2.value).toEqual('loading')
  })

  it('ref trigger', async () => {
    const dom = useDom()
    const head = createHead({
      document: dom.window.document,
    })

    const isTrigger1Active = ref(false)
    const isTrigger2Active = ref(false)

    const { status } = useScript({
      src: '//duplicate.script',
    }, {
      // leaving the page will stop the trigger from activating
      trigger: isTrigger1Active,
      head,
    })

    const { status: status2, _triggerPromises } = useScript({
      src: '//duplicate.script',
    }, {
      // leaving the page will stop the trigger from activating
      trigger: isTrigger2Active,
      head,
    })

    // two promises pending
    expect(_triggerPromises).toMatchInlineSnapshot(`
      [
        Promise {},
        Promise {},
      ]
    `)

    // trigger using the first promise
    isTrigger1Active.value = true
    // wait next tick
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        resolve()
      }, 25)
    })

    // both should be loaded
    expect(status.value).toEqual('loading')
    expect(status2.value).toEqual('loading')
  })

  it('getter function trigger', async () => {
    const dom = useDom()
    const head = createHead({
      document: dom.window.document,
    })

    const shouldLoad = ref(false)

    const { status, _triggerPromises } = useScript({
      src: '//getter-trigger.script',
    }, {
      // getter function like () => shouldLoad.value
      trigger: () => shouldLoad.value,
      head,
    })

    // promise pending
    expect(_triggerPromises).toMatchInlineSnapshot(`
      [
        Promise {},
      ]
    `)

    expect(status.value).toEqual('awaitingLoad')

    // trigger by setting the ref
    shouldLoad.value = true
    // wait next tick
    await new Promise<void>((resolve) => {
      setTimeout(() => {
        resolve()
      }, 25)
    })

    expect(status.value).toEqual('loading')
  })

  it('respects useScript privacy controls - #293', async () => {
    const head = createServerHead()
    const script = useScript({
      src: 'https://s.kk-resources.com/leadtag.js',
      async: true,
      crossorigin: false,
    }, {
      head,
    })
    const ssr = renderSSRHead(head)
    expect(ssr.headTags.replace('>', '').split(' ').sort()).toMatchInlineSnapshot(`
      [
        "<meta",
        "as="script">",
        "charset="utf-8"
      <meta",
        "content="width=device-width,",
        "fetchpriority="low"",
        "href="https://s.kk-resources.com/leadtag.js"",
        "initial-scale=1">
      <link",
        "name="viewport"",
        "referrerpolicy="no-referrer"",
        "rel="preload"",
      ]
    `)
    script.remove()
  })
  it('respects useScript privacy controls', async () => {
    const head = createServerHead()
    const script = useScript({
      src: 'https://s.kk-resources.com/leadtag.js',
      crossorigin: 'use-credentials',
      referrerpolicy: 'no-referrer-when-downgrade',
    }, {
      head,
    })
    const ssr = renderSSRHead(head)
    expect(ssr.headTags.replace('>', '').split(' ').sort()).toMatchInlineSnapshot(`
      [
        "<meta",
        "as="script">",
        "charset="utf-8"
      <meta",
        "content="width=device-width,",
        "crossorigin="use-credentials"",
        "fetchpriority="low"",
        "href="https://s.kk-resources.com/leadtag.js"",
        "initial-scale=1">
      <link",
        "name="viewport"",
        "referrerpolicy="no-referrer-when-downgrade"",
        "rel="preload"",
      ]
    `)
    script.remove()
  })

  it('disposes the correct onLoaded callback when handles are removed out of order', async () => {
    const dom = useDom()
    const head = createHead({
      document: dom.window.document,
    })

    const calls: string[] = []
    let offFirst!: () => void
    let offSecond!: () => void

    const el = dom.window.document.createElement('div')
    const app = createApp({
      setup() {
        const script = useScript({
          src: '//ordered-callbacks.js',
        }, {
          trigger: 'manual',
          head,
        })
        offFirst = script.onLoaded(() => {
          calls.push('first')
        }) as unknown as () => void
        offSecond = script.onLoaded(() => {
          calls.push('second')
        }) as unknown as () => void
        return () => h('div')
      },
    })
    app.mount(el)

    // dispose out of order: index-based cleanup spliced a stale index here,
    // removing `first` but leaving `second` registered
    offFirst()
    offSecond()

    const script = (head as any)._scripts['//ordered-callbacks.js']
    script.input.onload(new Event('load'))
    await script._loadPromise

    // both handles disposed, so neither callback should fire
    expect(calls).toEqual([])
  })

  it('forwards keyed callback options to core', async () => {
    const dom = useDom()
    const head = createHead({ document: dom.window.document })
    const calls: string[] = []
    const el = dom.window.document.createElement('div')
    const app = createApp({
      setup() {
        const script = useScript({ src: '//vue-keyed.js' }, { trigger: 'manual', head })
        script.onLoaded(() => {
          calls.push('first')
        }, { key: 'shared' })
        script.onLoaded(() => {
          calls.push('second')
        }, { key: 'shared' })
        return () => h('div')
      },
    })
    app.mount(el)

    const script = (head as any)._scripts['//vue-keyed.js']
    script.input.onload(new Event('load'))
    await script._loadPromise

    expect(calls).toEqual(['first'])
    app.unmount()
  })

  it('setupTriggerHandler race condition: old scope disposal should not abort new scope trigger', async () => {
    const dom = useDom()
    const head = createHead({
      document: dom.window.document,
    })

    // simulate a first page visit: component uses useScript with a trigger that never resolves
    // and the user navigates away before interacting
    const el1 = dom.window.document.createElement('div')
    const app1 = createApp({
      setup() {
        useScript({
          src: '//race-condition-script.js',
        }, {
          trigger: new Promise(() => {}), // never resolves
          head,
        })
        return () => h('div')
      },
    })
    app1.mount(el1)

    const script = (head as any)._scripts['//race-condition-script.js']
    expect(script.status).toBe('awaitingLoad')
    expect(script._triggerAbortController).toBeTruthy()

    const { resolve: resolveTrigger2, promise: trigger2 } = Promise.withResolvers<void>()

    // simulate client-side navigation: the new page mounts BEFORE the old page unmounts
    const el2 = dom.window.document.createElement('div')
    const app2 = createApp({
      setup() {
        useScript({
          src: '//race-condition-script.js',
        }, {
          trigger: trigger2,
          head,
        })
        return () => h('div')
      },
    })
    app2.mount(el2)

    expect(script.status).toBe('awaitingLoad')

    app1.unmount()

    // the user interacts on the new page, resolving `trigger2`
    resolveTrigger2()
    await new Promise<void>(resolve => setTimeout(resolve, 0))

    // as `trigger2` is now resolved, we expect `script.load()` to have been called
    expect(script.status).toBe('loading')
  })
})
