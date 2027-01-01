# ZENITHS AI — Hardware & Circuit Wiring Charts

This document describes the **ZENITHS AI hardware setup** using an **ESP32-CAM** for video capture, a **Detection Server** for computer-vision inference, and an **ESP32 DevKit** connected to a **Bluetooth Speaker** to speak out vigilance alerts (e.g., eyes closed / distracted).

> **Important Note:** The web app (`dashboard.html`) also runs standalone in any browser with a laptop/phone webcam and speakers. The hardware wiring below is for the dedicated **ESP32-CAM + ESP32 Bluetooth Speaker** deployment.

---

## 1. End-to-End Hardware Architecture

![ESP32-CAM + Detection Server + ESP32 Bluetooth Speaker Architecture](../assets/diagrams/esp32-cam-bt-architecture.svg)

### Signal Flow
1. **ESP32-CAM (AI-Thinker + OV2640)** captures JPEG/MJPEG video frames and streams them over Wi-Fi to the **Detection Server**.
2. **Detection Server** (PC / laptop / cloud running Python + OpenCV + MediaPipe FaceMesh) calculates **EAR** (eye closure) and **Head Yaw** (distraction) with a temporal debounce timer (default `3 s`).
3. When drowsiness or distraction is detected, the server sends a JSON alert over Wi-Fi (HTTP / WebSocket) to the **ESP32 DevKit**.
4. **ESP32 DevKit (Classic Bluetooth A2DP Source)** streams spoken voice alerts (e.g., *"Eyes closed! Wake up!"*, *"Distracted! Stay alert!"*) wirelessly to the paired **Bluetooth Speaker**.

---

## 2. Bill of Materials (BOM)

| Qty | Component | Notes |
| :---: | :--- | :--- |
| 1 | **ESP32-CAM (AI-Thinker)** with OV2640 camera | Captures & streams video frames over Wi-Fi |
| 1 | **ESP32 DevKit V1** *(original ESP32, NOT S2/S3/C3)* | Required for **Classic Bluetooth A2DP** speaker audio |
| 1 | **Bluetooth Speaker** | Standard Classic BT A2DP speaker |
| 1 | **5V / 2A DC Regulated Power Supply** | Powers both boards safely without brownouts |
| 1 | **470 µF – 1000 µF electrolytic capacitor** (≥ 10 V) | Across ESP32-CAM `5V` & `GND` to prevent brownout resets |
| 1 | **FTDI USB-to-TTL Adapter** (3.3V/5V) | Needed only to flash firmware onto ESP32-CAM |
| 1 | **Fused 12V → 5V DC-DC Buck Converter** | *Only* if powering from a vehicle 12V outlet |
| — | Jumper wires & breadboard / perfboard | Common `GND` across power supply and both boards |

> **Hardware Compatibility Warning:** **ESP32-S2, ESP32-S3, and ESP32-C3 do NOT support Classic Bluetooth A2DP.** You must use an **original ESP32** (e.g., `ESP32-WROOM-32` DevKit) to stream audio to a Bluetooth speaker.

---

## 3. Runtime Power Wiring Chart (Both Boards)

No data wires are required between the ESP32-CAM, Server, and ESP32 DevKit during normal operation — communication runs over Wi-Fi, and audio goes over Bluetooth A2DP. Only clean **5V power and common GND** are wired.

| Power Supply Rail | ESP32-CAM Pin | ESP32 DevKit Pin | Protection / Notes |
| :--- | :--- | :--- | :--- |
| **`+5V` (2A max)** | `5V` | `VIN` (5V) | Add `470 µF` cap across ESP32-CAM `5V` ↔ `GND` |
| **`GND`** | `GND` | `GND` | Tie all grounds together (common ground) |

---

## 4. ESP32-CAM Flashing Wiring Chart (FTDI USB-to-TTL)

The AI-Thinker ESP32-CAM does not include a built-in USB-to-serial chip. Wire it temporarily as shown below when uploading firmware:

![ESP32-CAM Flashing & Power Wiring Chart](../assets/diagrams/esp32-cam-wiring.svg)

| FTDI Pin | ESP32-CAM Pin | Notes |
| :--- | :--- | :--- |
| `VCC` (`5V`) | `5V` | Recommended over 3.3V for stable flashing |
| `GND` | `GND` | Common ground |
| `TX` | `U0R` (RX) | Crossed serial line |
| `RX` | `U0T` (TX) | Crossed serial line |
| — | `GPIO 0` ↔ `GND` | **Flash jumper:** connect to upload, **remove to run** |

> **After flashing:** Disconnect the `GPIO 0 → GND` jumper, press the **RST** button on the ESP32-CAM, and switch to your dedicated `5V / 2A` power rail.

---

## 5. Server ↔ ESP32 Communication Protocol (Reference)

```mermaid
sequenceDiagram
    participant CAM as ESP32-CAM
    participant SRV as Detection Server
    participant ESP as ESP32 (BT A2DP)
    participant SPK as Bluetooth Speaker

    CAM->>SRV: Wi-Fi HTTP/MJPEG Video Stream
    SRV->>SRV: MediaPipe FaceMesh → EAR & Yaw + 3s Debounce
    alt Eyes closed / Distracted
        SRV->>ESP: {"state":"DROWSY" | "DISTRACTED", "duration":3.2}
        ESP->>SPK: Bluetooth A2DP Voice Alert
    else Normal
        SRV->>ESP: {"state":"NORMAL"}
        ESP->>SPK: Stop / Silence Alert
    end
```

Example JSON payload sent from the server to the ESP32 audio node:

```json
{
  "state": "DROWSY",
  "reason": "EYES_CLOSED",
  "duration": 3.2,
  "message": "Wake up! Eyes closed detected."
}
```

| `state` Value | Trigger Condition | Spoken Output on BT Speaker |
| :--- | :--- | :--- |
| `"NORMAL"` | Eyes open & head centered | Silence / stop current alert |
| `"DROWSY"` | `EAR < 0.20` for ≥ `alertDuration` (default `3 s`) | *"Wake up! Eyes closed."* |
| `"DISTRACTED"` | Head yaw outside `0.40 – 0.60` for ≥ `alertDuration` | *"Stay alert! Look ahead."* |

---

## 6. Electrical Safety & Automotive Power Notes

1. **Prevent Brownouts:** ESP32-CAM draws sharp current spikes during Wi-Fi streaming. Always use a **5V / 2A** supply plus a `470 µF – 1000 µF` capacitor across `5V` and `GND`.
2. **Logic Levels:** ESP32 and ESP32-CAM GPIOs are **3.3V logic** (not 5V tolerant). Do not connect 5V logic signals directly to `U0R` or other GPIO pins.
3. **Vehicle Power:** Never wire a car `12V` battery directly to `5V`/`VIN`. Use a **fused automotive `12V → 5V` DC-DC buck converter**.
4. **Prototype Disclaimer:** ZENITHS AI is an educational research prototype, **not** a certified automotive safety device or medical system. Do not connect it to vehicle ignition, braking, or steering circuits.
