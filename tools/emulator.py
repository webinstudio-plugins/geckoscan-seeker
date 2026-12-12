"""End-to-end acceptance test. Runs only on a disposable Actions emulator."""
from pathlib import Path
import os
import re
import subprocess
import time
from xml.etree import ElementTree as ET

APP = "com.webinstudio.geckoscan"
OUT = Path("reports/android")
OUT.mkdir(parents=True, exist_ok=True)


def adb(*args, binary=False, check=True):
    data = subprocess.run(["adb", *args], check=check, stdout=subprocess.PIPE, timeout=75).stdout
    return data if binary else data.decode("utf-8", errors="ignore").strip()


def shot(label):
    (OUT / f"{label}.png").write_bytes(adb("exec-out", "screencap", "-p", binary=True))


def tree():
    adb("shell", "uiautomator", "dump", "/sdcard/current.xml", check=False)
    text = adb("exec-out", "cat", "/sdcard/current.xml", check=False)
    try:
        return list(ET.fromstring(text).iter("node"))
    except ET.ParseError:
        return []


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
                    shot("mwa-" + str(time.monotonic_ns()))
                adb("shell", "input", "tap", str((x1+x2)//2), str((y1+y2)//2))
                time.sleep(.65)
            if match:
                print("OK", pattern, flush=True)
                return
            break
        time.sleep(.25)
    print("Visible UI", last, flush=True)
    raise AssertionError(f"Timed out waiting for {pattern}")


def main():
    if not os.environ.get("GITHUB_ACTIONS") or adb("shell", "getprop", "ro.kernel.qemu") != "1":
        raise RuntimeError("This script requires a GitHub Actions emulator.")
    assert "Success" in adb("install", "fakewallet.apk")
    assert "Success" in adb("install", os.environ["APK"])
    adb("logcat", "-c")
    adb("shell", "am", "start", "-W", "-n", APP + "/.MainActivity")
    find("tab-wallet", 55)
    time.sleep(2)
    shot("scan")
    find("tab-wallet", tap=True)
    find("wallet-connect", tap=True)
    find("wallet-proof", 55, approve=True)
    shot("wallet-connected")
    find("wallet-proof", tap=True)
    find("Signature verified", 55, approve=True)
    shot("wallet-verified")


if __name__ == "__main__":
    try:
        main()
    except Exception:
        shot("failure")
        logs = adb("logcat", "-d", "ReactNativeJS:V", "AndroidRuntime:E", "SoLoader:E", "*:S")
        print(logs[-8000:], flush=True)
        raise
