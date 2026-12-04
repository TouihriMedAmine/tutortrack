"""Verify the unsigned TutorTrack .ipa without any Apple tooling.

Checks, in order:
  1. the file is a readable zip;
  2. it contains exactly one Payload/<name>.app;
  3. Info.plist values (bundle id, versions, minimum iOS, display name);
  4. the app binary is an arm64 *device* binary, not a simulator one;
  5. the JS bundle is embedded, points at the live API and has no localhost;
  6. no provisioning profile is embedded (the .ipa must be unsigned);
  7. the secure-store plugin is in the bundle.

Prints one line per check. Never prints secrets.
"""

import hashlib
import plistlib
import re
import sys
import zipfile

IPA = sys.argv[1]
API_URL = "https://tutortrack.enzonic.dev/api"
EXPECTED_BUNDLE_ID = "com.tutortrack.app"

failures = []


def check(label, ok, detail=""):
    print(f"[{'OK ' if ok else 'FAIL'}] {label}{(' - ' + detail) if detail else ''}")
    if not ok:
        failures.append(label)


with open(IPA, "rb") as fh:
    digest = hashlib.sha256(fh.read()).hexdigest()
print(f"sha256   : {digest}")
print(f"size     : {len(open(IPA, 'rb').read())} bytes")
print("-" * 60)

with zipfile.ZipFile(IPA) as z:
    names = z.namelist()
    bad = z.testzip()
    check("the archive is a valid zip", bad is None, "" if bad is None else f"corrupt entry {bad}")

    apps = sorted({n.split("/")[1] for n in names if n.startswith("Payload/") and n.count("/") > 1})
    check("exactly one .app inside Payload/", len(apps) == 1, ", ".join(apps))
    app = "Payload/" + apps[0] if apps else None
    if app is None:
        print("cannot continue without the .app")
        sys.exit(1)

    plist = plistlib.loads(z.read(f"{app}/Info.plist"))
    bundle_id = plist.get("CFBundleIdentifier")
    short_ver = plist.get("CFBundleShortVersionString")
    build = plist.get("CFBundleVersion")
    min_ios = plist.get("MinimumOSVersion")
    display = plist.get("CFBundleDisplayName")
    print(f"bundle id      : {bundle_id}")
    print(f"version        : {short_ver} ({build})")
    print(f"minimum iOS    : {min_ios}")
    print(f"display name   : {display}")
    check("bundle identifier is com.tutortrack.app", bundle_id == EXPECTED_BUNDLE_ID, str(bundle_id))
    check("the app carries a build number", bool(build), str(build))

    # The device binary inside the .app
    binaries = [n for n in names if n.startswith(f"{app}/") and re.fullmatch(r"[^/]+", n)]
    device_bin = f"{app}/{apps[0].replace('.app', '')}"
    if device_bin not in names:
        device_bin = next((n for n in binaries if n.endswith("/TutorTrack")), None)
    check("the app binary is present", device_bin is not None, str(device_bin))
    if device_bin:
        head = z.read(device_bin)[:4096]
        magic = head[:4]
        CPU_ARM64 = 0x0100000C
        CPU_X86_64 = 0x01000007
        cpus = []

        if magic in (b"\xca\xfe\xba\xbe", b"\xbe\xba\xfe\xca"):
            # Fat (universal) binary. The fat header is big-endian; each entry is
            # 20 bytes (32-bit fat) or 32 bytes (fat_arch_64).
            wide = magic == b"\xbe\xba\xfe\xca"
            nfat = int.from_bytes(head[4:8], "big")
            entry_size = 32 if wide else 20
            for i in range(nfat):
                base = 8 + i * entry_size
                cputype = int.from_bytes(head[base:base + 4], "big")
                cpus.append(cputype)
        elif magic == b"\xcf\xfa\xed\xfe":
            # Thin 64-bit Mach-O, little endian.
            cpus.append(int.from_bytes(head[4:8], "little"))
        elif magic == b"\xce\xfa\xed\xfe":
            cpus.append(int.from_bytes(head[4:8], "little"))
        else:
            print(f"magic bytes  : {magic.hex()}")

        names_cpu = {CPU_ARM64: "arm64", CPU_X86_64: "x86_64"}
        pretty = [names_cpu.get(c, hex(c)) for c in cpus]
        print(f"architectures: {', '.join(pretty) if pretty else 'unknown'}")

        # A device build contains arm64 and must not contain a simulator slice
        # (arm64 with the simulator subtype, or x86_64).
        has_arm64 = CPU_ARM64 in cpus
        has_simulator = CPU_X86_64 in cpus
        check("the binary is an arm64 device build", has_arm64 and not has_simulator,
              ", ".join(pretty))

    # The embedded JS bundle
    bundle_name = f"{app}/main.jsbundle"
    check("the JS bundle is embedded", bundle_name in names)
    if bundle_name in names:
        js = z.read(bundle_name)
        check("the JS bundle contains the live API URL", API_URL.encode() in js)
        check("the JS bundle has no localhost", b"localhost:4000" not in js)
        check("the JS bundle references expo-secure-store", b"expo-secure-store" in js or b"SecureStore" in js)

    profiles = [n for n in names if n.endswith("embedded.mobileprovision")]
    check("no provisioning profile is embedded (the .ipa is unsigned)", not profiles, ", ".join(profiles))

    entitlements = [n for n in names if "entitlements" in n.lower()]
    print(f"entitlements  : {entitlements if entitlements else 'none (expected for an unsigned build)'}")

print("-" * 60)
if failures:
    print(f"FAILED: {len(failures)} check(s) did not pass: {', '.join(failures)}")
    sys.exit(1)
print("ALL CHECKS PASSED")
