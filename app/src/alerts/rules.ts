import type { Quote, Snapshot, Value } from '../../../shared/model'
import { isMint } from '../../../shared/tokens'

export type Metric = 'price' | 'liquidity'
export type Direction = 'above' | 'below'
export type Rule = {
  id: string
  mint: string
  symbol: string
  metric: Metric
  direction: Direction
  target: number
  enabled: boolean
  last: Value
  checkedAt: number
  firedAt: number
  inside: boolean
}
export type NewRule = Pick<Rule, 'mint' | 'symbol' | 'metric' | 'direction' | 'target'>
export function buildRule(input: NewRule, now = Date.now()): Rule {
  if (!isMint(input.mint) || !Number.isFinite(input.target) || input.target <= 0)
    throw new Error('Enter a positive USD target.')
  return {
    ...input,
    id: input.mint + '-' + input.metric + '-' + input.direction + '-' + input.target,
    enabled: true,
    last: null,
    checkedAt: 0,
    firedAt: 0,
    inside: false,
  }
}
export function evaluate(rules: Rule[], snapshot: Snapshot<Quote[]>, now = Date.now()) {
  const fired: Rule[] = []
  if (!Number.isFinite(snapshot.asOf) || now - snapshot.asOf > 120000 || snapshot.asOf - now > 60000) {
    return { rules, fired, stale: true }
  }
  const next = rules.map((rule) => {
    if (!rule.enabled || snapshot.asOf <= rule.checkedAt) return rule
    const value = snapshot.data.find((q) => q.mint === rule.mint)?.[rule.metric]
    if (value == null || !Number.isFinite(value) || value < 0) return rule
    const inside = rule.direction === 'above' ? value >= rule.target : value <= rule.target
    const changed = { ...rule, last: value, checkedAt: snapshot.asOf, inside }
    if (inside && !rule.inside) {
      changed.firedAt = now
      fired.push(changed)
    }
    return changed
  })
  return { rules: next, fired, stale: false }
}
export function targetNumber(value: string) {
  if (!/^(?:\d+\.?\d*|\.\d+)(?:e-\d{1,2})?$/i.test(value.trim())) return null
  const amount = Number(value)
  return !Number.isFinite(amount) || amount <= 0 ? null : amount
}
