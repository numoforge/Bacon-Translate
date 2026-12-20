# Bacon Translate for Android

A tiny, privacy-first Android wrapper around the
[Bacon Translate website](https://numoforge.github.io/Bacon-Translate/).
One Activity, one system WebView, no tracking.

The page is loaded from the live website, so the app always shows the
latest version and the APK stays very small. An internet connection is
required to load the page and to translate; when offline, the app shows
a simple error screen with a Retry button.

## Privacy

- No analytics, no ads, no crash reporting, no Firebase, no Google Play
  services SDK. There is no tracking code in this app.
- No account.
- Translation history stays in WebView local storage on your device.
- Photos for "Translate image" are read on your device (OCR runs in the
  page, like on the website); the photo itself is not uploaded.
- Honest limit: the text you translate is sent to the same translation
  service the website uses (Google Translate's web endpoint), because
  that is the translation engine. We run no server and store nothing
  about you, but the text does pass through that service, exactly as it
  does on the website.

## Permissions

Only one: `INTERNET`, to load the page and send text for translation.
No storage, camera, microphone, location, or contacts permission.
Picking a photo for "Translate image" uses the system photo picker,
which needs no permission.

## Build

Requirements: JDK 17+ (21 used), Android SDK (compileSdk 37,
build-tools 37), Gradle 9.4.1.

```sh
cd android
gradle :app:assembleRelease
```

Release builds use R8 minification and resource shrinking. The only
runtime dependency is the Kotlin standard library; there is no AndroidX.

Test builds are signed with a local persistent debug key
(`app/persistent-debug.keystore`, gitignored) so a newer test APK can
install over an older one. That is not a release key.

Public releases are signed with the maintainer's release keystore
(alias `bacontranslate`, certificate SHA-256 fingerprint
`4C:39:7D:98:34:5B:83:FA:D3:CE:9C:7B:8D:9E:30:95:EA:A3:9E:71:B7:75:C5:4B:E8:51:33:3D:08:4F:D0:C6`),
kept outside the repository and supplied through environment
variables at build time:

```sh
BACON_RELEASE_KEYSTORE=/path/to/bacon-release.keystore \
BACON_RELEASE_STORE_PASSWORD=... \
gradle :app:assembleRelease
```

`BACON_RELEASE_KEY_ALIAS` defaults to `bacontranslate` and
`BACON_RELEASE_KEY_PASSWORD` defaults to the store password. Without
those variables the release build type falls back to the persistent
debug key for local testing only; such an APK must not be published
as a public release. The keystore and its password are never
committed.

- Application ID: `id.bacontranslate.app`
- Version: 1.0.0 (versionCode 1)
- minSdk 26, targetSdk 36
