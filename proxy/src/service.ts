import { markets, pnl, quotes, scan } from '../../shared/market.ts'
import { getJson, publicRead } from '../../shared/http.ts'
import { attribution, attributionUrl, MarketError, type Feed, type Read, type Source } from '../../shared/model.ts'
import { isMint } from '../../shared/tokens.ts'
import { assess } from '../../shared/risk.ts'
import { assetLinks } from './assetlinks.ts'

type Item = { body: unknown; time: number; expires: number }
type Config = {
  key?: string
  certificate?: string
  now?: () => number
  upstream?: Read
  budget?: number
}

function trim<K, V>(map: Map<K, V>, limit: number) {
  while (map.size > limit) {
    const first = map.keys().next()
    if (first.done) return
    map.delete(first.value)
  }
}

class Traffic {
  windows = new Map<string, { end: number; used: number }>()
  take(ip: string, cost: number, limit: number, now: number) {
    let window = this.windows.get(ip)
    if (!window || now >= window.end) {
      window = { used: 0, end: now + 60_000 }
      this.windows.set(ip, window)
      trim(this.windows, 4000)
    }
    if (window.used + cost > limit) throw new MarketError(429, 'Rate limit reached. Retry in one minute.')
    window.used += cost
  }
}

export function createService(config: Config = {}) {
  const key = config.key?.trim()
  const source: Source = key ? 'pro' : 'public'
  const now = config.now ?? Date.now
  const cache = new Map<string, Item>()
  const pending = new Map<string, Promise<Item>>()
  const visitors = new Traffic(),
    global = new Traffic()
  // Only domain-specific routes below construct paths. Never forward a client URL or headers.
  const readFromProvider: Read =
    config.upstream ??
    (key
      ? (path) =>
          getJson('https://pro-api.coingecko.com/api/v3' + path, {
            'x-cg-pro-api-key': key,
            Accept: 'application/json',
          })
      : publicRead)
  async function load(path: string, seconds: number): Promise<Item> {
    const prior = cache.get(path)
    if (prior && prior.expires > now()) return prior
    const active = pending.get(path)
    if (active) return active
    global.take('provider', 1, config.budget ?? (key ? 380 : 26), now())
    const task = (async () => {
      const body = await readFromProvider(path, seconds)
      const time = now()
      const value = { body, time, expires: time + seconds * 1000 }
      // Do not keep raw wallet history in the market cache.
      if (!path.startsWith('/onchain/wallets/')) {
        cache.set(path, value)
        trim(cache, 160)
      }
      return value
    })()
    pending.set(path, task)
    try {
      return await task
    } finally {
      pending.delete(path)
    }
  }

  return async function handle(request: Request, ip = 'unknown'): Promise<Response> {
    function json(body: unknown, status = 200) {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json; charset=utf-8',
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
      }
      if (status === 429) headers['Retry-After'] = '60'
      if (status === 405) headers.Allow = 'GET'
      return new Response(JSON.stringify(body), { status, headers })
    }
    try {
      if (request.method !== 'GET') throw new MarketError(405, 'GET requests only.')
      const { pathname, searchParams, search } = new URL(request.url)
      if (request.url.length > 1500) throw new MarketError(400, 'Request too long.')
      visitors.take(ip, pathname.startsWith('/v1/scan/') ? 6 : 1, 90, now())
      if (pathname === '/.well-known/assetlinks.json' && !search && config.certificate)
        return json(assetLinks(config.certificate))
      if (pathname === '/health') return json({ ok: true, source, attribution, link: attributionUrl })
      if (search && pathname !== '/v1/quotes') throw new MarketError(400, 'Unexpected parameters.')
      let data: unknown
      // A cached quote must keep its original observation time, even on
      // the first response while the upstream request is still settling.
      let asOf = Infinity
      const read: Read = async (path, seconds) => {
        const hit = await load(path, seconds)
        if (seconds <= 60) asOf = Math.min(asOf, hit.time)
        return hit.body
      }
      const parts = pathname.split('/')
      const action = parts[2],
        id = parts[3] ?? ''
      if (pathname === '/v1/quotes') {
        if (searchParams.size !== 1 || !searchParams.has('mints')) throw new MarketError(400, 'Supply mints once.')
        data = await quotes((searchParams.get('mints') ?? '').split(','), read)
      } else if (parts.length === 4 && parts[1] === 'v1' && action === 'scan') {
        const report = await scan(id, read, source, now())
        data = { ...report, risk: assess(report, now()) }
      } else if (
        parts.length === 4 &&
        parts[1] === 'v1' &&
        action === 'markets' &&
        ['trending', 'new', 'featured', 'rwa'].includes(id)
      ) {
        data = await markets(id as Feed, read, source)
      } else if (parts.length === 4 && parts[1] === 'v1' && action === 'pnl' && isMint(id)) {
        if (source !== 'pro') throw new MarketError(503, 'Wallet PnL needs a Pro proxy.')
        data = await pnl(id, read)
      } else throw new MarketError(404, 'Unknown endpoint.')
      return json({ data, source, asOf: Number.isFinite(asOf) ? asOf : now(), attribution, link: attributionUrl })
    } catch (err) {
      // No request headers, stack, raw responses or upstream exceptions are reflected.
      if (err instanceof MarketError) return json({ error: err.message }, err.status)
      return json({ error: 'Could not load market data.' }, 502)
    }
  }
}
