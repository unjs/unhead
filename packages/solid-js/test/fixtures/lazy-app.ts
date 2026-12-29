import type { JSX } from '@solidjs/web'
import type { Component } from 'solid-js'
import type { UseHeadInput } from 'unhead/types'
import { dynamic } from '@solidjs/web'
import { createComponent, createEffect, createSignal, getOwner, onSettled, runWithOwner, Show, untrack } from 'solid-js'
import { useHead } from '../../src'

// Components without JSX, so one source runs with the server and the client builds of Solid.
// `Div` renders an element that hydration claims through its `_hk` key.
const Div = dynamic(() => 'div', { static: true })

function el(id: string, children: () => JSX.Element) {
  return createComponent(Div, {
    id,
    get children() {
      return children()
    },
  })
}

// Solid forbids `onCleanup` inside `onSettled`, so the entry belongs to the component owner.
function useHeadWhenSettled(input: UseHeadInput) {
  const owner = getOwner()
  onSettled(() => {
    runWithOwner(owner, () => useHead(input))
  })
}

// `createComponent` picks the keyed overload of `Show`, so this names the plain one
const PlainShow = Show as Component<{ when: boolean, fallback: JSX.Element, children: JSX.Element }>

function when(condition: () => boolean, fallback: string, Child: Component) {
  return createComponent(PlainShow, {
    get when() {
      return condition()
    },
    fallback,
    get children() {
      return createComponent(Child, {})
    },
  })
}

// Fresh state for each render, so the server and the client start from the same values
export function createFixture() {
  const [title, setTitle] = createSignal('One')
  const [showChild, setShowChild] = createSignal(true)
  const [page, setPage] = createSignal<'first' | 'next'>('first')
  const [mounted, setMounted] = createSignal(false)

  const Child: Component = () => {
    useHead({ meta: [{ name: 'child', content: 'yes' }] })
    return el('child', () => 'child')
  }

  const NextPage: Component = () => {
    useHead({ title: 'Next page' })
    useHeadWhenSettled({ meta: [{ name: 'next-mounted', content: 'yes' }] })
    return el('next', () => 'next')
  }

  const ClientChild: Component = () => {
    useHead({ meta: [{ name: 'client-child', content: 'yes' }] })
    return el('client-child', () => 'client child')
  }

  const apps = {
    Home: () => {
      useHead({ title: 'Home', meta: [{ name: 'description', content: 'desc' }] })
      return el('home', () => 'home')
    },
    Signal: () => {
      const entry = useHead({ title: untrack(title) })
      createEffect(title, value => entry.patch({ title: value }))
      return el('signal', () => title())
    },
    Getter: () => {
      useHead({ title: () => title() })
      return el('getter', () => 'getter')
    },
    Parent: () => {
      useHead({ title: 'Parent' })
      return el('parent', () => when(showChild, 'gone', Child))
    },
    MountPush: () => {
      useHeadWhenSettled({ meta: [{ name: 'mounted', content: 'yes' }] })
      return el('mount-push', () => 'x')
    },
    ShowAfterMount: () => {
      onSettled(() => {
        setMounted(true)
      })
      return el('show-after-mount', () => when(mounted, 'waiting', ClientChild))
    },
    Navigation: () => {
      useHead({ title: 'First page' })
      return el('navigation', () => when(() => page() === 'next', 'first', NextPage))
    },
  } satisfies Record<string, Component>

  return { apps, setTitle, setShowChild, setPage }
}

export type LazyAppName = keyof ReturnType<typeof createFixture>['apps']
