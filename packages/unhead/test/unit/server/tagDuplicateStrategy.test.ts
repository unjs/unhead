import { describe } from 'vitest'
import { renderSSRHead } from '../../../src/server'
import { createServerHeadWithContext } from '../../util'

describe('tagDuplicateStrategy', () => {
  it('basic', async () => {
    const head = createServerHeadWithContext()
    head.push({
      htmlAttrs: {
        'data-layout': 'base',
      },
    })
    head.push({
      htmlAttrs: {
        'data-page': 'page',
        'tagDuplicateStrategy': 'merge',
      },
    })

    const { htmlAttrs } = renderSSRHead(head)
    expect(htmlAttrs).toMatchInlineSnapshot(
      `" data-layout="base" data-page="page""`,
    )
  })

  it('class / style merge', async () => {
    const head = createServerHeadWithContext()
    head.push({
      htmlAttrs: {
        class: 'html-doc',
        style: 'color: red;',
      },
    })
    head.push({
      htmlAttrs: {
        style: 'background: green;',
        class: 'my-specific-page',
        tagDuplicateStrategy: 'merge',
      },
    })

    const { htmlAttrs } = renderSSRHead(head)
    expect(htmlAttrs).toMatchInlineSnapshot(
      `" class="html-doc my-specific-page" style="color:red;background:green""`,
    )
  })

  it('class / style null', async () => {
    const head = createServerHeadWithContext()
    head.push({
      htmlAttrs: {
        class: 'html-doc',
        lang: 'en',
        style: 'color: red;',
      },
    })
    head.push({
      htmlAttrs: {
        class: null,
        style: null,
      },
    })

    const { htmlAttrs } = renderSSRHead(head)
    expect(htmlAttrs).toMatchInlineSnapshot(`" lang=\"en\""`)
  })

  it('bodyAttrs class / style null', async () => {
    const head = createServerHeadWithContext()
    head.push({
      bodyAttrs: {
        'class': 'body-doc',
        'style': 'margin: 0;',
        'data-theme': 'dark',
      },
    })
    head.push({
      bodyAttrs: {
        class: null,
        style: null,
      },
    })

    const { bodyAttrs } = renderSSRHead(head)
    expect(bodyAttrs).toMatchInlineSnapshot(`" data-theme=\"dark\""`)
  })

  it('class / style merge after null', async () => {
    const head = createServerHeadWithContext()
    head.push({
      htmlAttrs: {
        class: null,
        style: null,
      },
    })
    head.push({
      htmlAttrs: {
        class: 'my-specific-page',
        style: 'background: green;',
      },
    })

    const { htmlAttrs } = renderSSRHead(head)
    expect(htmlAttrs).toMatchInlineSnapshot(`" class=\"my-specific-page\" style=\"background:green\""`)
  })
})
