# Bacon Translate for Android v1.0.0

The first public release of the Bacon Translate Android app — a tiny,
privacy-first wrapper around the
[Bacon Translate website](https://numoforge.github.io/Bacon-Translate/),
tested by the maintainer on a real device.

## What it does

- Translate text with automatic source-language detection and 100+
  language options
- Translate photos: text is read on your device (OCR) and translated
- Instant translation, language swapping, copy/paste/clear
- Local translation history (up to 50 entries), light/dark/system themes
- Always shows the latest website version, so the APK stays very small

## Privacy

- No account, no ads, no analytics, no crash reporting, no Firebase —
  no tracking code at all
- Only one permission: `INTERNET`. Picking a photo uses the system
  photo picker and needs no storage or camera permission
- History stays in local storage on your device; photos are never
  uploaded
- Honest limit: the text you translate is sent to Google Translate's
  web endpoint, because that is the translation engine. Bacon Translate
  runs no server and stores nothing about you, but the text does pass
  through that service. Do not translate passwords or other sensitive
  content.

## Requirements and install

- Android 8.0 (API 26) or newer; internet connection required
- Download the APK below and open it on your phone. Android may ask
  you to allow installs from your browser or file manager.

## Details

- Application ID: `id.bacontranslate.app`
- Version: 1.0.0 (versionCode 1)
- APK: `BaconTranslate-v1.0.0.apk`, 115,542 bytes
- APK SHA-256:
  `dbdd4f3747c2c428aacb235c8896d8e40e7eef9c9a3403709a07d0585e1388a1`
- Signing certificate SHA-256 fingerprint:
  `4C:39:7D:98:34:5B:83:FA:D3:CE:9C:7B:8D:9E:30:95:EA:A3:9E:71:B7:75:C5:4B:E8:51:33:3D:08:4F:D0:C6`
- License: MIT. Bacon Translate is an independent open-source project
  and is not affiliated with or endorsed by Google.

> Note for testers: if you installed an earlier test build of this
> app, uninstall it once before installing this release. The test
> build was signed with a different (debug) key, so Android cannot
> update it in place. Future releases signed with the release key
> above will update normally.
