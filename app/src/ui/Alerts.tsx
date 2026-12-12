import { useState } from 'react'
import { Alert, Linking, ScrollView, Switch, View } from 'react-native'
import { BellPlus, BellRing, ChevronRight, RefreshCw, Trash2 } from 'lucide-react-native'
import { LinearGradient } from 'expo-linear-gradient'
import type { Scan, Snapshot } from '../../../shared/model'
import type { Watch } from '../alerts/useWatch'
import { targetNumber, type Direction, type Metric } from '../alerts/rules'
import { age, capital, price } from '../format'
import {
  Action,
  Address,
  Chip,
  ErrorBox,
  Field,
  Group,
  IconButton,
  Sheet,
  T,
  Token,
  Touch,
  c,
  styles,
  toast,
  touchSuccess,
} from './kit'
import { logo } from './featured'

export function WatchForm({
  snapshot,
  watch,
  done,
  close,
}: {
  snapshot: Snapshot<Scan>
  watch: Watch
  done: () => void
  close: () => void
}) {
  const { data: s } = snapshot
  const [metric, setMetric] = useState<Metric>('price')
  const [direction, setDirection] = useState<Direction>('above')
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const current = s[metric]
  const target = targetNumber(input)
  const willFire =
    current !== null && target !== null && (direction === 'above' ? current >= target : current <= target)
  async function create() {
    if (target === null) {
      setError('Enter a positive USD target.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await watch.add({ mint: s.mint, symbol: s.symbol, target, metric, direction })
      touchSuccess()
      toast('Watch saved on this phone')
      done()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Sheet title={'Watch ' + s.symbol} close={close} source={snapshot.source}>
      <View style={[styles.card, styles.row]}>
        <Token symbol={s.symbol} image={logo(s.mint) ?? s.image} />
        <View style={styles.flex}>
          <T kind="small">Current {metric} · USD</T>
          <T kind="section">{price(current)}</T>
        </View>
      </View>
      <Group
        selected={metric}
        options={
          [
            ['price', 'Price'],
            ['liquidity', 'DEX liquidity'],
          ] as const
        }
        change={(v) => {
          setMetric(v)
          setInput('')
        }}
      />
      <Group
        selected={direction}
        options={
          [
            ['above', 'At or above'],
            ['below', 'At or below'],
          ] as const
        }
        change={setDirection}
      />
      <Field
        keyboardType="decimal-pad"
        placeholder="Target in USD"
        accessibilityLabel="USD target"
        testID="watch-target"
        value={input}
        onChangeText={setInput}
        maxLength={30}
      />
      {current !== null && current > 0 ? (
        <View style={styles.row}>
          {[5, 10, 25].map((n) => (
            <Action
              key={n}
              style={styles.flex}
              label={(direction === 'above' ? '+' : '−') + n + '%'}
              compact
              variant="secondary"
              testID={'offset-' + n}
              onPress={() =>
                setInput(String(Number((current * (1 + (direction === 'above' ? n : -n) / 100)).toPrecision(8))))
              }
            />
          ))}
        </View>
      ) : null}
      <T kind="muted">
        {willFire
          ? 'This condition is met. You’ll get a notification on the next successful check.'
          : 'We’ll alert once when the target is reached and rearm when it moves back across the threshold.'}
      </T>
      <ErrorBox text={error} />
      {error.includes('settings') ? (
        <Action variant="secondary" label="Open Android settings" onPress={() => Linking.openSettings()} />
      ) : null}
      <Action
        label="Save alert"
        testID="save-watch"
        icon={BellPlus}
        onPress={create}
        busy={busy}
        disabled={!input.trim()}
      />
      <T kind="small">
        Checks run every minute while open. Android schedules background work at intervals of at least 15 minutes and
        can delay it.
      </T>
    </Sheet>
  )
}

export function Alerts({ watch, inspect, scan }: { watch: Watch; inspect: (mint: string) => void; scan: () => void }) {
  const enabled = watch.rules.filter((rule) => rule.enabled).length
  return (
    <ScrollView contentContainerStyle={styles.page} showsVerticalScrollIndicator={false}>
      <View style={styles.split}>
        <View style={{ gap: 4 }}>
          <T kind="headline">Alerts</T>
          <T kind="muted">{enabled} active · Stored on this device</T>
        </View>
        {watch.rules.length ? (
          <IconButton icon={RefreshCw} label="Check alerts now" onPress={watch.refresh} disabled={watch.checking} />
        ) : null}
      </View>
      <ErrorBox text={watch.message} retry={watch.refresh} />
      {watch.message.includes('Android settings') ? (
        <Action label="Notification settings" variant="secondary" onPress={() => Linking.openSettings()} />
      ) : null}
      {!watch.rules.length ? (
        <LinearGradient
          colors={['#203029', '#13191B']}
          style={[styles.card, styles.middle, { paddingVertical: 32, paddingHorizontal: 22, gap: 18 }]}
        >
          <View
            style={[
              styles.middle,
              { width: 104, height: 104, borderWidth: 1, borderColor: '#415438', borderRadius: 60 },
            ]}
          >
            <View style={[styles.middle, { width: 73, height: 73, borderRadius: 42, backgroundColor: '#31472D' }]}>
              <BellRing color={c.primary} size={34} strokeWidth={1.9} />
            </View>
          </View>
          <T kind="section">Catch a liquidity drop</T>
          <T kind="muted" style={{ textAlign: 'center' }}>
            Scan a mint and tap Watch. Set a price target or get a heads-up when DEX liquidity falls.
          </T>
          <Action label="Scan a token" icon={BellPlus} onPress={scan} style={{ alignSelf: 'stretch' }} />
        </LinearGradient>
      ) : (
        watch.rules.map((rule) => (
          <View key={rule.id} testID="alert-rule" style={styles.card}>
            <View style={styles.row}>
              <Token symbol={rule.symbol} image={logo(rule.mint)} size={40} />
              <View style={styles.flex}>
                <T kind="strong" numberOfLines={1}>
                  {rule.symbol} · {capital(rule.metric)}
                </T>
                <Address value={rule.mint} />
              </View>
              <Switch
                accessibilityLabel={'Enable ' + rule.symbol + ' alert'}
                value={rule.enabled}
                onValueChange={() => watch.change(rule)}
                thumbColor={rule.enabled ? c.primary : c.quiet}
                trackColor={{ true: '#516637', false: c.border }}
              />
            </View>
            <View style={styles.split}>
              <View style={styles.flex}>
                <T kind="small">{rule.direction === 'above' ? 'At or above' : 'At or below'}</T>
                <T kind="section" numberOfLines={1} adjustsFontSizeToFit>
                  {price(rule.target)}
                </T>
              </View>
              <Chip
                label={!rule.enabled ? 'Paused' : !rule.checkedAt ? 'Pending' : rule.inside ? 'Target met' : 'Watching'}
                color={!rule.enabled ? c.dim : rule.inside ? c.gold : c.green}
              />
            </View>
            <T kind="muted">
              {rule.checkedAt
                ? 'Last ' + price(rule.last) + ' · ' + age(rule.checkedAt) + ' ago'
                : 'Waiting for a fresh quote'}
            </T>
            {rule.firedAt ? <T kind="small">Last notification · {new Date(rule.firedAt).toLocaleString()}</T> : null}
            <View style={styles.line} />
            <View style={styles.split}>
              <Touch testID="review-watch" style={[styles.row, { minHeight: 44 }]} onPress={() => inspect(rule.mint)}>
                <T kind="strong" color={c.primary}>
                  View token
                </T>
                <ChevronRight size={18} color={c.primary} />
              </Touch>
              <IconButton
                icon={Trash2}
                label="Delete alert"
                onPress={() =>
                  Alert.alert('Remove this alert?', rule.symbol + ' · ' + price(rule.target), [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Remove', style: 'destructive', onPress: () => void watch.change(rule, true) },
                  ])
                }
              />
            </View>
          </View>
        ))
      )}
      {watch.rules.length ? (
        <Action icon={BellPlus} label="Watch another token" variant="secondary" onPress={scan} />
      ) : null}
      <View style={{ gap: 5 }}>
        <T kind="strong">How often we check</T>
        <T kind="muted">
          Every minute while open. Android controls background timing, typically 15 minutes or longer. Battery saver or
          force-stop can delay checks. Tap an alert to open its scan.
        </T>
      </View>
    </ScrollView>
  )
}
