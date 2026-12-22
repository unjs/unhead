# Vision

Unhead is a small, fast, framework-agnostic document head and template manager for SSR and client JavaScript apps.

Keep core runtime size tiny, tree-shakeable, and fast across Vue, React, Solid, Svelte, Angular, and Nuxt.
Preserve streaming SSR, Capo.js tag sorting, deterministic deduping, and strict TypeScript types across every adapter.

## What belongs

- Smaller runtime bundles, lower CPU overhead, and cleaner tree-shaking across `packages/*`.
- Reliable `useHead()`, `useSeoMeta()`, and `useScript()` behavior across SSR, streaming SSR, and hydration.
- Compile-time transforms and Vite plugin improvements that shift work out of client runtime.
- Thin framework adapters that delegate shared logic to core.

## What to reject

- Framework-specific workarounds leaked into framework-agnostic core packages.
- New runtime dependencies or non-tree-shakeable exports that grow client bundle size.
- Changes that break SSR, streaming SSR, or hydration parity.
- Site-wide SEO crawlers, sitemaps, or robots logic that belong in downstream modules.
