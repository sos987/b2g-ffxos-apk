# Gaia Home

The Firefox OS 2.5 home screen and apps, running on current 64-bit Android phones.

The original B2GDroid app (January 2016) contains only 32-bit code, so it can't be installed on newer phones. This project
takes its user interface (Gaia, which is HTML and JavaScript) and runs it in Android's WebView, with stand-ins for the
Firefox OS APIs that no longer exist.

**Fully working:** home screen, Clock, Calendar (offline), Calculator.
**Interface only, with made-up data:** Phone, Contacts, Messages, Settings, Music, Gallery, Video, E-Mail, Usage.

## Getting an APK

Every push builds one: open the **Actions** tab, pick the latest run and download `GaiaHome-apk` (GitHub wraps it in a zip).

To publish a release with the APK attached:

    git tag v0.2 && git push origin v0.2

## Building it yourself

On Ubuntu 24.04:

    sudo apt-get install -y aapt apksigner dalvik-exchange zipalign libandroid-23-java default-jdk-headless python3
    bash build.sh

The result is `build/GaiaHome-<version>.apk`. The version is in `android/AndroidManifest.xml`; raise `versionCode` for every release.

## Signing

By default the APK is signed with `android/test.keystore`. That key is public, so anyone could sign an "update" with it.
To use your own, create one and keep a backup, since updates need the same key:

    keytool -genkeypair -keystore release.keystore -alias gaia -keyalg RSA -keysize 4096 -validity 10000
    base64 -w0 release.keystore

Then add these repository secrets under Settings > Secrets and variables > Actions: `KEYSTORE_BASE64` (the output above),
`KEYSTORE_PASSWORD` and `KEY_ALIAS` (`gaia`). Android won't update an app signed with a different key, so uninstall
the test-signed version first. That deletes its alarms and events.

## Layout

| Folder | Contents |
|---|---|
| `gaia/` | Original Firefox OS apps from the B2GDroid package. Old OAuth keys were removed |
| `web/shim.js` | Stand-ins for Firefox OS APIs, old Web Components and old JavaScript |
| `web/device.js` | Pretend SIM, contacts, messages, Wi-Fi and storage |
| `web/fixes-*.css` | Layout corrections per app |
| `web/calculator/` | Calculator (new) |
| `scripts/build_web.py` | Converts `gaia/` for a modern browser engine |
| `android/` | The Android host app |

Log output: `adb logcat -s GaiaPort AndroidRuntime`

## Licenses

See `NOTICE.txt` and `licenses/`. Gaia is Apache-2.0, by Mozilla and contributors. Unofficial; not made or endorsed by Mozilla.
