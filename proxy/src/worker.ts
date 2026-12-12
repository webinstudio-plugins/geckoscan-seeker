import { createService } from './service.ts'

let handle: ReturnType<typeof createService> | undefined
export default {
  fetch(request: Request, env: { COINGECKO_PRO_API_KEY?: string }) {
    handle ??= createService({ key: env.COINGECKO_PRO_API_KEY })
    return handle(request, request.headers.get('CF-Connecting-IP') ?? 'unknown')
  },
}
