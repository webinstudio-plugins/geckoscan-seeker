import { useCallback, useEffect, useState } from 'react'
import { RefreshControl, ScrollView, View } from 'react-native'
import { ArrowUpRight } from 'lucide-react-native'
import type { Feed, Row, Snapshot } from '../../../shared/model'
import { readMarkets } from '../data'
import { age, capital, compact, price } from '../format'
import { Change, ErrorBox, Group, Loading, T, Token, Touch, c, styles } from './kit'
import { logo } from './featured'

const choices = [
  ['trending', 'Trending'],
  ['new', 'New'],
  ['featured', 'Picks'],
  ['rwa', 'RWA'],
] as const
export function Markets({ open }: { open: (mint: string) => void }) {
  const [feed, setFeed] = useState<Feed>('trending')
  const [data, setData] = useState<Snapshot<Row[]> | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(true)
  const [attempt, setAttempt] = useState(0)
  const refresh = useCallback(() => {
    setBusy(true)
    setError('')
    setAttempt((i) => i + 1)
  }, [])
  useEffect(() => {
    let live = true
    readMarkets(feed)
      .then((reply) => {
        if (live) setData(reply)
      })
      .catch((err) => {
        if (live) setError(err.message)
      })
      .finally(() => {
        if (live) setBusy(false)
      })
    return () => {
      live = false
    }
  }, [attempt, feed])
  const pools = feed === 'new' || feed === 'trending'
  return (
    <ScrollView
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={busy && data !== null}
          onRefresh={refresh}
          colors={[c.primary]}
          progressBackgroundColor={c.panel}
        />
      }
    >
      <View style={{ gap: 5 }}>
        <View style={styles.split}>
          <T kind="headline">Markets</T>
          {data ? <T kind="small">{age(data.asOf)} ago</T> : null}
        </View>
        <T kind="muted">
          {pools
            ? 'Solana pools · Tap a token to inspect its mint.'
            : feed === 'featured'
              ? 'Frequently scanned Solana tokens.'
              : 'Tokenized stocks and funds on Solana.'}
        </T>
      </View>
      <Group
        options={choices}
        selected={feed}
        change={(next) => {
          if (next !== feed) {
            setData(null)
            setBusy(true)
            setError('')
            setFeed(next)
          }
        }}
      />
      <ErrorBox text={error} retry={refresh} />
      {busy && !data ? <Loading label="Reading Solana markets…" /> : null}
      {data ? (
        <View style={{ gap: 2 }}>
          <View style={[styles.split, { marginBottom: 4 }]}>
            <T kind="label">{pools ? 'TOKEN / DEX' : 'ASSET'}</T>
            <T kind="label">PRICE / 24H</T>
          </View>
          {data.data.map((row) => (
            <Touch
              key={row.mint}
              testID={'market-' + row.mint}
              style={[styles.row, { paddingVertical: 13, borderBottomWidth: 1, borderColor: c.soft }]}
              onPress={() => open(row.mint)}
            >
              <Token symbol={row.symbol} image={logo(row.mint) ?? row.image} size={42} />
              <View style={styles.flex}>
                <T kind="strong" numberOfLines={1} style={{ fontSize: 17 }}>
                  {row.symbol}
                </T>
                <T kind="small" numberOfLines={1}>
                  {row.dex ? capital(row.dex) + ' · ' + age(row.createdAt) : row.name}
                </T>
                <T kind="small" numberOfLines={1}>
                  {compact(row.liquidity)} liq.
                </T>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 5, maxWidth: '42%' }}>
                <T kind="number" numberOfLines={1} adjustsFontSizeToFit style={{ fontSize: 16 }}>
                  {price(row.price)}
                </T>
                <Change value={row.change} />
                {row.reference !== null ? (
                  <T kind="small">
                    {feed === 'rwa' ? 'RWA' : 'CG'} {price(row.reference)}
                  </T>
                ) : null}
              </View>
              <ArrowUpRight color={c.quiet} size={16} />
            </Touch>
          ))}
        </View>
      ) : null}
      {data ? (
        <T kind="small">
          {pools
            ? 'Pool prices and liquidity are specific to each pair. Scans show aggregate token liquidity.'
            : feed === 'rwa'
              ? 'RWA references, where available, are CoinGecko tokenized market aggregates. They do not represent stock exchange quotes.'
              : 'CG references, where shown, are CoinGecko aggregated prices. DEX prices can differ.'}
        </T>
      ) : null}
    </ScrollView>
  )
}
