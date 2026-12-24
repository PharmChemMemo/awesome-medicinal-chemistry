"""Check a single MyGo output in a fresh CI job, before signing."""
import sys
from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile

target = sys.argv[1]
# Includes the HTTPS client, study backups and native update installation.
limits = {"android": 33, "android/arm64": 13, "windows/amd64": 18.5}
android = target.startswith("android")
package, = Path("build").rglob("*.apk" if android else "*.exe")
size = package.stat().st_size
print(f"{package} ({target}) {size:,} bytes")
if not 0 < size <= limits[target] * 1_000_000:
    raise SystemExit(f"Expected a nonempty package within {limits[target]} MB")
if android:
    abis = {"arm64-v8a"}
    if target == "android":
        abis.update({"armeabi-v7a", "x86_64"})
    with ZipFile(package) as apk:
        if b"studyInstaller" not in apk.read("classes.dex"):
            raise SystemExit("Android update plugin missing")
        if "REQUEST_INSTALL_PACKAGES".encode("utf-16-le") not in apk.read("AndroidManifest.xml"):
            raise SystemExit("Android installer permission missing")
        libs = [item for item in apk.infolist() if item.filename.endswith("/libmygoapp.so")]
        if {item.filename for item in libs} != {f"lib/{abi}/libmygoapp.so" for abi in abis}:
            raise SystemExit("Unexpected Android ABI set")
        for item in libs:
            print(item.filename, item.file_size, item.compress_size)
            if item.compress_type != ZIP_DEFLATED:
                raise SystemExit("Native library was not compressed")
        if target == "android/arm64":
            package.rename(package.with_stem(package.stem + "-arm64"))
