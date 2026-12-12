import type { Value } from '../../shared/model'

export function price(n: Value, signed = false) {
  if (n === null || !Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  const prefix = n < 0 ? '−' : signed && n > 0 ? '+' : ''
  if (abs > 0 && abs < 0.000000001) return prefix + '$' + abs.toExponential(3)
  const decimals = abs >= 1 || abs === 0 ? 2 : Math.min(12, Math.max(4, Math.ceil(-Math.log10(abs)) + 3))
  return prefix + '$' + abs.toLocaleString('en-US', { maximumFractionDigits: decimals, minimumFractionDigits: 2 })
}
export function compact(n: Value, usd = true) {
  if (n === null || !Number.isFinite(n)) return '—'
  const abs = Math.abs(n)
  const unit =
    abs >= 1e9
      ? ([1e9, 'B'] as const)
      : abs >= 1e6
        ? ([1e6, 'M'] as const)
        : abs >= 1e3
          ? ([1e3, 'K'] as const)
          : ([1, ''] as const)
  return (
    (n < 0 ? '−' : '') +
    (usd ? '$' : '') +
    (abs / unit[0]).toLocaleString('en-US', { maximumFractionDigits: unit[0] === 1 ? 0 : 2 }) +
    unit[1]
  )
}
export function percent(n: Value, change = false) {
  if (n === null || !Number.isFinite(n)) return '—'
  return (n < 0 ? '−' : change && n > 0 ? '+' : '') + Math.abs(n).toFixed(change ? 2 : 1) + '%'
}
export function age(timestamp: Value, now = Date.now()) {
  if (timestamp === null || timestamp > now + 60000) return '—'
  const seconds = Math.max(0, (now - timestamp) / 1000)
  if (seconds < 60) return '<1m'
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm'
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h'
  return Math.floor(seconds / 86400).toLocaleString('en-US') + 'd'
}
export const units = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 9 })
export const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
