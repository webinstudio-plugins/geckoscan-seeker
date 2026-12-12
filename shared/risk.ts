import type { Flow, Security, Value } from './model.ts'

export type Evidence = Security & { liquidity: Value; createdAt: Value; flow: Flow | null }
export type Signal = { name: string; points: number; reason: string; missing: boolean }
export type Assessment = {
  score: Value
  level: 'Lower' | 'Caution' | 'High' | 'Limited'
  signals: Signal[]
  observed: number
  summary: string
}

// Points describe trading hazards. They are neither a probability nor advice to trade.
export function assess(input: Evidence, now = Date.now()): Assessment {
  const signals: Signal[] = []
  function add(name: string, points: number, reason: string, missing = false) {
    signals.push({ name, points, reason, missing })
  }
  const liq = input.liquidity
  if (liq === null) add('Liquidity', 15, 'Total DEX liquidity is unavailable.', true)
  else if (liq < 10_000) add('Liquidity', 25, 'Very little liquidity. Even a small sale can move the price.')
  else if (liq < 50_000) add('Liquidity', 19, 'Thin liquidity can make it hard to exit.')
  else if (liq < 250_000) add('Liquidity', 10, 'Larger trades may move this market.')
  else add('Liquidity', 0, 'Reported liquidity exceeds the thin-market cutoff.')

  const days = input.createdAt === null ? null : (now - input.createdAt) / 86400000
  if (days === null || days < 0) add('Pool age', 8, 'The top pool has no reliable creation date.', true)
  else if (days < 1) add('Pool age', 15, 'The top pool is less than a day old.')
  else if (days < 7) add('Pool age', 10, 'The top pool has less than a week of trading history.')
  else if (days < 30) add('Pool age', 4, 'The top pool opened within the past month.')
  else add('Pool age', 0, 'The top pool has traded for at least a month.')

  const pct = input.top10
  if (pct === null) add('Ownership', 12, 'Top holder concentration is unavailable.', true)
  else if (pct >= 70) add('Ownership', 20, 'Ten accounts hold at least 70% of the supply.')
  else if (pct >= 50) add('Ownership', 15, 'Ten accounts hold at least half the supply.')
  else if (pct >= 25) add('Ownership', 7, 'Ten accounts hold at least a quarter of the supply.')
  else add('Ownership', 0, 'The top ten hold under a quarter of supply.')

  const mint = input.mintAuthority,
    freeze = input.freezeAuthority
  if (mint === null) add('Mint', 8, 'Mint authority status is unknown.', true)
  else add('Mint', mint ? 15 : 0, mint ? 'The mint authority can create more tokens.' : 'Mint authority is disabled.')
  if (freeze === null) add('Freeze', 8, 'Freeze authority status is unknown.', true)
  else
    add(
      'Freeze',
      freeze ? 15 : 0,
      freeze ? 'The freeze authority can restrict transfers.' : 'Freeze authority is disabled.',
    )

  const count = input.flow ? input.flow.buys + input.flow.sells : 0
  if (!input.flow || count < 5) add('Sell pressure', 5, 'Too few recent trades to measure selling pressure.', true)
  else {
    const ratio = input.flow.sells / count
    add(
      'Sell pressure',
      ratio >= 0.75 ? 10 : ratio >= 0.6 ? 5 : 0,
      ratio >= 0.6 ? 'Sales account for most recent trades.' : 'Sales are below 60% of recent trades.',
    )
  }
  const observed = signals.filter((s) => !s.missing).length
  if (input.honeypot === true) add('Honeypot', 100, 'The data provider flagged a potential honeypot.')
  const score =
    observed < 2 && !input.honeypot
      ? null
      : Math.min(
          100,
          signals.reduce((n, s) => n + s.points, 0),
        )
  const level = score === null ? 'Limited' : score >= 60 ? 'High' : score >= 25 || observed < 6 ? 'Caution' : 'Lower'
  const leading = [...signals].sort((a, b) => b.points - a.points).find((s) => s.points > 0)
  const summary =
    score === null
      ? 'Too little information for a score. Check the mint and pool.'
      : (leading?.reason ?? 'No major flags in these checks. Losses are still possible.')
  return { score, level, signals, observed, summary }
}
