import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { server } from '../src/server.ts'
import { featured } from '../../shared/tokens.ts'
import type { Pnl, Quote, Scan, Row, Snapshot } from '../../shared/model.ts'

test('live Pro proxy returns Solana assessments and market segments', { timeout: 140000 }, async (t) => {
  assert.ok(process.env.COINGECKO_PRO_API_KEY, 'A server-side CoinGecko Pro key is required for this opt-in test.')
  const instance = server()
  instance.listen(0, '127.0.0.1')
  t.after(() => {
    instance.close()
  })
  await once(instance, 'listening')
  const address = instance.address()
  assert.ok(address && typeof address !== 'string')
  const base = 'http://127.0.0.1:' + address.port
  async function verify<T>(path: string) {
    const response = await fetch(base + path)
    const raw = await response.text()
    assert.equal(raw.includes(process.env.COINGECKO_PRO_API_KEY!), false, 'Credential matched a response')
    assert.equal(response.status, 200, 'Unexpected response for ' + path)
    const payload = JSON.parse(raw) as Snapshot<T>
    assert.equal(payload.source, 'pro')
    return payload
  }
  for (const { mint, symbol } of featured.slice(0, 5)) {
    const { data } = await verify<Scan>('/v1/scan/' + mint)
    assert.equal(data.mint, mint)
    assert.ok(data.price !== null && data.price > 0)
    assert.ok(data.pools.length > 0)
    assert.ok(data.candles.length > 0)
    assert.ok(data.flow)
    assert.ok(data.liquidity !== null)
    assert.ok(data.top10 !== null || symbol === 'SOL')
    console.log(
      symbol,
      'checked',
      data.pools.length,
      'pools,',
      data.candles.length,
      'candles, trade source',
      data.flow.basis,
      'missing',
      data.partial,
    )
  }
  for (const feed of ['featured', 'trending', 'new', 'rwa']) {
    const { data: rows } = await verify<Row[]>('/v1/markets/' + feed)
    assert.ok(rows.some((row) => row.price !== null))
    if (feed === 'rwa' || feed === 'featured') assert.ok(rows.some((row) => row.reference !== null))
    console.log(feed, rows.length, 'rows')
  }
  const mints = featured.slice(0, 5).map((token) => token.mint)
  const path = '/v1/quotes?mints=' + mints.join(',')
  const fresh = await verify<Quote[]>(path)
  const cached = await verify<Quote[]>(path)
  assert.deepEqual(fresh.data.map((quote) => quote.mint), mints)
  assert.ok(fresh.data.every((q) => q.price !== null && q.price > 0 && q.liquidity !== null && q.liquidity > 0))
  assert.deepEqual(cached, fresh)
  console.log('Confirmed price, liquidity and cache timestamps for', mints.length, 'mints')

  // The disposable public test account from the mainnet emulator run.
  // A new wallet normally has no trades. Do not assume it owns anything.
  const { data: history } = await verify<Pnl>('/v1/pnl/GNGGgntrXKEKEd8j7JW36oXYwcGX2zV3i8uMdZ39N8GB')
  assert.ok(Array.isArray(history.tokens))
  for (const value of [history.realized, history.unrealized, history.count]) {
    assert.ok(value === null || Number.isFinite(value))
  }
  console.log('Checked the wallet PnL response schema for Fake Wallet')
})
