import { createService } from '../proxy/src/service.ts'

const handle = createService({ key: process.env.COINGECKO_PRO_API_KEY, certificate: process.env.ANDROID_CERT_SHA256 })

export default {
  fetch(request: Request) {
    const url = new URL(request.url)
    if (url.searchParams.has('path') && url.pathname.startsWith('/v1/')) {
      url.searchParams.delete('path')
      request = new Request(url.toString(), request)
    }
    return handle(request, request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown')
  },
}
