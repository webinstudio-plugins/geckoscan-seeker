import { useRef, useState } from 'react'
import { AppState, Keyboard, Linking, ScrollView, StyleSheet, View } from 'react-native'
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera'
import * as Clipboard from 'expo-clipboard'
import { ArrowRight, Camera, ChevronRight, ClipboardPaste, Flashlight, ShieldCheck, X } from 'lucide-react-native'
import { featured } from '../../../shared/tokens'
import type { Scan, Snapshot } from '../../../shared/model'
import { parseMint } from '../mint'
import { age, price } from '../format'
import { Action, Change, ErrorBox, Field, IconButton, T, Token, Touch, c, font, styles } from './kit'
import { Finder } from './graphs'
import { logo } from './featured'

export function Scanner({ open, recent }: { open: (mint: string) => void; recent: Snapshot<Scan>[] }) {
  const [allowed, request] = useCameraPermissions()
  const [camera, setCamera] = useState(false)
  const [torch, setTorch] = useState(false)
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const handled = useRef(false)
  function close() {
    setTorch(false)
    setCamera(false)
  }
  function check(text: string) {
    try {
      const mint = parseMint(text)
      Keyboard.dismiss()
      close()
      setInput('')
      setError('')
      open(mint)
    } catch (e) {
      close()
      setError((e as Error).message)
    }
  }
  async function activate() {
    Keyboard.dismiss()
    setError('')
    try {
      const permission = allowed?.granted ? allowed : await request()
      if (!permission.granted) {
        setError('Camera access is off. Allow it in Android settings or paste a mint below.')
        return
      }
      handled.current = false
      setCamera(true)
    } catch {
      setError('Unable to open the camera. Try pasting the mint instead.')
    }
  }
  async function paste() {
    try {
      const text = await Clipboard.getStringAsync()
      if (!text) {
        setError('Clipboard is empty. Copy a Solana mint first.')
        return
      }
      check(text)
    } catch {
      setError('Clipboard unavailable. Paste into the field directly.')
    }
  }
  function barcode({ data }: BarcodeScanningResult) {
    if (handled.current || AppState.currentState !== 'active') return
    handled.current = true
    check(data)
  }
  return (
    <ScrollView
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
    >
      <View style={{ gap: 5 }}>
        <T kind="headline">
          Scan before you buy
          <T kind="headline" color={c.primary}>
            .
          </T>
        </T>
        <T kind="muted">Check liquidity, ownership and trading risk on Solana.</T>
      </View>
      {camera ? (
        <View style={[frame, { height: 300 }]}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            enableTorch={torch}
            barcodeScannerSettings={{ barcodeTypes: ['qr', 'aztec', 'datamatrix', 'pdf417', 'code128'] }}
            onBarcodeScanned={barcode}
            onMountError={() => {
              close()
              setError('Camera unavailable. Close other camera apps or paste a mint.')
            }}
          />
          <Finder active />
          <View style={[styles.split, { margin: 12 }]}>
            <IconButton label="Close camera" icon={X} onPress={close} />
            <IconButton label="Toggle flashlight" icon={Flashlight} active={torch} onPress={() => setTorch(!torch)} />
          </View>
          <View
            style={[
              styles.middle,
              {
                position: 'absolute',
                bottom: 16,
                alignSelf: 'center',
                padding: 9,
                backgroundColor: '#000000B0',
                borderRadius: 12,
              },
            ]}
          >
            <T kind="strong">Align the token QR code</T>
          </View>
        </View>
      ) : (
        <Touch accessibilityLabel="Open camera" onPress={activate} testID="camera" style={frame}>
          <View style={{ height: 205 }}>
            <Finder />
          </View>
          <View
            style={[
              styles.row,
              styles.middle,
              { backgroundColor: c.primary, borderRadius: 16, paddingVertical: 15, margin: 13, marginTop: 0 },
            ]}
          >
            <Camera color={c.dark} size={21} strokeWidth={2.2} />
            <T kind="strong" color={c.dark} style={{ fontSize: 16 }}>
              Open camera
            </T>
          </View>
        </Touch>
      )}
      <View style={{ gap: 9 }}>
        <T kind="strong">Mint address</T>
        <View style={[styles.field, styles.row, { paddingLeft: 0, paddingRight: 6, gap: 0 }]}>
          <Field
            value={input}
            onChangeText={(value) => {
              setInput(value)
              setError('')
            }}
            testID="mint-field"
            maxLength={800}
            placeholder="Solana address or token link"
            accessibilityLabel="Solana mint"
            returnKeyType="search"
            onSubmitEditing={() => check(input)}
            style={{ flex: 1, minHeight: 56, borderWidth: 0, fontSize: 14, paddingRight: 7 }}
          />
          {input.trim() ? (
            <IconButton testID="inspect" icon={ArrowRight} active label="Inspect mint" onPress={() => check(input)} />
          ) : (
            <Action label="Paste" compact variant="secondary" testID="paste" icon={ClipboardPaste} onPress={paste} />
          )}
        </View>
      </View>
      <ErrorBox text={error} />
      {!allowed?.canAskAgain && !allowed?.granted && error.includes('Camera access') ? (
        <Action label="Android settings" variant="secondary" onPress={() => Linking.openSettings()} />
      ) : null}
      <View style={{ gap: 10 }}>
        <View style={styles.split}>
          <T kind="strong">Quick scan</T>
          <T kind="small">Solana mainnet</T>
        </View>
        <View style={[styles.row, { gap: 7 }]}>
          {featured.slice(0, 5).map((token) => (
            <Touch
              key={token.mint}
              testID={'quick-' + token.symbol}
              onPress={() => open(token.mint)}
              accessibilityLabel={'Scan ' + token.symbol}
              style={[
                styles.flex,
                styles.middle,
                { borderRadius: 16, paddingVertical: 11, backgroundColor: c.panel, gap: 7 },
              ]}
            >
              <Token symbol={token.symbol} size={29} image={logo(token.mint)} />
              <T kind="small" color={c.text} style={{ fontFamily: font.bold }}>
                {token.symbol}
              </T>
            </Touch>
          ))}
        </View>
      </View>
      {recent.length ? (
        <View style={{ gap: 14 }}>
          <T kind="section">Recent scans</T>
          {recent.map(({ data, asOf }) => (
            <Touch key={data.mint} onPress={() => open(data.mint)} style={styles.row}>
              <Token symbol={data.symbol} image={logo(data.mint) ?? data.image} size={36} />
              <View style={styles.flex}>
                <T kind="strong" numberOfLines={1}>
                  {data.symbol}
                </T>
                <T kind="small">{age(asOf)} ago</T>
              </View>
              <T kind="strong">{price(data.price)}</T>
              <Change value={data.change} />
              <ChevronRight size={17} color={c.dim} />
            </Touch>
          ))}
        </View>
      ) : (
        <View style={[styles.row, { alignItems: 'flex-start' }]}>
          <ShieldCheck size={18} color={c.dim} />
          <T kind="small" style={styles.flex}>
            QR codes stay on this device. A scan reads market data and never signs a transaction.
          </T>
        </View>
      )}
    </ScrollView>
  )
}
const frame = {
  backgroundColor: '#15211D',
  height: 269,
  borderRadius: 25,
  overflow: 'hidden',
  borderWidth: 1,
  borderColor: '#324434',
} as const
