"""Run against production in headless Edge. No mocked responses or credentials."""
import argparse
import json
import os
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlsplit

os.environ["CUDA_VISIBLE_DEVICES"] = "-1"
os.environ["NODE_OPTIONS"] = "--max-old-space-size=2048"

import cv2
import numpy as np
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
PRODUCTION = "https://geckoscan-seeker.vercel.app"
SKR = "SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3"
APK = "https://github.com/webinstudio-plugins/geckoscan-seeker/releases/download/v1.1.0/geckoscan-seeker-release.apk"
CHECKSUM = "ee148ae33e96599156cac534feb6452466cf1937add6407c9dfd00c6096afef0"
CERT = "FB:CA:05:9B:C3:39:31:08:0B:19:1A:EF:64:4B:63:9A:25:0D:A7:A2:AB:3B:79:25:9A:07:9F:52:46:3E:20:48"


def verify_qr(locator, expected):
    expect(locator.locator("svg")).to_have_count(1)
    # Read the code as rendered in the browser, including the white margin.
    raw = np.frombuffer(locator.screenshot(), dtype=np.uint8)
    frame = cv2.imdecode(raw, cv2.IMREAD_GRAYSCALE)
    payload, _, _ = cv2.QRCodeDetector().detectAndDecode(frame)
    assert payload == expected, f"QR payload mismatch for {locator}"


def run(base, output):
    errors, failed, http_errors, requests = [], [], [], []
    output.mkdir(exist_ok=True, parents=True)
    prefix = "live" if base == PRODUCTION else "local"
    summary = {"origin": base}
    with sync_playwright() as engine:
        browser = engine.chromium.launch(
            channel="msedge", headless=True,
            args=["--disable-gpu", "--no-first-run", "--disable-lcd-text", "--force-color-profile=srgb"],
        )
        context = browser.new_context(viewport={"width": 1920, "height": 1080}, device_scale_factor=1)
        page = context.new_page()
        page.set_default_timeout(30000)
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("requestfailed", lambda r: failed.append((r.url, r.failure)))
        page.on("request", lambda r: requests.append(r.url))
        page.on("response", lambda r: http_errors.append((r.url, r.status)) if r.status >= 400 else None)
        find = page.locator
        with page.expect_response(base + "/v1/scan/" + SKR) as scan_response:
            page_response = page.goto(base + "/", wait_until="domcontentloaded")
        assert page_response.status == 200 and "text/html" in page_response.headers["content-type"]
        payload = scan_response.value.json()
        data = payload["data"]
        assert payload["source"] == "pro" and data["mint"] == SKR and data["price"] > 0
        expect(find("#report")).to_have_attribute("aria-busy", "false", timeout=30000)
        expect(find("#symbol")).to_have_text("SKR")
        expect(find("#score")).to_have_text(str(data["risk"]["score"]))
        expect(find("#price")).to_have_attribute("title", "$" + str(data["price"]))
        expect(find("#pro-status")).to_have_text("CoinGecko Pro Analyst API · LIVE", timeout=20000)
        expect(find("#links-status")).to_have_text("Android MWA AssetLinks · SHA-256 VERIFIED", timeout=20000)
        expect(find("#rows button").first).to_be_visible(timeout=20000)
        expect(find(".plot")).to_be_visible()
        expect(find(".close-line")).to_have_count(1)
        assert len(data["candles"]) > 0
        expect(find(".volume-bar")).to_have_count(len(data["candles"]))
        expect(find("#fills .trade-row")).to_have_count(len(data["trades"]))
        assert any(t["usd"] is not None for t in data["trades"])
        summary.update(
            edge=browser.version, observed_at=payload["asOf"], price=data["price"],
            risk=data["risk"]["score"], candles=len(data["candles"]), trades=len(data["trades"]),
        )
        page.evaluate("document.fonts.ready")
        page.wait_for_function("() => Array.from(document.images).every(i => i.loading === 'lazy' || i.naturalWidth)")
        page.wait_for_timeout(1000)  # let the live gauge finish its initial sweep
        page.screenshot(path=output / (prefix + "_web_companion_1080p.png"))
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
        chart = find(".plot")
        chart.hover(position={"x": 30, "y": 80})
        expect(find(".crosshair")).to_have_attribute("visibility", "visible")
        expect(find(".chart-tip")).to_contain_text("UTC")
        chart.focus()
        chart.press("Home")
        row = data["candles"][0]
        expect(find(".chart-tip")).to_contain_text(datetime.fromtimestamp(row[0], timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC"))
        assert find(".chart-tip b").evaluate_all("nodes => nodes.map(n => Number(n.textContent.slice(1)))") == row[1:]
        chart.press("End")
        expect(chart).to_have_attribute("aria-valuenow", str(len(data["candles"])))
        chart.press("Escape")
        expect(find(".chart-tip")).to_be_hidden()
        find("[data-mode=candles]").click()
        expect(find(".candle")).to_have_count(len(data["candles"]))
        find("[data-mode=line]").click()
        find("#breakdown summary").click()
        for item in data["risk"]["signals"]:
            expect(find("#signals")).to_contain_text(item["reason"])
        expect(find("#signals")).to_contain_text("Honeypot")
        find("#breakdown summary").click()
        find("#pro-status").click()
        expect(find("#verifier")).to_be_visible()
        expect(find("#links-result")).to_contain_text("Match", timeout=20000)
        target = json.loads(find("#links-json").inner_text())[0]["target"]
        assert target["package_name"] == "com.webinstudio.geckoscan"
        assert target["sha256_cert_fingerprints"] == [CERT]
        assert json.loads(find("#pro-json").inner_text())["source"] == "pro"
        page.keyboard.press("Escape")
        expect(find("#verifier")).to_be_hidden()
        expect(find(".download")).to_have_attribute("href", APK)
        expect(find("#hash code")).to_have_text(CHECKSUM)
        expect(find(".demo")).to_have_attribute("href", "https://youtu.be/LHh-q_YKr7Q")
        expect(find(".build")).to_have_attribute("href", "https://github.com/webinstudio-plugins/geckoscan-seeker/actions/runs/48933763962")
        verify_qr(find("#apk-qr"), APK)
        verify_qr(find("#skr-qr"), SKR)
        summary["qr_codes_decoded"] = 2
        find(".gallery button").first.click()
        for name in ["scan", "report", "alerts", "wallet"]:
            expect(find("#lightbox img")).to_have_attribute("src", base + "/screenshots/android-" + name + ".png")
            page.wait_for_function("() => document.querySelector('#lightbox img').naturalWidth > 0")
            page.keyboard.press("ArrowRight")
        page.keyboard.press("Escape")
        expect(find("#lightbox")).to_be_hidden()
        assert find(".gallery img").evaluate_all("images => images.every(i => i.naturalWidth === 864 && i.naturalHeight === 1920)")
        find("#mint").fill("invalid-mint")
        find("#search button[type=submit]").click()
        expect(find("#mint-error")).to_be_visible()
        expect(find("#symbol")).to_have_text("SKR")
        find("#mint").fill("")
        find("#mint").blur()
        page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
        for size in [320, 360, 390, 412, 768, 1024, 1280]:
            page.set_viewport_size({"width": size, "height": 844})
            page.wait_for_function("() => document.querySelector('.plot').viewBox.baseVal.width === document.querySelector('#chart').clientWidth")
            assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), size
            if size == 390:
                page.screenshot(path=output / (prefix + "_web_companion_mobile.png"))
                find("#risk-jump").click()
                expect(find("#risk")).to_be_in_viewport()
                page.evaluate("window.scrollTo({ top: 0, behavior: 'instant' })")
        page.set_viewport_size({"width": 1440, "height": 940})

        def scan_with(locator, mint):
            with page.expect_response(base + "/v1/scan/" + mint) as response:
                locator.click()
            result = response.value.json()
            assert result["source"] == "pro" and result["data"]["mint"] == mint
            expect(find("#report")).to_have_attribute("aria-busy", "false", timeout=30000)
            expect(find("#symbol")).to_have_text(result["data"]["symbol"])
            expect(find("#copy-mint")).to_have_attribute("title", "Copy " + mint)
            actual_risk = result["data"]["risk"]["score"]
            expect(find("#score")).to_have_text(str(actual_risk) if actual_risk is not None else "—")
            return result["data"]["symbol"]

        summary["quick_picks"] = []
        for symbol in ["SOL", "JUP", "BONK", "WIF", "SKR"]:
            button = find("[data-symbol=" + symbol + "]")
            actual = scan_with(button, button.get_attribute("title"))
            aliases = {"SOL": {"SOL", "WSOL"}, "WIF": {"WIF", "$WIF"}}
            assert actual.upper() in aliases.get(symbol, {symbol}), (symbol, actual)
            summary["quick_picks"].append(symbol)
        summary["markets"] = {}
        for feed in ["trending", "new", "rwa"]:
            with page.expect_response(base + "/v1/markets/" + feed) as feed_response:
                find("#" + feed).click()
            batch = feed_response.value.json()
            assert batch["source"] == "pro" and batch["data"]
            expect(find("#feed")).to_have_attribute("aria-busy", "false", timeout=20000)
            if find("#more").is_visible():
                find("#more").click()
            rows = find("#rows button")
            assert rows.evaluate_all("nodes => nodes.map(n => n.dataset.mint)") == [r["mint"] for r in batch["data"]]
            selected = next((i for i, item in enumerate(batch["data"]) if item["price"] and item["volume"]), 0)
            clicked = scan_with(rows.nth(selected), batch["data"][selected]["mint"])
            summary["markets"][feed] = {"rows": len(batch["data"]), "clicked": clicked}
        find("#mint").fill(SKR)
        scan_with(find("#search button[type=submit]"), SKR)
        page.wait_for_load_state("networkidle")
        summary.update(
            requests=len(requests), console_or_page_errors=errors, failed_requests=failed,
            http_errors=http_errors, same_origin=all(urlsplit(url).netloc == urlsplit(base).netloc for url in requests),
        )
        browser.close()
    print(json.dumps(summary, indent=2, ensure_ascii=True))
    assert not (errors or failed or http_errors)
    assert summary["same_origin"]


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--preview", help="Loopback preview origin instead of production")
    args = parser.parse_args()
    if args.preview and urlsplit(args.preview).hostname not in {"127.0.0.1", "localhost"}:
        parser.error("--preview expects a loopback origin")
    run(args.preview or PRODUCTION, ROOT / ("reports" if not args.preview else ".work/companion"))
