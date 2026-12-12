import { createService } from './service.ts'

let handle: ReturnType<typeof createService> | undefined
export default {
  fetch(request: Request, env: { COINGECKO_PRO_API_KEY?: string; ANDROID_CERT_SHA256?: string }) {
    handle ??= createService({ key: env.COINGECKO_PRO_API_KEY, certificate: env.ANDROID_CERT_SHA256 })
    return handle(request, request.headers.get('CF-Connecting-IP') ?? 'unknown')
  },
}
