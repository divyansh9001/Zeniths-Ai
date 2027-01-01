# ZENITHS AI — Setup & Usage Guide

---

## 1. Web Application (Recommended)

### Prerequisites
- Modern desktop or mobile browser (Chrome, Edge, Brave, Firefox, Safari).
- Working webcam / optical sensor.
- Internet connection on first load (to fetch MediaPipe FaceMesh WASM from `cdn.jsdelivr.net`).

### Run Locally Over HTTP
Browser camera APIs (`getUserMedia`) require `localhost` or `https://`. Do not open HTML files via `file://` for live monitoring.

**Option A — Python built-in server:**
```bash
python -m http.server 8000
```
Open `http://localhost:8000/dashboard.html`

**Option B — Node (`npx serve`):**
```bash
npx serve . -l 8000
```

**Option C — VS Code Live Server:**
Right-click `index.html` → **Open with Live Server**.

---

## 2. Configuration (`settings.html`)

| Setting | Default | Description |
| :--- | :--- | :--- |
| Active Camera | Auto | Select a specific video device ID |
| Alert Duration | `3 s` | Continuous abnormal state duration before alarm triggers (`1–10 s`) |
| Eye Closure Detection | Enabled | Monitor Eye Aspect Ratio (EAR) |
| Head Turn Detection | Enabled | Monitor horizontal yaw displacement |
| Eye Threshold (EAR) | `0.20` | Values below indicate closed eyes |
| Left / Right Yaw Thresholds | `0.40` / `0.60` | Values outside indicate head turned away (mirrored) |
| Alarm Sound & Volume | On / `85%` | Dual-harmonic Web Audio alarm |
| Alarm Tone | `urgent` | `calm` (720 Hz), `standard` (880 Hz), `urgent` (1046 Hz) |
| Mesh Overlay | Enabled | Draw facial landmark mesh on the live canvas |

---

## 3. Legacy Python Research Prototype (`main.py`)

```bash
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS / Linux:
source .venv/bin/activate

pip install -r requirements.txt
python main.py
```

1. Select **Option 1 — Train Model** to capture 30 samples per class (`NORMAL`, `EYES CLOSED`, `LOOK LEFT`, `LOOK RIGHT`). This creates `model/alert_ai_model.pkl`.
2. Select **Option 2 — Run Detection** to run live OpenCV classification.
3. Press **`q`** to exit the camera window.

---

## 4. Troubleshooting

| Issue | Fix |
| :--- | :--- |
| Blank / unstyled page | Confirm `css/`, `js/`, and `assets/` folders exist beside the HTML files. |
| Camera permission denied | Serve via `http://localhost` (not `file://`) and allow camera permission in browser settings. |
| "MediaPipe FaceMesh library is unavailable" | Check internet connectivity / firewall access to `cdn.jsdelivr.net`, then reload. |
| No alarm sound | Click **Start Monitoring** or **Test Alarm** once to unlock browser autoplay audio policy; verify volume is unmuted. |
| False alerts from glasses or poor lighting | Increase ambient lighting facing your face, or adjust `eyeThreshold` slightly lower in `settings.html`. |
| `main.py` says "Train the model first" | Run Option `1` first to generate `model/alert_ai_model.pkl`. |

