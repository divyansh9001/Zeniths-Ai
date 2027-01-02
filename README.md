# ZENITHS AI — Intelligent Awareness & Computer Vision Technology

> "Stay Aware. Stay Alert."

**Created by:** Divyansh Arora (Class IX, D.A.V. Public School, East of Loni Road), Aagastya Verma (Class IX, D.A.V. Public School East of Loni Road) & Lavyansh Verma (Class IX, D.A.V. Public School East of Loni Road)

ZENITHS AI is a client-side computer vision system designed for real-time vigilance monitoring, eye closure detection, and head orientation analysis — running **100% on-device** with zero server uploads.

---

## Documentation

| Document | Contents |
| :--- | :--- |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Pipeline diagram, folder layout, EAR & Yaw math, debounce state machine, Web Audio synthesis |
| [docs/API_REFERENCE.md](docs/API_REFERENCE.md) | `AlertAIDetectionEngine`, `SettingsStorage`, `localStorage` schemas, `main.py` reference |
| [docs/SETUP_AND_USAGE.md](docs/SETUP_AND_USAGE.md) | Local server instructions, configuration guide, Python setup, troubleshooting |
| [docs/CIRCUIT_WIRING.md](docs/CIRCUIT_WIRING.md) | Hardware architecture & wiring charts (ESP32-CAM → Server → ESP32 → Bluetooth Speaker) |
| [firmware/README.md](firmware/README.md) | ESP32 Audio Node (web portal + Classic BT A2DP), ESP32-CAM stream firmware, and Python server guide |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Repo layout rules, local smoke check, and PR workflow |

---

## Pages Included

1. **Home (`index.html`)** — Brand positioning, tagline, interactive 468-point mesh simulator, feature overview.
2. **Live Dashboard (`dashboard.html`)** — Real-time webcam telemetry, MediaPipe FaceMesh detection, EAR meter, Head Yaw meter, debounce timers, Web Audio alarm, live session metrics.
3. **Technology (`technology.html`)** — Mathematical analysis of landmarks, EAR formula, Yaw trigonometry, temporal filter, and Web Audio synthesis.
4. **Performance (`performance.html`)** — Session history logs, cumulative stats, and charts powered by local `localStorage` records.
5. **About (`about.html`)** — Project mission, journey from Python prototype to browser WASM, prototype limitations, credits, and ethical disclaimer.
6. **Settings (`settings.html`)** — Camera selection, alert duration (`1–10s`, default `3s`), toggles, thresholds, alarm volume/tone controls, and storage management.

---

## Repository Structure

```text
zeniths-ai/
├── assets/         # logo.svg, favicon.svg
├── css/            # style.css
├── docs/           # Full documentation & circuit wiring charts
├── js/             # detection-engine.js, settings-storage.js, nav.js
├── *.html          # 6 multi-page web app views
├── main.py         # Legacy Python OpenCV + Random Forest prototype
├── requirements.txt
├── .gitignore
└── LICENSE
```

---

## Quick Start (Web Application)

Serve over `localhost` so browser webcam permissions and WASM work reliably:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000/dashboard.html`, click **Start Monitoring**, and grant camera permission.

---

## Core Detection Principles

- **Eye Closure Detection (EAR):** Uses 12 ocular landmarks (`[33, 160, 158, 133, 153, 144]` and `[362, 385, 387, 263, 373, 380]`). Values below `0.20` indicate closure.
- **Head Direction Tracking (Yaw):** Horizontal ratio `(nose.x - left.x) / (right.x - left.x)`. Values `< 0.40` = right turn, `> 0.60` = left turn (mirrored feed).
- **Temporal Debounce:** Default `3.0s` continuous timer prevents false alarms from normal blinks.
- **Dual-Harmonic Alarm:** Synthesized Sawtooth + Sine tones (`720 / 880 / 1046 Hz`) with instant silence on recovery.

---

## Legacy Python Research Prototype

```bash
pip install -r requirements.txt
python main.py
```

- Option `1`: Collect training samples and train local Random Forest classifier (`model/alert_ai_model.pkl`).
- Option `2`: Run live OpenCV detection loop.

---

## Privacy & Compliance Notice

ZENITHS AI runs **100% on-device**. No camera feed, biometric geometry, or personal data is transmitted to any remote server.

*Disclaimer: ZENITHS AI is an educational computer-vision prototype and research demonstration. It is not a certified automotive safety appliance or medical diagnostic system.*
