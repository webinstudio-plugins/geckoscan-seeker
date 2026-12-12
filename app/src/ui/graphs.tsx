import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from 'react-native'
import Svg, { Circle, Defs, G, Line, LinearGradient, Path, RadialGradient, Rect, Stop } from 'react-native-svg'
import { useEffect, useRef, useState } from 'react'
import { c, font, styles, T, tap } from './kit'
import { compact, price } from '../format'
import type { Assessment } from '../../../shared/risk'

export function Finder({ active = false }: { active?: boolean }) {
  const [progress] = useState(() => new Animated.Value(0.75))
  useEffect(() => {
    let mounted = true
    const sweep = Animated.loop(
      Animated.sequence([
        Animated.timing(progress, {
          toValue: 1,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(progress, {
          toValue: 0,
          duration: 2400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
      { iterations: active ? -1 : 1 },
    )
    function update(reduced: boolean) {
      if (!mounted) return
      sweep.stop()
      if (reduced) {
        progress.setValue(0.75)
        return
      }
      sweep.reset()
      progress.setValue(0)
      sweep.start()
    }
    const change = AccessibilityInfo.addEventListener('reduceMotionChanged', update)
    void AccessibilityInfo.isReduceMotionEnabled().then(update, () => update(true))
    return () => {
      mounted = false
      change.remove()
      sweep.stop()
    }
  }, [active, progress])
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.middle]}>
      <Svg width="100%" height="100%" viewBox="0 0 340 224" preserveAspectRatio="xMidYMid slice">
        <Defs>
          <RadialGradient id="glow" cx="50%" cy="46%" rx="70%" ry="85%">
            <Stop offset="0" stopColor="#394F31" />
            <Stop offset={0.63} stopColor="#1B2924" />
            <Stop offset="1" stopColor="#131D1D" />
          </RadialGradient>
        </Defs>
        {!active && (
          <>
            <Rect width={340} height={224} fill="url(#glow)" />
            <G opacity={0.28} fill="#80B080">
              {Array.from({ length: 260 }, (_, i) => (
                <Circle key={i} cx={8 + (i % 20) * 17} cy={10 + Math.floor(i / 20) * 17} r={0.9} />
              ))}
            </G>
            {[56, 85, 115, 148, 187].map((r, i) => (
              <Circle
                key={r}
                cx={170}
                cy={108}
                r={r}
                stroke="#9CCC74"
                strokeDasharray={i === 1 ? '2 5' : undefined}
                strokeWidth={1}
                opacity={i === 1 ? 0.38 : 0.15}
                fill="none"
              />
            ))}
            <Circle
              cx={170}
              cy={108}
              r={67}
              stroke={c.primary}
              opacity={0.45}
              strokeWidth={1}
              strokeDasharray="1 6"
              fill="none"
            />
            <G fill={c.primary}>
              <Circle cx={78} cy={39} r={2.6} />
              <Circle cx={270} cy={165} r={2.6} />
              <Circle cx={278} cy={68} r={1.8} />
            </G>
            <G
              transform="translate(138 76)"
              stroke={c.primary}
              fill="none"
              strokeWidth={5.5}
              strokeLinejoin="round"
              strokeLinecap="round"
            >
              <Rect x={3} y={3} width={22} height={22} rx={4} />
              <Rect x={39} y={3} width={22} height={22} rx={4} />
              <Rect x={3} y={39} width={22} height={22} rx={4} />
              <Path d="M39 39h8v8m14-8v8m-22 7v7m15-6h7v6" />
              <Path d="M14 14h.3M50 14h.3M14 50h.3" />
            </G>
          </>
        )}
        <Path
          d="M105 66V54Q105 43 116 43H128 M212 43H224Q235 43 235 54V66 M235 150V162Q235 173 224 173H212 M128 173H116Q105 173 105 162V150"
          stroke={c.primary}
          strokeWidth={3.5}
          strokeLinecap="round"
          fill="none"
        />
      </Svg>
      <Animated.View
        style={{
          position: 'absolute',
          width: '50%',
          height: 2,
          borderRadius: 2,
          backgroundColor: c.primary,
          opacity: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0.35, 1, 0.35] }),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-66, 56] }) }],
        }}
      >
        <View
          style={{
            position: 'absolute',
            height: 10,
            top: -4,
            left: 0,
            right: 0,
            backgroundColor: c.primary + '17',
            borderRadius: 6,
          }}
        />
      </Animated.View>
    </View>
  )
}

export function Chart({ candles }: { candles: number[][] }) {
  const width = useRef(0)
  const lastPulse = useRef(0)
  const [selection, select] = useState<number | null>(null)
  const usable = candles.filter((row) => row.length === 6 && row.every(Number.isFinite)).slice(-24)
  const values = usable.map((row) => row[4]!)
  if (values.length < 2) return <T kind="small">Not enough hourly candles to plot this pool yet.</T>
  const hi = Math.max(...values),
    lo = Math.min(...values),
    up = values.at(-1)! >= values[0]!
  const tint = up ? c.green : c.red
  const maxVol = Math.max(1, ...usable.map((row) => row[5]!))
  const x = (i: number) => 6 + (308 * i) / (values.length - 1)
  const y = (v: number) => (hi === lo ? 47 : 81 - (68 * (v - lo)) / (hi - lo))
  const path = values.map((v, i) => (i === 0 ? 'M' : 'L') + x(i).toFixed(2) + ' ' + y(v).toFixed(2)).join(' ')
  const first = new Date(usable[0]![0]! * 1000)
  const last = new Date(usable.at(-1)![0]! * 1000)
  const time = (d: Date) => d.getHours().toString().padStart(2, '0') + ':00'
  const point = selection === null ? null : usable[selection]
  function inspect(position: number) {
    if (width.current <= 0 || !Number.isFinite(position)) return
    const fraction = Math.max(0, Math.min(1, ((position * 320) / width.current - 6) / 308))
    const index = Math.round(fraction * (values.length - 1))
    if (index === selection) return
    if (Date.now() - lastPulse.current >= 55) {
      tap()
      lastPulse.current = Date.now()
    }
    select(index)
  }
  return (
    <View
      testID="hourly-chart"
      accessible
      accessibilityRole="image"
      accessibilityLabel={'Hourly closes between ' + price(lo) + ' and ' + price(hi)}
      style={{ gap: 2 }}
      onLayout={(event) => {
        width.current = event.nativeEvent.layout.width
      }}
      onStartShouldSetResponder={() => true}
      onResponderGrant={(e) => inspect(e.nativeEvent.locationX)}
      onResponderMove={(e) => inspect(e.nativeEvent.locationX)}
      onResponderTerminate={() => select(null)}
      onResponderRelease={() => select(null)}
    >
      <Svg pointerEvents="none" viewBox="0 0 320 110" width="100%" height={110} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
            <Stop offset={0} stopColor={tint} stopOpacity={0.28} />
            <Stop offset={1} stopColor={tint} stopOpacity={0} />
          </LinearGradient>
        </Defs>
        {[14, 47, 80].map((h) => (
          <Line key={h} x1={0} x2={320} y1={h} y2={h} stroke={c.border} strokeDasharray="3 5" />
        ))}
        <Path d={path + ' L314 100 L6 100 Z'} fill="url(#fill)" />
        <Path d={path} stroke={tint} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
        <Circle cx={314} cy={y(values.at(-1)!)} r={6} fill={tint} opacity={0.2} />
        <Circle cx={314} cy={y(values.at(-1)!)} r={3.4} fill={tint} />
        {usable.map((row, i) => (
          <Rect
            key={i}
            x={x(i) - 3}
            y={109 - (18 * row[5]!) / maxVol}
            height={Math.max(1, (18 * row[5]!) / maxVol)}
            width={6}
            fill={row[4]! >= row[1]! ? c.green : c.red}
            opacity={0.35}
            rx={1}
          />
        ))}
        {selection !== null && point ? (
          <G>
            <Line x1={x(selection)} x2={x(selection)} y1={1} y2={109} stroke={c.text} strokeDasharray="3 4" />
            <Circle cx={x(selection)} cy={y(point[4]!)} r={5} fill={c.bg} stroke={c.text} strokeWidth={2} />
          </G>
        ) : null}
      </Svg>
      <View style={styles.split} pointerEvents="none">
        <T kind="small">{time(point ? new Date(point[0]! * 1000) : first)}</T>
        <T kind="small" color={point ? c.text : c.dim} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>
          {point ? price(point[4]!) + ' close' : 'Drag to inspect · 1h'}
        </T>
        <T kind="small">{point ? compact(point[5]!) + ' vol.' : time(last)}</T>
      </View>
    </View>
  )
}

export function shade(assessment: Assessment) {
  return assessment.level === 'High'
    ? c.red
    : assessment.level === 'Caution'
      ? c.gold
      : assessment.level === 'Limited'
        ? c.dim
        : c.primary
}
export function Score({ assessment }: { assessment: Assessment }) {
  const { score } = assessment
  const color = shade(assessment)
  return (
    <View
      style={[styles.middle, { width: 88, height: 88 }]}
      accessible
      accessibilityLabel={'Risk score ' + (score ?? 'unavailable')}
    >
      <Svg viewBox="0 0 88 88" width={88} height={88}>
        <Circle cx={44} cy={44} r={37} stroke={c.border} strokeWidth={7} fill="none" />
        {!!score && (
          <Circle
            cx={44}
            cy={44}
            r={37}
            stroke={color}
            strokeWidth={7}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={[(232.48 * score) / 100, 232.48]}
            rotation={-90}
            origin="44,44"
          />
        )}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.middle]}>
        <T style={{ fontFamily: font.display, fontSize: 29, lineHeight: 32 }} color={color}>
          {score ?? '—'}
        </T>
        <T kind="small">/ 100</T>
      </View>
    </View>
  )
}
