import { isMint } from './tokens.ts'
import type { Flow, Pool, Security, Trade, Value } from './model.ts'

type RecordValue = Record<string, unknown>
export const record = (x: unknown): RecordValue =>
  x && typeof x === 'object' && !Array.isArray(x) ? (x as RecordValue) : {}
export const array = (x: unknown): unknown[] => (Array.isArray(x) ? x : [])
export function num(x: unknown): Value {
  if (typeof x !== 'number' && (typeof x !== 'string' || !/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x.trim())))
    return null
  const value = Number(x)
  return Number.isFinite(value) ? value : null
}
export function clean(x: unknown, fallback: string, max = 42) {
  return typeof x === 'string'
    ? x
        .replace(/[\x00-\x1f\x7f-\x9f\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, '')
        .trim()
        .slice(0, max) || fallback
    : fallback
}
export function imageUrl(x: unknown) {
  return typeof x === 'string' &&
    /^https:\/\/(?:coin-images\.coingecko\.com|assets\.coingecko\.com|assets\.geckoterminal\.com)\//i.test(x) &&
    x.length < 420
    ? x
    : null
}
const flag = (value: unknown) =>
  value === 'yes' || value === true ? true : value === 'no' || value === false ? false : null
export const attrs = (item: unknown) => record(record(item).attributes)
export const details = (item: unknown) => attrs(record(item).data)
export function related(item: unknown, key: string) {
  return clean(record(record(record(record(item).relationships)[key]).data).id, '', 60).replace(/^solana_/, '')
}
export function toPool(item: unknown): Pool | null {
  const a = attrs(item)
  if (!isMint(a.address)) return null
  const date = Date.parse(clean(a.pool_created_at, ''))
  return {
    address: a.address,
    dex: related(item, 'dex') || 'DEX',
    pair: clean(a.name, 'Pool', 36),
    createdAt: Number.isFinite(date) ? date : null,
    volume: num(record(a.volume_usd).h24),
    reserve: num(a.reserve_in_usd),
  }
}
export function security(info: RecordValue, top: RecordValue): Security {
  const distribution = record(info.holders)
  const holders = array(top.holders)
    .slice(0, 10)
    .map((h) => num(record(h).percentage))
  const summed =
    holders.length === 10 && holders.every((p) => p !== null)
      ? holders.reduce<number>((sum, v) => sum + (v ?? 0), 0)
      : null
  const concentration = num(record(distribution.distribution_percentage).top_10) ?? summed
  return {
    mintAuthority: flag(info.mint_authority),
    freezeAuthority: flag(info.freeze_authority),
    honeypot: flag(info.is_honeypot),
    holders: num(distribution.count),
    top10: concentration === null ? null : Math.min(100, Math.max(0, concentration)),
    largest: holders[0] ?? null,
  }
}
// Classify relative to the requested mint, even when it is the pool's quote asset.
// Keep the original hourly sample for scoring. Only publish the latest 10 fills
// and never pass a provider's wallet addresses or transaction data to a client.
export function activityFor(
  mint: string,
  response: unknown,
  pool: unknown,
  now: number,
): { flow: Flow | null; trades: Trade[] } {
  const trades: Trade[] = []
  for (const trade of array(record(response).data).slice(0, 100)) {
    const t = attrs(trade)
    const at = Date.parse(clean(t.block_timestamp, ''))
    if (!Number.isFinite(at) || at < now - 3600000 || at > now + 60000) continue
    const side = t.to_token_address === mint ? 'buy' : t.from_token_address === mint ? 'sell' : null
    if (!side) continue
    const usd = num(t.volume_in_usd)
    trades.push({ at, side, usd: usd !== null && usd >= 0 ? usd : null })
  }
  if (trades.length) {
    const buys = trades.filter((t) => t.side === 'buy').length
    return {
      flow: { buys, sells: trades.length - buys, basis: 'trades' },
      trades: trades.sort((a, b) => b.at - a.at).slice(0, 10),
    }
  }
  const hour = record(record(attrs(pool).transactions).h1)
  const b = num(hour.buys),
    s = num(hour.sells)
  if (b === null || s === null) return { flow: null, trades }
  const base = related(pool, 'base_token') === mint
  return { flow: { buys: base ? b : s, sells: base ? s : b, basis: 'hour' }, trades }
}
export function candlesFor(data: unknown): number[][] {
  return array(details(data).ohlcv_list)
    .filter(
      (row): row is number[] =>
        Array.isArray(row) && row.length === 6 && row.every((v) => Number.isFinite(v) && v >= 0),
    )
    .slice(0, 24)
    .reverse()
}
