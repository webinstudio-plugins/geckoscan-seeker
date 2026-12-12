import assert from 'node:assert/strict'
import test from 'node:test'
import { once } from 'node:events'
import { server } from '../src/server.ts'
import worker from '../src/worker.ts'
import vercel from '../../api/index.ts'

test('public Node listener, Worker and Vercel use the same health contract', async (t) => {
  const listener = server('')
  listener.listen(0, '127.0.0.1')
  t.after(() => {
    listener.close()
  })
  await once(listener, 'listening')
  const address = listener.address()
  assert.ok(address && typeof address !== 'string')
  const health = new Request('http://127.0.0.1:' + address.port + '/health')
  for (const r of await Promise.all([worker.fetch(health, {}), vercel.fetch(health), fetch(health)])) {
    assert.equal(r.status, 200)
    const body = await r.json()
    assert.equal(body.ok, true)
    assert.equal(body.attribution, 'Powered by CoinGecko API')
    assert.ok(['public', 'pro'].includes(body.source))
  }
  const bad = new Request('http://127.0.0.1:' + address.port + '/v1/scan/not-a-mint')
  for (const r of await Promise.all([worker.fetch(bad, {}), vercel.fetch(bad), fetch(bad)])) assert.equal(r.status, 400)
})
