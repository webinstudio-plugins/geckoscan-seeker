# GeckoScan Seeker

**Scan a Solana token before you buy it.** Check the liquidity behind the price, see who can mint or freeze tokens, then set an alert so you can put the phone away.

[**Open the live scanner**](https://geckoscan-seeker.vercel.app/) · [**Download the signed v1.1.0 APK**](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.1.0/geckoscan-seeker-release.apk) · [Watch the narrated demo (2:53)](https://youtu.be/LHh-q_YKr7Q) · [Powered by CoinGecko API](https://www.coingecko.com/en/api)

Built for the [Superteam × CoinGecko Long Tail Seeker Mobile Apps track](https://superteam.fun/earn/listing/long-tail-seeker-mobile-apps-with-coingecko-data). Native Android with Expo 58, React Native, TypeScript and Solana Mobile Wallet Adapter. The phone runs native views and a bundled Hermes program. It needs no browser shell, WebView, Metro server or Expo Go.

## Try the live companion

[geckoscan-seeker.vercel.app](https://geckoscan-seeker.vercel.app/) serves the web companion and the CoinGecko Pro proxy used by the signed release. SKR opens automatically. Paste a Solana mint or select a trending pool, new pool or tokenized real-world asset. Inspect an hourly candle, then open **View risk breakdown** to see the same scoring rules the phone uses.

**Verify the release.** The [Android 15 build and emulator run](https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48933763962) passed for [v1.1.0](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/tag/v1.1.0). Compare the [APK file checksum](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.1.0/geckoscan-seeker-release.apk.sha256) with your download. The [live Digital Asset Links statement](https://geckoscan-seeker.vercel.app/.well-known/assetlinks.json) names `com.webinstudio.geckoscan` and exactly matches the SHA-256 of the release signing certificate. Click either status badge to inspect that response and [Pro health](https://geckoscan-seeker.vercel.app/health) in real time.

<p>
  <img src="docs/screenshots/android-scan.png" width="24%" alt="Native scanner with QR camera and paste controls">
  <img src="docs/screenshots/android-report.png" width="24%" alt="Live SKR report with hourly chart, risk, liquidity and pool age">
  <img src="docs/screenshots/android-alerts.png" width="24%" alt="Android heads-up notification and matching liquidity rule">
  <img src="docs/screenshots/android-wallet.png" width="24%" alt="Verified devnet signature from Solana Mobile Fake Wallet">
</p>

These Android 15 captures come from [run 48933763962](https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48933763962). The phone used the Pro proxy and a disposable devnet wallet. The liquidity target was set below the live value to trigger a notification immediately. [Check the APK and replay the signature](docs/TESTING.md#v110-release-evidence).

## Try it on Android

1. Install the release APK on an ARM64 phone or x86_64 emulator. Install an MWA wallet such as Seed Vault Wallet, Phantom, Solflare or [Solana Mobile Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) for testing.
2. Select **Wallet → Devnet → Connect wallet**. Approve in the wallet, tap **Sign & verify**, then open the proof. This signs a one-time message. No funds are required.
3. Select **Scan** and tap **SKR**, scan this QR on another screen, or paste the mint below. Drag across the hourly chart to feel each point and read its price and volume. Tap the risk score to inspect the reasons, then **Sign & verify** to include the mint in a new proof.
4. Tap **Watch**. Choose a USD price or total DEX liquidity target. Tap the notification to return to that token. A swap always requires a separate review and wallet approval.

**Wallet identity.** The v1.1.0 APK uses `https://geckoscan-seeker.vercel.app` for Mobile Wallet Adapter identity. Wallets can verify the app and its signer against that origin. The **Signature verified** screen separately checks the wallet’s Ed25519 signature on the device. [How the two checks work](docs/DEPLOYMENT.md#android-wallet-identity).

<img src="docs/qr/skr.png" width="148" alt="Solana mint QR for SKR">

```text
SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3
```

**Data source.** The v1.1.0 download is preconfigured for CoinGecko Pro. The source control lets you select another [proxy](docs/DEPLOYMENT.md) or the public [GeckoTerminal](https://www.geckoterminal.com/) feed. Source builds with no proxy configured default to public access. API credentials stay on the server.

## What the phone does

See [what leaves the phone](docs/PRIVACY.md) for camera, clipboard, watchlist, wallet and proxy behavior.

| Tab | What to try |
| --- | --- |
| Scan | Use the rear camera and torch, paste a mint, or pick a known token. QR payloads are parsed locally. The scanner never follows a payment link or sends a camera frame. |
| Markets | Explore trending and new pools. Open Picks for SOL, SKR, BONK, JUP, WIF and USDC. RWA tracks selected tokenized stocks and funds on Solana. |
| Alerts | Save up to 24 local price and liquidity thresholds. Rules fire on first match, then wait for a reset. Foreground checks run every minute. Android WorkManager schedules background checks at least 15 minutes apart and can delay them. |
| Wallet | Verify an Ed25519 message, read SOL, SPL and Token-2022 accounts, check SKR and Seeker Genesis membership, estimate PnL or review an order. Disconnect to switch networks. |

## Data previews

Open the [SKR report](docs/screenshots/pro-scan.png) and [trending pools](docs/screenshots/pro-markets.png) for documentation renders from real local Pro proxy responses. Each PNG includes its UTC capture time. [The renderer](tools/screenshots.mjs) uses the app's pricing formatters and risk engine. It runs outside the Android bundle. [Powered by CoinGecko API](https://www.coingecko.com/en/api).

## Setup

Use Node 24 with npm. On Windows PowerShell, use `npm.cmd` and `npx.cmd` if script execution is restricted.

```sh
git clone https://github.com/webinstudio-plugins/geckoscan-seeker.git
cd geckoscan-seeker
npm ci --prefix app
npm ci --prefix proxy
npm ci --prefix tools
npm --prefix proxy run dev
```

[.env.example](.env.example) lists the available settings. Keep the two environments separate.

| Setting | Where it belongs |
| --- | --- |
| `COINGECKO_PRO_API_KEY` | Proxy process or provider secret store only. Leave empty for public access. |
| `HOST` and `PORT` | Node listener, defaulting to `127.0.0.1` and `8787`. |
| `EXPO_PUBLIC_PROXY_URL` | Optional public HTTPS origin in the Expo environment or GitHub Actions repository **variable**. No keys, paths or query strings. |
| `EXPO_PUBLIC_DAPP_ORIGIN` | Optional publisher-controlled HTTPS origin for the wallet identity. Set at build time only. |
| `ANDROID_CERT_SHA256` | Optional public signer certificate fingerprint on the server. Enables the Android Digital Asset Links route. |

For a local end-to-end run, start the proxy with server credentials and run `adb reverse tcp:8787 tcp:8787`. Choose **Data source → Use local USB proxy** on the phone. The health badge becomes **CG Pro** when the server has a credential. Verify a scan too. For remote use follow the [Cloudflare Workers, Vercel, Render and Fly.io guide](docs/DEPLOYMENT.md).

To develop with a local Android SDK and JDK 17, run the following in a second terminal.

```sh
cd app
npx expo prebuild --platform android --clean --no-install
npx expo run:android
```

The official template was generated with `npx solana-mobile@latest create app --template expo-web3js-minimal --pm npm --skip-git --skip-install` using CLI 0.7.0. See the [initial scaffold](https://github.com/webinstudio-plugins/geckoscan-seeker/commit/375c5de) and [upstream template](https://github.com/solana-mobile/templates/tree/44efac78c3391a896c84e4521917995bc7f057cf/mobile/expo-web3js-minimal). Continuous Native Generation recreates `app/android/` from the Expo config and [native plugin](app/plugins/withAndroid.js). Generated debug keystores and native build output stay out of Git.

## Architecture

```mermaid
flowchart TD
  A[Camera or clipboard] --> B[Native Expo Android app]
  B --> C[GeckoScan proxy]
  W[Read-only web companion] --> C
  C --> R[Shared risk assessment]
  C --> D[CoinGecko Pro API]
  B -. public mode .-> E[CoinGecko GeckoTerminal]
  B --> F[Risk signals and price chart]
  B --> G[Local watchlist]
  G --> H[WorkManager and Expo notifications]
  H --> B
  B <-->|Mobile Wallet Adapter| I[Android wallet]
  B --> J[Solana RPC]
  B --> K[Jupiter Swap V2 mainnet]
```

### How CoinGecko API is used

The [proxy](proxy/src/service.ts) exposes a small set of GET routes. Fixed origins, request validation, server-side headers, short caches, in-flight deduplication and client and upstream rate limits keep the mobile app separate from provider credentials. [Shared parsers](shared/market.ts) normalize results. An unavailable signal stays unknown.

| Route | CoinGecko Pro data and purpose |
| --- | --- |
| `/v1/scan/{mint}` | [Token info](https://docs.coingecko.com/reference/token-info-contract-address), [top holders](https://docs.coingecko.com/reference/top-token-holders-token-address), top pools and onchain simple price. Shows supply concentration, authorities, reserves, largest account, volume and pool age. |
| Same scan | [Hourly OHLCV](https://docs.coingecko.com/reference/pool-ohlcv-contract-address) and [recent trades](https://docs.coingecko.com/reference/pool-trades-contract-address) from a reference pool. Active pairs with canonical SOL or USDC come first, then other active pairs, then inactive pools. CoinGecko's ordering breaks ties. Direction follows the scanned mint even when it is the quote asset. The proxy calculates `risk` from the shared engine. It returns up to ten recent fills in `trades` and keeps the original one-hour `flow` sample of up to 100 trades, with a labeled pool-count fallback. |
| `/v1/quotes?mints=…` | Onchain token prices, total reserves, volume and 24h changes for batches of up to 24 mints. Used by alerts and portfolio valuation. |
| `/v1/markets/{feed}` | Solana trending pools, new pools, simple price references and [RWA markets](https://docs.coingecko.com/reference/rwas-markets). RWA references aggregate tokenized markets and can differ from exchange prices. |
| `/v1/pnl/{wallet}` | Opt-in [wallet PnL](https://docs.coingecko.com/reference/wallet-pnl) for Solana realized and unrealized trade results. Manual estimates use current holdings and entry prices provided during the wallet session. |

**Reading the risk score.** Higher scores mean more caution. The [engine](shared/risk.ts) adds up to 25 points for thin liquidity, 15 for young pools, 20 for concentrated ownership, 15 each for mint and freeze authority, and 10 for sell pressure. A positive honeypot flag overrides the result to 100. Unknown inputs add uncertainty, and fewer than two signals generally suppress the score. The score is a heuristic. It cannot establish safety, identify all scams or predict returns. Pool age refers to the top pair. Large accounts can include treasuries and exchange wallets.

### How Solana Mobile is used

- [Direct MWA sessions](app/src/wallet/mwa.ts) use `@solana-mobile/mobile-wallet-adapter-protocol-web3js`. Wallet authorization stays in memory. A proof includes the wallet, chain, timestamp, random nonce and optional scanned mainnet mint. The app verifies the exact bytes on-device.
- [Portfolio](app/src/wallet/portfolio.ts) reads both token programs through RPC. The [Seeker Genesis](https://docs.solanamobile.com/solana-mobile-stack/seeker-genesis-token) check uses the official mint decoder and the SKR balance uses its canonical mint. Devnet holdings have no mainnet USD valuation.
- [Transaction checks](app/src/wallet/transactions.ts) restrict [Jupiter](https://developers.jup.ag/docs/swap/order-and-execute) swaps to exact-input Metis V2 routes from SOL with a 0.50% slippage cap. The app reads decimals and the token program from the [onchain mint](https://solana.com/docs/tokens/basics/create-mint), resolves address tables and checks the signer, mints, destination, fees and route. After approval it verifies that the signed message matches the review and that the review is still current.
- Devnet supports a separate [SOL wrap](https://solana.com/developers/docs/tokens/basics/sync-native) into the connected account's own wSOL address. This is a native token operation. Jupiter swaps use real mainnet funds. Camera scans, alert taps and proof signatures never submit swaps.

## Verify and build

```sh
npm --prefix app run check
npm --prefix app run lint
npm --prefix app run check:bundle
npm --prefix proxy run typecheck
npm --prefix proxy test
npm --prefix proxy run build
npm --prefix tools run check:companion
node tools/secrets.mjs
gh workflow run build-apk.yml --ref main -f publish=false
```

The [workflow](.github/workflows/build-apk.yml) runs clean Expo prebuild, generates a signing identity, calls `./gradlew assembleRelease`, checks the signer and decompresses the APK for a credential scan. It installs the APK on an Android emulator and requires a verified Fake Wallet signature before publication. Use a version tag or `publish=true` for a release. [Testing and signing notes](docs/TESTING.md) cover the live tests, artifact checks, manual camera checklist and stable signing for future updates. Temporary CI signers differ across builds. [Rebuild the companion](docs/DEPLOYMENT.md#vercel) after shared changes.

## Demo walkthrough

[Watch the narrated walkthrough (2:53)](https://youtu.be/LHh-q_YKr7Q). The following is a suggested three-minute script for a live presentation.

| Time | Phone action and narration |
| --- | --- |
| 0:00–0:20 | Show a QR on a second screen. “Someone just shared a Solana mint. Before I buy, I want to know whether I can sell and who controls the token.” |
| 0:20–0:50 | Open the camera and scan SKR. Point out the full mint, price, 24h move, top pool, hourly chart and linked CoinGecko credit. |
| 0:50–1:15 | Expand the risk score. Explain the two largest contributions visible in this scan. Compare liquidity with the top ten’s supply share and show current mint and freeze controls. |
| 1:15–1:40 | Tap Watch and set a liquidity floor. For an immediate demonstration, add a price rule already met and say so. Show the local notification and tap it to reopen the report. |
| 1:40–2:10 | Tap Sign & verify, approve in the wallet and open the proof. “This binds the scanned mint and a fresh nonce to my wallet. I haven’t moved any tokens.” |
| 2:10–2:40 | Show Markets and a new pool. On a connected mainnet wallet, open the portfolio, SKR, Genesis status and the opt-in trading PnL view. Use a demo account whose public history you can share. |
| 2:40–3:00 | Open a Jupiter review and read the minimum output. Stop before signing. “The camera gave me a way in. The liquidity alert gives me a reason to come back.” |
