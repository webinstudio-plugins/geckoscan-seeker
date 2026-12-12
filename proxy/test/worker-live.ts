import assert from 'node:assert/strict'
import test from 'node:test'
import { unstable_dev } from 'wrangler'
import { SKR } from '../../shared/tokens.ts'
import type { Quote, Snapshot } from '../../shared/model.ts'

// Run the Worker inside workerd, where fetch compatibility differs from Node.
// No server key is required. This test uses one public upstream request.
test('workerd reaches the live public quote endpoint and caches SKR', { timeout: 60000 }, async (t) => {
  const worker = await unstable_dev('src/worker.ts', {
    config: 'wrangler.jsonc',
    ip: '127.0.0.1',
    port: 0,
    local: true,
    vars: { COINGECKO_PRO_API_KEY: '' },
    experimental: { disableExperimentalWarning: true },
  })
  t.after(() => worker.stop())
  const health = await worker.fetch('/health')
  assert.equal(health.status, 200)
  assert.equal(((await health.json()) as { source: string }).source, 'public')
  const bad = await worker.fetch('/v1/scan/not-a-mint')
  assert.equal(bad.status, 400)
  async function quote() {
    const response = await worker.fetch('/v1/quotes?mints=' + SKR)
    assert.equal(response.status, 200)
    const result = (await response.json()) as Snapshot<Quote[]>
    assert.equal(result.source, 'public')
    const item = result.data[0]
    assert.ok(item && item.mint === SKR && item.price !== null && item.price > 0)
    assert.ok(item.liquidity !== null && item.liquidity > 0)
    return result.asOf
  }
  assert.equal(await quote(), await quote())
})
