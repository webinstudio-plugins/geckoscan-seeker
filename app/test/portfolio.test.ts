import test from 'node:test'
import assert from 'node:assert/strict'
import { positions, markToMarket } from '../src/wallet/portfolio'
import { SKR, SOL } from '../../shared/tokens'

test('aggregates SPL accounts, keeps missing marks unknown and backs out a true 24h delta', () => {
  const rows = [2, 3, 0].map((n) => ({
    parsed: { info: { mint: SKR, tokenAmount: { uiAmountString: String(n), decimals: 6 } } },
    program: 'spl-token',
    space: 165,
  }))
  const assets = positions(rows, false)
  assert.equal(assets.length, 1)
  assert.equal(assets[0]?.quantity, 5)
  assets.push({ mint: SOL, quantity: 2, native: true, extension: false, decimals: 9 })
  const data = markToMarket(assets, [{ mint: SKR, price: 3, change: 50, volume: null, liquidity: null }])
  assert.equal(data.value, 15)
  assert.equal(data.delta, 5)
  assert.equal(data.unpriced, 1)
  assert.equal(markToMarket(assets, []).delta, null)
  const manual = markToMarket(assets, [{ mint: SKR, price: 3, change: 50, volume: null, liquidity: null }], {
    [SKR]: 4,
    native: 1,
  })
  assert.equal(manual.estimated, -5)
  assert.equal(manual.covered, 1)
  assert.equal(markToMarket(assets, []).estimated, null)
})
