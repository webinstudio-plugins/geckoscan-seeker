// The scan supplies [Unix seconds, open, high, low, close, USD volume] in ascending order.
const svgNS = 'http://www.w3.org/2000/svg'
const ink = { up: '#55e8b0', down: '#ff808b', grid: '#293133' }
const utc = (seconds) => new Date(seconds * 1000).toISOString().replace('T', ' ').slice(0, 19)
const label = (row) => [
  utc(row[0]) + ' UTC',
  ...['Open', 'High', 'Low', 'Close', 'Volume'].map((name, i) => name + ' $' + row[i + 1]),
]

function draw(parent, tag, attrs, text) {
  const el = document.createElementNS(svgNS, tag)
  for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value)
  if (text !== undefined) el.textContent = text
  parent.append(el)
  return el
}

function showTip(tip, row) {
  const [date, ...values] = label(row)
  const head = document.createElement('strong')
  head.textContent = date
  tip.replaceChildren(head)
  for (const item of values) {
    const line = document.createElement('div')
    const value = document.createElement('b')
    const [name, amount] = item.split(' ')
    value.textContent = amount
    line.append(name, value)
    tip.append(line)
  }
}

export function createChart(box) {
  let rows = []
  let mode = 'line'
  let width
  let height
  const switches = document.querySelectorAll('[data-mode]')
  for (const button of switches) {
    button.addEventListener('click', () => {
      mode = button.dataset.mode
      for (const other of switches) other.setAttribute('aria-pressed', String(other === button))
      render()
    })
  }
  const resize = new ResizeObserver(() => {
    if (width !== box.clientWidth || height !== box.clientHeight) render()
  })
  resize.observe(box)

  function render() {
    width = box.clientWidth
    height = box.clientHeight
    if (!width || !height || !rows.length) return
    const small = width < 490
    const candle = mode === 'candles'
    const last = rows.at(-1)
    const values = rows.flatMap((row) => (candle ? [row[2], row[3], row[1], row[4]] : [row[4]]))
    const highest = Math.max(...values)
    const lowest = Math.min(...values)
    const spread = highest - lowest || highest * 0.01 || 0.01
    const hi = highest + spread * 0.08
    const lo = Math.max(0, lowest - spread * 0.08)
    const decimals = Math.max(2, Math.min(12, Math.ceil(-Math.log10(spread / 4)) + 1))
    function tick(value) {
      const text = value.toFixed(decimals)
      return text.length > 10 || (value > 0 && Number(text) === 0) ? value.toExponential(3) : text
    }
    const labelWidth = Math.max(...[lo, hi, last[4]].map((v) => tick(v).length)) * (small ? 6.1 : 7.3) + 15
    const left = 2,
      right = width - labelWidth - 8,
      top = 13,
      bottom = height - 28
    const chartBottom = bottom - (small ? 35 : 46)
    const range = Math.max(1, last[0] - rows[0][0])
    const step = (right - left) / Math.max(8, rows.length)
    const pad = Math.max(5, step * 0.35)
    const x = (i) =>
      rows.length === 1
        ? (left + right) / 2
        : left + pad + ((rows[i][0] - rows[0][0]) / range) * (right - left - 2 * pad)
    const y = (v) => top + ((hi - v) * (chartBottom - top)) / (hi - lo)
    const latestY = y(last[4])
    const up = last[4] >= rows[0][1]
    const series = up ? ink.up : ink.down
    const peak = Math.max(...rows.map((row) => row[5])) || 1
    const tip = document.createElement('div')
    tip.className = 'chart-tip'
    tip.hidden = true
    tip.setAttribute('aria-hidden', 'true')

    box.replaceChildren()
    const svg = draw(box, 'svg', {
      class: 'plot',
      viewBox: '0 0 ' + width + ' ' + height,
      role: 'slider',
      tabindex: 0,
      'aria-label': 'Hourly OHLCV in USD. Use left or right arrow keys to inspect.',
      'aria-valuemin': 1,
      'aria-valuemax': rows.length,
      'aria-valuenow': rows.length,
      'aria-valuetext': label(last).join(', '),
    })
    box.append(tip)
    const gradient = draw(draw(svg, 'defs', {}), 'linearGradient', { id: 'area', x1: 0, x2: 0, y1: 0, y2: 1 })
    draw(gradient, 'stop', { offset: 0, 'stop-color': series, 'stop-opacity': 0.26 })
    draw(gradient, 'stop', { offset: 1, 'stop-color': series, 'stop-opacity': 0 })
    for (let i = 0; i <= 4; i++) {
      const v = lo + (i * (hi - lo)) / 4
      draw(svg, 'line', { x1: left, y1: y(v), x2: right, y2: y(v), stroke: ink.grid, 'stroke-dasharray': '4 5' })
      if (Math.abs(y(v) - latestY) > 21) {
        draw(svg, 'text', { x: width - 2, y: y(v) + 4, 'text-anchor': 'end' }, tick(v))
      }
    }

    const maxTicks = Math.max(2, Math.floor((right - left) / (small ? 60 : 100)) + 1)
    const ticks = Math.min(maxTicks, rows.length)
    for (let i = 0; i < ticks; i++) {
      const index = Math.round((i * (rows.length - 1)) / Math.max(ticks - 1, 1))
      const anchor = ticks === 1 ? 'middle' : i === 0 ? 'start' : i === ticks - 1 ? 'end' : 'middle'
      draw(svg, 'text', { x: x(index), y: height - 3, 'text-anchor': anchor }, utc(rows[index][0]).slice(11, 16))
    }
    draw(svg, 'text', { x: width - 2, y: height - 3, 'text-anchor': 'end' }, 'UTC')
    const path = rows.map((row, i) => (i ? 'L' : 'M') + x(i) + ' ' + y(row[4])).join(' ')
    if (!candle) {
      draw(svg, 'path', { d: path + ' V ' + bottom + ' H ' + x(0) + ' Z', fill: 'url(#area)' })
      draw(svg, 'path', {
        d: path,
        class: 'close-line',
        fill: 'none',
        stroke: series,
        'stroke-width': small ? 2.2 : 2.7,
        'stroke-linejoin': 'round',
      })
    }
    rows.forEach(([, open, high, low, close, volume], i) => {
      const color = close >= open ? ink.up : ink.down
      const middle = x(i)
      const bar = Math.min(22, step * 0.56)
      const volHeight = volume ? Math.max(2, (volume / peak) * (bottom - chartBottom - 5)) : 0
      draw(svg, 'rect', {
        class: 'volume-bar',
        x: middle - bar / 2,
        y: bottom - volHeight,
        width: bar,
        height: volHeight,
        fill: color,
        opacity: 0.44,
        rx: 1.8,
      })
      if (candle) {
        draw(svg, 'line', { x1: middle, y1: y(high), x2: middle, y2: y(low), stroke: color, 'stroke-width': 1.4 })
        draw(svg, 'rect', {
          class: 'candle',
          x: middle - bar / 2,
          width: bar,
          y: Math.min(y(open), y(close)),
          height: Math.max(1.4, Math.abs(y(close) - y(open))),
          fill: color,
          rx: 1.25,
        })
      }
    })
    draw(svg, 'line', {
      x1: left,
      y1: latestY,
      x2: right + 8,
      y2: latestY,
      stroke: series,
      opacity: 0.5,
      'stroke-dasharray': '4 5',
    })
    if (!candle) {
      const data = { cx: x(rows.length - 1), cy: latestY, fill: series }
      draw(svg, 'circle', { ...data, r: 9, opacity: 0.15 })
      draw(svg, 'circle', { ...data, r: 4.5, stroke: '#11191a', 'stroke-width': 1.5 })
    }
    draw(svg, 'rect', { x: width - labelWidth, y: latestY - 11, rx: 5, width: labelWidth, height: 22, fill: series })
    draw(
      svg,
      'text',
      { class: 'quote-label', x: width - labelWidth / 2, y: latestY + 4, 'text-anchor': 'middle' },
      tick(last[4]),
    )

    const crosshair = draw(svg, 'g', { class: 'crosshair', visibility: 'hidden' })
    const vertical = draw(crosshair, 'line', { y1: 0, y2: bottom, stroke: '#e3eeec', 'stroke-dasharray': '3 4' })
    const horizontal = draw(crosshair, 'line', { x1: left, x2: right, stroke: '#c3cdce', 'stroke-dasharray': '3 4' })
    const point = draw(crosshair, 'circle', { r: 5, fill: '#101416', stroke: '#fff', 'stroke-width': 2 })
    let index = rows.length - 1
    function inspect(i) {
      index = i
      const row = rows[i],
        px = x(i),
        py = y(row[4])
      for (const attr of ['x1', 'x2']) vertical.setAttribute(attr, px)
      for (const attr of ['y1', 'y2']) horizontal.setAttribute(attr, py)
      point.setAttribute('cx', px)
      point.setAttribute('cy', py)
      crosshair.setAttribute('visibility', 'visible')
      svg.setAttribute('aria-valuenow', i + 1)
      svg.setAttribute('aria-valuetext', label(row).join(', '))
      showTip(tip, row)
      tip.hidden = false
      const room = width - tip.offsetWidth
      const desired = px + 18 > room ? px - tip.offsetWidth - 18 : px + 18
      tip.style.left = Math.max(0, Math.min(room, desired)) + 'px'
      // When neither side has space on a narrow screen, leave the selected point
      // visible by moving the readout vertically.
      const crowded = room < Math.min(px, width - px) + 18
      const offset = py < height / 2 ? py + 12 : py - tip.offsetHeight - 12
      tip.style.top = (crowded ? offset : 0) + 'px'
    }
    function clear() {
      crosshair.setAttribute('visibility', 'hidden')
      tip.hidden = true
    }
    function track(event) {
      const local = event.clientX - svg.getBoundingClientRect().left
      let closest = 0
      for (let i = 1; i < rows.length; i++) {
        if (Math.abs(local - x(i)) < Math.abs(local - x(closest))) closest = i
      }
      if (closest !== index || tip.hidden) inspect(closest)
    }
    svg.addEventListener('pointermove', track)
    svg.addEventListener('pointerdown', track)
    svg.addEventListener('pointerleave', (event) => {
      if (event.pointerType === 'mouse') clear()
    })
    svg.addEventListener('pointercancel', clear)
    svg.addEventListener('focus', () => {
      if (svg.matches(':focus-visible')) inspect(index)
    })
    svg.addEventListener('blur', clear)
    svg.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') return clear()
      const keys = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: rows.length - 1 }
      if (!Object.hasOwn(keys, event.key)) return
      event.preventDefault()
      inspect(Math.min(rows.length - 1, Math.max(0, keys[event.key])))
    })
  }

  return function showChart(candles) {
    rows = candles.filter((r) => Array.isArray(r) && r.length === 6 && r.every(Number.isFinite) && r[0] < 8640000000000)
    for (const button of switches) button.disabled = !rows.length
    if (rows.length) render()
    else {
      const message = document.createElement('p')
      message.className = 'chart-loading'
      message.textContent = 'No hourly candles are available for this pool.'
      box.replaceChildren(message)
    }
  }
}
