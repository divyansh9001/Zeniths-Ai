# ZENITHS AI — Expanded Application Rework Engineering Prompt (100+ Lines)

## 1. Mission & Product Vision
Transform ZENITHS AI from a static prototype website into a production-ready, high-performance, offline-capable **Progressive Web App (PWA)** and **Capacitor Android APK** that deploys seamlessly to **Vercel** and **Render**, while providing clean, optional software integration hooks for an external **ESP32 / ESP32-CAM** hardware module built separately.

## 2. Target Platforms & Deployment Parity
1. **Web & PWA (Vercel / Render)**:
   - Serve the `web/` directory as a zero-build static/PWA application with optimal caching headers, `Permissions-Policy` camera headers, and clean URL routing.
   - Include `vercel.json` configured for `web/` output and security/PWA headers (`Service-Worker-Allowed`, cache control for `sw.js` vs static assets).
   - Include `render.yaml` Blueprint configured for Render Static Site deployment with `staticPublishPath: ./web` and SPA/clean-URL fallback headers.
   - Include `web/manifest.json` with proper app metadata (`name`, `short_name`, `start_url: /dashboard.html`, `display: standalone`, `theme_color: #193A3A`, `background_color: #F7F8F5`, SVG/maskable icons).
   - Include `web/sw.js` implementing a network-first strategy for HTML navigation and stale-while-revalidate / cache-first for CSS, JS, and SVG assets, with clean versioned cache invalidation.
2. **Android APK (Capacitor)**:
   - Configure root `package.json` and `capacitor.config.json` with `appId: "com.zeniths.ai"`, `appName: "ZENITHS AI"`, and `webDir: "web"`.
   - Support Capacitor Android build workflow (`npm install`, `npx cap add android`, `npx cap sync android`, `npx cap open android`, or Gradle `assembleDebug`/`assembleRelease`).
   - Ensure safe-area insets (`viewport-fit=cover`), mobile-friendly controls, touch targets, Wake Lock (`navigator.wakeLock`), and Vibration/Haptics (`navigator.vibrate`) work natively inside Android WebView and mobile browsers without throwing errors when unsupported.
   - Provide `docs/APK_BUILD_GUIDE.md` with step-by-step instructions to generate a signed or debug `.apk`.

## 3. Core Computer Vision & Performance Upgrades (`web/js/detection-engine.js`)
1. **Configurable Inference Rate (FPS Throttling)**:
   - Add `targetFps` setting (default `24`, options `15`, `24`, `30`) to prevent thermal throttling and battery drain on Android APK and low-power laptops.
   - Gate `processFrame()` using high-resolution `performance.now()` delta timing so MediaPipe FaceMesh only runs at the configured cadence while the UI remains fluid at 60Hz.
   - Track and report live `actualFps` in `onStatusUpdate` and `onSessionTick` so users can monitor real-time performance on the dashboard.
2. **Screen Wake Lock & Page Visibility Lifecycle**:
   - Add `wakeLockEnabled` setting (default `true`).
   - Automatically acquire `navigator.wakeLock.request('screen')` when monitoring starts and re-acquire on `visibilitychange` when returning to foreground.
   - Gracefully release wake lock when monitoring stops or page unloads (`pagehide`).
3. **Multi-Modal Alert System (Audio + Visual + Haptic + Optional ESP32)**:
   - Preserve dual-harmonic Web Audio API alarm synthesis (`calm`, `standard`, `urgent`) with `Number.isFinite` safe volume/threshold parsing.
   - Add `vibrationEnabled` setting (default `true`) triggering rhythmic `navigator.vibrate([280, 120, 280])` pulses synchronized with the alarm loop on supported Android/mobile devices.
   - Track simultaneous `EYE` and `HEAD` violations independently via `activeAlertTypes` so neither alert masks the other in telemetry logs.
4. **Input Video Source Abstraction**:
   - Support **Local Camera** (`navigator.mediaDevices.getUserMedia`) as the default primary video pipeline.
   - Support **ESP32-CAM Stream** (`esp32CamUrl`, e.g., `http://192.168.x.x:81/stream`) via `crossOrigin="anonymous"` MJPEG `<img>` rendering onto an offscreen/canvas source fed to MediaPipe FaceMesh, with clean error reporting if CORS or network fails.

## 4. Optional ESP32 Software Bridge (`web/js/esp32-bridge.js`)
*(Note: Do NOT modify or generate ESP32 hardware firmware—build only the clean client-side software bridge so the app can talk to the teammate's ESP32/ESP32-CAM when ready.)*
1. **Protocol Support**:
   - Support **WebSocket** (`ws://<ip>:<port>/ws`) with automatic JSON payload `{ type: "ALERT_STATE", active: boolean, reason: string, alertType: "EYE"|"HEAD"|"CLEAR", timestamp: number }`, heartbeat ping, and bounded reconnect backoff.
   - Support **HTTP Webhook Fallback** (`http://<ip>/alert?state=on|off&type=...`) using `fetch(..., { mode: 'no-cors' })` or standard CORS-enabled endpoints with timeout protection (`AbortSignal.timeout`).
2. **UI & Connection Lifecycle**:
   - Add ESP32 Bridge status indicator on `dashboard.html` (`Disconnected`, `Connecting`, `Connected`, `Disabled`).
   - Add `Test ESP32 Alert` action and configuration fields in `settings.html` (`esp32Enabled`, `esp32CamUrl`, `esp32ControlUrl`).
   - Ensure complete non-blocking isolation: if ESP32 is disabled or unreachable, local camera monitoring, Web Audio alarm, and vibration continue at full speed with zero crashes.

## 5. Persistent Settings & Telemetry (`web/js/settings-storage.js`)
1. Extend `DEFAULT_SETTINGS` with:
   - `targetFps: 24`
   - `wakeLockEnabled: true`
   - `vibrationEnabled: true`
   - `esp32Enabled: false`
   - `esp32CamUrl: ""`
   - `esp32ControlUrl: ""`
2. Maintain full backward compatibility with `zeniths_ai_settings_v1` and legacy `alert_ai_settings_v1` keys.
3. Preserve session history (max 50) and event logs (max 100) for `performance.html` analytics, plus JSON export.

## 6. UI/UX & Page Consistency (`web/*.html` & `web/css/style.css`)
1. Add PWA `<link rel="manifest" href="manifest.json">` and mobile `<meta name="theme-color" content="#193A3A">` / `apple-mobile-web-app-capable` tags across all 6 HTML pages (`index.html`, `dashboard.html`, `technology.html`, `performance.html`, `about.html`, `settings.html`).
2. Register `sw.js` cleanly in `web/js/nav.js` (when served over HTTPS or `localhost`, skipped gracefully under `file://` or Capacitor if unsupported).
3. Upgrade `web/dashboard.html`:
   - Display live FPS badge and active source label (`Local Camera` vs `ESP32-CAM`) in the HUD.
   - Display Wake Lock indicator and optional ESP32 Bridge status pill.
4. Upgrade `web/settings.html`:
   - Add **Card 6: Performance, Mobile & Hardware Bridge** with Target FPS selector (`15 / 24 / 30 FPS`), Screen Wake Lock toggle, Haptic Vibration toggle, ESP32 Bridge enable toggle, ESP32-CAM Stream URL input, and ESP32 Alert Endpoint URL input (`ws://` or `http://`).
5. Ensure all pages remain responsive at desktop and mobile APK viewport widths with zero console errors.

## 7. Verification Criteria
1. Serve `web/` on `http://localhost:8000` and verify all 6 pages return HTTP 200 with zero broken asset/script links.
2. Verify `manifest.json` and `sw.js` load and register cleanly without console errors.
3. Verify `settings.html` saves, persists, and resets all new settings (`targetFps`, `wakeLockEnabled`, `vibrationEnabled`, `esp32Enabled`, `esp32CamUrl`, `esp32ControlUrl`).
4. Verify `dashboard.html` initializes `AlertAIDetectionEngine`, renders HUD pills cleanly, and handles both local camera and ESP32 fallback paths safely.
5. Verify `vercel.json`, `render.yaml`, `package.json`, and `capacitor.config.json` are valid JSON/YAML and ready for one-command deployment or APK wrapping.
