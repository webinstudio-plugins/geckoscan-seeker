import AsyncStorage from '@react-native-async-storage/async-storage'
import { publicRead } from '../../shared/http'
import { markets, quotes, scan } from '../../shared/market'
import {
  MarketError,
  type Feed,
  type Pnl,
  type Quote,
  type Row,
  type Scan,
  type Snapshot,
  type Source,
} from '../../shared/model'
import { isMint } from '../../shared/tokens'

const KEY = 'geckoscan.data-origin.1'
export const USB = 'http://127.0.0.1:8787'

export function normalizeOrigin(input: string) {
  const value = input.trim().replace(/\/+$/, '')
  if (!value || value === USB) return value
  if (!/^https:\/\/[a-z0-9][a-z\d.-]{0,250}[a-z\d](?::\d{1,5})?$/i.test(value)) {
    throw new Error('Enter an HTTPS origin, without a path, key or query string.')
  }
  return value
}
const originFromBuild = () => normalizeOrigin(process.env.EXPO_PUBLIC_PROXY_URL ?? '')
let selected: string | undefined
const cache = new Map<string, Snapshot<unknown>>()
const inflight = new Map<string, Promise<Snapshot<unknown>>>()
// Reopening a guest report (including from an alert) should not spend a
// second set of requests in the same public quota window.
const scanTtl = (base: string) => (base ? 25_000 : 60_000)

async function fetchProxy(origin: string, path: string): Promise<unknown> {
  const controller = new AbortController()
  const abort = setTimeout(() => controller.abort(), 21000)
  try {
    const r = await fetch(origin + path, {
      signal: controller.signal,
      headers: { Accept: 'application/json' },
      redirect: 'error',
    })
    if (!r.ok) {
      if (r.status === 429) throw new MarketError(429, 'Too many checks. Retry in a minute.')
      if (r.status === 404) throw new MarketError(404, 'No token found. Check the Solana mint address.')
      throw new MarketError(502, 'The market proxy could not refresh. Check your data source.')
    }
    return await r.json()
  } catch (error) {
    if (error instanceof MarketError) throw error
    throw new MarketError(503, 'Cannot reach the market proxy. Check the URL or your connection.')
  } finally {
    clearTimeout(abort)
  }
}
export async function origin() {
  return selected ?? (selected = (await AsyncStorage.getItem(KEY)) ?? originFromBuild())
}
export async function probe(value: string): Promise<Source> {
  let source: Source = 'public'
  if (value) {
    const health = (await fetchProxy(value, '/health')) as { ok?: boolean; source: Source }
    if (!health?.ok || !['pro', 'public'].includes(health.source))
      throw new Error('This server is not a GeckoScan proxy.')
    source = health.source
  }
  return source
}
export async function setOrigin(input: string): Promise<Source> {
  const value = normalizeOrigin(input)
  const source = await probe(value)
  await AsyncStorage.setItem(KEY, value)
  selected = value
  cache.clear()
  return source
}
async function data<T>(path: string, guest: (() => Promise<T>) | null, ttl = 25_000): Promise<Snapshot<T>> {
  const base = await origin()
  const key = base + path
  const prior = cache.get(key)
  if (prior && Date.now() - prior.asOf < ttl) return prior as Snapshot<T>
  const task = inflight.get(key)
  if (task) return task as Promise<Snapshot<T>>
  const load = (async (): Promise<Snapshot<T>> => {
    let result: Snapshot<T>
    if (base) {
      const answer = (await fetchProxy(base, path)) as Snapshot<T>
      if (
        !answer ||
        !['public', 'pro'].includes(answer.source) ||
        !Number.isFinite(answer.asOf) ||
        answer.data == null
      ) {
        throw new Error('The proxy returned an invalid response.')
      }
      result = answer
    } else {
      if (!guest) throw new Error('Connect a Pro proxy for wallet trade history.')
      result = { source: 'public', data: await guest(), asOf: Date.now() }
    }
    if (ttl > 0) cache.set(key, result)
    if (cache.size > 32) cache.delete(cache.keys().next().value!)
    return result
  })()
  inflight.set(key, load)
  try {
    return await load
  } finally {
    inflight.delete(key)
  }
}

export async function readScan(mint: string) {
  if (!isMint(mint)) throw new Error('Invalid Solana mint.')
  const result = await data<Scan>('/v1/scan/' + mint, () => scan(mint, publicRead, 'public'), scanTtl(await origin()))
  const s = result.data
  if (
    s.mint !== mint ||
    typeof s.name !== 'string' ||
    typeof s.symbol !== 'string' ||
    !Array.isArray(s.pools) ||
    !Array.isArray(s.candles) ||
    !Array.isArray(s.partial)
  )
    throw new Error('Invalid token report.')
  return result
}
export async function readMarkets(feed: Feed) {
  const result = await data<Row[]>('/v1/markets/' + feed, () => markets(feed, publicRead, 'public'), 50_000)
  if (!Array.isArray(result.data)) throw new Error('Invalid market feed.')
  return result
}
export async function readQuotes(mints: string[]) {
  const addresses = [...new Set(mints)].sort()
  if (!addresses.length || addresses.length > 24 || !addresses.every(isMint)) throw new Error('Invalid watchlist.')
  if (addresses.length === 1) {
    const base = await origin()
    const fresh = cache.get(base + '/v1/scan/' + addresses[0]) as Snapshot<Scan> | undefined
    if (
      fresh &&
      Date.now() - fresh.asOf < scanTtl(base) &&
      fresh.data.price !== null &&
      fresh.data.liquidity !== null
    ) {
      const { mint, price, change, liquidity, volume } = fresh.data
      return { source: fresh.source, asOf: fresh.asOf, data: [{ mint, price, change, liquidity, volume }] }
    }
  }
  const result = await data<Quote[]>('/v1/quotes?mints=' + addresses.join(','), () => quotes(addresses, publicRead))
  if (!Array.isArray(result.data)) throw new Error('Invalid price feed.')
  return result
}
export async function readPnl(owner: string) {
  if (!isMint(owner)) throw new Error('Invalid wallet.')
  return data<Pnl>('/v1/pnl/' + owner, null, 0)
}
