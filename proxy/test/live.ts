import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { server } from '../src/server.ts'
import { featured } from '../../shared/tokens.ts'
import type { Scan, Row, Snapshot } from '../../shared/model.ts'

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
    return payload.data
  }
  for (const { mint, symbol } of featured.slice(0, 5)) {
    const data = await verify<Scan>('/v1/scan/' + mint)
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
    const rows = await verify<Row[]>('/v1/markets/' + feed)
    assert.ok(rows.some((row) => row.price !== null))
    if (feed === 'rwa' || feed === 'featured') assert.ok(rows.some((row) => row.reference !== null))
    console.log(feed, rows.length, 'rows')
  }
})
