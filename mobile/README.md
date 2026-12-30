# Carol and Mina Mobile — v5.0 (in development)

Started 2026-12-30. Desktop stays Electron; mobile reuses the same sprites.

- `www/` — mobile web app (Capacitor shell): Carol & Mina walk, tap for hearts.
- `android-overlay/` — Android "Display over other apps" overlay service (Kotlin): cats float above other apps, like on desktop.
- `ios-native/` — SwiftUI app + WidgetKit widget + Live Activity (Apple does not allow system overlays).

Builds run in GitHub Actions (Android APK / iOS simulator) — see `.github/workflows/` in the repo root.
