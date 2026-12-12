// Documentation-only SVG renderer. Runs in Node, outside the Expo module tree.
import { once } from 'node:events'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'
import { server } from '../proxy/src/server.ts'
import { SKR } from '../shared/tokens.ts'
import { assess } from '../shared/risk.ts'
import { age, compact, percent, price } from '../app/src/format.ts'

const dir = new URL('../docs/screenshots/', import.meta.url)
mkdirSync(dir, { recursive: true })
const files = [
  'space-grotesk/700Bold/SpaceGrotesk_700Bold.ttf',
  'manrope/500Medium/Manrope_500Medium.ttf',
  'manrope/700Bold/Manrope_700Bold.ttf',
].map((path) => fileURLToPath(new URL('../app/node_modules/@expo-google-fonts/' + path, import.meta.url)))
const ink = '#F5F7F6',
  dim = '#a7b0b7',
  lime = '#C0F870',
  green = '#65E4BB',
  red = '#FF8585',
  gold = '#FFC476'
const mono = 'Manrope'
const esc = (s) => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
const rect = (x, y, w, h, r, color, stroke = 'none') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${color}" stroke="${stroke}"/>`
const text = (x, y, s, size = 14, color = ink, weight = 500, anchor = 'start', family = mono) =>
  `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" font-weight="${weight}" fill="${color}" text-anchor="${anchor}">${esc(s)}</text>`
const title = (x, y, s, size = 22, color = ink, anchor = 'start') =>
  text(x, y, s, size, color, 700, anchor, 'Space Grotesk')
const line = (y, x = 20, w = 350) => `<path d="M${x} ${y}h${w}" stroke="#2B3037"/>`
const circ = (x, y, r, color) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${color}"/>`
const brand = readFileSync(new URL('../app/assets/icon.png', import.meta.url)).toString('base64')
function token(x, y, r, row, i) {
  const color = [lime, green, '#B6A1FF', gold, '#78D4FF', red][i % 6]
  return (
    circ(x, y, r, '#202931') + title(x, y + r * 0.32, row.symbol[0]?.toUpperCase() ?? '?', r * 0.95, color, 'middle')
  )
}
function change(x, y, n) {
  const color = n === null ? dim : n >= 0 ? green : red
  return (
    rect(x, y, 74, 28, 8, n >= 0 ? '#18342D' : '#40242B') +
    text(x + 37, y + 19, percent(n, true), 13, color, 700, 'middle')
  )
}
function frame(active, asOf, body) {
  const icons = [
    'M3 8V5Q3 3 5 3H8M16 3H19Q21 3 21 5V8M3 16V19Q3 21 5 21H8M16 21H19Q21 21 21 19V16M3 12H21',
    'M4 20V14M10 20V5M16 20V11M22 20V2',
    'M6 10C6 1 18 1 18 10L21 17H3ZM10 21Q12 23 14 21',
    'M20 7H5Q2 7 3 4Q3 3 5 3H18V7M3 6V19Q3 21 5 21H20V7M20 12H15V16H20',
  ]
  return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="390" height="844" viewBox="0 0 390 844">
    <defs>
      <linearGradient id="area" x1="0%" y1="0%" x2="0%" y2="100%"><stop offset="0%" stop-color="${green}" stop-opacity=".25"/><stop offset="100%" stop-color="${green}" stop-opacity="0"/></linearGradient>
      <clipPath id="logoclip">${rect(20, 21, 35, 35, 11, ink)}</clipPath>
    </defs>
    ${rect(0, 0, 390, 844, 0, '#0B0E10')}
    <image xlink:href="data:image/png;base64,${brand}" x="20" y="21" height="35" width="35" clip-path="url(#logoclip)" />
    ${title(65, 46, 'GeckoScan', 22)}
    ${rect(278, 20, 92, 36, 18, '#15191D')}${circ(295, 38, 3.5, lime)}${text(307, 43, 'CG Pro', 13, ink, 700)}
    ${body}
    ${line(730, 0, 390)}
    ${text(195, 751, 'Powered by CoinGecko API', 13, ink, 700, 'middle')}
    ${text(195, 768, new Date(asOf).toISOString().slice(0, 16).replace('T', ' ') + ' UTC  ·  Solana mainnet', 11, dim, 500, 'middle')}
    ${rect(0, 778, 390, 66, 0, '#0F1316')}
    ${['Scan', 'Markets', 'Alerts', 'Wallet']
      .map((name, i) => {
        const x = 49 + i * 97.3
        return (
          (active === i ? rect(x - 27, 783, 54, 31, 16, '#212D1F') : '') +
          `<path d="${icons[i]}" transform="translate(${x - 11} 788) scale(.9)" fill="none" stroke="${active === i ? lime : dim}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
          text(x, 831, name, 12, active === i ? lime : dim, 700, 'middle')
        )
      })
      .join('')}
  </svg>`
}
function report({ data: s, asOf }) {
  const risk = assess(s, asOf)
  const color = risk.level === 'High' ? red : risk.level === 'Caution' ? gold : lime
  const vals = s.candles.map((r) => r[4]),
    max = Math.max(...vals),
    min = Math.min(...vals)
  if (vals.length < 2 || risk.score === null || !s.flow) throw new Error('Live report is missing chart or risk data.')
  const peak = Math.max(1, ...s.candles.map((r) => r[5]))
  const x = (i) => 25 + (338 * i) / (vals.length - 1)
  const y = (v) => 304 - (87 * (v - min)) / (max - min || 1)
  const path = vals.map((v, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(v)).join(' ')
  const percentBuy = s.flow.buys / Math.max(1, s.flow.buys + s.flow.sells)
  const metric = (x, y, name, value) => text(x, y, name, 13, dim) + title(x, y + 27, value, 22)
  const summary = risk.summary.split(' ').reduce(
    (lines, word) => {
      if (lines.at(-1).length + word.length > 29) lines.push('')
      lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + word
      return lines
    },
    [''],
  )
  return frame(
    0,
    asOf,
    token(42, 101, 22, s, 0) +
      title(77, 98, s.symbol, 23) +
      text(77, 118, s.mint.slice(0, 6) + '…' + s.mint.slice(-6), 13, dim) +
      text(370, 104, 'Top pool · ' + s.dex, 13, dim, 500, 'end') +
      title(20, 174, price(s.price), 38) +
      change(257, 147, s.change) +
      text(370, 166, '24h', 13, dim, 500, 'end') +
      line(215) +
      line(260) +
      line(305) +
      `<path d="${path} L363 326 L25 326Z" fill="url(#area)"/><path d="${path}" stroke="${vals.at(-1) >= vals[0] ? green : red}" fill="none" stroke-width="2.8" stroke-linejoin="round"/>` +
      s.candles
        .map((r, i) =>
          rect(x(i) - 3, 334 - (r[5] / peak) * 20, 6, (r[5] / peak) * 20, 2, r[4] >= r[1] ? '#396D5D' : '#7C4548'),
        )
        .join('') +
      text(20, 356, 'Hourly close · ' + vals.length + ' candles', 12, dim) +
      text(370, 356, 'Volume in USD', 12, dim, 500, 'end') +
      rect(20, 380, 350, 134, 22, '#1D1E1A', '#464235') +
      `<circle cx="82" cy="447" r="37" fill="none" stroke="#30342F" stroke-width="7"/><circle cx="82" cy="447" r="37" fill="none" stroke="${color}" stroke-width="7" transform="rotate(-90 82 447)" stroke-linecap="round" stroke-dasharray="${risk.score * 2.3248} 232.48"/>` +
      title(82, 450, risk.score, 28, color, 'middle') +
      text(82, 468, '/ 100', 12, dim, 500, 'middle') +
      title(145, 409, risk.level + ' · Risk score', 17, color) +
      summary.map((l, i) => text(145, 433 + i * 18, l, 13)).join('') +
      text(145, 494, risk.observed + '/6 signals · View details', 12, dim) +
      rect(20, 530, 350, 176, 22, '#15191D') +
      metric(38, 559, 'DEX liquidity', compact(s.liquidity)) +
      metric(213, 559, 'Top pool age', age(s.createdAt, asOf)) +
      line(600, 38, 314) +
      metric(38, 624, 'Top 10 holders', percent(s.top10)) +
      metric(213, 624, '24h volume', compact(s.volume)) +
      rect(38, 667, 314, 6, 3, red) +
      rect(38, 667, 314 * percentBuy, 6, 3, green) +
      text(38, 692, s.flow.buys + ' buys', 12, green, 700) +
      text(195, 692, 'Recent trades', 12, dim, 500, 'middle') +
      text(352, 692, s.flow.sells + ' sells', 12, red, 700, 'end'),
  )
}
function markets({ data, asOf }) {
  // The embedded brand fonts cover Latin characters. Only render complete rows.
  const picks = data
    .filter((row) => row.price !== null && row.change !== null && /^[\x21-\x7e]{1,13}$/.test(row.symbol))
    .slice(0, 6)
  if (picks.length !== 6) throw new Error('Insufficient live pools')
  return frame(
    1,
    asOf,
    title(20, 110, 'Markets', 34) +
      text(20, 138, 'Solana pools · Tap a token to inspect its mint.', 14, dim) +
      rect(20, 164, 350, 50, 16, '#15191D') +
      rect(24, 168, 96, 42, 12, '#293036') +
      ['Trending', 'New', 'Picks', 'RWA']
        .map((name, i) => text([72, 166, 243, 325][i], 194, name, 14, i ? dim : lime, 700, 'middle'))
        .join('') +
      text(20, 247, 'TOKEN / DEX', 12, dim, 700) +
      text(370, 247, 'PRICE / 24H', 12, dim, 700, 'end') +
      picks
        .map((row, i) => {
          const y = 294 + i * 76
          return (
            token(41, y, 21, row, i) +
            title(78, y - 6, row.symbol, 18) +
            text(78, y + 15, (row.dex ?? 'DEX').slice(0, 15) + ' · ' + compact(row.liquidity) + ' liq.', 12, dim) +
            title(370, y - 6, price(row.price), 16, ink, 'end') +
            change(296, y + 1, row.change) +
            line(y + 39)
          )
        })
        .join(''),
  )
}
function save(name, svg) {
  const font = { fontFiles: files, loadSystemFonts: false, defaultFontFamily: 'Manrope' }
  for (const [scale, target] of [
    [3, dir],
    ...(process.env.PREVIEW_DIR ? [[1, new URL('../.work/', import.meta.url)]] : []),
  ]) {
    mkdirSync(target, { recursive: true })
    const png = new Resvg(svg, { font, fitTo: { mode: 'zoom', value: scale } }).render().asPng()
    writeFileSync(new URL(name + '.png', target), png)
  }
}

if (!process.env.COINGECKO_PRO_API_KEY)
  throw new Error('Run this documentation tool in a server environment with Pro access.')
const instance = server()
instance.listen(0, '127.0.0.1')
await once(instance, 'listening')
try {
  const base = 'http://127.0.0.1:' + instance.address().port
  for (const [path, render, name] of [
    ['/v1/scan/' + SKR, report, 'pro-scan'],
    ['/v1/markets/trending', markets, 'pro-markets'],
  ]) {
    const r = await fetch(base + path)
    const result = await r.json()
    if (!r.ok || result.source !== 'pro') throw new Error('Live proxy unavailable.')
    save(name, render(result))
    console.log(name, 'rendered from CoinGecko Pro at', new Date(result.asOf).toISOString())
  }
} finally {
  instance.close()
}
