import { createServer } from 'node:http'
import { createHead, prepareTemplate, transformHtmlTemplate } from '../../packages/unhead/src/server'

const requests: string[] = []
const template = `<html><head><base href="/old/"><script src="/bootstrap.js"></script><script>window.inlineRan = true</script><link rel="stylesheet" href="/page.css"><style>body { background-color: rgb(1, 2, 3) }</style><!--before--><meta http-equiv="content-security-policy" content="script-src 'self'"><!--after--></head><body><a href="page">Page</a></body></html>`
const server = createServer((req, res) => {
  if (req.url === '/requests') {
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify(requests))
    return
  }
  if (req.url?.endsWith('.js') || req.url?.endsWith('.css')) {
    requests.push(req.url)
    res.setHeader('Content-Type', req.url.endsWith('.js') ? 'text/javascript' : 'text/css')
    res.end(req.url.endsWith('.js') ? 'window.externalRan = true' : 'body { color: rgb(4, 5, 6) }')
    return
  }
  const head = createHead({ disableDefaults: true })
  if (req.url !== '/control') {
    head.push({
      base: { href: '/new/' },
      meta: [{ 'http-equiv': 'content-security-policy', 'content': 'script-src \'none\'; style-src \'none\'' }],
    })
  }
  res.setHeader('Content-Type', 'text/html')
  res.end(transformHtmlTemplate(head, req.url === '/prepared' ? prepareTemplate(template) : template))
})
server.listen(0, '127.0.0.1', () => console.log(server.address()))
