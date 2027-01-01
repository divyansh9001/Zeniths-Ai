# ZENITHS AI — API & Storage Reference

Complete reference for the client-side JavaScript modules, `localStorage` data schemas, and the legacy Python prototype.

---

## 1. `AlertAIDetectionEngine` (`js/detection-engine.js`)

Main real-time computer vision and alarm engine class.

### Constructor Options

```js
const engine = new AlertAIDetectionEngine({
  videoElement: HTMLVideoElement,
  canvasElement: HTMLCanvasElement,
  onStatusUpdate: (status) => {},   // Called per processed frame
  onAlert: (event) => {},           // Called when alert triggers
  onAlertClear: () => {},           // Called when alert clears
  onError: (err) => {},             // Called on camera / WASM error
  onSessionTick: (metrics) => {}    // Periodic session duration update
});
```

### Public Methods

| Method | Description |
| :--- | :--- |
| `loadSettings()` | Reloads active thresholds, toggles, tone, volume, and camera ID from `SettingsStorage`. |
| `initAudio()` | Creates or resumes the Web Audio `AudioContext`. |
| `playAlarmBurst(durationSec = 0.34)` | Plays a single dual-harmonic alert pulse. |
| `startAlarmLoop()` | Starts continuous 450 ms interval alarm loop while `alertActive && running`. |
| `stopAlarmLoop()` | Stops the alarm loop and immediately silences active oscillator nodes. |
| `getEAR(points, ids)` | Computes Eye Aspect Ratio for a 6-point eye landmark array. |
| `getDirection(ratio)` | Returns `'LEFT'`, `'RIGHT'`, or `'CENTER'` based on active yaw thresholds. |
| `start()` | Requests webcam access via `getUserMedia`, initializes MediaPipe FaceMesh, starts loop. |
| `stop()` | Stops loop, releases camera stream, closes FaceMesh, saves session if duration ≥ 3 s. |

---

## 2. `SettingsStorage` (`js/settings-storage.js`)

Global helper exposed at `window.SettingsStorage`.

### Storage Keys

| Key | Legacy Fallback Key | Max Entries | Purpose |
| :--- | :--- | :--- | :--- |
| `zeniths_ai_settings_v1` | `alert_ai_settings_v1` | 1 object | User configuration & thresholds |
| `zeniths_ai_sessions_v1` | `alert_ai_sessions_v1` | 50 | Recorded monitoring sessions |
| `zeniths_ai_events_v1` | `alert_ai_events_v1` | 100 | Timestamped alert events |

### Default Settings Schema

```json
{
  "alertDuration": 3,
  "eyeDetectionEnabled": true,
  "headDetectionEnabled": true,
  "eyeThreshold": 0.20,
  "leftThreshold": 0.40,
  "rightThreshold": 0.60,
  "soundEnabled": true,
  "soundVolume": 0.85,
  "soundTone": "urgent",
  "selectedCameraId": "",
  "meshOverlayEnabled": true
}
```

### Methods

| Method | Return | Description |
| :--- | :--- | :--- |
| `getSettings()` | `Object` | Merged defaults + stored user settings. |
| `saveSettings(partial)` | `boolean` | Merges and persists settings. |
| `resetSettings()` | `Object` | Restores `DEFAULT_SETTINGS`. |
| `getSessions()` | `Array` | Returns stored sessions (newest first). |
| `saveSession(session)` | `boolean` | Prepends session, caps list at 50. |
| `getEvents()` | `Array` | Returns stored alert events (newest first). |
| `addEvent(event)` | `boolean` | Prepends event, caps list at 100. |
| `clearAllData()` | `boolean` | Deletes sessions & events (preserves settings). |

---

## 3. Navigation Utilities (`js/nav.js`)

- Automatically wires `#navToggleBtn` to toggle `.open` on `#mobileNav`.
- Adds `.active` to `.nav-link` and `.mobile-nav-link` matching the current page filename.
- Exposes `window.showToast(message, duration = 3000)` for transient UI notifications.

---

## 4. Legacy Python Prototype (`main.py`)

Command-line Random Forest + OpenCV/MediaPipe research script.

### Functions

| Function | Description |
| :--- | :--- |
| `extract_features(points)` | Computes `[ear, ratio]` 2-feature vector from MediaPipe landmarks. |
| `train_model()` | Collects 30 samples per class (`NORMAL`, `EYES CLOSED`, `LOOK LEFT`, `LOOK RIGHT`), trains `RandomForestClassifier(n_estimators=100, random_state=42)`, saves to `model/alert_ai_model.pkl`. |
| `run_detection()` | Loads `model/alert_ai_model.pkl` and classifies webcam frames in real time. |
| `menu()` | Interactive CLI menu (`1. Train Model`, `2. Run Detection`, `3. Exit`). |

