import { useCallback, useEffect, useRef, useState } from 'react'
import { BackHandler, Image, Keyboard, Linking, ScrollView, StyleSheet, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { StatusBar } from 'expo-status-bar'
import * as SplashScreen from 'expo-splash-screen'
import { useFonts } from 'expo-font'
import { Bell, ChartNoAxesCombined, ChevronDown, ScanLine, Wallet as WalletIcon } from 'lucide-react-native'
import type { Scan, Snapshot, Source } from '../shared/model'
import { isMint } from '../shared/tokens'
import { useWallet } from './src/wallet/useWallet'
import { useWatch } from './src/alerts/useWatch'
import { onNotificationTap } from './src/alerts/monitor'
import { origin, probe, readScan } from './src/data'
import { Action, Credit, ErrorBox, Loading, T, Touch, c, font, styles, touchSuccess } from './src/ui/kit'
import { Scanner } from './src/ui/Scanner'
import { Markets } from './src/ui/Markets'
import { Report } from './src/ui/Report'
import { Alerts, WatchForm } from './src/ui/Alerts'
import { WalletScreen, ProofSheet } from './src/ui/Wallet'
import { Swap } from './src/ui/Swap'
import { Settings } from './src/ui/Settings'

void SplashScreen.preventAutoHideAsync().catch(() => {})
const tabs = [
  ['Scan', ScanLine],
  ['Markets', ChartNoAxesCombined],
  ['Alerts', Bell],
  ['Wallet', WalletIcon],
] as const
type Tab = (typeof tabs)[number][0]
type Panel = 'settings' | 'watch' | 'swap' | 'wrap' | 'proof' | null

export default function App() {
  const [ready, fontError] = useFonts({
    ManropeMedium: require('@expo-google-fonts/manrope/500Medium/Manrope_500Medium.ttf'),
    ManropeBold: require('@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf'),
    SpaceMedium: require('@expo-google-fonts/space-grotesk/500Medium/SpaceGrotesk_500Medium.ttf'),
    SpaceBold: require('@expo-google-fonts/space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf'),
  })
  useEffect(() => {
    if (ready || fontError) void SplashScreen.hideAsync().catch(() => {})
  }, [ready, fontError])
  if (!ready && !fontError) return null
  return (
    <SafeAreaProvider>
      <Main />
    </SafeAreaProvider>
  )
}

function Main() {
  const wallet = useWallet()
  const watch = useWatch()
  const [tab, setTab] = useState<Tab>('Scan')
  const [panel, setPanel] = useState<Panel>(null)
  const [base, setBase] = useState('')
  const [source, setSource] = useState<Source>('public')
  const [recent, setRecent] = useState<Snapshot<Scan>[]>([])
  const [snapshot, setSnapshot] = useState<Snapshot<Scan> | null>(null)
  const [attempt, setAttempt] = useState('')
  const [loading, setLoading] = useState(false)
  const [failure, setFailure] = useState('')
  const sequence = useRef(0)
  const close = () => setPanel(null)
  const active = watch.rules.filter((rule) => rule.enabled).length
  const settings = () => setPanel('settings')
  const go = useCallback((next: Tab) => {
    Keyboard.dismiss()
    setPanel(null)
    setTab(next)
  }, [])
  const reset = useCallback(() => {
    sequence.current++
    setSnapshot(null)
    setAttempt('')
    setFailure('')
    setLoading(false)
    go('Scan')
  }, [go])
  const inspect = useCallback(
    async (mint: string) => {
      if (!isMint(mint)) return
      const task = ++sequence.current
      go('Scan')
      setAttempt(mint)
      setSnapshot((prior) => (prior?.data.mint === mint ? prior : null))
      setLoading(true)
      setFailure('')
      try {
        const result = await readScan(mint)
        if (task !== sequence.current) return
        setSnapshot(result)
        setSource(result.source)
        setRecent((prev) => [result, ...prev.filter((v) => v.data.mint !== mint)].slice(0, 6))
        touchSuccess()
      } catch (e) {
        if (task === sequence.current) setFailure((e as Error).message)
      } finally {
        if (task === sequence.current) setLoading(false)
      }
    },
    [go],
  )
  useEffect(() => {
    let live = true
    void origin()
      .then(async (url) => {
        if (!live) return
        setBase(url)
        if (url) {
          const mode = await probe(url)
          if (live) setSource(mode)
        }
      })
      .catch(() => {
        if (live) setFailure('Cannot reach your configured proxy. Open Data source to choose a feed.')
      })
    return () => {
      live = false
    }
  }, [])
  useEffect(() => {
    function receive(url?: string | null) {
      const mint = /^geckoscan:\/\/scan\/([1-9A-HJ-NP-Za-km-z]{32,44})$/.exec(url ?? '')?.[1]
      if (isMint(mint)) void inspect(mint)
    }
    const notifications = onNotificationTap(inspect)
    void Linking.getInitialURL().then(receive)
    const links = Linking.addEventListener('url', (e) => receive(e.url))
    return () => {
      notifications()
      links.remove()
    }
  }, [inspect])
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (tab !== 'Scan') {
        go('Scan')
        return true
      }
      if (attempt) {
        reset()
        return true
      }
      return false
    })
    return () => sub.remove()
  }, [tab, go, reset, attempt])
  function saved(value: string, mode: Source) {
    setBase(value)
    setSource(mode)
    setRecent([])
    reset()
    void watch.refresh()
  }
  const proof = () => setPanel('proof')
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style="light" />
      <View style={[styles.split, { paddingHorizontal: 20, height: 60 }]}>
        <View style={[styles.row, { gap: 9 }]}>
          <Image source={require('./assets/icon.png')} style={{ width: 34, height: 34, borderRadius: 11 }} />
          <T kind="section" style={{ fontSize: 21, letterSpacing: -0.9 }}>
            GeckoScan
          </T>
        </View>
        <Touch
          testID="settings"
          accessibilityLabel="Data source"
          onPress={settings}
          style={[
            styles.row,
            { paddingHorizontal: 11, gap: 7, minHeight: 39, borderRadius: 20, backgroundColor: c.panel },
          ]}
        >
          <View
            style={{ width: 7, height: 7, borderRadius: 7, backgroundColor: source === 'pro' ? c.primary : c.violet }}
          />
          <T kind="small" color={c.text} style={{ fontFamily: font.bold }}>
            {source === 'pro' ? 'CG Pro' : base ? 'Proxy' : 'Public feed'}
          </T>
          <ChevronDown size={15} color={c.dim} />
        </Touch>
      </View>
      <View style={styles.flex}>
        {tab === 'Scan' ? (
          snapshot ? (
            <Report
              snapshot={snapshot}
              wallet={wallet}
              back={reset}
              refresh={() => inspect(snapshot.data.mint)}
              watch={() => setPanel('watch')}
              swap={() => setPanel('swap')}
              busy={loading}
              error={failure}
              showProof={proof}
            />
          ) : loading || failure ? (
            <ScrollView contentContainerStyle={styles.page}>
              {loading ? (
                <Loading label="Checking Solana pools and holders…" />
              ) : (
                <ErrorBox text={failure} retry={attempt ? () => inspect(attempt) : settings} />
              )}
              <Action label="Back to scanner" variant="secondary" onPress={reset} />
              {failure ? <Action label="Data source" variant="ghost" onPress={settings} /> : null}
            </ScrollView>
          ) : (
            <Scanner open={inspect} recent={recent} />
          )
        ) : null}
        {tab === 'Markets' ? <Markets open={inspect} /> : null}
        {tab === 'Alerts' ? <Alerts watch={watch} inspect={inspect} scan={reset} /> : null}
        {tab === 'Wallet' ? (
          <WalletScreen
            wallet={wallet}
            target={snapshot?.data ?? null}
            source={source}
            inspect={inspect}
            settings={settings}
            showProof={proof}
            swap={() => setPanel(wallet.network === 'mainnet' ? 'swap' : 'wrap')}
          />
        ) : null}
      </View>
      <Credit source={source} />
      <View
        style={[
          styles.row,
          {
            gap: 0,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
            paddingTop: 3,
            paddingBottom: 4,
            backgroundColor: '#0F1316',
          },
        ]}
      >
        {tabs.map(([name, Icon]) => {
          const selected = tab === name
          const color = selected ? c.primary : c.quiet
          return (
            <Touch
              accessibilityRole="tab"
              accessibilityLabel={name}
              accessibilityState={{ selected }}
              key={name}
              testID={'tab-' + name.toLowerCase()}
              style={[styles.flex, styles.middle, { height: 65, gap: 2 }]}
              onPress={() => {
                wallet.clearError()
                if (name === 'Scan' && tab === 'Scan') reset()
                else go(name)
              }}
            >
              <View
                style={[
                  styles.middle,
                  { backgroundColor: selected ? '#212D1F' : 'transparent', borderRadius: 20, width: 54, height: 32 },
                ]}
              >
                <Icon size={22} color={color} strokeWidth={selected ? 2.2 : 1.85} />
                {name === 'Alerts' && active > 0 ? (
                  <View
                    style={{
                      position: 'absolute',
                      right: 8,
                      top: 3,
                      width: 8,
                      height: 8,
                      borderRadius: 8,
                      backgroundColor: c.primary,
                    }}
                  />
                ) : null}
              </View>
              <T kind="small" color={color} style={{ fontFamily: font.bold }}>
                {name}
              </T>
            </Touch>
          )
        })}
      </View>
      {panel === 'settings' ? <Settings source={source} base={base} saved={saved} close={close} /> : null}
      {panel === 'proof' && wallet.proof ? <ProofSheet proof={wallet.proof} close={close} /> : null}
      {panel === 'watch' && snapshot ? (
        <WatchForm snapshot={snapshot} watch={watch} close={close} done={() => go('Alerts')} />
      ) : null}
      {panel === 'swap' || panel === 'wrap' ? (
        <Swap
          wrap={panel === 'wrap'}
          wallet={wallet}
          target={snapshot?.data ?? null}
          source={source}
          close={close}
          toWallet={() => {
            if (!wallet.session) wallet.selectNetwork('mainnet')
            go('Wallet')
          }}
        />
      ) : null}
    </SafeAreaView>
  )
}
