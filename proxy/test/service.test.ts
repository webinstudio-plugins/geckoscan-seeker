import assert from 'node:assert/strict'
import test from 'node:test'
import { createService } from '../src/service.ts'
import { SKR, SOL, USDC } from '../../shared/tokens.ts'
import { activityFor, num, security, clean, imageUrl } from '../../shared/parse.ts'
import { assess } from '../../shared/risk.ts'
import { scan } from '../../shared/market.ts'
import type { Read } from '../../shared/model.ts'

const req = (path: string) => new Request('https://proxy.example' + path)
const quotePath = '/v1/quotes?mints=' + SKR
const prices = {
  data: {
    attributes: {
      token_prices: { [SKR]: '0.001' },
      h24_price_change_percentage: { [SKR]: '-0.12' },
      total_reserve_in_usd: { [SKR]: '100000' },
      h24_volume_usd: { [SKR]: null },
    },
  },
}
const pool = {
  attributes: { address: SOL, name: 'SOL / SKR', reserve_in_usd: '11500', transactions: { h1: { buys: 7, sells: 4 } } },
  relationships: { base_token: { data: { id: 'solana_' + SOL } }, quote_token: { data: { id: 'solana_' + SKR } } },
}
test('allowlist, mint validation, methods and no arbitrary URLs', async () => {
  let count = 0
  const handle = createService({
    upstream: async () => {
      count++
      return {}
    },
  })
  for (const path of [
    '/bad',
    '/v1/scan/123',
    '/v1/scan/' + SKR + '?url=https://example.org',
    '/v1/markets/arbitrary',
    '/v1/quotes?mints=' + SKR + '&mints=' + SOL,
    '/v1/quotes?mints=' + Array(25).fill(SOL).join(','),
    '/v1/scan/' + SKR + '%2F..',
  ]) {
    assert.ok((await handle(req(path))).status >= 400)
  }
  assert.equal((await handle(new Request('https://proxy.example/health', { method: 'POST' }))).status, 405)
  assert.equal(count, 0)
})
test('only exposes Digital Asset Links for the publisher-configured signing certificate', async () => {
  const url = '/.well-known/assetlinks.json'
  assert.equal((await createService()(req(url))).status, 404)
  const handle = createService({ certificate: 'e7'.repeat(32) })
  const r = await handle(req(url))
  assert.equal(r.status, 200)
  assert.match(r.headers.get('content-type')!, /^application\/json/)
  const [statement] = await r.json()
  assert.equal(statement.target.package_name, 'com.webinstudio.geckoscan')
  assert.deepEqual(statement.target.sha256_cert_fingerprints, [Array(32).fill('E7').join(':')])
  assert.equal((await handle(req(url + '?certificate=untrusted'))).status, 400)
  assert.equal((await createService({ certificate: 'wrong' })(req(url))).status, 502)
})
test('coalesces concurrent requests and respects cache TTL and numeric zero', async () => {
  let time = 0,
    count = 0
  const handle = createService({
    now: () => time,
    upstream: async () => {
      count++
      return prices
    },
  })
  const responses = await Promise.all([handle(req(quotePath)), handle(req(quotePath))])
  assert.equal(count, 1)
  assert.deepEqual((await responses[0].json()).data[0], {
    mint: SKR,
    price: 0.001,
    change: -0.12,
    volume: null,
    liquidity: 100000,
  })
  time = 29999
  assert.equal((await (await handle(req(quotePath))).json()).asOf, 0)
  time = 30001
  await handle(req(quotePath))
  assert.equal(count, 2)
  assert.equal(num('0'), 0)
  assert.equal(num(''), null)
  assert.equal(num('Infinity'), null)
})
test('limits per client, caps upstream misses and withholds upstream details', async () => {
  const handle = createService({
    budget: 1,
    upstream: async () => {
      throw new Error('private upstream diagnostic')
    },
  })
  assert.doesNotMatch(await (await handle(req(quotePath))).text(), /private upstream/)
  assert.equal((await handle(req(quotePath), 'other')).status, 429)
  for (let n = 0; n < 90; n++) await handle(req('/health'), 'tester')
  assert.equal((await handle(req('/health'), 'tester')).status, 429)
  assert.equal((await handle(req('/health'), 'different')).status, 200)
})
test('a cached quote retains its observation time across slow network requests', async () => {
  let time = 500
  const handle = createService({
    now: () => time,
    upstream: async () => {
      time += 800
      return prices
    },
  })
  const initial = await (await handle(req(quotePath))).json()
  time += 2000
  const cached = await (await handle(req(quotePath))).json()
  assert.equal(initial.asOf, 1300)
  assert.equal(initial.asOf, cached.asOf)
})
test('uses the requested asset direction and excludes old trades', () => {
  const now = Date.now()
  const buy = {
    attributes: {
      to_token_address: SKR,
      from_token_address: SOL,
      kind: 'sell',
      block_timestamp: new Date(now).toISOString(),
    },
  }
  const old = { attributes: { from_token_address: SKR, block_timestamp: new Date(now - 3600001).toISOString() } }
  assert.deepEqual(activityFor(SKR, { data: [buy, old] }, pool, now), {
    flow: { buys: 1, sells: 0, basis: 'trades' },
    trades: [{ side: 'buy', at: now, usd: null }],
  })
  assert.deepEqual(activityFor(SKR, null, pool, now), { flow: { buys: 4, sells: 7, basis: 'hour' }, trades: [] })
})
test('reports the Android risk assessment and bounded USD fills without leaking raw trades', async () => {
  const now = Date.now()
  const trades = Array.from({ length: 105 }, (_, i) => ({
    attributes: {
      from_token_address: SKR,
      to_token_address: SOL,
      kind: 'buy',
      block_timestamp: new Date(now - 100_000 + 1000 * i).toISOString(),
      volume_in_usd: String(i + 0.25),
      tx_from_address: 'private wallet data',
    },
  }))
  const paths: string[] = []
  const handle = createService({
    key: 'test-value',
    now: () => now,
    upstream: async (path) => {
      paths.push(path)
      if (path.includes('/token_price/')) return prices
      if (path.includes('/pools?')) return { data: [pool] }
      if (path.endsWith('/trades')) return { data: trades }
      if (path.endsWith('/info')) return { data: { attributes: { is_honeypot: true } } }
      return {}
    },
  })
  const r = await handle(req('/v1/scan/' + SKR))
  assert.equal(r.status, 200)
  const raw = await r.text()
  assert.doesNotMatch(raw, /private wallet data|tx_from_address/)
  const { data } = JSON.parse(raw)
  assert.equal(paths.length, 6)
  assert.equal(data.trades.length, 10)
  assert.deepEqual(data.trades[0], { side: 'sell', usd: 99.25, at: now - 1000 })
  assert.deepEqual(data.flow, { buys: 0, sells: 100, basis: 'trades' })
  assert.deepEqual(data.risk, assess(data, now))
  assert.equal(data.risk.score, 100)
})
test('rejects unrelated, malformed and future trades and preserves USD zero', () => {
  const now = Date.now()
  const fill = (volume: unknown, t = now, mint = SKR) => ({
    attributes: { to_token_address: mint, volume_in_usd: volume, block_timestamp: new Date(t).toISOString() },
  })
  const data = [fill(0), fill(-2), fill('NaN'), fill(50, now + 61000), fill(10, now, SOL), {}]
  const report = activityFor(SKR, { data }, pool, now)
  assert.deepEqual(
    report.trades.map((trade) => trade.usd),
    [0, null, null],
  )
  assert.equal(report.flow?.buys, 3)
  assert.deepEqual(activityFor(SKR, null, null, now), { flow: null, trades: [] })
})
test('handles incomplete token information without inventing data', async () => {
  const read: Read = async (path) => {
    if (path.includes('/token_price/')) return prices
    if (path.endsWith('/info'))
      return { data: { attributes: { address: SKR, symbol: 'S\u202eKR', mint_authority: 'no' } } }
    if (path.includes('pools?')) return { data: [pool] }
    throw new Error('optional feed missing')
  }
  const result = await scan(SKR, read, 'pro')
  assert.equal(result.mintAuthority, false)
  assert.equal(result.freezeAuthority, null)
  assert.equal(result.top10, null)
  assert.equal(result.symbol, 'SKR')
  assert.deepEqual(result.partial, ['chart', 'holders', 'trades'])
  assert.deepEqual(result.trades, [])
  assert.equal(result.flow?.sells, 7)
  assert.equal(imageUrl('http://user.tracking/abc'), null)
  assert.equal(clean('a\u0000b', ''), 'ab')
  assert.equal(security({}, { holders: Array(10).fill({ percentage: '7.5' }) }).top10, 75)
})
test('prefers an active SOL/USDC pair to a dormant pool or a lookalike symbol', async () => {
  const dormant = { ...pool, attributes: { ...pool.attributes, transactions: { h1: { buys: 0, sells: 0 } } } }
  const lookalike = { ...pool, attributes: { ...pool.attributes, address: SKR, name: 'SOL / USDC' } }
  const active = {
    attributes: { ...pool.attributes, address: USDC, name: 'SOL / USDC' },
    relationships: { ...pool.relationships, quote_token: { data: { id: 'solana_' + USDC } } },
  }
  const paths: string[] = []
  const result = await scan(
    SOL,
    async (path) => {
      paths.push(path)
      if (path.includes('/pools?')) return { data: [dormant, lookalike, active] }
      if (path.includes('/token_price/')) return prices
      return {}
    },
    'public',
  )
  assert.deepEqual(
    result.pools.map((p) => p.address),
    [USDC, SKR, SOL],
  )
  assert.ok(paths.some((p) => p.endsWith('/pools/' + USDC + '/trades')))
  assert.ok(paths.some((p) => p.includes('/pools/' + USDC + '/ohlcv/')))
})
test('sends the key only to the fixed origin and never reflects it', async (t) => {
  const original = global.fetch
  const marker = 'test-value'
  const handle = createService({ key: marker })
  const requests: string[] = []
  t.after(() => {
    global.fetch = original
  })
  global.fetch = async (url, init) => {
    requests.push(String(url))
    assert.equal(new Headers(init?.headers).get('x-cg-pro-api-key'), marker)
    assert.equal(init?.redirect, 'error')
    return Response.json({ ...prices, unrelated: marker })
  }
  const response = await handle(req(quotePath))
  assert.equal(response.status, 200)
  assert.equal((await response.text()).includes(marker), false)
  assert.equal(new URL(requests[0]!).origin, 'https://pro-api.coingecko.com')
  assert.equal(requests[0]?.includes(marker), false)
})
