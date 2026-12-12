"""End-to-end acceptance test. Runs only on a disposable Actions emulator."""
from pathlib import Path
from contextlib import contextmanager
import os
import re
import subprocess
import time
from xml.etree import ElementTree as ET

APP = "com.webinstudio.geckoscan"
OUT = Path("reports/android")
OUT.mkdir(parents=True, exist_ok=True)
RECORD = os.environ.get("RECORD_DEMO") == "1"


def adb(*args, binary=False, check=True):
    data = subprocess.run(["adb", *args], check=check, stdout=subprocess.PIPE, timeout=75).stdout
    return data if binary else data.decode("utf-8", errors="ignore").strip()


def shot(label):
    (OUT / f"{label}.png").write_bytes(adb("exec-out", "screencap", "-p", binary=True))


@contextmanager
def record_demo():
    """Optional recording on the disposable emulator. No third-party recorder."""
    if not RECORD:
        yield
        return
    adb("shell", "settings", "put", "system", "show_touches", "1")
    path = "/sdcard/geckoscan-demo.mp4"
    recorder = subprocess.Popen([
        "adb", "shell", "screenrecord", "--size", "864x1920",
        "--bit-rate", "6000000", "--time-limit", "178", path,
    ])
    time.sleep(.9)
    try:
        yield
    finally:
        time.sleep(1)
        if recorder.poll() is None:
            pid = adb("shell", "pidof", "screenrecord", check=False)
            if pid.isdigit():
                adb("shell", "kill", "-2", pid, check=False)
        recorder.wait(timeout=30)
        adb("pull", path, str(OUT / "geckoscan-demo.mp4"), check=False)


def tree():
    adb("shell", "rm", "-f", "/sdcard/current.xml", check=False)
    adb("shell", "uiautomator", "dump", "/sdcard/current.xml", check=False)
    text = adb("exec-out", "cat", "/sdcard/current.xml", check=False)
    try:
        nodes = list(ET.fromstring(text).iter("node"))
    except ET.ParseError:
        return []
    # API 35 can show this unrelated launcher dialog during first boot. Never
    # dismiss an ANR for GeckoScan, Fake Wallet, System UI, or any other app.
    if any(n.get("text") == "Pixel Launcher isn't responding" for n in nodes):
        for n in nodes:
            if n.get("resource-id") == "android:id/aerr_close":
                print("Clearing the disposable emulator's Pixel Launcher dialog", flush=True)
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds", "")))
                adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))
                time.sleep(1)
                return []
    return nodes


def label(node):
    return " ".join([node.get(x, "") for x in ["text", "content-desc", "resource-id"]]).strip()


def find(pattern, seconds=30, approve=False, tap=False):
    end = time.monotonic() + seconds
    last = ""
    while time.monotonic() < end:
        nodes = tree()
        last = "  ".join(label(n) for n in nodes if label(n))[:1800]
        for n in nodes:
            name = label(n)
            # Only approve the real Fake Wallet authorization button on an emulator.
            wallet = "fakewallet" in n.get("package", "") and name.endswith(":id/btn_authorize")
            match = re.search(pattern, name, flags=re.I) and n.get("package") == APP
            if not match and not (approve and wallet):
                continue
            if n.get("enabled") == "false":
                continue
            if tap or wallet:
                x1, y1, x2, y2 = map(int, re.findall(r"\d+", n.get("bounds", "")))
                if wallet:
                    if re.search(r"sign (and send )?transaction", last, re.I):
                        raise AssertionError("Never approve a transaction in the UI test")
                    shot("mwa-" + str(time.monotonic_ns()))
                adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))
                time.sleep(.65)
            if match:
                print("OK", pattern, flush=True)
                return nodes
            break
        time.sleep(.25)
    print("Visible UI", last, flush=True)
    raise AssertionError(f"Timed out waiting for {pattern}")


def check_alert():
    find("watch-token|^Watch$", tap=True)
    find("option-liquidity|DEX liquidity", tap=True)
    nodes = find("watch-target|Target in USD", tap=True)
    # Demonstrate delivery with an already-met rule based on the actual
    # displayed liquidity. Round down to the next thousand dollars.
    amounts = [
        float(n.get("text")[1:].replace(",", "")) for n in nodes
        if re.fullmatch(r"\$[0-9,]+(?:\.\d+)?", n.get("text", ""))
    ]
    if not amounts or amounts[0] < 1:
        raise AssertionError("Missing live SKR liquidity")
    target = max(1, int(amounts[0] * .95 / 1000) * 1000)
    adb("shell", "input", "text", str(target))
    if re.search(r"m(InputShown|IsInputViewShown)=true", adb("shell", "dumpsys", "input_method")):
        adb("shell", "input", "keyevent", "KEYCODE_BACK")
    time.sleep(.6)
    shot("alert-form")
    find("save-watch|Save alert", tap=True)
    find("alert-rule|View token")
    time.sleep(3)
    shot("alerts")
    find("Target met|Last notification", 20)
    adb("shell", "cmd", "statusbar", "expand-notifications")
    time.sleep(1)
    shot("notification")
    for node in tree():
        if node.get("package") == "com.android.systemui" and re.search("SKR liquidity", label(node), re.I):
            x1, y1, x2, y2 = map(int, re.findall(r"\d+", node.get("bounds", "")))
            adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))
            find("risk-card|Risk score", 25)
            shot("alert-open")
            print("Notification deep link returned to token report", flush=True)
            return
    raise AssertionError("Threshold notification was not visible")


def scanner_tap(x, y):
    # The scanner animates on open. Android's UI Automator requires a fully
    # idle window, so use the known scanner controls at our fixed resolution.
    # All authorization/signing prompts still require wallet IDs in find().
    if not any("mCurrentFocus=" in s and APP + "/" in s for s in adb("shell", "dumpsys", "window").splitlines()):
        raise AssertionError("Scanner isn't the foreground app")
    adb("shell", "input", "tap", str(x), str(y))
    time.sleep(.8)


def check_clipboard():
    find("Copy SKRbvo", tap=True)
    find("report-back|Back to scan", tap=True)
    scanner_tap(708, 1150)
    find("risk-card|Risk score", seconds=30)
    find("Copy SKRbvo", seconds=10)
    shot("clipboard")
    print("Copied SKR from the report, pasted it back and verified the scan", flush=True)


def check_mint_proof():
    find("scan-proof|^Sign & verify", tap=True)
    find("Proof verified", 55, approve=True)
    shot("scan-signed")
    find("Proof verified", tap=True)
    find("Scanned Solana mainnet mint", 20)
    shot("mint-proof")
    adb("shell", "input", "keyevent", "KEYCODE_BACK")
    time.sleep(.8)


def check_usb_proxy():
    # The real keyless Node proxy runs on the CI host. A receipt is created
    # only after a device request to /health has completed successfully.
    receipt = OUT / "usb-ok.txt"
    receipt.unlink(missing_ok=True)
    launcher = """
      import { server } from './proxy/src/server.ts'
      import { writeFileSync } from 'node:fs'
      const listener = server('')
      listener.on('request', (req, res) => res.once('finish', () => {
        if (req.url === '/health' && res.statusCode === 200)
          writeFileSync('reports/android/usb-ok.txt', 'GET /health 200 via adb reverse')
      }))
      listener.listen(8787, '127.0.0.1')
    """
    host = subprocess.Popen(["node", "--input-type=module", "-e", launcher])
    try:
        adb("reverse", "tcp:8787", "tcp:8787")
        find("^Data source|^settings", tap=True)
        find("usb-proxy|Use local USB proxy", tap=True)
        find("mint-field|Solana mint", 25)
        if not receipt.exists():
            raise AssertionError("The app did not reach the local Node service")
        shot("usb-connected")
        print(receipt.read_text(), flush=True)
    finally:
        adb("reverse", "--remove", "tcp:8787", check=False)
        host.terminate()
        host.wait(timeout=10)


def main():
    if not os.environ.get("GITHUB_ACTIONS") or "1" not in {
        adb("shell", "getprop", "ro.kernel.qemu"), adb("shell", "getprop", "ro.boot.qemu"),
    }:
        raise RuntimeError("This script requires a GitHub Actions emulator.")
    assert "Success" in adb("install", "fakewallet.apk")
    assert "Success" in adb("install", os.environ["APK"])
    adb("shell", "wm", "size", "864x1920")
    adb("shell", "wm", "density", "336")
    time.sleep(2)
    tree()
    adb("shell", "pm", "grant", APP, "android.permission.POST_NOTIFICATIONS")
    adb("shell", "pm", "grant", APP, "android.permission.CAMERA")
    adb("logcat", "-c")
    with record_demo():
        exercise_app()
    check_usb_proxy()


def exercise_app():
    adb("shell", "am", "start", "-W", "-n", APP + "/.MainActivity")
    time.sleep(7)
    shot("scan")
    scanner_tap(758, 1800)
    find("wallet-connect|^Connect wallet", seconds=30)
    shot("wallet")
    find("wallet-connect|^Connect wallet", tap=True)
    find("wallet-proof|^Sign & verify", 55, approve=True)
    shot("wallet-connected")
    find("wallet-proof|^Sign & verify", tap=True)
    find("Signature verified", 55, approve=True)
    shot("wallet-verified")
    find("tab-alerts|^Alerts$", tap=True)
    shot("alerts-empty")
    find("tab-markets|^Markets$", tap=True)
    time.sleep(6)
    shot("markets")
    find("tab-scan|^Scan$", tap=True)
    scanner_tap(430, 922)
    shot("camera")
    find("risk-card|Risk score", seconds=42)
    find("Copy SKRbvo", seconds=10)
    print("Camera decoded the SKR mint", flush=True)
    shot("report")
    adb("shell", "input", "swipe", "500", "1320", "500", "420", "450")
    time.sleep(.7)
    shot("liquidity")
    check_alert()
    check_clipboard()
    check_mint_proof()


if __name__ == "__main__":
    try:
        main()
    except Exception:
        shot("failure")
        logs = adb("logcat", "-d", "ReactNativeJS:V", "AndroidRuntime:E", "SoLoader:E", "*:S")
        print(logs[-8000:], flush=True)
        raise
