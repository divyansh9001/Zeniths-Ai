# ZENITHS AI — System Architecture

> **100% On-Device Computer Vision & Vigilance Monitoring Pipeline**

This document details the runtime architecture, mathematical formulations, temporal state machine, and audio synthesis design used by ZENITHS AI.

---

## 1. High-Level Pipeline

```mermaid
flowchart LR
    CAM["Webcam (640x480 @ 30fps)"] --> STREAM["MediaStream API"]
    STREAM --> FM["MediaPipe FaceMesh (WASM, 468 Landmarks)"]
    FM --> GEO["Geometric Feature Extractor"]
    GEO --> EAR["Eye Aspect Ratio (EAR)"]
    GEO --> YAW["Horizontal Head Yaw Ratio"]
    EAR --> DEB["Temporal Debounce Filter (1-10s, default 3s)"]
    YAW --> DEB
    DEB -->|Nominal| OK["Status: NORMAL / Silence Alarm"]
    DEB -->|Threshold Exceeded| ALERT["Alert State"]
    ALERT --> AUDIO["Web Audio Dual-Harmonic Alarm"]
    ALERT --> UI["Canvas Warning Overlay & HUD"]
    ALERT --> LOG["localStorage Telemetry"]
```

---

## 2. Repository Structure

```text
zeniths-ai/
├── assets/
│   ├── favicon.svg              # Site favicon
│   └── logo.svg                 # Brand vector logo
├── css/
│   └── style.css                # Design tokens, layout, responsive styles
├── docs/
│   ├── API_REFERENCE.md         # JS classes, localStorage schemas, Python CLI
│   ├── ARCHITECTURE.md          # Pipeline, math, state machine (this file)
│   ├── CIRCUIT_WIRING.md        # Optional Arduino / ESP32 / RPi wiring charts
│   └── SETUP_AND_USAGE.md       # Local server, permissions, troubleshooting
├── js/
│   ├── detection-engine.js      # MediaPipe FaceMesh, EAR/Yaw, Web Audio engine
│   ├── nav.js                   # Mobile menu, active link state, toast helper
│   └── settings-storage.js      # localStorage settings, sessions, events wrapper
├── about.html                   # Founding vision, limits, credits, disclaimer
├── dashboard.html               # Live monitoring HUD & telemetry controls
├── index.html                   # Home page & interactive mesh overview
├── performance.html             # Session history analytics & charts
├── settings.html                # Camera, threshold, and alarm configuration
├── technology.html              # Mathematical & engineering breakdown
├── main.py                      # Legacy Python OpenCV + RandomForest prototype
├── requirements.txt             # Python dependencies for main.py
├── .gitignore
├── LICENSE
└── README.md
```

---

## 3. Core Computer Vision Math

### 3.1 Eye Aspect Ratio (EAR)

MediaPipe FaceMesh extracts 468 facial landmarks per frame. ZENITHS AI uses 6 landmarks per eye:

| Eye | Landmark IDs `[p0, p1, p2, p3, p4, p5]` |
| :--- | :--- |
| Left Eye | `[33, 160, 158, 133, 153, 144]` |
| Right Eye | `[362, 385, 387, 263, 373, 380]` |

$$\text{EAR} = \frac{\lVert p_1 - p_5 \rVert + \lVert p_2 - p_4 \rVert}{2 \cdot (\lVert p_0 - p_3 \rVert + \epsilon)}$$

- The average of left and right EAR is compared against `eyeThreshold` (default **`0.20`**).
- When `EAR < eyeThreshold`, eyes are classified as **closed**.

### 3.2 Horizontal Head Yaw Ratio

Horizontal orientation uses nose tip and outer eye corners (in normalized mirrored coordinates):

- Nose landmark: `1`
- Left anchor: `33`
- Right anchor: `263`

$$\text{Ratio} = \frac{x_{\text{nose}} - x_{\text{left}}}{x_{\text{right}} - x_{\text{left}} + \epsilon}$$

| Condition (Mirrored Feed) | Classified Direction | Default Threshold |
| :--- | :--- | :--- |
| `ratio < leftThreshold` | `RIGHT` | `< 0.40` |
| `leftThreshold <= ratio <= rightThreshold` | `CENTER` | `0.40 – 0.60` |
| `ratio > rightThreshold` | `LEFT` | `> 0.60` |

> **Note:** Thresholds are mirrored to match the horizontally flipped selfie-view canvas displayed to the user.

---

## 4. Temporal Debounce State Machine

To avoid false alarms from natural blinks (~150–300 ms) or quick mirror checks, every abnormal condition must persist continuously for `alertDuration` seconds (configurable `1–10s`, default `3s`).

```mermaid
stateDiagram-v2
    [*] --> NORMAL
    NORMAL --> PENDING_EYE: EAR < eyeThreshold
    NORMAL --> PENDING_HEAD: Head != CENTER
    PENDING_EYE --> NORMAL: EAR >= eyeThreshold
    PENDING_HEAD --> NORMAL: Head == CENTER
    PENDING_EYE --> ALERT_ACTIVE: elapsed >= alertDuration
    PENDING_HEAD --> ALERT_ACTIVE: elapsed >= alertDuration
    ALERT_ACTIVE --> NORMAL: Eyes open AND head centered
```

- **Instant Recovery:** The moment nominal vigilance resumes (or monitoring stops), `stopAlarmLoop()` immediately cancels scheduled oscillators and clears the alert state.

---

## 5. Web Audio Alarm Synthesis

No external `.mp3` or `.wav` files are required. `AlertAIDetectionEngine` synthesizes a dual-harmonic alarm directly via the browser Web Audio API:

| Tone Preset | Primary Freq (Sawtooth, 55%) | Overtone Freq (Sine, 45%) |
| :--- | :--- | :--- |
| `calm` | 720 Hz | 960 Hz |
| `standard` | 880 Hz | 1174 Hz |
| `urgent` (default) | 1046 Hz | 1396 Hz |

- Pulse duration: **0.34 s** every **0.45 s** while `alertActive && running`.
- Volume clamped to `[0.05, 1.0]` and scaled by `soundVolume` (default `0.85`).
- Autoplay compliance: `AudioContext` is created/resumed on the first user gesture (e.g., clicking **Start Monitoring** or **Test Alarm**).

---

## 6. Privacy & Data Locality

- All video frames remain strictly inside browser memory (or local OpenCV buffer in `main.py`).
- No remote backend, analytics SDK, or video upload endpoint exists.
- The only external network request in the web app is loading the MediaPipe FaceMesh WASM bundle from `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/`.
- All settings, sessions, and events are persisted in browser `localStorage` only.

