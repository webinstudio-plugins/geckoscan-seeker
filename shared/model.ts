export type Value = number | null
export type Source = 'pro' | 'public'
export type Feed = 'trending' | 'new' | 'featured' | 'rwa'
export type Quote = {
  mint: string
  price: Value
  change: Value
  liquidity: Value
  volume: Value
}
export type Row = Quote & {
  symbol: string
  name: string
  image: string | null
  dex: string | null
  pair: string | null
  createdAt: Value
  reference: Value
}
export type Snapshot<T> = {
  source: Source
  asOf: number
  data: T
}
export type Pool = {
  address: string
  pair: string
  dex: string
  createdAt: Value
  reserve: Value
  volume: Value
}
export type Flow = { buys: number; sells: number; basis: 'trades' | 'hour' }
export type Trade = { at: number; side: 'buy' | 'sell'; usd: Value }
export type Security = {
  mintAuthority: boolean | null
  freezeAuthority: boolean | null
  honeypot: boolean | null
  top10: Value
  largest: Value
  holders: Value
}
export type Scan = Row &
  Security & {
    decimals: Value
    pools: Pool[]
    candles: number[][]
    flow: Flow | null
    trades: Trade[]
    partial: string[]
  }
export type Pnl = {
  realized: Value
  unrealized: Value
  count: Value
  tokens: { mint: string; symbol: string; realized: Value; unrealized: Value }[]
}
export type Read = (path: string, seconds: number) => Promise<unknown>
export class MarketError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}
export const attribution = 'Powered by CoinGecko API'
export const attributionUrl = 'https://www.coingecko.com/en/api'
