#!/usr/bin/env python3
"""يسجّل على محاكي أندرويد فيديو يُظهر استعمال بؤرة لإذني تسجيل الشاشة والميكروفون (لإقرار Google Play)."""
import os, re, subprocess, sys, time, xml.etree.ElementTree as ET

PKG = "com.almaateeq.boura"
OUT = "out"
os.makedirs(OUT, exist_ok=True)
N = [0]
REC = [540, 762]

def adb(*a, check=False, timeout=60):
    r = subprocess.run(["adb", *a], capture_output=True, text=True, timeout=timeout)
    if check and r.returncode:
        raise SystemExit(f"adb {a}: {r.stderr}")
    return r.stdout

def sh(cmd, **k):
    return adb("shell", cmd, **k)

def nodes():
    for _ in range(3):
        sh("rm -f /sdcard/ui.xml; uiautomator dump /sdcard/ui.xml >/dev/null 2>&1")
        x = sh("cat /sdcard/ui.xml")
        try:
            root = ET.fromstring(x)
            break
        except ET.ParseError:
            time.sleep(1)
    else:
        return []
    out = []
    for n in root.iter("node"):
        m = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", n.get("bounds", ""))
        if not m:
            continue
        a, b, c, d = map(int, m.groups())
        out.append({"t": n.get("text", ""), "d": n.get("content-desc", ""), "id": n.get("resource-id", ""),
                    "c": n.get("class", ""), "x": (a + c) // 2, "y": (b + d) // 2, "b": (a, b, c, d)})
    return out

def snap(label):
    N[0] += 1
    ns = nodes()
    words = [(n["t"] or n["d"]) for n in ns if (n["t"] or n["d"])]
    print(f"--- {N[0]:02d} {label}: " + " | ".join(w[:40] for w in words)[:1500], flush=True)
    with open(f"{OUT}/s{N[0]:02d}.png", "wb") as f:
        f.write(subprocess.run(["adb", "exec-out", "screencap", "-p"], capture_output=True, timeout=30).stdout)
    return ns

def find(ns, pat):
    rx = re.compile(pat, re.I)
    for n in ns:
        if rx.search(n["t"]) or rx.search(n["d"]):
            return n
    return None

def tap(n, dy=0):
    sh(f"input tap {n['x']} {n['y'] + dy}")

def tap_text(pat, label, tries=6, wait=1.5, dy=0):
    for _ in range(tries):
        ns = snap(label)
        n = find(ns, pat)
        if n:
            print(f"    tap «{n['t'] or n['d']}» at {n['x']},{n['y'] + dy}", flush=True)
            tap(n, dy)
            return True
        time.sleep(wait)
    print(f"    NOT FOUND: {pat}", flush=True)
    return False

def tap_record():
    ns = snap("home")
    n = find(ns, r"^record$")
    if n:
        tap(n); return True
    n = find(ns, r"ابدأ التسجيل|Start recording")
    if n:                       # الزر الدائري فوق عنوانه
        tap(n, dy=-int((n["b"][3] - n["b"][1]) * 2.2) - 60); return True
    return False

apk = sys.argv[1]
adb("install", "-r", apk, check=True, timeout=300)
sh(f"appops set {PKG} SYSTEM_ALERT_WINDOW allow")
sh("settings put global heads_up_notifications_enabled 1")
w, h = map(int, re.search(r"(\d+)x(\d+)", sh("wm size")).groups())
print("screen", w, h, flush=True)

rec = subprocess.Popen(["adb", "shell", "screenrecord", "--bit-rate", "5000000", "--size", "720x1600", "/sdcard/play.mp4"])
time.sleep(2)
sh(f"am start -n {PKG}/.MainActivity")

def wait_tap(pat, label, timeout=30, dy=0, every=1.0):
    end = time.time() + timeout
    while time.time() < end:
        ns = nodes()
        n = find(ns, pat)
        if n:
            snap(label)
            print(f"    tap «{n['t'] or n['d']}» at {n['x']},{n['y'] + dy}", flush=True)
            time.sleep(1.2)          # يبقى المشهد ظاهرًا قبل اللمس
            tap(n, dy)
            if label == "home":
                REC[:] = [n["x"], n["y"]]
            return True
        time.sleep(every)
    snap(label + " (timeout)")
    print(f"    NOT FOUND: {pat}", flush=True)
    return False

ok = wait_tap(r"^record$", "home", timeout=60)
# إذن الميكروفون ثم الإشعارات
wait_tap(r"While using the app|أثناء استخدام التطبيق", "mic permission", timeout=15)
wait_tap(r"^Allow$|^السماح$", "notification permission", timeout=8)
time.sleep(1.5)
time.sleep(2)
print("    tap record at remembered position", flush=True)
sh(f"input tap {REC[0]} {REC[1]}")
# نافذة النظام لالتقاط الشاشة
n = None
end = time.time() + 20
while time.time() < end and not n:
    ns = nodes()
    n = find(ns, r"A single app|تطبيق واحد") or find(ns, r"^(Start now|Start|Start recording|البدء الآن)$")
    if not n:
        time.sleep(0.7)
snap("capture consent")
time.sleep(3)                    # تبقى نافذة الإذن ظاهرة للقراءة
started = False
if n and re.search(r"single|واحد", n["t"] + n["d"]):
    tap(n)
    wait_tap(r"Entire screen|الشاشة بالكامل|الشاشة كلها", "choose entire screen", timeout=8)
    started = wait_tap(r"^(Start|Start now|Start recording|Share screen|Next|بدء|البدء الآن)$", "start capture", timeout=10)
elif n:
    print(f"    tap «{n['t']}»", flush=True)
    tap(n); started = True
time.sleep(7)                    # العدّ التنازلي ثم يبدأ التسجيل
snap("recording in app")
sh("input keyevent KEYCODE_HOME"); time.sleep(2.5)
sh("am start -a android.settings.SETTINGS"); time.sleep(3)
sh(f"input swipe {w//2} {int(h*.7)} {w//2} {int(h*.35)} 500"); time.sleep(2)
snap("recording over another app")
sh("pkill -2 screenrecord"); time.sleep(3)
try:
    rec.wait(timeout=10)
except Exception:
    rec.kill()
rec = subprocess.Popen(["adb", "shell", "screenrecord", "--bit-rate", "5000000", "--size", "720x1600", "/sdcard/play2.mp4"])
time.sleep(2.5)
sh("cmd statusbar expand-notifications"); time.sleep(4)
stopped = wait_tap(r"Stop & save|إنهاء وحفظ", "notification", timeout=8)
if not stopped:
    n = find(nodes(), r"بؤرة تسجّل|Boura is recording|Expand")
    if n:
        tap(n); time.sleep(1.5)
        stopped = wait_tap(r"Stop & save|إنهاء وحفظ", "notification expanded", timeout=6)
time.sleep(5)
sh("cmd statusbar collapse"); time.sleep(1.5)
snap("after stop")
sh(f"monkey -p {PKG} -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1"); time.sleep(6)
ns = snap("back in app")
print("ALL:", " | ".join((n["t"] or n["d"]) for n in ns if (n["t"] or n["d"]))[-700:], flush=True)
time.sleep(3)
snap("library")

sh("pkill -2 screenrecord"); time.sleep(4)
try:
    rec.wait(timeout=15)
except Exception:
    rec.kill()
adb("pull", "/sdcard/play.mp4", f"{OUT}/play-raw.mp4", timeout=120)
adb("pull", "/sdcard/play2.mp4", f"{OUT}/play-raw2.mp4", timeout=120)
print("RESULT", {"record": ok, "started": started, "stopped": stopped}, flush=True)
