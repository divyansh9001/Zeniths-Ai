# ZENITHS AI — Firmware & Server Setup Guide

Complete firmware for the **ESP32-CAM → Detection Server → Main ESP32 → Bluetooth Speaker** pipeline.

| Folder | Role |
| :--- | :--- |
| [esp32_audio_node/](esp32_audio_node/esp32_audio_node.ino) | Main **original ESP32** (`ESP32-WROOM-32`): hosts the web config portal, connects to your BT speaker over Classic BT A2DP, and plays alerts triggered by the server |
| [esp32_cam/](esp32_cam/esp32_cam.ino) | **AI-Thinker ESP32-CAM (`OV2640`)**: streams MJPEG video over Wi-Fi with its own config portal |
| [../server/detection_server.py](../server/detection_server.py) | Python OpenCV + MediaPipe server that reads the cam stream and posts alerts to the main ESP32 |

---

## 1. Arduino IDE Prerequisites

1. Install the **ESP32 Board Package** by Espressif in **Boards Manager**.
2. Install **1 external library**:
   - **ESP32-A2DP** by Phil Schatzmann (`https://github.com/pschatzmann/ESP32-A2DP`) — download ZIP → *Sketch → Include Library → Add .ZIP Library...*

> **Important:** Classic Bluetooth A2DP **only works on the original ESP32** (`ESP32-WROOM-32`). It will NOT compile or work on `ESP32-S2`, `ESP32-S3`, or `ESP32-C3`.

---

## 2. Flash the Main ESP32 Audio Node (`esp32_audio_node.ino`)

- **Board:** `ESP32 Dev Module`
- **Partition Scheme:** **`Huge APP (3MB No OTA/1MB SPIFFS)`** *(required because Wi-Fi + Classic BT A2DP exceeds default app partition)*
- Upload `firmware/esp32_audio_node/esp32_audio_node.ino`.

### Configure via Web Portal
1. On first boot (no Wi-Fi saved), connect your phone/PC to Wi-Fi **`ZENITHS-AI-SETUP`** (password: **`zeniths123`**).
2. Open **`http://192.168.4.1`** in your browser.
3. Configure:
   - **Wi-Fi SSID & Password**
   - **Bluetooth Speaker Name** (exact name shown when pairing, e.g. `JBL GO 3`)
   - **Detection Server URL** & **ESP32-CAM Stream URL**
   - **Volume**, **Alert Debounce Duration**, **Drowsy / Distracted Frequencies**, **Repeat Period**, and **Alert Messages**
4. Click **Save & Reboot**.
5. After reboot, check Serial Monitor (`115200` baud) for the new Wi-Fi IP (`http://<ESP32_IP>/`).

### HTTP API Endpoints (Main ESP32)
| Method | Endpoint | Purpose |
| :--- | :--- | :--- |
| `GET` | `/` | Web configuration portal |
| `GET` | `/api/status` | Live JSON status (Wi-Fi, BT speaker connected, state, uptime) |
| `GET` | `/api/config` | Current JSON config (password omitted) |
| `POST` | `/api/config` | Save config vars to NVS (`Preferences`) |
| `POST` | `/api/alert` | Trigger/clear alert (`{"state":"DROWSY"\|"DISTRACTED"\|"NORMAL"}`) |
| `POST` | `/api/test` | Play a 2-second test chime on the BT speaker |
| `POST` | `/api/silence` | Immediately silence active alert |
| `POST` | `/api/reboot` | Restart ESP32 |

---

## 3. Flash the ESP32-CAM (`esp32_cam.ino`)

See [docs/CIRCUIT_WIRING.md](../docs/CIRCUIT_WIRING.md) for FTDI wiring (`GPIO 0 → GND` while flashing, **remove jumper to boot**).

- **Board:** `AI Thinker ESP32-CAM`
- **Partition Scheme:** `Huge APP (3MB No OTA/1MB SPIFFS)`
- Upload `firmware/esp32_cam/esp32_cam.ino`.
- On first boot, connect to **`ZENITHS-CAM-SETUP`** (password: **`zeniths123`**) and open **`http://192.168.4.1/config`** to set Wi-Fi, resolution (`VGA` recommended), JPEG quality, and flash LED.
- After reboot, your stream URL is **`http://<CAM_IP>/stream`**.

---

## 4. Run the Detection Server (`server/detection_server.py`)

```bash
pip install -r server/requirements.txt
python server/detection_server.py \
  --cam-url http://<CAM_IP>/stream \
  --esp-url http://<ESP32_IP>/api/alert \
  --show
```

To test the server without an ESP32-CAM first, pass `--cam-url 0` to use your laptop webcam.
