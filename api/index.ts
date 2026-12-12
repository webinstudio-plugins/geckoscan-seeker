import { createService } from '../proxy/src/service.ts'

const handle = createService({ key: process.env.COINGECKO_PRO_API_KEY })

export default {
  fetch(request: Request) {
    return handle(request, request.headers.get('x-vercel-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown')
  },
}
