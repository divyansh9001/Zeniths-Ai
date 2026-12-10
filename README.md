# ZENITHS AI — Intelligent Awareness & Computer Vision Technology
> "Stay Aware. Stay Alert."

**Created by**: Divyansh Arora (Class IX, D.A.V. Public School, East of Loni Road)

ZENITHS AI is a premium client-side computer vision system designed for real-time vigilance monitoring, eye closure detection, and head orientation analysis.

---

## 🌟 Brand Website Overview

The project is an educational multi-page technology brand website with a luxury aesthetic (warm ivory `#F7F8F5`, deep forest green `#193A3A`, and sage `#A9BBAE`).

### 📄 Pages Included:
1. **Home (`index.html`)**: Brand positioning, tagline, interactive 468-point mesh topology simulator, feature cards, and 4-step architecture overview.
2. **Live Dashboard (`dashboard.html`)**: Real-time webcam telemetry, 468-point MediaPipe FaceMesh detection, Eye Aspect Ratio (EAR) meter, Head Yaw Direction meter, temporal duration timers, continuous attention-grabbing loud alarm, and live session stats.
3. **Technology (`technology.html`)**: Detailed mathematical analysis of MediaPipe FaceMesh landmarks, EAR formula, Yaw ratio trigonometry, duration debounce filters, and client-side Web Audio synthesis.
4. **Performance (`performance.html`)**: Empirical analytics page tracking cumulative monitoring time, alert frequencies, session history logs, and interactive charts based on genuine locally recorded session data (with clean empty state when no sessions exist).
5. **About (`about.html`)**: Founding vision, project mission, development journey from Python experiments to browser WebAssembly, prototype capabilities, limitations, creator credit card, and ethical disclaimer.
6. **Settings (`settings.html`)**: Camera device selection, alert duration slider (1–10s, default 3s), detection toggles, sensitivity thresholds, Web Audio volume & tone controls with preview alarm, and local storage management.

---

## 🚀 Quick Start (Web Application)

1. Open `index.html` or `dashboard.html` in any modern web browser (Google Chrome, Microsoft Edge, Brave, Safari, Firefox).
2. For optimal camera permissions and MediaPipe WebAssembly execution, serve over localhost (e.g. using VS Code Live Server, or Python `python -m http.server 8000`).
3. Navigate to **Live Dashboard** and click **Start Monitoring**.
4. Allow browser camera access when prompted.
5. Telemetry and session metrics will log automatically to your private `localStorage`.

---

## 🔊 Attention-Grabbing Audio Alarm Engine

- **Dual-Harmonic Synthesis**: High-impact dual-tone alert (Sawtooth + Sine harmonics at 1046Hz / 880Hz / 720Hz).
- **Continuous Alert Loop**: While an abnormal condition (eyes closed or head turned) persists beyond the configured threshold, the alarm pulses continuously.
- **Instant Silence**: Immediately ceases sound the moment the user resumes nominal vigilance (eyes open, head centered) or stops the session.
- **Autoplay Restriction Handling**: Unlocks the browser Web Audio context on the first user interaction.

---

## 🔬 Core Detection Principles

- **Eye Closure Detection**: Calculates the Eye Aspect Ratio (EAR) across 12 ocular landmarks (`[33, 160, 158, 133, 153, 144]` and `[362, 385, 387, 263, 373, 380]`). Values below `0.20` indicate closure.
- **Head Direction Tracking**: Measures horizontal facial yaw displacement:
  $$\text{Ratio} = \frac{x_{\text{nose}} - x_{\text{leftCheek}}}{x_{\text{rightCheek}} - x_{\text{leftCheek}}}$$
  Values $< 0.40$ correspond to right turns and $> 0.60$ to left turns (mirrored).
- **Temporal Filter**: A 3.0-second continuous timer prevents false alarms from natural 200ms blinks.

---

## 🐍 Legacy Python Research Prototype (Preserved)

The original machine-learning research experiment is preserved intact in `main.py`:
```bash
pip install -r requirements.txt
python main.py
```
- Option 1: Train local Random Forest classifier.
- Option 2: Run OpenCV detection loop.

---

## 🛡️ Privacy & Compliance Notice

ZENITHS AI runs **100% on-device**. No camera feed, biometric geometry, or personal data is ever transmitted to a remote server. 

*Notice: ZENITHS AI is an educational computer-vision prototype and research demonstration. It is not a certified automotive safety appliance or medical diagnostic system.*
