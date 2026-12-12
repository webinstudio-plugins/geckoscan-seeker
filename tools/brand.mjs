import { mkdirSync, writeFileSync } from 'node:fs'
import { Resvg } from '@resvg/resvg-js'
import QRCode from 'qrcode'
import { fileURLToPath } from 'node:url'

const out = new URL('../app/assets/', import.meta.url)
const qr = new URL('../docs/qr/', import.meta.url)
mkdirSync(out, { recursive: true })
mkdirSync(qr, { recursive: true })
// Gecko eye inside a viewfinder. All paths are defined in a 100-unit square.
for (const [name, size, ink, bg, scale] of [
  ['icon', 1024, '#11160d', '#c0f870', 0.84],
  ['adaptive', 1024, '#11160d', 'none', 0.59],
  ['splash', 512, '#c0f870', 'none', 0.92],
  ['notification', 96, '#ffffff', 'none', 1],
]) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
    <rect width="100" height="100" fill="${bg}"/>
    <g transform="translate(50 50) scale(${scale}) translate(-50 -50)">
      <path fill="none" stroke="${ink}" stroke-linecap="round" stroke-width="8" d="M12 31V22Q12 12 22 12H31 M69 12H78Q88 12 88 22V31 M88 69V78Q88 88 78 88H69 M31 88H22Q12 88 12 78V69"/>
      <path fill="${ink}" fill-rule="evenodd" d="M15 50Q30 26 50 26Q70 26 85 50Q70 74 50 74Q30 74 15 50ZM55 33Q36 44 45 67Q64 56 55 33Z"/>
      <circle fill="${bg === 'none' ? 'none' : bg}" cx="63" cy="41" r="3.5"/>
    </g></svg>`
  writeFileSync(new URL(name + '.png', out), new Resvg(svg).render().asPng())
}
await QRCode.toFile(fileURLToPath(new URL('skr.png', qr)), 'SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3', {
  width: 560,
  margin: 4,
  errorCorrectionLevel: 'H',
})
const cameraQR = await QRCode.toBuffer('SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3', {
  width: 270, margin: 4, errorCorrectionLevel: 'H',
})
// The API 35 emulator in portrait uses a left-biased crop of the landscape
// imagefile sensor. Leave a quiet zone around the complete QR in that crop.
const cameraSVG = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="1280" height="720">
  <rect width="1280" height="720" fill="white"/>
  <image x="295" y="225" width="270" height="270" xlink:href="data:image/png;base64,${cameraQR.toString('base64')}"/>
</svg>`
writeFileSync(new URL('camera.png',qr),new Resvg(cameraSVG).render().asPng())
