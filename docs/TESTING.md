# Android verification

## v1.1.0 release evidence

[Run 48933763962](https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48933763962) built [7114b13](https://github.com/webinstudio-plugins/geckoscan-seeker/tree/v1.1.0), installed the signed APK on an Android 15 emulator and passed the build, device and release jobs. The [README captures](../README.md#try-the-live-companion) come from its `android-proof` artifact. The [captured proof test](../app/test/captured-proof.test.ts) reconstructs the SKR-bound devnet message from `mint-proof.png` and verifies the Ed25519 signature with both Node and NaCl. The negative cases change the chain, nonce, time or mint.

The [public APK](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.1.0/geckoscan-seeker-release.apk) is 81,729,798 bytes. The GitHub release tag is **v1.1.0**. Android Settings can display **1.0.0**, the versionName embedded in this binary. Identify this release by its file checksum and certificate. A previous build signed with another certificate must be uninstalled first, which deletes its local watches.

| What to check | SHA-256 |
| --- | --- |
| [APK file](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.1.0/geckoscan-seeker-release.apk.sha256) | `ee148ae33e96599156cac534feb6452466cf1937add6407c9dfd00c6096afef0` |
| [APK signing certificate](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.1.0/assetlinks.json) | `FB:CA:05:9B:C3:39:31:08:0B:19:1A:EF:64:4B:63:9A:25:0D:A7:A2:AB:3B:79:25:9A:07:9F:52:46:3E:20:48` |

Run `Get-FileHash .\geckoscan-seeker-release.apk` in PowerShell or `sha256sum geckoscan-seeker-release.apk` on Linux. Use Android Build Tools' `apksigner verify --verbose --print-certs geckoscan-seeker-release.apk` for the signer. The [live statement](https://geckoscan-seeker.vercel.app/.well-known/assetlinks.json) must serve JSON over HTTPS without a redirect. Confirm the [Android target](https://developers.google.com/digital-asset-links/v1/statements) for `com.webinstudio.geckoscan`, the `delegate_permission/common.handle_all_urls` relation and the same certificate fingerprint. Wallet message verification is a separate check.

## Web companion

Open [the live companion](https://geckoscan-seeker.vercel.app/). Inspect SKR and compare [the scan JSON](https://geckoscan-seeker.vercel.app/v1/scan/SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3) with the price, risk contributions and trade sizes. Hover, tap or use arrow keys on the chart. The crosshair shows the UTC interval and exact OHLCV numbers. Click the status pills to check the actual health and Asset Links JSON. The [narrated demo](https://youtu.be/LHh-q_YKr7Q) covers the native flow.

For the browser test use Python with Playwright, NumPy, OpenCV and Microsoft Edge installed. Run the following from the root. No local provider key is required. The production proxy allows 90 request units per client per minute and charges six for a scan. Space the two live suites a minute apart to avoid a 429 response.

```powershell
npm.cmd --prefix tools run check:companion
$env:GECKOSCAN_TEST_PRODUCTION = '1'
npm.cmd --prefix proxy run test:live
Remove-Item Env:GECKOSCAN_TEST_PRODUCTION
Start-Sleep -Seconds 60
python tools/companion-smoke.py
```

The [browser check](../tools/companion-smoke.py) validates both QR payloads, release links, the chart, the score, the live verifier, all quick scans, one token per market feed and phone widths. It fails on console errors, HTTP errors or failed requests and saves screenshots under the ignored `reports/` directory.

## v1.0.0 release evidence

The [earlier release run](https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48914731490) built [commit 58231fd](https://github.com/webinstudio-plugins/geckoscan-seeker/tree/v1.0.0) and installed the signed APK on Android 15. Its four screenshots remain in the [tagged README](https://github.com/webinstudio-plugins/geckoscan-seeker/blob/v1.0.0/README.md). The emulator opened Solana Mobile Fake Wallet and signed two one-time devnet messages. The second included the exact mainnet SKR mint read by the camera. The Android liquidity notification opened the SKR report. No transfer was requested.

An [extended run](https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48915896396) installed the same artifact on a fresh emulator. It opened the SKR report through the local proxy in public mode, received a local Android price alert, verified a mainnet message and showed the empty wallet's SKR and Genesis status. Both alert tests used conditions already met when created.

The test then sent the app to the background. The proxy recorded an HTTP 200 quote after 850 seconds off-screen, about 15 minutes after watch creation. The watch survived a process restart and could be paused. Android chose the refresh time without a forced job or a clock change. Battery and network conditions can affect delivery.

The [v1.0.0 APK](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.0.0/geckoscan-seeker-release.apk) is 81,729,022 bytes. A public download without a GitHub session matched the tested artifact and the [published checksum](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.0.0/geckoscan-seeker-release.apk.sha256). Compare the SHA-256 below with `Get-FileHash .\geckoscan-seeker-release.apk` in PowerShell or `sha256sum geckoscan-seeker-release.apk` on Linux.

```text
df2c5ff39424e949dd3ce71780ce00336588f3aa4135a9f6cfbdc87c519bf6b0
```

The earlier APK's Android v2 signature was checked against its RSA certificate and the certificate digest in [its own assetlinks.json](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.0.0/assetlinks.json). See [wallet identity](DEPLOYMENT.md#android-wallet-identity) for the current production origin.

With dependencies installed in `app/`, run `npm --prefix app test` from the current main branch. The [captured proof test](../app/test/captured-proof.test.ts) reconstructs the messages from the public Android proof screens. It verifies them separately with Node's Ed25519 verifier and the app's NaCl code, then checks that changing the network, mint, time or nonce breaks verification. The fixtures contain only public test data. No secret, wallet authorization token or RPC access is needed.

## Reproducible checks

Use Node 24. Run from the repository root with dependencies installed in `app/`, `proxy/` and `tools/`.

```sh
npm --prefix app run check
npm --prefix app run lint
npm --prefix proxy run typecheck
npm --prefix proxy test
npm --prefix proxy run build
npm --prefix tools run check:companion
node tools/secrets.mjs
cd app
npx expo install --check
npx expo-doctor@latest
npx expo config --type public
npx expo prebuild --platform android --clean --no-install
npm run check:bundle
```

Prebuild replaces the generated Android directory. Make native changes in [the Expo plugin](../app/plugins/withAndroid.js). It configures wallet intent visibility, disables backups, permits loopback development and wires release signing into Gradle.

The [bundle check](../tools/bundle.mjs) reads an Android Hermes source map in the ignored `.work/` directory. It verifies the native Solana libraries and Expo integrations and flags server modules or a WebView in the JavaScript dependency graph. Run `npm audit --omit=dev` in each package to review the current dependency tree. The app pins the UUID library used by Jayson to 11.1.1. The remaining moderate findings at release were in dependency chains through `minimatch`, `stream-json` and `css-what`. The check flags those packages if future changes pull them into the Android bundle. This inspection does not cover compiled native code or the developer environment.

From the repository root, the following opt-in commands use a **server-only** environment. The live test starts and closes an ephemeral loopback listener. It checks five Solana mints, four market feeds, cached price and liquidity batches and the PnL response format for a disposable public test address. That wallet had no trading history at verification time. Portfolio unit tests exercise nonzero balances and cost basis. The PNG generator calls the same service, derives the score from live fields and stores only the two rendered images.

```sh
node --env-file=/absolute/path/to/server.env --test proxy/test/live.ts
node --env-file=/absolute/path/to/server.env tools/screenshots.mjs
node --env-file=/absolute/path/to/server.env tools/secrets.mjs path/to/geckoscan-seeker-release.apk
```

Do not load a server environment into an Expo command. No live secret is needed in GitHub Actions. The scanner looks for credential patterns, server config in client files, and optional exact in-memory matches in the working tree, reachable Git blobs and decompressed APK entries. Pattern scans alone cannot prove that an arbitrary credential is absent.

## Android release gate

The [workflow](../.github/workflows/build-apk.yml) uses a clean Linux runner, Node 24, Java 17, Android SDK, Expo prebuild and Gradle. It checks the APK's signer against the generated certificate, ABIs, Android package and bundled JavaScript. It uploads the APK and SHA-256 checksum, then installs that exact artifact and a checksum-pinned [Solana Mobile Fake Wallet](https://github.com/solana-mobile/mobile-wallet-adapter/releases) on an API 35 x86_64 emulator.

[The device test](../tools/emulator.py) uses Android UI Automator and a fixed-size emulator. It approves authorization and messages only inside Fake Wallet. It checks two Ed25519 proofs, the second bound to the QR mint. The emulator camera reads the SKR QR image, opens a real report and sets a liquidity alert below the displayed value with the “at or above” condition. It taps the resulting Android notification, copies and pastes the same mint, then connects to the Node proxy through `adb reverse`. These checks must pass before publication. If the public feed rate-limits a hosted runner, inspect the separate `android-proof` artifact before retrying failed jobs.

For a practice run use `gh workflow run build-apk.yml --ref main -f publish=false`. To publish, set `publish=true` on main or push a version tag beginning with `v`. Publishing is restricted to the job with release write permission. The job downloads its new release asset and compares the bytes to the tested artifact.

To record an existing build without re-signing it, run `gh workflow run android-smoke.yml --ref main -f build_id=BUILD_RUN_ID -f record=true`. Use the ID of a trusted build from this repository. Download the separate `android-proof` artifact from the new run. It includes emulator captures and, when supported, an Android screen recording with touch indicators. The recording uses a throwaway Fake Wallet and the public data feed. Inspect the clip before sharing it.

To run the longer acceptance check, use `gh workflow run android-smoke.yml --ref main -f build_id=BUILD_RUN_ID -f extended=true`. This installs the same signed APK on a new emulator. The test opens an SKR report through a real, keyless local proxy, sets a price rule, verifies an unfunded mainnet message and inspects the Seeker status. It leaves the app in the background for up to 24 minutes to observe a successful price request, then relaunches the process to check persistence and pause the rule. The test does not force a scheduled job or change the clock. WorkManager timing can vary.

By default each build generates a new 3072-bit RSA identity inside its runner. An earlier test install with a different signer must be uninstalled before installing the next one. Uninstalling deletes watches. For repeatable store signing, supply private Actions secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_SIGNING_PASSWORD` before the first store build. Use a keystore with alias `geckoscan` and matching key and store passwords. Back up the identity securely outside Git and increment Android versionCode for updates.

## On a phone

1. Install a compatible wallet and GeckoScan. Open **Wallet → Devnet → Connect wallet**. Approve in the wallet. Use **Sign & verify** and inspect the message and signature. No funding is required. Declining must return safely to the app.
2. Run the [local Pro proxy](DEPLOYMENT.md) or enter the production HTTPS origin. Confirm the data-source badge, tap its attribution link and return to the scanner.
3. Scan the [SKR mint QR](qr/skr.png) from a second screen. Deny camera permission once and try **Paste** to check the alternative path. Arbitrary URLs and invalid mints must fail without launching a browser.
4. Review the risk breakdown, pool direction, supply concentration and mint controls. Tap **Sign & verify** on the report to bind that mint to your one-time proof.
5. Tap **Watch**, allow notifications and choose an already-met target, such as a price **at or above** a value just below the current quote. Check that it fires once and tapping it reopens the mint. Add a DEX liquidity floor, pause it, resume and remove it. Reopen the app to check persistence.
6. A funded devnet wallet can review a wrap. It creates or reuses the owner's associated token account and syncs the deposited lamports. Mainnet Jupiter orders are separate. A demo can stop on the review screen. A signed mainnet swap incurs fees and moves real assets.
7. On mainnet, check portfolio balances, Genesis verification and SKR. If you have an Analyst proxy, explicitly choose **Load CoinGecko PnL**. Disconnect before switching networks.
