# Serving CoinGecko data

Run the same read-only service on your own host. The Android binary only needs the public origin. CoinGecko credentials belong in the chosen provider's **server secret store**. An empty or missing secret selects the public GeckoTerminal endpoints and disables the Analyst-only routes.

## Local Node server

Install Node 24. From the repository root, run `npm ci --prefix proxy` and `npm --prefix proxy run dev`. The default listener is `http://127.0.0.1:8787`. Supply a server environment variable named `COINGECKO_PRO_API_KEY` or provide it through an ignored `proxy/.env.local`. You can keep an existing file outside this repository and run Node with `node --env-file=/absolute/path/to/server.env proxy/src/server.ts`. Never put a server environment file under `app/` or pass it to Metro.

```sh
curl http://127.0.0.1:8787/health
curl http://127.0.0.1:8787/v1/scan/SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3
adb reverse tcp:8787 tcp:8787
```

In the APK, tap the data source in the top right, then **Use local USB proxy**. The device connects through the reverse port. Remove it with `adb reverse --remove tcp:8787` when done. Remote HTTP is blocked. For multiple devices add `-s <serial>` after `adb`.

The Android app sends no CoinGecko key. A successful `/health` reports `public` or `pro` according to server configuration. Health alone does not validate entitlement. Check a real scan and the `partial` array before a demo.

## Cloudflare Workers

1. From `proxy/`, install dependencies with `npm ci`.
2. Run `npm run test:worker` to check a live, keyless SKR price and the cache in the local Workers runtime. Inspect the package using `npx wrangler deploy --dry-run`. Edit the Worker name in `wrangler.jsonc` if necessary. Keep the `fetch_redirect_error` flag so outbound requests can refuse redirects.
3. Authenticate with `npx wrangler login`, then run `npx wrangler deploy`.
4. Add a production credential through the [Workers secrets prompt](https://developers.cloudflare.com/workers/configuration/secrets/) using `npx wrangler secret put COINGECKO_PRO_API_KEY`. Keep its value out of command arguments and build logs.
5. Verify `https://<worker>.<subdomain>.workers.dev/health` and a scan. Use that HTTPS origin in the app.

## Vercel

Import the repository root with framework preset **Other** and Node 24. The [Web Standard function](https://vercel.com/docs/functions/runtimes/node-js) in [api/index.ts](../api/index.ts) and [rewrites](../vercel.json) serve `/health` and `/v1/*`. Define the secret in the project's production environment and redeploy. No app assets or Android SDK belong on this host.

## Render and Fly.io

Both use [proxy/Dockerfile](../proxy/Dockerfile) with the repository root as the Docker build context. The image contains just the Node runtime, proxy and shared TypeScript. Run it locally with the following commands if Docker is installed.

```sh
docker build -f proxy/Dockerfile -t geckoscan-proxy .
docker run --rm -p 127.0.0.1:8787:8787 -e COINGECKO_PRO_API_KEY geckoscan-proxy
```

- On Render, import [render.yaml](../render.yaml) as a [Blueprint](https://render.com/docs/blueprint-spec) and provide the unsynced environment variable. Review service pricing before provisioning.
- On Fly.io, choose an available app name, update [fly.toml](../fly.toml) and provision the app in your account. Set the production secret in the dashboard and use `fly deploy` from the repository root. The service listens on 8787 and exposes HTTPS through Fly Proxy.

## Connect a release

Set the **public** Actions repository variable `EXPO_PUBLIC_PROXY_URL` to the HTTPS origin with no path, query string or credentials. The next build uses it as the default. For a previously installed APK, use **Data source → Check & save**. Users can explicitly return to the built-in public feed if their proxy is offline.

## Android wallet identity

The [MWA protocol](https://github.com/solana-mobile/mobile-wallet-adapter/blob/main/spec/spec.md#dapp-identity-verification) lets wallets check a website against the Android package and signing certificate. An unverified origin may trigger a warning or refusal in some wallets. This check is independent of the Ed25519 message proof. Never attribute a signing identity to a domain you do not control.

1. Choose a stable [Android signing identity](TESTING.md#android-release-gate). Each fresh CI signer has a different fingerprint.
2. Use the **certificate** SHA-256 digest from `apksigner verify --print-certs`. The APK file checksum is different. Set the server variable `ANDROID_CERT_SHA256` to that digest, with or without colons, on an origin you control. You can also host the release's generated [assetlinks.json](https://github.com/webinstudio-plugins/geckoscan-seeker/releases/latest/download/assetlinks.json) as a static file for its specific signer.
3. Check that `https://your-origin/.well-known/assetlinks.json` returns HTTP 200 with JSON and no redirects. Review the [Android Digital Asset Links statement](https://developers.google.com/digital-asset-links/v1/getting-started) and confirm the package and certificate. The file contains no signing secret.
4. Set the public build variable `EXPO_PUBLIC_DAPP_ORIGIN` to this HTTPS origin. Build with the matching signer and verify the wallet's authorization screen. A proxy URL entered on the phone never changes the wallet identity.

## Limits and operations

- The proxy accepts only fixed GET routes, canonical 32-byte Solana addresses and batches of up to 24 mints. Caller headers and URLs are never forwarded to the data provider.
- Each process or Worker isolate coalesces identical in-flight requests and caches up to 160 responses. Quotes and trades are cached for 30 seconds, pools for 60, candles for 90, info and references for 120 and top holders for 300. Wallet history bypasses the response cache.
- Each client gets 90 units per minute. A scan costs six and other requests cost one. The upstream budget is 380 cache misses per minute with a Pro credential and 26 with public access. Upstream rate limits can be lower. The app shows missing fields and cooldown messages.
- Node uses the TCP peer address. The edge adapters use their provider's request headers. A reverse proxy may combine users into one bucket. For a large deployment, configure a gateway quota, provider spending limits and a distributed rate limit. In-memory counters reset on cold starts and are not a global account budget.
- Use TLS and turn off provider request-body logging. Wallet trade history is opt-in, but hosting access logs may include public addresses in paths. Rotate the server credential if compromised. The API should remain scoped to this app's display use.
