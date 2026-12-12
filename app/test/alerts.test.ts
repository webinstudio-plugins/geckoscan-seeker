import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRule, evaluate, targetNumber } from '../src/alerts/rules'
import { SKR } from '../../shared/tokens'
import type { Quote, Snapshot } from '../../shared/model'

const start = buildRule({ mint: SKR, symbol: 'SKR', metric: 'price', direction: 'above', target: 2 })
const snapshot = (price: number | null, asOf: number): Snapshot<Quote[]> => ({
  source: 'pro',
  asOf,
  data: [{ mint: SKR, price, change: null, liquidity: 50, volume: null }],
})
test('only fires at a new crossing including equality and rearms after reset', () => {
  let rules = [start]
  for (const [t, price, fires] of [
    [1, 1, 0],
    [2, 2, 1],
    [3, 3, 0],
    [4, null, 0],
    [5, 4, 0],
    [6, 1, 0],
    [7, 2, 1],
  ] as const) {
    const next = evaluate(rules, snapshot(price, t), t)
    assert.equal(next.fired.length, fires)
    rules = next.rules
  }
})
test('stale, future, repeated or paused samples never trigger an alert', () => {
  const event = snapshot(9, 999999)
  assert.equal(evaluate([start], event, 1).fired.length, 0)
  assert.equal(evaluate([start], event, 2e6).fired.length, 0)
  for (const rule of [
    { ...start, enabled: false },
    { ...start, checkedAt: 999999 },
  ])
    assert.equal(evaluate([rule], event, 999999).fired.length, 0)
})
test('handles liquidity drops and micro-priced assets', () => {
  const rule = { ...start, metric: 'liquidity', direction: 'below', target: 100 } as const
  assert.equal(evaluate([rule], snapshot(null, 1), 1).fired.length, 1)
  assert.equal(targetNumber('0.000000000037'), 3.7e-11)
  for (const value of ['-4', '0', '1,2', 'Infinity', '0x33']) assert.equal(targetNumber(value), null)
})
