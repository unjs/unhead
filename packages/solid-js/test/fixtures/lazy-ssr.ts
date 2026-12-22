import type { LazyAppName } from './lazy-app'
import { generateHydrationScript, renderToString } from '@solidjs/web'
import { createComponent } from 'solid-js'
import { createHead, renderSSRHead, UnheadContext } from '../../src/server'
import { createFixture } from './lazy-app'

// Loads through a Vite SSR server, so `solid-js` resolves to its server build here
export function renderApp(name: LazyAppName) {
  const head = createHead({ disableDefaults: true })
  const App = createFixture().apps[name]
  const html = renderToString(() => createComponent(UnheadContext, {
    value: head,
    get children() {
      return createComponent(App, {})
    },
  }))
  return { html, headTags: renderSSRHead(head).headTags, hydrationScript: generateHydrationScript() }
}
