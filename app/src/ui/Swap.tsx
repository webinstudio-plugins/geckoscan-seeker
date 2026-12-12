import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { ArrowLeftRight, ArrowUpRight, RotateCw, ShieldCheck, Wallet as WalletIcon } from 'lucide-react-native'
import type { Wallet } from '../wallet/useWallet'
import { buildReview, submit, type Review } from '../wallet/swap'
import { lamports } from '../wallet/transactions'
import { price, units } from '../format'
import { SKR, SOL } from '../../../shared/tokens'
import type { Scan, Source } from '../../../shared/model'
import { Action, Address, Chip, ErrorBox, Field, Sheet, T, c, external, styles, touchSuccess } from './kit'

function Info({ name, value }: { name: string; value: string }) {
  return (
    <View style={styles.split}>
      <T kind="muted">{name}</T>
      <T kind="strong" style={{ flexShrink: 1, textAlign: 'right' }}>
        {value}
      </T>
    </View>
  )
}
function amountText(amount: string, decimals: number) {
  const raw = amount.padStart(decimals + 1, '0')
  if (!decimals) return raw
  return raw.slice(0, -decimals) + '.' + raw.slice(-decimals)
}

export function Swap({
  wallet,
  target,
  close,
  source,
  toWallet,
  wrap,
}: {
  wallet: Wallet
  target: Scan | null
  source: Source
  close: () => void
  toWallet: () => void
  wrap: boolean
}) {
  const [input, setInput] = useState('0.01')
  const [review, setReview] = useState<Review | null>(null)
  const [error, setError] = useState('')
  const [signature, setSignature] = useState('')
  const [busy, setBusy] = useState(false)
  const [tick, setTick] = useState(Date.now)
  const token = target && target.mint !== SOL ? target : null
  const symbol = wrap ? 'wSOL' : (token?.symbol ?? 'SKR')
  const output = wrap ? SOL : (token?.mint ?? SKR)
  const decimals = wrap ? 9 : token ? token.decimals : 6
  const owner = wallet.session?.address
  const network = wrap ? 'devnet' : 'mainnet'
  const remaining = Math.max(0, Math.ceil(((review?.created ?? 0) + 45_000 - tick) / 1000))
  const display = (raw: string) =>
    decimals === null || !Number.isInteger(decimals) || decimals < 0 || decimals > 18
      ? raw + ' raw units'
      : amountText(raw, decimals) + ' ' + symbol
  useEffect(() => {
    if (!review) return
    const timer = setInterval(() => setTick(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [review])
  async function quote() {
    if (!owner || wallet.network !== network) return
    setBusy(true)
    setError('')
    setReview(null)
    wallet.clearError()
    try {
      const next = await buildReview(network, { owner, output, amount: lamports(input) })
      setTick(Date.now())
      setReview(next)
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  async function approve() {
    if (!review || review.owner !== owner || wallet.network !== network || Date.now() - review.created > 45000) {
      setReview(null)
      setError('This review expired. Request a new one.')
      return
    }
    setError('')
    setBusy(true)
    try {
      const signed = await wallet.perform({ type: 'transaction', transaction: review.tx })
      if (!signed?.signed) return
      const confirmation = await submit(review, signed.signed)
      setSignature(confirmation)
      touchSuccess()
    } catch (e) {
      setError((e as Error).message + ' Check wallet activity before retrying.')
    } finally {
      setBusy(false)
      setReview(null)
    }
  }
  return (
    <Sheet
      title={wrap ? 'Wrap devnet SOL' : 'Jupiter swap'}
      source={source}
      close={() => {
        if (!busy) close()
      }}
    >
      <View style={styles.split}>
        <T kind="section" numberOfLines={1} style={styles.flex}>
          SOL → {symbol}
        </T>
        <Chip label={wrap ? 'Devnet' : 'Mainnet · real funds'} color={wrap ? c.violet : c.gold} />
      </View>
      {signature ? (
        <View style={styles.card}>
          <ShieldCheck size={32} color={c.green} />
          <T kind="section">{wrap ? 'Transaction submitted' : 'Swap confirmed'}</T>
          <T kind="mono" selectable>
            {signature}
          </T>
          <Action
            label="View on Solana Explorer"
            icon={ArrowUpRight}
            variant="secondary"
            onPress={() => external('https://explorer.solana.com/tx/' + signature + (wrap ? '?cluster=devnet' : ''))}
          />
        </View>
      ) : !owner || wallet.network !== network ? (
        <View style={styles.card}>
          <T>Jupiter swaps use mainnet SOL. Connect a mainnet wallet to review an order for {symbol}.</T>
          {owner ? <T kind="muted">Disconnect your devnet session first. You can also test a SOL wrap there.</T> : null}
          <Action icon={WalletIcon} label="Go to wallet" onPress={toWallet} />
        </View>
      ) : (
        <>
          <View style={styles.card}>
            <T kind="small">Output mint · {symbol}</T>
            <Address value={output} full />
            <T kind="small">You pay · SOL</T>
            <Field
              accessibilityLabel="SOL amount"
              keyboardType="decimal-pad"
              maxLength={19}
              editable={!busy}
              value={input}
              onChangeText={(t) => {
                setReview(null)
                setError('')
                setInput(t)
              }}
            />
            {!wrap && token?.price != null ? (
              <T kind="small">
                {symbol} · {price(token.price)} at scan time
              </T>
            ) : null}
          </View>
          {review ? (
            <View style={styles.card}>
              <Info name="Pay" value={units(review.amount / 1e9) + ' SOL'} />
              {review.order ? (
                <>
                  <Info name="Estimated output" value={display(review.order.outAmount)} />
                  <Info name="Minimum received" value={display(review.order.otherAmountThreshold)} />
                  <Info name="Slippage cap" value="0.50%" />
                  <Info name="Platform fee" value={(review.order.feeBps / 100).toFixed(2) + '%'} />
                  {Number.isFinite(review.order.priceImpact) ? (
                    <Info name="Price impact" value={review.order.priceImpact!.toFixed(2) + '%'} />
                  ) : null}
                </>
              ) : (
                <Info name="Receive" value={units(review.amount / 1e9) + ' wSOL'} />
              )}
              <Info name={wrap ? 'Network fee' : 'Fees + rent'} value={units(review.fee / 1e9) + ' SOL'} />
              <T kind="small" color={c.gold}>
                Review expires in {remaining}s
              </T>
            </View>
          ) : null}
          <T kind="muted">
            {wrap
              ? 'This creates or funds your own wrapped SOL account on devnet. A new account also needs a refundable rent deposit.'
              : 'Jupiter Metis exact-in quote. Verify the mint, amount, fees and minimum output in your wallet. A signed order will be submitted to Jupiter.'}
          </T>
          <ErrorBox text={error || wallet.error} />
          {review && remaining > 0 ? (
            <Action
              label={wrap ? 'Sign & submit wrap' : 'Sign & submit swap'}
              busy={busy}
              icon={ShieldCheck}
              onPress={approve}
            />
          ) : (
            <Action
              label={review ? 'Refresh quote' : wrap ? 'Review wrap' : 'Get Jupiter quote'}
              icon={review ? RotateCw : ArrowLeftRight}
              busy={busy}
              onPress={quote}
            />
          )}
        </>
      )}
    </Sheet>
  )
}
