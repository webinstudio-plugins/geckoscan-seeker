import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { assetLinks } from '../proxy/src/assetlinks.ts'
import { matchesRelease, signer, getJson } from '../public/verification.js'
import { featured, isMint } from '../public/shared.js'
import { featured as native } from '../shared/tokens.ts'

test('only the same Android statement with the exact release identity verifies', () => {
  const payload = assetLinks(signer)
  const [statement] = payload
  assert.equal(matchesRelease(payload), true)
  for (const other of [
    null,
    {},
    [null],
    [],
    assetLinks('0'.repeat(64)),
    [{ ...statement, relation: [] }],
    [{ ...statement, relation: 'delegate_permission/common.handle_all_urls' }],
    [{ ...statement, target: { ...statement.target, package_name: 'com.example.different' } }],
    [{ ...statement, target: { ...statement.target, namespace: 'web' } }],
    [{ ...statement, target: { ...statement.target, sha256_cert_fingerprints: signer } }],
    // A matching package in one statement and certificate in another do not verify.
    [assetLinks('0'.repeat(64))[0], { ...statement, target: { ...statement.target, package_name: 'other' } }],
  ])
    assert.equal(matchesRelease(other), false)
})

test('live checks require HTTP 200 JSON without redirects or browser credentials', async (t) => {
  const original = globalThis.fetch
  t.after(() => {
    globalThis.fetch = original
  })
  let response
  globalThis.fetch = async (url, options) => {
    assert.equal(url, '/health')
    assert.equal(options.redirect, 'error')
    assert.equal(options.cache, 'no-store')
    assert.equal(options.credentials, 'omit')
    return response
  }
  response = Response.json({ ok: true, source: 'pro' })
  assert.deepEqual(await getJson('/health'), { ok: true, source: 'pro' })
  for (response of [new Response('{}'), Response.json({}, { status: 302 }), Response.json({}, { status: 503 })]) {
    await assert.rejects(getJson('/health'), { status: response.status })
  }
})

test('browser mints match the Android picks and each local logo has a file', async () => {
  assert.deepEqual(featured, native)
  const html = await readFile(new URL('../public/index.html', import.meta.url), 'utf8')
  const buttons = [...html.matchAll(/data-symbol="(\w+)"><img src="([^"]+)"/g)]
  assert.deepEqual(
    buttons.map((m) => m[1]),
    ['SKR', 'SOL', 'JUP', 'BONK', 'WIF'],
  )
  for (const [, symbol, src] of buttons) {
    const item = native.find((token) => token.symbol === symbol)
    assert.equal(isMint(item.mint), true)
    assert.ok((await readFile(new URL('../public' + src, import.meta.url))).length > 0)
  }
  for (const bad of ['SOL', '1'.repeat(33), '0'.repeat(44), 'https://example.org/', '<script>']) {
    assert.equal(isMint(bad), false)
  }
})
