import { useState, type ReactNode } from 'react'
import {
  ActivityIndicator,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  ToastAndroid,
  View,
  type PressableProps,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { ArrowUpRight, Check, Copy, X, type LucideIcon } from 'lucide-react-native'
import * as Clipboard from 'expo-clipboard'
import * as Haptics from 'expo-haptics'
import { attribution, attributionUrl, type Source } from '../../../shared/model'
import { ellipsify } from '../../utils/ellipsify'
import { percent } from '../format'

export const c = {
  bg: '#0B0E10',
  panel: '#15191D',
  raised: '#1D2328',
  border: '#293036',
  soft: '#20262A',
  primary: '#C0F870',
  green: '#65E4BB',
  gold: '#FFC476',
  red: '#FF8585',
  violet: '#B6A1FF',
  text: '#F5F7F6',
  dim: '#A7B0B7',
  quiet: '#8E99A0',
  dark: '#10170C',
  clear: 'transparent',
}
export const font = {
  regular: 'ManropeMedium',
  bold: 'ManropeBold',
  display: 'SpaceBold',
  medium: 'SpaceMedium',
  mono: 'monospace',
}
export const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  split: { flexDirection: 'row', alignItems: 'center', gap: 10, justifyContent: 'space-between' },
  stack: { gap: 14 },
  flex: { flex: 1 },
  middle: { alignItems: 'center', justifyContent: 'center' },
  page: { paddingHorizontal: 20, paddingTop: 14, paddingBottom: 26, gap: 18 },
  card: { borderRadius: 22, backgroundColor: c.panel, padding: 17, borderWidth: 1, borderColor: c.soft, gap: 13 },
  line: { height: StyleSheet.hairlineWidth, backgroundColor: c.border },
  field: {
    backgroundColor: c.panel,
    borderWidth: 1,
    borderColor: c.border,
    borderRadius: 16,
    paddingHorizontal: 15,
    minHeight: 54,
    color: c.text,
    fontFamily: font.regular,
    fontSize: 16,
  },
})

type Type = 'body' | 'muted' | 'small' | 'label' | 'strong' | 'section' | 'headline' | 'big' | 'number' | 'mono'
const types: Record<Type, TextStyle> = {
  body: { fontFamily: font.regular, fontSize: 15, lineHeight: 22, color: c.text },
  muted: { fontFamily: font.regular, fontSize: 14, lineHeight: 21, color: c.dim },
  small: { fontFamily: font.regular, fontSize: 12, lineHeight: 18, color: c.dim },
  label: { fontFamily: font.bold, fontSize: 12, letterSpacing: 0.85, color: c.dim },
  strong: { fontFamily: font.bold, fontSize: 15, color: c.text },
  section: { fontFamily: font.display, fontSize: 20, letterSpacing: -0.55, color: c.text },
  headline: { fontFamily: font.display, fontSize: 32, lineHeight: 39, letterSpacing: -1.25, color: c.text },
  big: { fontFamily: font.display, fontSize: 38, lineHeight: 45, letterSpacing: -1.55, color: c.text },
  number: { fontFamily: font.medium, fontSize: 18, letterSpacing: -0.5, color: c.text, fontVariant: ['tabular-nums'] },
  mono: { fontFamily: font.mono, fontSize: 13, lineHeight: 19, color: c.dim },
}
export function T({ kind = 'body', color, style, ...props }: TextProps & { kind?: Type; color?: string }) {
  return <Text maxFontSizeMultiplier={1.55} {...props} style={[types[kind], color ? { color } : null, style]} />
}
export function tap() {
  void Haptics.selectionAsync().catch(() => {})
}
export function touchSuccess() {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
}
export function toast(message: string) {
  ToastAndroid.show(message, ToastAndroid.SHORT)
}
export function external(url: string) {
  void Linking.openURL(url).catch(() => toast('Could not open this link.'))
}
export function Touch({
  onPress,
  style,
  children,
  ...props
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle> }) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      onPress={(e) => {
        tap()
        onPress?.(e)
      }}
      style={({ pressed }) => [style, { opacity: props.disabled ? 0.5 : pressed ? 0.65 : 1 }]}
    >
      {children}
    </Pressable>
  )
}
type ActionProps = {
  label: string
  icon?: LucideIcon
  variant?: 'solid' | 'secondary' | 'ghost' | 'danger'
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  compact?: boolean
  style?: StyleProp<ViewStyle>
  testID?: string
}
export function Action({
  label,
  icon: Icon,
  variant = 'solid',
  onPress,
  disabled,
  busy,
  compact,
  style,
  testID,
}: ActionProps) {
  const color = variant === 'solid' ? c.dark : variant === 'danger' ? c.red : variant === 'ghost' ? c.primary : c.text
  return (
    <Touch
      testID={testID}
      disabled={disabled || busy}
      accessibilityLabel={label}
      onPress={onPress}
      style={[
        styles.row,
        styles.middle,
        {
          backgroundColor: variant === 'solid' ? c.primary : variant === 'secondary' ? c.raised : 'transparent',
          minHeight: compact ? 44 : 53,
          paddingVertical: 10,
          paddingHorizontal: compact ? 12 : 17,
          borderRadius: compact ? 14 : 17,
          gap: 8,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={color} size={18} />
      ) : Icon ? (
        <Icon color={color} size={compact ? 17 : 20} strokeWidth={2.1} />
      ) : null}
      <T
        kind="strong"
        color={color}
        numberOfLines={1}
        adjustsFontSizeToFit
        style={{ fontSize: compact ? 14 : 16, flexShrink: 1 }}
      >
        {label}
      </T>
    </Touch>
  )
}
export function IconButton({
  icon: Icon,
  label,
  onPress,
  active,
  disabled,
  testID,
}: {
  icon: LucideIcon
  label: string
  onPress: () => void
  active?: boolean
  disabled?: boolean
  testID?: string
}) {
  return (
    <Touch
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityLabel={label}
      style={[
        styles.middle,
        { width: 44, height: 44, borderRadius: 15, backgroundColor: active ? '#2A3720' : c.panel },
      ]}
    >
      <Icon size={20} color={active ? c.primary : c.text} strokeWidth={1.9} />
    </Touch>
  )
}
export function Chip({ label, color = c.primary }: { label: string; color?: string }) {
  return (
    <View style={{ backgroundColor: color + '18', borderRadius: 9, paddingVertical: 5, paddingHorizontal: 9 }}>
      <T kind="strong" color={color} style={{ fontSize: 12 }}>
        {label}
      </T>
    </View>
  )
}
export function Change({ value }: { value: number | null }) {
  return <Chip color={value === null ? c.dim : value >= 0 ? c.green : c.red} label={percent(value, true)} />
}
export function Group<TValue extends string>({
  options,
  selected,
  change,
  disabled,
}: {
  options: readonly (readonly [TValue, string])[]
  selected: TValue
  change: (v: TValue) => void
  disabled?: boolean
}) {
  return (
    <View style={[styles.row, { backgroundColor: c.panel, borderRadius: 16, padding: 4, gap: 3 }]}>
      {options.map(([id, name]) => (
        <Touch
          key={id}
          onPress={() => change(id)}
          disabled={disabled}
          accessibilityState={{ selected: id === selected }}
          testID={'option-' + id}
          style={[
            styles.flex,
            styles.middle,
            {
              minHeight: 42,
              borderRadius: 12,
              backgroundColor: selected === id ? c.border : 'transparent',
              paddingHorizontal: 4,
            },
          ]}
        >
          <T
            kind="strong"
            numberOfLines={1}
            adjustsFontSizeToFit
            color={selected === id ? c.primary : c.dim}
            style={{ fontSize: 14 }}
          >
            {name}
          </T>
        </Touch>
      ))}
    </View>
  )
}
export function Field({ style, ...props }: TextInputProps) {
  return (
    <TextInput
      placeholderTextColor={c.quiet}
      selectionColor={c.primary}
      autoCorrect={false}
      autoCapitalize="none"
      {...props}
      style={[styles.field, style]}
    />
  )
}
export function Token({ symbol, image, size = 44 }: { symbol: string; image?: string | null; size?: number }) {
  const [failed, setFailed] = useState('')
  const colors = [c.primary, c.green, c.violet, c.gold, '#78D4FF', c.red]
  const shade = colors[(symbol.charCodeAt(0) || 0) % colors.length]!
  if (
    image &&
    failed !== image &&
    /^https:\/\/(?:coin-images\.coingecko\.com|assets\.coingecko\.com|assets\.geckoterminal\.com)\//.test(image)
  )
    return (
      <Image
        source={{ uri: image }}
        onError={() => setFailed(image)}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: c.raised }}
      />
    )
  return (
    <View style={[styles.middle, { width: size, height: size, borderRadius: size / 2, backgroundColor: shade + '1E' }]}>
      <T kind="section" color={shade} style={{ fontSize: size * 0.4 }}>
        {symbol.slice(0, 1).toUpperCase()}
      </T>
    </View>
  )
}
export function Address({ value, full = false }: { value: string; full?: boolean }) {
  const [copied, setCopied] = useState(false)
  async function copy() {
    try {
      await Clipboard.setStringAsync(value)
      setCopied(true)
      toast('Address copied')
      setTimeout(() => setCopied(false), 1700)
    } catch {
      toast('Could not copy this address')
    }
  }
  return (
    <Touch
      accessibilityLabel={'Copy ' + value}
      onPress={copy}
      hitSlop={7}
      style={[styles.row, { gap: 7, minHeight: 30, alignSelf: 'flex-start' }]}
    >
      <T kind="mono" selectable={false} style={{ flexShrink: 1 }}>
        {full ? value : ellipsify(value, 6, '…')}
      </T>
      {copied ? <Check size={15} color={c.primary} /> : <Copy size={14} color={c.dim} />}
    </Touch>
  )
}
export function ErrorBox({ text, retry }: { text?: string; retry?: () => void }) {
  if (!text) return null
  return (
    <View
      accessibilityRole="alert"
      style={[styles.card, { borderColor: '#54373A', backgroundColor: '#271B1F', gap: 6 }]}
    >
      <T kind="muted" color="#FFCECE">
        {text}
      </T>
      {retry ? (
        <Action
          label="Try again"
          compact
          variant="ghost"
          style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }}
          onPress={retry}
        />
      ) : null}
    </View>
  )
}
export function Loading({ label }: { label: string }) {
  return (
    <View style={[styles.middle, { gap: 14, paddingVertical: 34 }]}>
      <ActivityIndicator color={c.primary} size="large" />
      <T kind="muted">{label}</T>
    </View>
  )
}

export function Credit({ source }: { source?: Source }) {
  return (
    <View
      style={[
        styles.row,
        {
          justifyContent: 'center',
          gap: 14,
          flexWrap: 'wrap',
          rowGap: 0,
          borderTopWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
          backgroundColor: c.bg,
        },
      ]}
    >
      <Touch
        onPress={() => external(attributionUrl)}
        accessibilityRole="link"
        style={[styles.row, { gap: 4, minHeight: 36 }]}
      >
        <T kind="small" color={c.text} style={{ fontFamily: font.bold }}>
          {attribution}
        </T>
        <ArrowUpRight color={c.primary} size={14} />
      </Touch>
      {source === 'public' ? (
        <Touch
          accessibilityRole="link"
          onPress={() => external('https://www.geckoterminal.com/')}
          style={[styles.row, { gap: 2, minHeight: 36 }]}
        >
          <T kind="small">GeckoTerminal</T>
          <ArrowUpRight color={c.dim} size={13} />
        </Touch>
      ) : null}
    </View>
  )
}

export function Sheet({
  title,
  children,
  close,
  source,
}: {
  title: string
  children: ReactNode
  close: () => void
  source?: Source
}) {
  return (
    <Modal
      visible
      presentationStyle="overFullScreen"
      animationType="slide"
      transparent
      onRequestClose={close}
      statusBarTranslucent
    >
      <SafeAreaView style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: '#000000B0' }} edges={['top']}>
        <Pressable onPress={close} accessibilityLabel="Close panel" style={StyleSheet.absoluteFill} />
        <SafeAreaView
          edges={['bottom']}
          style={{
            maxHeight: '95%',
            backgroundColor: c.bg,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            borderWidth: 1,
            borderColor: c.border,
          }}
        >
          <View style={[styles.split, { paddingHorizontal: 20, paddingTop: 16, paddingBottom: 6 }]}>
            <T kind="section" style={{ flex: 1 }}>
              {title}
            </T>
            <IconButton icon={X} label="Close" onPress={close} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
            {children}
          </ScrollView>
          <Credit source={source} />
        </SafeAreaView>
      </SafeAreaView>
    </Modal>
  )
}
