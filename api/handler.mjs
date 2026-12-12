// shared/tokens.ts
var SOL = "So11111111111111111111111111111111111111112";
var SKR = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3";
var USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
var featured = [
  { symbol: "SKR", name: "Seeker", mint: SKR, id: "seeker", decimals: 6 },
  { symbol: "SOL", name: "Solana", mint: SOL, id: "solana", decimals: 9 },
  { symbol: "BONK", name: "Bonk", mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", id: "bonk", decimals: 5 },
  {
    symbol: "JUP",
    name: "Jupiter",
    mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN",
    id: "jupiter-exchange-solana",
    decimals: 6
  },
  {
    symbol: "WIF",
    name: "dogwifhat",
    mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
    id: "dogwifcoin",
    decimals: 6
  },
  { symbol: "USDC", name: "USD Coin", mint: USDC, id: "usd-coin", decimals: 6 }
];
var stocks = [
  { symbol: "NVDAx", name: "NVIDIA xStock", mint: "Xsc9qvGR1efVDFGLrVsmkzv3qi45LTBjeUKSPmx9qEh", id: "nvda" },
  { symbol: "TSLAx", name: "Tesla xStock", mint: "XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB", id: "tsla" },
  { symbol: "AAPLx", name: "Apple xStock", mint: "XsbEhLAtcf6HdfpFZ5xEMdqW8nfAvcsP5bdudRLJzJp", id: "aapl" },
  { symbol: "SPYx", name: "S&P 500 xStock", mint: "XsoCS1TfEyfFhfvj8EtZ528L3CaKBDBRqRapnBbDF2W", id: "spy" },
  { symbol: "QQQx", name: "Nasdaq xStock", mint: "Xs8S1uUs1zvS2p7iwtsG3b6fkhpvmwz4GYU3gWAmWHZ", id: "qqq" },
  { symbol: "GLDx", name: "Gold xStock", mint: "Xsv9hRk1z5ystj9MhnA7Lq4vjSsLwzL2nxrwmwtD3re", id: "gld" }
];
function isMint(s) {
  if (typeof s !== "string" || !/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s)) return false;
  const digits = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let bytes = s.match(/^1*/)?.[0].length ?? 0;
  let n = 0n;
  for (const c of s) n = n * 58n + BigInt(digits.indexOf(c));
  while (n > 0n) {
    bytes++;
    n >>= 8n;
  }
  return bytes === 32;
}

// shared/parse.ts
var record = (x) => x && typeof x === "object" && !Array.isArray(x) ? x : {};
var array = (x) => Array.isArray(x) ? x : [];
function num(x) {
  if (typeof x !== "number" && (typeof x !== "string" || !/^-?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x.trim())))
    return null;
  const value = Number(x);
  return Number.isFinite(value) ? value : null;
}
function clean(x, fallback, max = 42) {
  return typeof x === "string" ? x.replace(/[\x00-\x1f\x7f-\x9f\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "").trim().slice(0, max) || fallback : fallback;
}
function imageUrl(x) {
  return typeof x === "string" && /^https:\/\/(?:coin-images\.coingecko\.com|assets\.coingecko\.com|assets\.geckoterminal\.com)\//i.test(x) && x.length < 420 ? x : null;
}
var flag = (value) => value === "yes" || value === true ? true : value === "no" || value === false ? false : null;
var attrs = (item) => record(record(item).attributes);
var details = (item) => attrs(record(item).data);
function related(item, key) {
  return clean(record(record(record(record(item).relationships)[key]).data).id, "", 60).replace(/^solana_/, "");
}
function toPool(item) {
  const a = attrs(item);
  if (!isMint(a.address)) return null;
  const date = Date.parse(clean(a.pool_created_at, ""));
  return {
    address: a.address,
    dex: related(item, "dex") || "DEX",
    pair: clean(a.name, "Pool", 36),
    createdAt: Number.isFinite(date) ? date : null,
    volume: num(record(a.volume_usd).h24),
    reserve: num(a.reserve_in_usd)
  };
}
function security(info, top) {
  const distribution = record(info.holders);
  const holders = array(top.holders).slice(0, 10).map((h) => num(record(h).percentage));
  const summed = holders.length === 10 && holders.every((p) => p !== null) ? holders.reduce((sum, v) => sum + (v ?? 0), 0) : null;
  const concentration = num(record(distribution.distribution_percentage).top_10) ?? summed;
  return {
    mintAuthority: flag(info.mint_authority),
    freezeAuthority: flag(info.freeze_authority),
    honeypot: flag(info.is_honeypot),
    holders: num(distribution.count),
    top10: concentration === null ? null : Math.min(100, Math.max(0, concentration)),
    largest: holders[0] ?? null
  };
}
function activityFor(mint, response, pool, now) {
  const trades = [];
  for (const trade of array(record(response).data).slice(0, 100)) {
    const t = attrs(trade);
    const at = Date.parse(clean(t.block_timestamp, ""));
    if (!Number.isFinite(at) || at < now - 36e5 || at > now + 6e4) continue;
    const side = t.to_token_address === mint ? "buy" : t.from_token_address === mint ? "sell" : null;
    if (!side) continue;
    const usd = num(t.volume_in_usd);
    trades.push({ at, side, usd: usd !== null && usd >= 0 ? usd : null });
  }
  if (trades.length) {
    const buys = trades.filter((t) => t.side === "buy").length;
    return {
      flow: { buys, sells: trades.length - buys, basis: "trades" },
      trades: trades.sort((a, b2) => b2.at - a.at).slice(0, 10)
    };
  }
  const hour = record(record(attrs(pool).transactions).h1);
  const b = num(hour.buys), s = num(hour.sells);
  if (b === null || s === null) return { flow: null, trades };
  const base = related(pool, "base_token") === mint;
  return { flow: { buys: base ? b : s, sells: base ? s : b, basis: "hour" }, trades };
}
function candlesFor(data) {
  return array(details(data).ohlcv_list).filter(
    (row) => Array.isArray(row) && row.length === 6 && row.every((v) => Number.isFinite(v) && v >= 0)
  ).slice(0, 24).reverse();
}

// shared/model.ts
var MarketError = class extends Error {
  status;
  constructor(status, message) {
    super(message);
    this.status = status;
  }
};
var attribution = "Powered by CoinGecko API";
var attributionUrl = "https://www.coingecko.com/en/api";

// shared/market.ts
var net = "/onchain/networks/solana";
var include = "include=base_token,quote_token,dex";
var fallbackName = (mint) => mint.slice(0, 4) + "\u2026" + mint.slice(-4);
var imageFor = (mint, result) => array(record(result).included).map(attrs).find((t) => t.address === mint) ?? {};
async function quotes(mints, read) {
  if (!mints.length || mints.length > 24 || !mints.every(isMint))
    throw new MarketError(400, "Use 1\u201324 valid Solana mints.");
  const keys = [...new Set(mints)].sort();
  const data = details(
    await read(
      "/onchain/simple/networks/solana/token_price/" + keys.join(",") + "?include_24hr_price_change=true&include_24hr_vol=true&include_total_reserve_in_usd=true",
      30
    )
  );
  if (!data.token_prices) throw new MarketError(502, "Price feed unavailable.");
  return [...new Set(mints)].map((mint) => ({
    mint,
    price: num(record(data.token_prices)[mint]),
    change: num(record(data.h24_price_change_percentage)[mint]),
    volume: num(record(data.h24_volume_usd)[mint]),
    liquidity: num(record(data.total_reserve_in_usd)[mint])
  }));
}
function referenceRank(pool, mint) {
  const hour = record(record(attrs(pool).transactions).h1);
  if ((num(hour.buys) ?? 0) + (num(hour.sells) ?? 0) <= 0) return 2;
  const base = related(pool, "base_token");
  const other = base === mint ? related(pool, "quote_token") : base;
  return other === SOL || other === USDC ? 0 : 1;
}
async function scan(mint, read, source, now = Date.now()) {
  if (!isMint(mint)) throw new MarketError(400, "Check the Solana mint address.");
  const token = net + "/tokens/" + mint;
  const partial = [];
  const errors = [];
  async function optional(label, promise) {
    try {
      return await promise;
    } catch (err) {
      partial.push(label);
      errors.push(err);
      return null;
    }
  }
  const pro = source === "pro";
  const fullPools = pro || mint === SOL || mint === USDC;
  const [priceList, metadata, poolList, holderList] = await Promise.all([
    fullPools ? optional("price", quotes([mint], read)) : null,
    optional("security", read(token + "/info", 120)),
    optional("pools", read(token + (fullPools ? "/pools?" + include : "?include=top_pools"), fullPools ? 60 : 30)),
    pro ? optional("holders", read(token + "/top_holders", 300)) : null
  ]);
  const info = details(metadata);
  const tokenInfo = fullPools ? imageFor(mint, poolList) : details(poolList);
  const rawPools = array(record(poolList)[fullPools ? "data" : "included"]).filter((pool) => toPool(pool) && [related(pool, "base_token"), related(pool, "quote_token")].includes(mint)).sort((a, b) => referenceRank(a, mint) - referenceRank(b, mint));
  const base = related(rawPools[0], "base_token") === mint;
  const quote = fullPools || base || !rawPools.length ? priceList?.[0] : (await optional("price", quotes([mint], read)))?.[0];
  const pools = rawPools.map(toPool).filter((p) => p !== null).slice(0, 3);
  const best = pools[0];
  if (!best && quote?.price == null && info.address !== mint && tokenInfo.address !== mint) {
    const failure = errors.find((e) => e instanceof MarketError && e.status !== 404);
    if (failure) throw failure;
    throw new MarketError(404, "No Solana token found. Check that this is a mint, not a wallet or pool address.");
  }
  const path = net + "/pools/" + best?.address;
  const [ohlcv, trades] = best ? await Promise.all([
    optional("chart", read(path + "/ohlcv/hour?aggregate=1&limit=24&currency=usd&token=" + mint, 90)),
    optional("trades", read(path + "/trades", 30))
  ]) : [null, null];
  const top = attrs(rawPools[0]);
  const known = featured.find((t) => t.mint === mint);
  return {
    mint,
    name: clean(info.name ?? tokenInfo.name, known?.name ?? "Unknown token"),
    symbol: clean(info.symbol ?? tokenInfo.symbol, known?.symbol ?? fallbackName(mint), 16),
    image: imageUrl(info.image_url ?? tokenInfo.image_url),
    decimals: num(info.decimals ?? tokenInfo.decimals ?? known?.decimals),
    price: quote?.price ?? num(tokenInfo.price_usd) ?? num(base ? top.base_token_price_usd : top.quote_token_price_usd),
    change: quote?.change ?? (base ? num(record(top.price_change_percentage).h24) : null),
    liquidity: quote?.liquidity ?? num(tokenInfo.total_reserve_in_usd),
    volume: quote?.volume ?? num(record(tokenInfo.volume_usd).h24),
    createdAt: best?.createdAt ?? null,
    pair: best?.pair ?? null,
    dex: best?.dex ?? null,
    reference: null,
    pools,
    candles: candlesFor(ohlcv),
    ...activityFor(mint, trades, rawPools[0], now),
    ...security(info, details(holderList)),
    partial: partial.sort()
  };
}
async function markets(feed, read, source) {
  if (feed === "trending" || feed === "new") {
    const results = await read(net + "/" + feed + "_pools?" + include, 60);
    const rows = [];
    for (const item of array(record(results).data)) {
      const pool = toPool(item);
      const mint = related(item, "base_token");
      if (!pool || !isMint(mint) || rows.some((row) => row.mint === mint)) continue;
      const token = imageFor(mint, results);
      const values = attrs(item);
      rows.push({
        mint,
        name: clean(token.name, pool.pair),
        symbol: clean(token.symbol, clean(pool.pair.split(" / ")[0], fallbackName(mint)), 16),
        image: imageUrl(token.image_url),
        dex: pool.dex,
        pair: pool.pair,
        createdAt: pool.createdAt,
        price: num(values.base_token_price_usd),
        liquidity: pool.reserve,
        volume: pool.volume,
        change: num(record(values.price_change_percentage).h24),
        reference: null
      });
    }
    if (!rows.length) throw new MarketError(502, "The pool feed returned no usable tokens.");
    return rows;
  }
  const list = feed === "featured" ? featured : stocks;
  const ids = list.map((t) => t.id).join(",");
  const [batch, reference] = await Promise.all([
    quotes(
      list.map((t) => t.mint),
      read
    ),
    source === "pro" ? read(
      feed === "featured" ? "/simple/price?ids=" + ids + "&vs_currencies=usd&include_24hr_change=true" : "/rwas/markets?symbols=" + ids,
      120
    ).catch(() => null) : null
  ]);
  return list.map((t) => {
    const item = batch.find((q) => q.mint === t.mint);
    const ref = feed === "featured" ? record(record(reference)[t.id]).usd : record(record(array(reference).find((r) => record(r).symbol === t.id)).tokenized_market_data).current_price;
    return {
      ...item,
      name: t.name,
      symbol: t.symbol,
      image: null,
      dex: null,
      pair: null,
      createdAt: null,
      reference: num(ref)
    };
  });
}
async function pnl(owner, read) {
  if (!isMint(owner)) throw new MarketError(400, "Invalid Solana wallet.");
  const p = details(await read("/onchain/wallets/" + owner + "/pnl?networks=solana", 120));
  if (p.wallet_address !== owner) throw new MarketError(502, "Missing wallet data.");
  const tokens = [];
  for (const raw of array(p.token_stats).slice(0, 50)) {
    const s = record(raw);
    if (isMint(s.address) && s.network === "solana")
      tokens.push({
        mint: s.address,
        symbol: clean(s.symbol, fallbackName(s.address), 16),
        realized: num(s.realized_pnl_usd),
        unrealized: num(s.unrealized_pnl_usd)
      });
  }
  return {
    realized: num(p.total_realized_pnl_usd),
    unrealized: num(p.total_unrealized_pnl_usd),
    count: num(p.total_tokens),
    tokens
  };
}

// shared/http.ts
async function getJson(url, headers = {}, timeout = 9500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeout);
  try {
    const response = await fetch(url, { signal: controller.signal, headers, redirect: "error" });
    if (response.status === 429) throw new MarketError(429, "Price service is busy. Retry in a minute.");
    if (response.status === 404) throw new MarketError(404, "No market was found for this mint.");
    if (!response.ok) throw new MarketError(502, "Market service unavailable. Please retry.");
    return await response.json();
  } catch (err) {
    if (err instanceof MarketError) throw err;
    throw new MarketError(503, "Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }
}
var publicRead = async (path) => {
  if (!path.startsWith("/onchain/")) throw new MarketError(400, "Unsupported market endpoint.");
  return getJson("https://api.geckoterminal.com/api/v2/" + path.slice(9), { Accept: "application/json" });
};

// shared/risk.ts
function assess(input, now = Date.now()) {
  const signals = [];
  function add(name, points, reason, missing = false) {
    signals.push({ name, points, reason, missing });
  }
  const liq = input.liquidity;
  if (liq === null) add("Liquidity", 15, "Total DEX liquidity is unavailable.", true);
  else if (liq < 1e4) add("Liquidity", 25, "Very little liquidity. Even a small sale can move the price.");
  else if (liq < 5e4) add("Liquidity", 19, "Thin liquidity can make it hard to exit.");
  else if (liq < 25e4) add("Liquidity", 10, "Larger trades may move this market.");
  else add("Liquidity", 0, "Reported liquidity exceeds the thin-market cutoff.");
  const days = input.createdAt === null ? null : (now - input.createdAt) / 864e5;
  if (days === null || days < 0) add("Pool age", 8, "The top pool has no reliable creation date.", true);
  else if (days < 1) add("Pool age", 15, "The top pool is less than a day old.");
  else if (days < 7) add("Pool age", 10, "The top pool has less than a week of trading history.");
  else if (days < 30) add("Pool age", 4, "The top pool opened within the past month.");
  else add("Pool age", 0, "The top pool has traded for at least a month.");
  const pct = input.top10;
  if (pct === null) add("Ownership", 12, "Top holder concentration is unavailable.", true);
  else if (pct >= 70) add("Ownership", 20, "Ten accounts hold at least 70% of the supply.");
  else if (pct >= 50) add("Ownership", 15, "Ten accounts hold at least half the supply.");
  else if (pct >= 25) add("Ownership", 7, "Ten accounts hold at least a quarter of the supply.");
  else add("Ownership", 0, "The top ten hold under a quarter of supply.");
  const mint = input.mintAuthority, freeze = input.freezeAuthority;
  if (mint === null) add("Mint", 8, "Mint authority status is unknown.", true);
  else add("Mint", mint ? 15 : 0, mint ? "The mint authority can create more tokens." : "Mint authority is disabled.");
  if (freeze === null) add("Freeze", 8, "Freeze authority status is unknown.", true);
  else
    add(
      "Freeze",
      freeze ? 15 : 0,
      freeze ? "The freeze authority can restrict transfers." : "Freeze authority is disabled."
    );
  const count = input.flow ? input.flow.buys + input.flow.sells : 0;
  if (!input.flow || count < 5) add("Sell pressure", 5, "Too few recent trades to measure selling pressure.", true);
  else {
    const ratio = input.flow.sells / count;
    add(
      "Sell pressure",
      ratio >= 0.75 ? 10 : ratio >= 0.6 ? 5 : 0,
      ratio >= 0.6 ? "Sales account for most recent trades." : "Sales are below 60% of recent trades."
    );
  }
  const observed = signals.filter((s) => !s.missing).length;
  if (input.honeypot === true) add("Honeypot", 100, "The data provider flagged a potential honeypot.");
  const score = observed < 2 && !input.honeypot ? null : Math.min(
    100,
    signals.reduce((n, s) => n + s.points, 0)
  );
  const level = score === null ? "Limited" : score >= 60 ? "High" : score >= 25 || observed < 6 ? "Caution" : "Lower";
  const leading = [...signals].sort((a, b) => b.points - a.points).find((s) => s.points > 0);
  const summary = score === null ? "Too little information for a score. Check the mint and pool." : leading?.reason ?? "No major flags in these checks. Losses are still possible.";
  return { score, level, signals, observed, summary };
}

// proxy/src/assetlinks.ts
function assetLinks(fingerprint) {
  const hex = fingerprint.trim().replaceAll(":", "").toUpperCase();
  if (!/^[A-F0-9]{64}$/.test(hex)) throw new Error("Invalid Android certificate fingerprint");
  return [
    {
      relation: ["delegate_permission/common.handle_all_urls"],
      target: {
        namespace: "android_app",
        package_name: "com.webinstudio.geckoscan",
        sha256_cert_fingerprints: [hex.match(/../g).join(":")]
      }
    }
  ];
}

// proxy/src/service.ts
function trim(map, limit) {
  while (map.size > limit) {
    const first = map.keys().next();
    if (first.done) return;
    map.delete(first.value);
  }
}
var Traffic = class {
  windows = /* @__PURE__ */ new Map();
  take(ip, cost, limit, now) {
    let window = this.windows.get(ip);
    if (!window || now >= window.end) {
      window = { used: 0, end: now + 6e4 };
      this.windows.set(ip, window);
      trim(this.windows, 4e3);
    }
    if (window.used + cost > limit) throw new MarketError(429, "Rate limit reached. Retry in one minute.");
    window.used += cost;
  }
};
function createService(config = {}) {
  const key = config.key?.trim();
  const source = key ? "pro" : "public";
  const now = config.now ?? Date.now;
  const cache = /* @__PURE__ */ new Map();
  const pending = /* @__PURE__ */ new Map();
  const visitors = new Traffic(), global = new Traffic();
  const readFromProvider = config.upstream ?? (key ? (path) => getJson("https://pro-api.coingecko.com/api/v3" + path, {
    "x-cg-pro-api-key": key,
    Accept: "application/json"
  }) : publicRead);
  async function load(path, seconds) {
    const prior = cache.get(path);
    if (prior && prior.expires > now()) return prior;
    const active = pending.get(path);
    if (active) return active;
    global.take("provider", 1, config.budget ?? (key ? 380 : 26), now());
    const task = (async () => {
      const body = await readFromProvider(path, seconds);
      const time = now();
      const value = { body, time, expires: time + seconds * 1e3 };
      if (!path.startsWith("/onchain/wallets/")) {
        cache.set(path, value);
        trim(cache, 160);
      }
      return value;
    })();
    pending.set(path, task);
    try {
      return await task;
    } finally {
      pending.delete(path);
    }
  }
  return async function handle2(request, ip = "unknown") {
    function json(body, status = 200) {
      const headers = {
        "Content-Type": "application/json; charset=utf-8",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer"
      };
      if (status === 429) headers["Retry-After"] = "60";
      if (status === 405) headers.Allow = "GET";
      return new Response(JSON.stringify(body), { status, headers });
    }
    try {
      if (request.method !== "GET") throw new MarketError(405, "GET requests only.");
      const { pathname, searchParams, search } = new URL(request.url);
      if (request.url.length > 1500) throw new MarketError(400, "Request too long.");
      visitors.take(ip, pathname.startsWith("/v1/scan/") ? 6 : 1, 90, now());
      if (pathname === "/.well-known/assetlinks.json" && !search && config.certificate)
        return json(assetLinks(config.certificate));
      if (pathname === "/health") return json({ ok: true, source, attribution, link: attributionUrl });
      if (search && pathname !== "/v1/quotes") throw new MarketError(400, "Unexpected parameters.");
      let data;
      let asOf = Infinity;
      const read = async (path, seconds) => {
        const hit = await load(path, seconds);
        if (seconds <= 60) asOf = Math.min(asOf, hit.time);
        return hit.body;
      };
      const parts = pathname.split("/");
      const action = parts[2], id = parts[3] ?? "";
      if (pathname === "/v1/quotes") {
        if (searchParams.size !== 1 || !searchParams.has("mints")) throw new MarketError(400, "Supply mints once.");
        data = await quotes((searchParams.get("mints") ?? "").split(","), read);
      } else if (parts.length === 4 && parts[1] === "v1" && action === "scan") {
        const report = await scan(id, read, source, now());
        data = { ...report, risk: assess(report, now()) };
      } else if (parts.length === 4 && parts[1] === "v1" && action === "markets" && ["trending", "new", "featured", "rwa"].includes(id)) {
        data = await markets(id, read, source);
      } else if (parts.length === 4 && parts[1] === "v1" && action === "pnl" && isMint(id)) {
        if (source !== "pro") throw new MarketError(503, "Wallet PnL needs a Pro proxy.");
        data = await pnl(id, read);
      } else throw new MarketError(404, "Unknown endpoint.");
      return json({ data, source, asOf: Number.isFinite(asOf) ? asOf : now(), attribution, link: attributionUrl });
    } catch (err) {
      if (err instanceof MarketError) return json({ error: err.message }, err.status);
      return json({ error: "Could not load market data." }, 502);
    }
  };
}

// api/index.ts
var handle = createService({ key: process.env.COINGECKO_PRO_API_KEY, certificate: process.env.ANDROID_CERT_SHA256 });
var index_default = {
  fetch(request) {
    const url = new URL(request.url);
    if (url.searchParams.has("path") && url.pathname.startsWith("/v1/")) {
      url.searchParams.delete("path");
      request = new Request(url.toString(), request);
    }
    return handle(request, request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim() ?? "unknown");
  }
};
export {
  index_default as default
};
