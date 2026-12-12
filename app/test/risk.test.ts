import assert from 'node:assert/strict'
import test from 'node:test'
import { assess, type Evidence } from '../../shared/risk'
import { featured, SKR, SOL, stocks } from '../../shared/tokens'
import { parseMint } from '../src/mint'

const strong: Evidence = {
  top10: 12,
  largest: 4,
  holders: 900,
  liquidity: 1e6,
  createdAt: 0,
  flow: { buys: 80, sells: 20, basis: 'trades' },
  mintAuthority: false,
  freezeAuthority: false,
  honeypot: null,
}
test('risk flags add up and clamp, with clear thresholds', () => {
  assert.equal(assess(strong).score, 0)
  assert.equal(assess({ ...strong, top10: 50 }).score, 15)
  assert.equal(assess({ ...strong, liquidity: 1000, mintAuthority: true }).level, 'Caution')
  assert.equal(
    assess({
      ...strong,
      liquidity: 5,
      top10: 93,
      createdAt: Date.now(),
      mintAuthority: true,
      freezeAuthority: true,
      flow: { buys: 2, sells: 98, basis: 'trades' },
    }).score,
    100,
  )
  assert.equal(assess({ ...strong, honeypot: true }).score, 100)
})
test('unknown values are not silently treated as low risk', () => {
  assert.equal(assess({ ...strong, flow: null }).level, 'Caution')
  assert.equal(
    assess({ ...strong, flow: null, liquidity: null, top10: null, mintAuthority: null, freezeAuthority: null }).score,
    null,
  )
})
test('only canonical Solana mints are extracted, even from requested payment URIs', () => {
  for (const token of [...featured, ...stocks]) assert.equal(parseMint(token.mint), token.mint)
  assert.equal(parseMint('solana:' + SOL + '?amount=777&spl-token=' + SKR), SKR)
  assert.equal(parseMint('https://solscan.io/token/' + SKR + '?cluster=mainnet'), SKR)
  for (const input of [
    'https://bad.example/token/' + SKR,
    'solana:https://bad.example',
    'O'.repeat(44),
    '1'.repeat(40),
    'Z'.repeat(44),
    'solana:' + SOL + '?spl-token=' + SOL + '&spl-token=' + SKR,
  ])
    assert.throws(() => parseMint(input))
})
