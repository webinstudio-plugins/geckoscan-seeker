# Android verification

## v1.0.0 release evidence

The [release run](https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48914731490) built [commit 58231fd](https://github.com/webinstudio-plugins/geckoscan-seeker/tree/v1.0.0) and installed the signed APK on Android 15. Its four screenshots in the [README](../README.md) came from that run. The emulator opened Solana Mobile Fake Wallet and signed two one-time devnet messages. The second included the exact mainnet SKR mint read by the camera. The Android liquidity notification opened the SKR report. No transfer was requested.

An [extended run](https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48915896396) installed the same artifact on a fresh emulator. It opened the SKR report through the local proxy in public mode, received a local Android price alert, verified a mainnet message and showed the empty wallet's SKR and Genesis status. Both alert tests used conditions already met when created.

The test then sent the app to the background. The proxy recorded an HTTP 200 quote after 850 seconds off-screen, about 15 minutes after watch creation. The watch survived a process restart and could be paused. Android chose the refresh time without a forced job or a clock change. Battery and network conditions can affect delivery.

The [v1.0.0 APK](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.0.0/geckoscan-seeker-release.apk) is 81,729,022 bytes. A public download without a GitHub session matched the tested artifact and the [published checksum](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.0.0/geckoscan-seeker-release.apk.sha256). Compare the SHA-256 below with `Get-FileHash .\geckoscan-seeker-release.apk` in PowerShell or `sha256sum geckoscan-seeker-release.apk` on Linux.

```text
df2c5ff39424e949dd3ce71780ce00336588f3aa4135a9f6cfbdc87c519bf6b0
```

The APK's Android v2 signature was checked against its RSA certificate and the certificate digest in [assetlinks.json](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.0.0/assetlinks.json). The certificate authenticates the APK. It does not establish an association with github.com. See [wallet identity](DEPLOYMENT.md#android-wallet-identity) for production setup.

With dependencies installed in `app/`, run `npm --prefix app test` from the current main branch. The [captured proof test](../app/test/captured-proof.test.ts) reconstructs the messages from the public Android proof screens. It verifies them separately with Node's Ed25519 verifier and the app's NaCl code, then checks that changing the network, mint, time or nonce breaks verification. The fixtures contain only public test data. No secret, wallet authorization token or RPC access is needed.

## Reproducible checks

Use Node 24. Run from the repository root with dependencies installed in `app/`, `proxy/` and `tools/`.

```sh
npm --prefix app run check
npm --prefix app run lint
npm --prefix proxy run typecheck
npm --prefix proxy test
npm --prefix proxy run build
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
