import { createServer } from 'node:http'
import { createService } from './service.ts'
import { pathToFileURL } from 'node:url'

export function server(key = process.env.COINGECKO_PRO_API_KEY) {
  const handle = createService({ key, certificate: process.env.ANDROID_CERT_SHA256 })
  return createServer(async (req, res) => {
    try {
      const request = new Request('http://localhost' + (req.url ?? '/'), { method: req.method })
      const response = await handle(request, req.socket.remoteAddress)
      res.writeHead(response.status, Object.fromEntries(response.headers))
      res.end(await response.text())
    } catch {
      res.writeHead(400, { 'content-type': 'application/json' })
      res.end('{"error":"Invalid request."}')
    }
  })
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const host = process.env.HOST ?? '127.0.0.1'
  const port = Number(process.env.PORT ?? 8787)
  server().listen(port, host, () => console.log('GeckoScan proxy listening on ' + host + ' port ' + port))
}
