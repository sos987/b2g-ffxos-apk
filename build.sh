#!/bin/bash
# Builds build/GaiaHome-<version>.apk. Needs Ubuntu 24.04 (or similar) with:
#   sudo apt-get install -y aapt apksigner dalvik-exchange zipalign libandroid-23-java default-jdk-headless python3
# Signs with android/test.keystore unless KEYSTORE_FILE, KEYSTORE_PASSWORD and KEY_ALIAS are set.
set -euo pipefail
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
VERSION=$(sed -n 's/.*android:versionName="\([^"]*\)".*/\1/p' android/AndroidManifest.xml)
rm -rf build; mkdir -p build/{gen,cls,stub}

python3 scripts/build_web.py
mkdir -p build/assets/licenses; cp web/fonts/OFL.txt build/assets/licenses/FiraSans-OFL.txt; cp NOTICE.txt build/assets/licenses/
if command -v node >/dev/null; then node scripts/check-syntax.js; fi

/usr/bin/aapt package -f -m -J build/gen -S android/res -M android/AndroidManifest.xml -I $JAR \
  -A build/assets --ignore-assets '.git' -0 opus -F build/raw.apk
JAVAC="javac -encoding UTF-8 -Xlint:-options -source 8 -target 8 -bootclasspath $JAR"
$JAVAC -d build/stub $(find android/stub -name '*.java')
$JAVAC -cp build/stub -d build/cls $(find android/src build/gen -name '*.java')
/usr/bin/dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/cls
(cd build && /usr/bin/aapt add raw.apk classes.dex >/dev/null)
/usr/bin/zipalign -f -p 4 build/raw.apk build/aligned.apk

if [ -n "${KEYSTORE_FILE:-}" ]; then echo "Signing with your key"
else echo "Signing with the public test key"; KEYSTORE_FILE=android/test.keystore KEYSTORE_PASSWORD=android KEY_ALIAS=test; fi
export KEYSTORE_PASSWORD; export KEY_PASSWORD="${KEY_PASSWORD:-$KEYSTORE_PASSWORD}"
OUT=build/GaiaHome-$VERSION.apk
/usr/bin/apksigner sign --ks "$KEYSTORE_FILE" --ks-key-alias "$KEY_ALIAS" --ks-pass env:KEYSTORE_PASSWORD --key-pass env:KEY_PASSWORD \
  --min-sdk-version 26 --v4-signing-enabled false --out "$OUT" build/aligned.apk
/usr/bin/apksigner verify --min-sdk-version 26 "$OUT"
rm -f build/raw.apk build/aligned.apk
ls -l "$OUT"
