import { SKR, featured, isMint, price, compact, percent, age, capital } from './shared.js'
import { getJson, initVerification } from './verification.js'
import { createChart } from './chart.js'

const byId = (id) => document.getElementById(id)
const all = (selectors) => [...document.querySelectorAll(selectors)]
const set = (id, text) => {
  byId(id).textContent = text
}
const short = (mint) => mint.slice(0, 6) + '…' + mint.slice(-6)
const time = (ms) => new Date(ms).toISOString().slice(11, 19)
const number = (n) => (Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '—')
const trend = (value) => (!value ? 'neutral' : value > 0 ? 'positive' : 'negative')
const showChart = createChart(byId('chart'))

function element(tag, text, className) {
  const el = document.createElement(tag)
  if (text !== undefined) el.textContent = text
  if (className) el.className = className
  return el
}

function icon(name) {
  const namespace = 'http://www.w3.org/2000/svg'
  const svg = document.createElementNS(namespace, 'svg')
  const use = document.createElementNS(namespace, 'use')
  use.setAttribute('href', '/icons.svg#' + name)
  svg.append(use)
  return svg
}

// Only canonical mints get a branded avatar. A lookalike ticker never inherits it.
function avatar(container, { symbol, mint }) {
  container.setAttribute('aria-hidden', 'true')
  const known = featured.find((item) => item.mint === mint)
  container.replaceChildren()
  delete container.dataset.tone
  if (known) {
    const img = document.createElement('img')
    const ext = ['JUP', 'USDC'].includes(known.symbol) ? 'png' : 'jpg'
    img.src = '/tokens/' + known.symbol.toLowerCase() + '.' + ext
    img.alt = ''
    container.append(img)
  } else {
    container.dataset.tone = mint.charCodeAt(2) % 6
    container.textContent = [...symbol][0]?.toUpperCase() || '?'
  }
}

function observedAt(id, asOf) {
  const stamp = byId(id)
  stamp.dateTime = new Date(asOf).toISOString()
  stamp.title = stamp.dateTime
  stamp.textContent = 'Updated ' + time(asOf) + ' UTC'
}

let toastTimer
function toast(message) {
  clearTimeout(toastTimer)
  set('toast', message)
  toastTimer = setTimeout(() => set('toast', ''), 2700)
}

async function copy(value, description) {
  if (!value) return
  try {
    await navigator.clipboard.writeText(value)
    toast(description + ' copied')
  } catch {
    // Restricted clipboards still get a selectable copy of the full value.
    window.prompt('Copy ' + description, value)
  }
}

// One continuous gradient across a segmented arc, with endpoints matching the scale.
function drawScale() {
  const path = document.createElementNS('http://www.w3.org/2000/svg', 'path')
  let d = ''
  for (let i = 0; i <= 64; i++) {
    const angle = ((-100 + (200 * i) / 64) * Math.PI) / 180
    const at = (r) => (145 + r * Math.sin(angle)).toFixed(2) + ' ' + (132 - r * Math.cos(angle)).toFixed(2)
    d += 'M' + at(108) + 'L' + at(126)
  }
  path.setAttribute('d', d)
  path.setAttribute('stroke-width', '4.2')
  path.setAttribute('stroke', 'url(#scale)')
  byId('ticks').append(path)
  byId('needle').style.transform = 'rotate(-100deg)'
}

function authority(id, flag) {
  set(id, flag === null ? 'Unknown' : flag ? 'Enabled' : 'Disabled')
  byId(id).className = flag === null ? 'neutral' : flag ? 'caution' : 'positive'
}

function renderRisk(data) {
  const { risk, top10, honeypot } = data
  const { score, level, signals, observed } = risk
  const hasScore = Number.isFinite(score)
  const tone = { Caution: 'caution', High: 'negative', Lower: 'positive', Limited: 'neutral' }[level]
  set('observed', observed + '/6 signals')
  set('level', level === 'Limited' ? 'Limited data' : level)
  set('score', hasScore ? score : '—')
  byId('level').className = 'badge ' + tone
  byId('risk-jump').className = 'badge ' + tone
  byId('risk-jump').querySelector('span').textContent = 'Risk ' + (hasScore ? score : '—')
  byId('gauge').title = risk.summary
  byId('needle').setAttribute('visibility', hasScore ? 'visible' : 'hidden')
  byId('needle').style.transform = 'rotate(' + ((score ?? 0) * 2 - 100) + 'deg)'
  set('holders', top10 === null ? 'Unknown' : number(top10) + '%')
  byId('holders').className = top10 === null ? 'neutral' : top10 >= 50 ? 'caution' : ''
  authority('mint-state', data.mintAuthority)
  authority('freeze-state', data.freezeAuthority)
  const details = byId('signals')
  details.replaceChildren()
  for (const signal of signals) {
    const item = element('div')
    const title = element('h3', signal.name, 'split')
    const points = (signal.missing ? 'Unknown · ' : '') + '+' + signal.points
    title.append(element('span', points, signal.points === 100 ? 'negative' : signal.points ? 'caution' : 'positive'))
    item.append(title, element('p', signal.reason))
    details.append(item)
  }
  if (honeypot !== true) {
    const item = element('div')
    const title = element('h3', 'Honeypot', 'split')
    title.append(element('span', honeypot === false ? 'Unflagged' : 'Unknown', 'neutral'))
    item.append(title, element('p', 'A positive flag overrides the six signals and sets the score to 100.'))
    details.append(item)
  }
  const holderInfo = []
  if (Number.isFinite(data.holders)) holderInfo.push(number(data.holders) + ' holders')
  if (Number.isFinite(data.largest)) holderInfo.push(number(data.largest) + '% in the largest account')
  set(
    'ownership',
    (holderInfo.length ? holderInfo.join(' · ') + '. ' : '') +
      'Large accounts can include exchanges, pools and treasuries.',
  )
}

function renderTrades(data) {
  const { flow, trades } = data
  set('trade-symbol', data.symbol)
  const total = flow ? flow.buys + flow.sells : 0
  byId('flow').hidden = !total
  if (total) {
    const buys = (flow.buys * 100) / total
    set('buys', number(flow.buys) + (flow.buys === 1 ? ' buy' : ' buys') + ' · ' + Math.round(buys) + '%')
    set('sells', number(flow.sells) + (flow.sells === 1 ? ' sell' : ' sells') + ' · ' + (100 - Math.round(buys)) + '%')
    byId('flow').querySelector('.balance span').style.width = buys + '%'
  }
  const list = byId('fills')
  list.replaceChildren()
  for (const { at, usd, side } of trades) {
    const row = element('div', undefined, 'trade-row')
    const size = element('span', price(usd))
    if (Number.isFinite(usd)) size.title = '$' + usd
    row.append(
      element('span', capital(side), side === 'buy' ? 'positive' : 'negative'),
      size,
      element('span', time(at)),
    )
    list.append(row)
  }
  list.scrollTop = 0
  const pair = data.pair ? data.pair + ' · ' + capital(data.dex || 'DEX') + '. ' : ''
  const note = trades.length
    ? 'Last hour, up to 100 trades. Showing the latest ' + trades.length + '.'
    : flow?.basis === 'hour'
      ? 'Hourly pool counts only. Individual trades unavailable.'
      : 'No recent trades reported.'
  set('flow-note', pair + note)
}

function renderScan({ data, asOf, source }) {
  set('symbol', data.symbol)
  set('name', data.name)
  byId('symbol').title = data.symbol
  byId('name').title = data.name
  avatar(byId('token-img'), data)
  observedAt('as-of', asOf)
  observedAt('mobile-as-of', asOf)
  byId('copy-mint').querySelector('span').textContent = short(data.mint)
  byId('copy-mint').title = 'Copy ' + data.mint
  byId('copy-mint').setAttribute('aria-label', 'Copy mint address ' + short(data.mint))
  set('price', price(data.price))
  set('change', percent(data.change, true))
  byId('change').className = 'delta ' + trend(data.change)
  for (const id of ['liquidity', 'volume']) set(id, compact(data[id]))
  for (const id of ['price', 'liquidity', 'volume']) {
    byId(id).title = Number.isFinite(data[id]) ? '$' + data[id] : 'Unavailable'
  }
  set('age', age(data.createdAt))
  byId('age').title = data.createdAt === null ? 'Creation date unavailable' : new Date(data.createdAt).toISOString()
  set('pair', data.pair || '—')
  byId('pair').title = [data.pair, data.dex && capital(data.dex), data.pools[0]?.address].filter(Boolean).join(' · ')
  const poolLabel = (data.dex ? capital(data.dex) + ' · ' : '') + '1h OHLCV'
  set('chart-source', poolLabel)
  set('mobile-pool', poolLabel)
  byId('chart-source').title =
    'Hourly price and volume for the reference pool. The token price can differ from its latest close.'
  const issues = []
  if (source !== 'pro') issues.push('Using the public feed.')
  if (data.partial.length) issues.push('Unavailable data: ' + data.partial.join(', ') + '.')
  byId('partial').hidden = !issues.length
  set('partial', issues.join(' '))
  renderRisk(data)
  renderTrades(data)
  showChart(data.candles)
  set(
    'scan-announcement',
    data.symbol + ' ' + price(data.price) + '. Risk score ' + (data.risk.score ?? 'unavailable') + '.',
  )
}

let currentMint
let pendingMint
let failedMint
let serial = 0
let activeFeed = 'trending'
let feedSerial = 0
let feedRows = []
let expanded = false
const quickPicks = all('.quick button')
const mintInput = byId('mint')
const report = byId('report')
const marketTabs = all('.tabs button')

function message(error) {
  if (error.status === 404) return 'No token found. Check that you entered a mint address, not a wallet or pool.'
  if (error.status === 429) return 'Too many requests. Please try again in a minute.'
  if (error.name === 'TimeoutError') return 'The market request timed out. Please try again.'
  return 'Could not load market data. Check your connection and retry.'
}

function invalidMint(reason = '') {
  mintInput.setAttribute('aria-invalid', String(Boolean(reason)))
  byId('mint-error').hidden = !reason
  set('mint-error', reason)
}

function selectQuick(mint) {
  for (const button of quickPicks) {
    const token = featured.find((item) => item.symbol === button.dataset.symbol)
    button.setAttribute('aria-pressed', String(token.mint === mint))
  }
}

function updateLocation(mint, reveal) {
  const url = new URL(location.href)
  if (mint === SKR) url.searchParams.delete('mint')
  else url.searchParams.set('mint', mint)
  if (reveal) url.hash = 'results'
  history.replaceState(null, '', url)
}

async function scan(mint, { reveal = false, background = false } = {}) {
  if (!isMint(mint)) {
    invalidMint('Enter a valid Solana mint address or choose a quick scan.')
    mintInput.focus()
    return
  }
  if (pendingMint === mint) return
  const request = ++serial
  pendingMint = mint
  failedMint = undefined
  const switching = currentMint !== mint || report.classList.contains('switching')
  const submitted = mintInput.value
  const hint = featured.find((item) => item.mint === mint)?.symbol || short(mint)
  if (!background) {
    invalidMint()
    selectQuick(mint)
    set('scan-announcement', 'Scanning ' + hint)
  }
  byId('scan-error').hidden = true
  byId('refresh').disabled = true
  report.setAttribute('aria-busy', 'true')
  document.querySelector('.stage').classList.add('busy')
  if (switching) {
    byId('breakdown').open = false
    report.classList.add('switching')
    byId('partial').hidden = true
    set('symbol', 'Scanning ' + hint)
    set('name', '')
    byId('share').disabled = byId('copy-mint').disabled = true
    byId('token-img').replaceChildren()
    byId('copy-mint').querySelector('span').textContent = short(mint)
    set('trade-symbol', '…')
    byId('flow').hidden = true
    byId('fills').replaceChildren()
    set('flow-note', 'Loading trades…')
  }
  if (reveal) {
    byId('results').focus({ preventScroll: true })
    byId('results').scrollIntoView({ block: 'start' })
  }
  try {
    const payload = await getJson('/v1/scan/' + mint)
    // A later click wins, including when an earlier cold lookup returns last.
    if (request !== serial) return
    const data = payload?.data
    if (
      data?.mint !== mint ||
      !data.risk ||
      !Array.isArray(data.candles) ||
      !Array.isArray(data.trades) ||
      !Number.isFinite(payload.asOf)
    )
      throw new Error('Invalid scan')
    report.hidden = false
    renderScan(payload)
    currentMint = mint
    byId('share').disabled = byId('copy-mint').disabled = false
    if (!background) {
      if (mintInput.value === submitted) mintInput.value = ''
      updateLocation(mint, reveal)
    }
  } catch (error) {
    if (request !== serial) return
    failedMint = mint
    const explanation = switching ? 'Scan of ' + hint + ' failed. ' : 'Showing the last ' + hint + ' scan. '
    byId('scan-error').querySelector('span').textContent = explanation + message(error)
    byId('scan-error').hidden = false
    if (switching) {
      currentMint = undefined
      report.hidden = true
      selectQuick(null)
      set('flow-note', 'Scan a mint to see trades.')
      set('trade-symbol', '—')
    }
  } finally {
    if (request === serial) {
      pendingMint = undefined
      report.classList.remove('switching')
      report.setAttribute('aria-busy', 'false')
      byId('refresh').disabled = false
      document.querySelector('.stage').classList.remove('busy')
    }
  }
}

function renderRows() {
  const container = byId('rows')
  container.replaceChildren()
  const rwa = activeFeed === 'rwa'
  const items = expanded ? feedRows : feedRows.slice(0, 6)
  for (const data of items) {
    const row = element('button', undefined, 'market-row')
    row.dataset.mint = data.mint
    const token = element('span', undefined, 'token')
    const img = element('span', undefined, 'avatar')
    avatar(img, data)
    const name = element('span', undefined, 'min')
    const venue = activeFeed === 'new' && data.createdAt ? age(data.createdAt) + ' old' : capital(data.dex || 'DEX')
    name.append(element('b', data.symbol), element('small', rwa ? data.name : venue))
    token.append(img, name)
    const end = rwa ? price(data.reference) : compact(data.volume)
    const quote = element('span', price(data.price))
    if (rwa) quote.append(element('small', 'Ref ' + end, 'reference'))
    row.append(
      token,
      quote,
      element('span', percent(data.change, true), trend(data.change)),
      element('span', compact(data.liquidity)),
      element('span', end),
      icon('right'),
    )
    row.title = 'Scan ' + data.name + ' · ' + data.mint
    row.setAttribute('aria-description', 'Scan ' + data.name + ', mint ' + data.mint)
    row.addEventListener('click', () => scan(data.mint, { reveal: true }))
    container.append(row)
  }
  byId('more').hidden = feedRows.length <= 6
  set('more', expanded ? 'Show fewer pools' : 'Show all ' + feedRows.length + ' pools')
  byId('more').setAttribute('aria-expanded', String(expanded))
}

async function loadFeed(feed, background = false) {
  const request = ++feedSerial
  activeFeed = feed
  expanded = false
  for (const tab of marketTabs) {
    tab.setAttribute('aria-selected', String(tab.id === feed))
    tab.tabIndex = tab.id === feed ? 0 : -1
  }
  const panel = byId('feed')
  panel.setAttribute('aria-busy', 'true')
  panel.setAttribute('aria-labelledby', feed)
  byId('market-refresh').disabled = true
  if (!background) {
    byId('rows').replaceChildren()
    byId('more').hidden = true
    byId('feed-state').hidden = false
    set('feed-state', 'Loading ' + byId(feed).textContent.toLowerCase() + '…')
    set('market-time', '')
  }
  set('market-last', feed === 'rwa' ? 'RWA reference' : '24h volume')
  try {
    const payload = await getJson('/v1/markets/' + feed)
    if (request !== feedSerial) return
    feedRows = payload.data.filter((item) => isMint(item.mint))
    if (!feedRows.length) throw new Error('Empty feed')
    observedAt('market-time', payload.asOf)
    renderRows()
    byId('feed-state').hidden = true
  } catch (error) {
    if (request === feedSerial) {
      byId('feed-state').hidden = false
      set('feed-state', message(error) + ' Use the refresh button to reload.')
    }
  } finally {
    if (request === feedSerial) {
      panel.setAttribute('aria-busy', 'false')
      byId('market-refresh').disabled = false
    }
  }
}

byId('search').addEventListener('submit', (event) => {
  event.preventDefault()
  scan(mintInput.value.trim())
})
mintInput.addEventListener('input', () => invalidMint())
byId('paste').addEventListener('click', async () => {
  try {
    const clipboard = (await navigator.clipboard.readText()).trim()
    if (!isMint(clipboard)) {
      invalidMint('The clipboard does not contain a Solana mint address.')
    } else {
      mintInput.value = clipboard
      invalidMint()
    }
  } catch {
    invalidMint('Clipboard access is unavailable. Paste the mint into the field.')
  }
  mintInput.focus()
})
for (const button of quickPicks) {
  const token = featured.find((item) => item.symbol === button.dataset.symbol)
  button.title = token.mint
  button.addEventListener('click', () => scan(token.mint))
}
byId('retry').addEventListener('click', () => scan(failedMint))
byId('refresh').addEventListener('click', () => scan(currentMint))
byId('copy-mint').addEventListener('click', () => copy(currentMint, 'Mint address'))
byId('share').addEventListener('click', () => copy(location.origin + '/?mint=' + currentMint, 'Scan link'))
byId('hash').addEventListener('click', () => copy(byId('hash').querySelector('code').textContent, 'APK checksum'))
byId('skr-qr').addEventListener('click', () => copy(SKR, 'SKR mint'))
byId('market-refresh').addEventListener('click', () => loadFeed(activeFeed))
byId('more').addEventListener('click', () => {
  expanded = !expanded
  renderRows()
  if (expanded) byId('rows').children[6]?.focus({ preventScroll: true })
  else byId('markets').scrollIntoView()
})
marketTabs.forEach((tab, i) => {
  tab.addEventListener('click', () => loadFeed(tab.id))
  tab.addEventListener('keydown', (event) => {
    const size = marketTabs.length
    const idx = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: size - 1 }[event.key]
    if (idx === undefined) return
    event.preventDefault()
    const next = marketTabs[(idx + size) % size]
    next.focus()
    loadFeed(next.id)
  })
})

// Mobile navigation and native dialogs (focus is restored by the browser).
const nav = byId('nav')
const menu = byId('menu')
function toggleNav(open) {
  nav.classList.toggle('open', open)
  menu.setAttribute('aria-expanded', String(open))
}
menu.addEventListener('click', () => toggleNav(!nav.classList.contains('open')))
document.addEventListener('click', (event) => {
  if (!menu.contains(event.target)) toggleNav(false)
})
document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && nav.classList.contains('open')) {
    toggleNav(false)
    menu.focus()
  }
})
const links = all('#nav a')
function highlightSection() {
  const section = ['android', 'markets', 'scanner'].find((id) => byId(id).getBoundingClientRect().top <= 120)
  for (const link of links) {
    if (link.hash === '#' + section) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  }
}
window.addEventListener('scroll', highlightSection, { passive: true })
for (const btn of all('[data-close]')) btn.addEventListener('click', () => btn.closest('dialog').close())
for (const dialog of all('dialog')) {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return
    const bounds = dialog.getBoundingClientRect()
    if (
      event.clientX < bounds.left ||
      event.clientX > bounds.right ||
      event.clientY < bounds.top ||
      event.clientY > bounds.bottom
    )
      dialog.close()
  })
}
const lightbox = byId('lightbox')
const shots = all('.gallery button')
let shotIndex
function openShot(index) {
  shotIndex = (index + shots.length) % shots.length
  const shot = shots[shotIndex]
  const source = shot.querySelector('img')
  const target = lightbox.querySelector('img')
  target.src = source.src
  target.alt = source.alt
  byId('original').href = source.src
  lightbox.querySelector('h2').textContent = shot.querySelector('span').textContent
  if (!lightbox.open) lightbox.showModal()
}
shots.forEach((shot, i) => shot.addEventListener('click', () => openShot(i)))
byId('previous').addEventListener('click', () => openShot(shotIndex - 1))
byId('next').addEventListener('click', () => openShot(shotIndex + 1))
lightbox.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowLeft') openShot(shotIndex - 1)
  if (event.key === 'ArrowRight') openShot(shotIndex + 1)
})

drawScale()
const fromLink = new URLSearchParams(location.search).get('mint')
scan(isMint(fromLink) ? fromLink : SKR)
if (fromLink && !isMint(fromLink)) invalidMint('Invalid mint in link. Showing SKR instead.')
initVerification()
loadFeed('trending')

// Refresh visible data while in use. Leave inspectors, dialogs and keyboard focus alone.
setInterval(() => {
  if (document.hidden || document.querySelector('dialog[open]')) return
  const visible = (el) => {
    const bounds = el.getBoundingClientRect()
    return bounds.top < innerHeight && bounds.bottom > 0
  }
  if (
    currentMint &&
    !pendingMint &&
    !failedMint &&
    visible(report) &&
    !report.matches(':focus-within') &&
    !byId('chart').matches(':hover') &&
    !byId('breakdown').open
  ) {
    scan(currentMint, { background: true })
  }
  const markets = byId('markets')
  if (visible(markets) && !expanded && !markets.matches(':hover, :focus-within') && !byId('market-refresh').disabled) {
    loadFeed(activeFeed, true)
  }
}, 60_000)
