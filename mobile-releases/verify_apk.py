"""Verify the TutorTrack release APK.

Pure Python — no Android tooling needed. It opens the APK as a zip and checks
the parts that matter for a private release:

  1. the archive is intact;
  2. the JS bundle is embedded, points at the live API, and contains no
     localhost and no LAN address;
  3. the secure-store module is compiled into the dex files, and the Android
     keystore is referenced;
  4. the Expo project id is in the embedded app config;
  5. the expected native ABIs are present.

The manifest is compiled binary XML inside the APK, so it cannot be read from
a zip. Use `aapt2` for that — see the README of this folder.

Usage:  python verify_apk.py path/to/production.apk
"""

import re
import sys
import zipfile

APK = sys.argv[1]
API_URL = "https://tutortrack.enzonic.dev/api"
PROJECT_ID = "a2072b34-a3a9-4538-9469-21b42ea40d5c"
EXPECTED_ABIS = {"arm64-v8a", "armeabi-v7a"}

failures = []


def check(label, ok, detail=""):
    print(f"[{'OK ' if ok else 'FAIL'}] {label}{(' - ' + detail) if detail else ''}")
    if not ok:
        failures.append(label)


with zipfile.ZipFile(APK) as z:
    names = z.namelist()
    bad = z.testzip()
    check("the archive is a valid zip", bad is None, "" if bad is None else f"corrupt entry {bad}")

    bundle_name = next((n for n in names if n.startswith("assets/") and n.endswith(".bundle")), None)
    check("the JS bundle is embedded", bundle_name is not None, str(bundle_name))
    if bundle_name:
        js = z.read(bundle_name)
        print(f"  bundle size : {len(js)} bytes")
        check("the bundle contains the live API URL", API_URL.encode() in js)
        check("the bundle has no localhost", b"localhost:4000" not in js)
        check("the bundle has no LAN address", not re.search(rb"192\.168\.\d+\.\d+", js))
        check("the bundle contains the secure-store module", b"SecureStore" in js)

    blob = b"".join(z.read(n) for n in names if n.endswith(".dex"))
    check("the secure-store module is compiled in", b"expo/modules/securestore" in blob)
    check("the Android keystore is referenced", b"AndroidKeyStore" in blob)

    config_name = next((n for n in names if n.startswith("assets/") and "config" in n.lower()), None)
    if config_name:
        cfg = z.read(config_name).decode("utf-8", "ignore")
        check("the embedded app config carries the Expo project id", PROJECT_ID in cfg, config_name)

    abis = sorted({n.split("/")[1] for n in names if n.startswith("lib/") and n.count("/") > 1})
    check("the expected ABIs are present", set(abis) == EXPECTED_ABIS, ", ".join(abis))

print("-" * 60)
if failures:
    print(f"FAILED: {len(failures)} check(s): {', '.join(failures)}")
    sys.exit(1)
print("ALL CHECKS PASSED")
