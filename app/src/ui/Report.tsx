import { useState } from 'react'
import { ScrollView, View } from 'react-native'
import {
  ArrowLeft,
  ArrowLeftRight,
  BellPlus,
  ChevronDown,
  ChevronUp,
  Fingerprint,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react-native'
import { assess } from '../../../shared/risk'
import { SOL } from '../../../shared/tokens'
import type { Scan, Snapshot } from '../../../shared/model'
import { age, capital, compact, percent, price } from '../format'
import type { Wallet } from '../wallet/useWallet'
import { Action, Address, Change, Chip, ErrorBox, IconButton, T, Token, Touch, c, styles } from './kit'
import { Chart, Score, shade } from './graphs'
import { logo } from './featured'

function Metric({ name, value, detail }: { name: string; value: string; detail: string }) {
  return (
    <View style={[styles.flex, { gap: 4 }]}>
      <T kind="small">{name}</T>
      <T kind="section" numberOfLines={1} adjustsFontSizeToFit>
        {value}
      </T>
      <T kind="small" numberOfLines={1} adjustsFontSizeToFit>
        {detail}
      </T>
    </View>
  )
}
const state = (flag: boolean | null) => (flag === null ? 'Unknown' : flag ? 'Active' : 'Disabled')

export function Report({
  snapshot,
  wallet,
  back,
  refresh,
  watch,
  swap,
  busy,
  error,
  showProof,
}: {
  snapshot: Snapshot<Scan>
  wallet: Wallet
  back: () => void
  refresh: () => void
  watch: () => void
  swap: () => void
  busy: boolean
  error: string
  showProof: () => void
}) {
  const [expanded, setExpanded] = useState(false)
  const { data: s, asOf } = snapshot
  const risk = assess(s)
  const tint = shade(risk)
  const count = s.flow ? s.flow.buys + s.flow.sells : 0
  const buys = s.flow && count ? s.flow.buys / count : 0
  const verified = wallet.proof?.mint === s.mint
  return (
    <View style={styles.flex}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[styles.page, { paddingTop: 8, gap: 14 }]}
      >
        <View style={styles.row}>
          <IconButton label="Back to scan" testID="report-back" icon={ArrowLeft} onPress={back} />
          <Token symbol={s.symbol} image={logo(s.mint) ?? s.image} />
          <View style={styles.flex}>
            <T kind="section" testID="report-symbol" numberOfLines={1}>
              {s.symbol}
            </T>
            <Address value={s.mint} />
          </View>
          <IconButton icon={RefreshCw} label="Refresh report" disabled={busy} onPress={refresh} />
        </View>
        <ErrorBox text={error || wallet.error} />
        <View style={{ gap: 6 }}>
          <View style={styles.split}>
            <T kind="small" numberOfLines={1} style={styles.flex}>
              {s.name} · Mainnet
            </T>
            <T kind="small">{busy ? 'Updating…' : 'Updated ' + age(asOf) + ' ago'}</T>
          </View>
          <View style={styles.split}>
            <T kind="big" numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>
              {price(s.price)}
            </T>
            <View style={styles.row}>
              <Change value={s.change} />
              <T kind="small">24h</T>
            </View>
          </View>
          {s.partial.includes('chart') ? (
            <T kind="small">Hourly chart unavailable. Try refreshing in a minute.</T>
          ) : (
            <Chart candles={s.candles} />
          )}
        </View>
        <Touch
          testID="risk-card"
          onPress={() => setExpanded(!expanded)}
          accessibilityState={{ expanded }}
          style={[styles.card, { gap: 13, backgroundColor: tint + '0C', borderColor: tint + '38' }]}
        >
          <View style={styles.row}>
            <Score assessment={risk} />
            <View style={[styles.flex, { gap: 6 }]}>
              <View style={styles.split}>
                <T kind="strong" color={tint}>
                  {risk.level} · Risk score
                </T>
                {expanded ? <ChevronUp color={tint} size={18} /> : <ChevronDown color={tint} size={18} />}
              </View>
              <T kind="muted" color={c.text}>
                {risk.summary}
              </T>
              <T kind="small">
                {risk.observed}/6 signals · {expanded ? 'Hide details' : 'How it’s scored'}
              </T>
            </View>
          </View>
          {expanded ? (
            <View style={{ gap: 11 }}>
              {risk.signals.map((item) => (
                <View key={item.name} style={[styles.row, { alignItems: 'flex-start' }]}>
                  <T kind="strong" color={item.points ? c.gold : c.green} style={{ width: 39 }}>
                    +{item.points}
                  </T>
                  <View style={styles.flex}>
                    <T kind="strong">
                      {item.name}
                      {item.missing ? ' · limited data' : ''}
                    </T>
                    <T kind="muted">{item.reason}</T>
                  </View>
                </View>
              ))}
              <T kind="small">
                Higher scores flag more hazards. Missing signals add uncertainty. The score cannot establish that a
                token is safe or predict returns.
              </T>
            </View>
          ) : null}
        </Touch>
        <View style={styles.card}>
          <View style={styles.split}>
            <Metric name="DEX liquidity" value={compact(s.liquidity)} detail="All tracked pools" />
            <Metric name="Top pool age" value={age(s.createdAt)} detail={s.dex ? capital(s.dex) : 'Unknown DEX'} />
          </View>
          <View style={styles.line} />
          <View style={styles.split}>
            <Metric
              name="Top 10 holders"
              value={percent(s.top10)}
              detail={s.holders !== null ? compact(s.holders, false) + ' total accounts' : 'Supply share'}
            />
            <Metric name="24h volume" value={compact(s.volume)} detail="Across pools" />
          </View>
          <View style={styles.line} />
          <View style={styles.split}>
            <T kind="strong">Recent trades</T>
            <T kind="small">{s.flow?.basis === 'trades' ? 'Up to 100 · past hour' : 'Top pool · 1h'}</T>
          </View>
          {s.flow && count > 0 ? (
            <View style={{ gap: 9 }}>
              <View style={{ flexDirection: 'row', gap: 3, height: 7 }}>
                <View style={{ flex: buys, backgroundColor: c.green, borderRadius: 4 }} />
                <View style={{ flex: 1 - buys, backgroundColor: c.red, borderRadius: 4 }} />
              </View>
              <View style={styles.split}>
                <T kind="small" color={c.green}>
                  {s.flow.buys} buys · {Math.round(buys * 100)}%
                </T>
                <T kind="small" color={c.red}>
                  {s.flow.sells} sells · {100 - Math.round(buys * 100)}%
                </T>
              </View>
            </View>
          ) : (
            <T kind="muted">No recent trades reported.</T>
          )}
        </View>
        <View style={styles.card}>
          <T kind="section">Token controls</T>
          {(
            [
              ['Mint authority', s.mintAuthority],
              ['Freeze authority', s.freezeAuthority],
            ] as const
          ).map(([name, v]) => (
            <View key={name} style={styles.split}>
              <T>{name}</T>
              <Chip color={v === null ? c.dim : v ? c.gold : c.green} label={state(v)} />
            </View>
          ))}
          {s.largest !== null ? (
            <View style={styles.split}>
              <T>Largest holder</T>
              <T kind="strong">{percent(s.largest)}</T>
            </View>
          ) : null}
          <T kind="small">
            Large accounts can include exchanges, treasuries and pools. Check the full mint before signing.
          </T>
          <Address value={s.mint} full />
        </View>
        {s.pools.length ? (
          <View style={styles.card}>
            <T kind="section">Top DEX pools</T>
            {s.pools.map((p) => (
              <View key={p.address} style={styles.split}>
                <View style={styles.flex}>
                  <T kind="strong" numberOfLines={1}>
                    {p.pair}
                  </T>
                  <T kind="small">
                    {capital(p.dex)} · {age(p.createdAt)} old
                  </T>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <T kind="number">{compact(p.reserve)}</T>
                  <T kind="small">liquidity</T>
                </View>
              </View>
            ))}
          </View>
        ) : null}
        {s.partial.length ? <T kind="muted">Unavailable feeds · {s.partial.join(', ')}</T> : null}
        <T kind="small">
          A signature proves control of your {wallet.network} wallet. It does not endorse this token or move funds.
        </T>
        {s.mint !== SOL ? (
          <Action icon={ArrowLeftRight} variant="secondary" label="Review a Jupiter swap" onPress={swap} />
        ) : null}
      </ScrollView>
      <View style={[styles.row, { paddingHorizontal: 20, paddingVertical: 10 }]}>
        <Action
          testID="scan-proof"
          label={verified ? 'Proof verified' : 'Sign & verify'}
          icon={verified ? ShieldCheck : Fingerprint}
          style={styles.flex}
          busy={wallet.busy}
          onPress={() => (verified ? showProof() : wallet.perform({ type: 'proof', mint: s.mint }))}
        />
        <Action testID="watch-token" icon={BellPlus} label="Watch" variant="secondary" onPress={watch} />
      </View>
    </View>
  )
}
