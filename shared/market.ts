import {
  array,
  attrs,
  candlesFor,
  clean,
  details,
  activityFor,
  imageUrl,
  num,
  record,
  related,
  security,
  toPool,
} from './parse.ts'
import { featured, isMint, SOL, stocks, USDC } from './tokens.ts'
import { MarketError, type Feed, type Pnl, type Quote, type Read, type Row, type Scan, type Source } from './model.ts'

const net = '/onchain/networks/solana'
const include = 'include=base_token,quote_token,dex'
const fallbackName = (mint: string) => mint.slice(0, 4) + '…' + mint.slice(-4)
const imageFor = (mint: string, result: unknown) =>
  array(record(result).included)
    .map(attrs)
    .find((t) => t.address === mint) ?? {}

export async function quotes(mints: string[], read: Read): Promise<Quote[]> {
  if (!mints.length || mints.length > 24 || !mints.every(isMint))
    throw new MarketError(400, 'Use 1–24 valid Solana mints.')
  const keys = [...new Set(mints)].sort()
  const data = details(
    await read(
      '/onchain/simple/networks/solana/token_price/' +
        keys.join(',') +
        '?include_24hr_price_change=true&include_24hr_vol=true&include_total_reserve_in_usd=true',
      30,
    ),
  )
  if (!data.token_prices) throw new MarketError(502, 'Price feed unavailable.')
  return [...new Set(mints)].map((mint) => ({
    mint,
    price: num(record(data.token_prices)[mint]),
    change: num(record(data.h24_price_change_percentage)[mint]),
    volume: num(record(data.h24_volume_usd)[mint]),
    liquidity: num(record(data.total_reserve_in_usd)[mint]),
  }))
}

// The first pool returned for a widely used quote token may be dormant.
// Prefer recent activity and canonical counter-mints. Equal ranks retain
// CoinGecko's original ordering, including when no recent activity is known.
function referenceRank(pool: unknown, mint: string) {
  const hour = record(record(attrs(pool).transactions).h1)
  if ((num(hour.buys) ?? 0) + (num(hour.sells) ?? 0) <= 0) return 2
  const base = related(pool, 'base_token')
  const other = base === mint ? related(pool, 'quote_token') : base
  return other === SOL || other === USDC ? 0 : 1
}

export async function scan(mint: string, read: Read, source: Source, now = Date.now()): Promise<Scan> {
  if (!isMint(mint)) throw new MarketError(400, 'Check the Solana mint address.')
  const token = net + '/tokens/' + mint
  const partial: string[] = []
  const errors: unknown[] = []
  async function optional<T>(label: string, promise: Promise<T>) {
    try {
      return await promise
    } catch (err) {
      partial.push(label)
      errors.push(err)
      return null
    }
  }
  // GeckoTerminal's public quota is small. Its token endpoint can include both
  // the aggregate reserves and the top three pools in one response.
  const pro = source === 'pro'
  const fullPools = pro || mint === SOL || mint === USDC
  const [priceList, metadata, poolList, holderList] = await Promise.all([
    fullPools ? optional('price', quotes([mint], read)) : null,
    optional('security', read(token + '/info', 120)),
    optional('pools', read(token + (fullPools ? '/pools?' + include : '?include=top_pools'), fullPools ? 60 : 30)),
    pro ? optional('holders', read(token + '/top_holders', 300)) : null,
  ])
  const info = details(metadata)
  const tokenInfo = fullPools ? imageFor(mint, poolList) : details(poolList)
  const rawPools = array(record(poolList)[fullPools ? 'data' : 'included'])
    .filter((pool) => toPool(pool) && [related(pool, 'base_token'), related(pool, 'quote_token')].includes(mint))
    .sort((a, b) => referenceRank(a, mint) - referenceRank(b, mint))
  const base = related(rawPools[0], 'base_token') === mint
  const quote =
    fullPools || base || !rawPools.length ? priceList?.[0] : (await optional('price', quotes([mint], read)))?.[0]
  const pools = rawPools
    .map(toPool)
    .filter((p) => p !== null)
    .slice(0, 3)
  const best = pools[0]
  if (!best && quote?.price == null && info.address !== mint && tokenInfo.address !== mint) {
    const failure = errors.find((e) => e instanceof MarketError && e.status !== 404)
    if (failure) throw failure
    throw new MarketError(404, 'No Solana token found. Check that this is a mint, not a wallet or pool address.')
  }
  const path = net + '/pools/' + best?.address
  const [ohlcv, trades] = best
    ? await Promise.all([
        optional('chart', read(path + '/ohlcv/hour?aggregate=1&limit=24&currency=usd&token=' + mint, 90)),
        optional('trades', read(path + '/trades', 30)),
      ])
    : [null, null]
  const top = attrs(rawPools[0])
  const known = featured.find((t) => t.mint === mint)
  return {
    mint,
    name: clean(info.name ?? tokenInfo.name, known?.name ?? 'Unknown token'),
    symbol: clean(info.symbol ?? tokenInfo.symbol, known?.symbol ?? fallbackName(mint), 16),
    image: imageUrl(info.image_url ?? tokenInfo.image_url),
    decimals: num(info.decimals ?? tokenInfo.decimals ?? known?.decimals),
    price: quote?.price ?? num(tokenInfo.price_usd) ?? num(base ? top.base_token_price_usd : top.quote_token_price_usd),
    change: quote?.change ?? (base ? num(record(top.price_change_percentage).h24) : null),
    liquidity: quote?.liquidity ?? num(tokenInfo.total_reserve_in_usd),
    volume: quote?.volume ?? num(record(tokenInfo.volume_usd).h24),
    createdAt: best?.createdAt ?? null,
    pair: best?.pair ?? null,
    dex: best?.dex ?? null,
    reference: null,
    pools,
    candles: candlesFor(ohlcv),
    ...activityFor(mint, trades, rawPools[0], now),
    ...security(info, details(holderList)),
    partial: partial.sort(),
  }
}

export async function markets(feed: Feed, read: Read, source: Source): Promise<Row[]> {
  if (feed === 'trending' || feed === 'new') {
    const results = await read(net + '/' + feed + '_pools?' + include, 60)
    const rows: Row[] = []
    for (const item of array(record(results).data)) {
      const pool = toPool(item)
      const mint = related(item, 'base_token')
      if (!pool || !isMint(mint) || rows.some((row) => row.mint === mint)) continue
      const token = imageFor(mint, results)
      const values = attrs(item)
      rows.push({
        mint,
        name: clean(token.name, pool.pair),
        symbol: clean(token.symbol, clean(pool.pair.split(' / ')[0], fallbackName(mint)), 16),
        image: imageUrl(token.image_url),
        dex: pool.dex,
        pair: pool.pair,
        createdAt: pool.createdAt,
        price: num(values.base_token_price_usd),
        liquidity: pool.reserve,
        volume: pool.volume,
        change: num(record(values.price_change_percentage).h24),
        reference: null,
      })
    }
    if (!rows.length) throw new MarketError(502, 'The pool feed returned no usable tokens.')
    return rows
  }
  const list = feed === 'featured' ? featured : stocks
  const ids = list.map((t) => t.id).join(',')
  const [batch, reference] = await Promise.all([
    quotes(
      list.map((t) => t.mint),
      read,
    ),
    source === 'pro'
      ? read(
          feed === 'featured'
            ? '/simple/price?ids=' + ids + '&vs_currencies=usd&include_24hr_change=true'
            : '/rwas/markets?symbols=' + ids,
          120,
        ).catch(() => null)
      : null,
  ])
  return list.map((t) => {
    const item = batch.find((q) => q.mint === t.mint)!
    const ref =
      feed === 'featured'
        ? record(record(reference)[t.id]).usd
        : record(record(array(reference).find((r) => record(r).symbol === t.id)).tokenized_market_data).current_price
    return {
      ...item,
      name: t.name,
      symbol: t.symbol,
      image: null,
      dex: null,
      pair: null,
      createdAt: null,
      reference: num(ref),
    }
  })
}

export async function pnl(owner: string, read: Read): Promise<Pnl> {
  if (!isMint(owner)) throw new MarketError(400, 'Invalid Solana wallet.')
  const p = details(await read('/onchain/wallets/' + owner + '/pnl?networks=solana', 120))
  if (p.wallet_address !== owner) throw new MarketError(502, 'Missing wallet data.')
  const tokens: Pnl['tokens'] = []
  for (const raw of array(p.token_stats).slice(0, 50)) {
    const s = record(raw)
    if (isMint(s.address) && s.network === 'solana')
      tokens.push({
        mint: s.address,
        symbol: clean(s.symbol, fallbackName(s.address), 16),
        realized: num(s.realized_pnl_usd),
        unrealized: num(s.unrealized_pnl_usd),
      })
  }
  return {
    realized: num(p.total_realized_pnl_usd),
    unrealized: num(p.total_unrealized_pnl_usd),
    count: num(p.total_tokens),
    tokens,
  }
}
