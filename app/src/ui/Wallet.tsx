import { useEffect, useState } from 'react'
import { ScrollView, View } from 'react-native'
import { LinearGradient } from 'expo-linear-gradient'
import {
  ArrowLeftRight,
  ArrowUpRight,
  ChevronRight,
  CircleCheck,
  Fingerprint,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Wallet as WalletIcon,
} from 'lucide-react-native'
import { readPnl, readQuotes } from '../data'
import type { Pnl, Quote, Scan, Source } from '../../../shared/model'
import { SKR, SOL } from '../../../shared/tokens'
import type { Wallet } from '../wallet/useWallet'
import type { Proof } from '../wallet/proof'
import { markToMarket, portfolio, positionId, type Holdings } from '../wallet/portfolio'
import { targetNumber } from '../alerts/rules'
import { capital, price, units } from '../format'
import { ellipsify } from '../../utils/ellipsify'
import {
  Action,
  Address,
  Chip,
  ErrorBox,
  Field,
  Group,
  IconButton,
  Loading,
  Sheet,
  T,
  Token,
  Touch,
  c,
  external,
  styles,
} from './kit'
import { logo } from './featured'

export function ProofSheet({ proof, close }: { proof: Proof; close: () => void }) {
  return (
    <Sheet title="Signature verified" close={close}>
      <View style={[styles.card, styles.row]}>
        <CircleCheck size={26} color={c.green} />
        <T style={styles.flex}>Ed25519 verified on this phone. No transfer or transaction was requested.</T>
      </View>
      <T kind="strong">Signed message</T>
      <T kind="mono" selectable>
        {proof.message}
      </T>
      <T kind="strong">Signature · Base64</T>
      <T kind="mono" selectable>
        {proof.signature}
      </T>
      <T kind="small">This proof identifies the signing wallet. It does not verify a token, issuer or website.</T>
    </Sheet>
  )
}

function EntryPrices({
  wallet,
  marks,
  source,
  close,
}: {
  wallet: Wallet
  marks: ReturnType<typeof markToMarket>
  source: Source
  close: () => void
}) {
  const [inputs, setInputs] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(wallet.costs).map(([key, cost]) => [key, String(cost)])),
  )
  const [invalid, setInvalid] = useState('')
  function save() {
    const next: Record<string, number> = {}
    for (const [id, entry] of Object.entries(inputs)) {
      if (!entry.trim()) continue
      const value = targetNumber(entry)
      if (value === null) {
        setInvalid('Use positive USD entry prices, or leave fields blank.')
        return
      }
      next[id] = value
    }
    wallet.setCosts(next)
    close()
  }
  return (
    <Sheet title="Average entry prices" source={source} close={close}>
      <T kind="muted">
        Enter your average USD cost per token. Only priced holdings with an entry count toward this estimate. Entries
        clear when you disconnect.
      </T>
      {marks.rows
        .filter((row) => row.value !== null && row.quantity > 0)
        .map((row) => {
          const id = positionId(row)
          const name = row.label ?? ellipsify(row.mint, 5, '…')
          return (
            <View key={id} style={{ gap: 7 }}>
              <View style={styles.split}>
                <T kind="strong">{name}</T>
                <T kind="small">Now {price(row.value! / row.quantity)}</T>
              </View>
              <Field
                value={inputs[id] ?? ''}
                onChangeText={(v) => setInputs((prev) => ({ ...prev, [id]: v }))}
                accessibilityLabel={'Cost per ' + name}
                placeholder="Average cost in USD"
                keyboardType="decimal-pad"
                maxLength={30}
              />
            </View>
          )
        })}
      <ErrorBox text={invalid} />
      <Action label="Apply entry prices" onPress={save} />
    </Sheet>
  )
}

function Portfolio({ wallet, inspect, source }: { wallet: Wallet; inspect: (mint: string) => void; source: Source }) {
  const owner = wallet.session!.address
  const chain = wallet.network
  const [state, setState] = useState<Holdings | null>(null)
  const [quotes, setQuotes] = useState<Quote[]>([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [refresh, setRefresh] = useState(0)
  const [pnl, setPnl] = useState<Pnl | null>(null)
  const [fetching, setFetching] = useState(false)
  const [pnlError, setPnlError] = useState('')
  const [editing, setEditing] = useState(false)
  useEffect(() => {
    let current = true
    async function load() {
      setLoading(true)
      setError('')
      const result = await portfolio(owner, chain)
      if (!current) return
      setState(result)
      setQuotes([])
      if (chain === 'mainnet') {
        const mints = [...new Set(result.assets.map((a) => a.mint))]
        const batches: Quote[] = []
        for (let i = 0; i < mints.length && current; i += 24) {
          const v = await readQuotes(mints.slice(i, i + 24))
          batches.push(...v.data)
          if (current) setQuotes([...batches])
        }
      }
    }
    void load()
      .catch(() => {
        if (current) setError('Some balances or prices are unavailable. Refresh to retry.')
      })
      .finally(() => {
        if (current) setLoading(false)
      })
    return () => {
      current = false
    }
  }, [owner, chain, refresh])
  async function history() {
    setFetching(true)
    setPnlError('')
    try {
      setPnl((await readPnl(owner)).data)
    } catch {
      setPnlError('Trade PnL unavailable for this wallet or data source.')
    } finally {
      setFetching(false)
    }
  }
  const marks = markToMarket(state?.assets ?? [], quotes, wallet.costs)
  const onMain = chain === 'mainnet'
  return (
    <>
      <View style={styles.split}>
        <T kind="section">Portfolio</T>
        <IconButton
          label="Refresh balances"
          icon={RefreshCw}
          disabled={loading}
          onPress={() => setRefresh((r) => r + 1)}
        />
      </View>
      {loading && !state ? <Loading label="Reading SOL and token accounts…" /> : null}
      <ErrorBox text={error} />
      {state ? (
        <View style={styles.card}>
          {onMain ? (
            <View style={{ gap: 7 }}>
              <T kind="small">Priced balance · USD</T>
              <T kind="headline">{price(marks.value)}</T>
              <T kind="muted">
                24h price effect{' '}
                <T kind="strong" color={marks.delta === null ? c.dim : marks.delta >= 0 ? c.green : c.red}>
                  {price(marks.delta, true)}
                </T>
              </T>
              <T kind="small">
                Estimated change on today’s quantities. Trades, deposits and withdrawals are excluded.{' '}
                {marks.unpriced ? marks.unpriced + ' unpriced.' : ''}
              </T>
            </View>
          ) : (
            <T kind="muted">Devnet balances are test tokens and have no mainnet USD value.</T>
          )}
          {state.unavailable.length ? (
            <T kind="small" color={c.gold}>
              Unavailable · {state.unavailable.join(', ')}
            </T>
          ) : null}
          {marks.rows.slice(0, (page + 1) * 8).map((asset) => (
            <Touch
              disabled={!onMain}
              key={asset.mint + asset.native}
              onPress={() => inspect(asset.mint)}
              style={styles.row}
            >
              <Token symbol={asset.label ?? asset.mint} image={logo(asset.mint)} size={36} />
              <View style={styles.flex}>
                <T kind="strong">{asset.label ?? ellipsify(asset.mint, 5, '…')}</T>
                <T kind="small" numberOfLines={1}>
                  {units(asset.quantity)}
                </T>
                {asset.estimated !== null ? (
                  <T kind="small" color={asset.estimated >= 0 ? c.green : c.red}>
                    {price(asset.estimated, true)} est.
                  </T>
                ) : null}
              </View>
              {onMain ? (
                <>
                  <T kind="strong">{price(asset.value)}</T>
                  <ChevronRight size={16} color={c.quiet} />
                </>
              ) : null}
            </Touch>
          ))}
          {marks.rows.length > (page + 1) * 8 ? (
            <Action label="More accounts" compact variant="ghost" onPress={() => setPage(page + 1)} />
          ) : null}
        </View>
      ) : null}
      {onMain ? (
        <View style={styles.card}>
          <T kind="section">Trading PnL</T>
          {marks.estimated !== null ? (
            <View style={{ gap: 5 }}>
              <T kind="small">Estimated unrealized · {marks.covered} manual entries</T>
              <T kind="section" color={marks.estimated >= 0 ? c.green : c.red}>
                {price(marks.estimated, true)}
              </T>
              <T kind="small">Current value minus your entry prices on the tokens held. Fees excluded.</T>
            </View>
          ) : null}
          {marks.rows.some((r) => r.value !== null && r.quantity > 0) ? (
            <Action
              label={marks.covered ? 'Edit entry prices' : 'Estimate from entry prices'}
              variant="secondary"
              onPress={() => setEditing(true)}
            />
          ) : null}
          {editing ? (
            <EntryPrices wallet={wallet} marks={marks} source={source} close={() => setEditing(false)} />
          ) : null}
          {source === 'pro' ? (
            <>
              {pnl ? (
                <View style={styles.stack}>
                  <T kind="strong">CoinGecko trade history</T>
                  <View style={styles.split}>
                    <View style={styles.flex}>
                      <T kind="small">Realized</T>
                      <T kind="number" numberOfLines={1} adjustsFontSizeToFit>
                        {price(pnl.realized, true)}
                      </T>
                    </View>
                    <View style={styles.flex}>
                      <T kind="small">Unrealized</T>
                      <T kind="number" numberOfLines={1} adjustsFontSizeToFit>
                        {price(pnl.unrealized, true)}
                      </T>
                    </View>
                  </View>
                  {pnl.tokens.slice(0, 6).map((row) => (
                    <Touch key={row.mint} style={styles.split} onPress={() => inspect(row.mint)}>
                      <T kind="strong" style={styles.flex} numberOfLines={1}>
                        {row.symbol}
                      </T>
                      <View style={{ alignItems: 'flex-end' }}>
                        <T kind="muted">{price(row.realized, true)} realized</T>
                        <T kind="small">{price(row.unrealized, true)} unrealized</T>
                      </View>
                    </Touch>
                  ))}
                </View>
              ) : (
                <T kind="muted">
                  Send this public address to the selected proxy and CoinGecko for Solana trade history.
                </T>
              )}
              <ErrorBox text={pnlError} />
              <Action
                label={pnl ? 'Refresh PnL' : 'Load CoinGecko PnL'}
                variant="secondary"
                onPress={history}
                busy={fetching}
              />
            </>
          ) : (
            <T kind="muted">Configure a Pro proxy under Data source to load realized and unrealized PnL.</T>
          )}
        </View>
      ) : null}
      {onMain ? (
        <View style={styles.card}>
          <T kind="section">Seeker status</T>
          <Touch style={styles.row} onPress={() => inspect(SKR)}>
            <Token symbol="SKR" image={logo(SKR)} size={34} />
            <T kind="strong" style={styles.flex}>
              SKR balance
            </T>
            <T kind="number">{state?.skr != null ? units(state.skr) : '—'}</T>
            <ArrowUpRight size={17} color={c.primary} />
          </Touch>
          <View style={styles.split}>
            <T kind="strong">Genesis token</T>
            <Chip
              label={state?.genesis ? (state.genesis.length ? 'Verified' : 'None found') : 'Unknown'}
              color={state?.genesis?.length ? c.green : c.dim}
            />
          </View>
          {state?.genesis?.map((mint) => (
            <Address key={mint} value={mint} />
          ))}
          <T kind="small">Checks Token-2022 group membership and the official Seeker metadata pointer.</T>
        </View>
      ) : null}
    </>
  )
}

export function WalletScreen({
  wallet,
  inspect,
  swap,
  showProof,
  source,
  target,
  settings,
}: {
  wallet: Wallet
  inspect: (mint: string) => void
  swap: () => void
  showProof: () => void
  source: Source
  target: Scan | null
  settings: () => void
}) {
  const { session, network, busy, proof } = wallet
  const main = network === 'mainnet'
  const output = target && target.mint !== SOL ? target.symbol : 'SKR'
  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.page}>
      <View style={styles.split}>
        <T kind="headline">Wallet</T>
        <Chip label={capital(network)} color={main ? c.gold : c.violet} />
      </View>
      {!session ? (
        <Group
          selected={network}
          options={
            [
              ['devnet', 'Devnet'],
              ['mainnet', 'Mainnet'],
            ] as const
          }
          disabled={busy}
          change={wallet.selectNetwork}
        />
      ) : null}
      <LinearGradient colors={['#1D2926', '#14191D']} style={[styles.card, { gap: 16, padding: 20 }]}>
        {session ? (
          <View style={{ gap: 5 }}>
            <View style={styles.row}>
              <CircleCheck color={c.green} size={18} />
              <T kind="strong">Wallet connected</T>
            </View>
            <Address value={session.address} full />
          </View>
        ) : (
          <View style={{ gap: 12 }}>
            <WalletIcon color={c.primary} size={38} strokeWidth={1.7} />
            <T kind="section">Connect on this device</T>
            <T kind="muted">
              Use Seed Vault Wallet, Phantom, Solflare or Fake Wallet through Solana Mobile Wallet Adapter.
            </T>
          </View>
        )}
        {session ? (
          <Action
            label="Sign & verify"
            icon={Fingerprint}
            testID="wallet-proof"
            busy={busy}
            onPress={() => wallet.perform({ type: 'proof' })}
          />
        ) : (
          <Action
            label="Connect wallet"
            testID="wallet-connect"
            busy={busy}
            onPress={() => wallet.perform({ type: 'connect' })}
          />
        )}
        {proof ? (
          <Touch onPress={showProof} style={styles.row}>
            <ShieldCheck color={c.green} size={21} />
            <T kind="strong" color={c.green} style={styles.flex}>
              Signature verified
            </T>
            <T kind="small">Details</T>
            <ChevronRight size={16} color={c.green} />
          </Touch>
        ) : (
          <T kind="small">
            {session
              ? 'Verify a one-time message locally. No SOL or transaction fee is needed.'
              : 'Your wallet holds your keys. The session ends when you disconnect or close the app.'}
          </T>
        )}
      </LinearGradient>
      <ErrorBox text={wallet.error} />
      {session ? (
        <Action
          label={main ? 'Review SOL → ' + output : 'Wrap devnet SOL'}
          icon={ArrowLeftRight}
          variant="secondary"
          disabled={busy}
          onPress={swap}
        />
      ) : null}
      {session ? (
        <Portfolio wallet={wallet} inspect={inspect} source={source} />
      ) : (
        <View style={styles.card}>
          <T kind="strong">{main ? 'Mainnet · real assets' : 'Devnet · test wallet flow'}</T>
          <T kind="muted">
            {main
              ? 'Review your SOL, SPL and SKR holdings, verify a Seeker Genesis token or request a Jupiter swap.'
              : 'Connect and verify your signature without funds. Use a funded devnet account to test a SOL wrap. Switch to mainnet to check SKR and Genesis.'}
          </T>
          <Action
            label="About Mobile Wallet Adapter"
            variant="ghost"
            compact
            icon={ArrowUpRight}
            onPress={() => external('https://docs.solanamobile.com/solana-mobile-stack/mobile-wallet-adapter')}
          />
        </View>
      )}
      <Action label="Data source" variant="secondary" onPress={settings} />
      {session ? (
        <>
          <Action
            label="Disconnect wallet"
            variant="danger"
            disabled={busy}
            icon={LogOut}
            onPress={wallet.disconnect}
          />
          <T kind="small" style={{ textAlign: 'center' }}>
            Disconnect before switching networks.
          </T>
        </>
      ) : null}
    </ScrollView>
  )
}
