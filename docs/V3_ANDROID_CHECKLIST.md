# SurvAIve PH v3 — Android Build & Test Checklist

Target: Android 11+ (API 30+). Minimum supported: Android 10 (API 29).

---

## 1. Build prerequisites

- Node.js 20+, Java 17+, Android Studio Ladybug or later
- `capacitor.config.ts` with correct `appId`, `appName`, `webDir: "dist"`, `server.url` (or unset for production)
- `.env.local` with `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`
- Do NOT set `VITE_` prefixed keys for any secret. See `docs/V3_AI_SPECIFICATION.md` for the API key security rules.

**Build commands:**
```bash
cd frontend
npm run build -- --mode app      # Builds full app variant
npx cap sync android
npx cap open android
# In Android Studio: Build → Generate Signed Bundle / APK
```

---

## 2. Permissions

| Permission | Used for | Notes |
|---|---|---|
| `ACCESS_FINE_LOCATION` | GPS coordinates on SOS submit and responder tracking | Required for responder role |
| `ACCESS_COARSE_LOCATION` | Fallback for GPS | |
| `INTERNET` | All API calls | |
| `ACCESS_NETWORK_STATE` | Offline detection via `getNetworkOnline()` | |
| `RECEIVE_BOOT_COMPLETED` | (Optional) Restart Capacitor push listener after reboot | Only if push is enabled |

**GPS permission flow test:**
1. Fresh install → open app → submit SOS → confirm location permission dialog appears
2. Deny once → retry SOS → confirm graceful fallback (manual barangay entry)
3. Deny permanently → confirm in-app guidance to enable in device settings

---

## 3. Battery / Doze mode

- Background GPS tracking uses `@capacitor/geolocation` `watchPosition`. On Android 12+, background location is restricted unless `ACCESS_BACKGROUND_LOCATION` is explicitly requested.
- For responder tracking, the app only tracks while the responder is on-duty (foreground use case). No background tracking is required for MVP.
- Doze mode will pause network calls. The app handles this via the offline queue — SOS reports are queued in IndexedDB and synced when the device wakes.
- Do NOT rely on `setInterval` for critical sync — use `drainOfflineQueue()` triggered on `app.resume` (Capacitor's `App.addListener('resume', ...)`) instead.

**Test:**
1. Enable Doze mode in developer options (`adb shell dumpsys deviceidle force-idle`)
2. Submit an SOS offline (airplane mode + doze)
3. Restore network + wake device
4. Confirm SOS syncs with no duplicates

---

## 4. Push notifications

Capacitor's `@capacitor/push-notifications` is not yet integrated in v3 (defer to v4 if needed).

For now, the app uses Supabase Realtime for in-app alerts. Notify users on SOS status changes via the in-app toast system (`useAlertStore`).

---

## 5. Test matrix

| Device / OS | Form factor | Status |
|---|---|---|
| Pixel 6a / Android 13 | Phone (6.1") | (pending) |
| Samsung Galaxy A14 / Android 13 | Phone (6.6") | (pending) |
| Generic emulator / Android 11 | Phone (5.4") | (pending) |
| Generic emulator / Android 14 | Phone (6.1") | (pending) |

**Key test scenarios per device:**
- [ ] SOS submit with GPS
- [ ] SOS submit offline → sync on reconnect
- [ ] Responder status update (pending → rescued full flow)
- [ ] Evacuation QR scan → check-in
- [ ] Light theme and dark theme render correctly
- [ ] Bottom nav bar visible above system gesture bar

---

## 6. Known issues

- Safe area insets: the app uses `env(safe-area-inset-*)` via CSS; verify on devices with notches and punch-hole cameras.
- `localStorage` size limit on some Android WebViews: IndexedDB is used for all queue data; `localStorage` is only used for small flags.
