# ZENITHS AI — Hardware & Circuit Wiring Charts

> **Important Scope Note:** The core ZENITHS AI software (`dashboard.html` / `js/detection-engine.js` and `main.py`) runs **100% in software** on a PC/laptop/phone using only a standard webcam and speakers. No external microcontroller is required to run the web app.
>
> The wiring charts below are **reference hardware schematics** for extending ZENITHS AI into a physical alert unit (external buzzer, warning LEDs, vibration motor, or relay indicator) via USB Serial (Web Serial API / Python `pyserial`) or Raspberry Pi GPIO.

---

## 1. Software-Only Default Signal Path (No Extra Hardware)

```mermaid
flowchart LR
    CAM["USB / Built-in Webcam"] -->|Video Stream| HOST["PC / Laptop / Phone"]
    HOST -->|MediaPipe FaceMesh + EAR/Yaw| ENGINE["ZENITHS AI Engine"]
    ENGINE -->|Alert Trigger| SPK["Built-in / External Speakers (Web Audio)"]
    ENGINE -->|Status & HUD| SCR["Display"]
```

---

## 2. Reference Circuit A — Arduino Uno / Nano Alert Module (5V Logic)

Connects to the host computer over USB Serial (`9600` or `115200` baud). Host sends `'A'` (alert ON) / `'N'` (normal / alert OFF).

### Bill of Materials (BOM)
- 1× Arduino Uno or Nano (5V)
- 1× 5V Active Piezo Buzzer
- 1× Red LED (5 mm, Alert) + 1× 220 Ω resistor
- 1× Green LED (5 mm, Normal) + 1× 220 Ω resistor
- 1× Tactile Push Button (Mute / Acknowledge) — uses `INPUT_PULLUP`
- Breadboard & jumper wires

### Pinout & Wiring Table

| Arduino Pin | Component | Series Part | Other End | Function |
| :--- | :--- | :--- | :--- | :--- |
| `D8` | Active Buzzer (`+`) | — | `GND` | Audible vigilance alarm |
| `D9` | Red LED (Anode `+`) | 220 Ω resistor | `GND` | Visual alert indicator |
| `D10` | Green LED (Anode `+`) | 220 Ω resistor | `GND` | Nominal vigilance indicator |
| `D2` | Push Button (Pin 1) | Internal `INPUT_PULLUP` | `GND` | Manual mute / reset |
| `GND` | Common Ground Rail | — | All cathodes / `-` | Shared reference ground |

### Schematic Diagram

![Arduino Uno / Nano Wiring Chart](../assets/diagrams/arduino-uno-wiring.svg)

### Schematic (ASCII)

```text
  PC (USB Serial: 'A' = Alert, 'N' = Normal)
            │
            ▼
   ┌──────────────────┐
   │  ARDUINO UNO /   │
   │      NANO        │
   │                  │
   │  D8  ────────────┼──────────► [ + Active Buzzer - ] ──────────┐
   │                  │                                            │
   │  D9  ────────────┼──[ 220Ω ]──► [ Red LED (▶|) ] ─────────────┤
   │                  │                                            │
   │  D10 ────────────┼──[ 220Ω ]──► [ Green LED (▶|) ] ───────────┤
   │                  │                                            │
   │  D2  ────────────┼──────────► [ o  Push Button  o ] ──────────┤
   │                  │                (INPUT_PULLUP)              │
   │  GND ────────────┴────────────────────────────────────────────┴── Common GND
   └──────────────────┘
```

---

## 3. Reference Circuit B — ESP32 Alert + Vibration Motor Module (3.3V Logic)

> **Warning:** ESP32 GPIOs are **3.3V max** and source **~12 mA max**. Never drive a vibration motor, relay coil, or high-current buzzer directly from an ESP32 pin—always use an NPN transistor driver (e.g., `2N2222` / `S8050`) and a flyback diode (`1N4007` or `1N4148`).

### Bill of Materials (BOM)
- 1× ESP32 DevKit V1
- 1× 3.3V–5V Active Buzzer
- 1× Small DC Vibration Motor (coin/cylindrical)
- 1× `2N2222` (or `S8050`) NPN Transistor
- 1× `1N4007` Flyback Diode
- 1× `1 kΩ` Base Resistor + 2× `220 Ω` LED Resistors
- 1× Red LED + 1× Green LED
- 1× External 5V supply (recommended if using relay/motor)

### Pinout & Wiring Table

| ESP32 Pin | Component | Driver / Protection | Return / Supply |
| :--- | :--- | :--- | :--- |
| `GPIO 25` | Active Buzzer (`+`) | `2N2222` NPN + `1 kΩ` base resistor (if > 10 mA) | `GND` |
| `GPIO 26` | Red LED (Anode) | `220 Ω` resistor | `GND` |
| `GPIO 27` | Green LED (Anode) | `220 Ω` resistor | `GND` |
| `GPIO 32` | Vibration Motor | `1 kΩ` → `2N2222` Base; `1N4007` across motor | `5V` (`VIN`) / `GND` |
| `GPIO 33` | Mute Button | `INPUT_PULLUP` | `GND` |
| `VIN` (5V) | Motor / Buzzer `+` | Regulated 5V rail only | Common `GND` |

### Schematic Diagram

![ESP32 + Vibration Motor Driver Wiring Chart](../assets/diagrams/esp32-vibration-wiring.svg)

### Motor Driver Schematic (ASCII)

```text
                      +5V (VIN / Regulated)
                       │
              ┌────────┴────────┐
              │                 │
         [Motor +]         [Diode Cathode ─►|]
         (Vib Motor)       (1N4007 Flyback)
         [Motor -]         [Diode Anode]
              │                 │
              └────────┬────────┘
                       │
                 Collector (C)
  ESP32 GPIO 32 ──[ 1kΩ ]──► Base (B)  2N2222 NPN
                 Emitter (E)
                       │
                      GND  (Common Ground with ESP32 GND)
```

---

## 4. Reference Circuit C — Raspberry Pi GPIO (Direct with `main.py`)

For running the legacy Python OpenCV prototype (`main.py`) standalone on a Raspberry Pi 4 / 5 with a USB webcam or Pi Camera Module.

### Pinout & Wiring Table (BCM Numbering)

| BCM Pin | Physical Header Pin | Component | Series / Driver | Return |
| :--- | :--- | :--- | :--- | :--- |
| `GPIO 17` | Pin `11` | Active Buzzer (3.3V) | NPN transistor driver recommended | Pin `9` (`GND`) |
| `GPIO 27` | Pin `13` | Red LED (Alert) | `330 Ω` resistor | Pin `14` (`GND`) |
| `GPIO 22` | Pin `15` | Green LED (Normal) | `330 Ω` resistor | Pin `20` (`GND`) |
| `GPIO 23` | Pin `16` | Acknowledge Button | Internal pull-up (`PUD_UP`) | Pin `14` (`GND`) |
| `5V` | Pin `2` / `4` | External Relay / Buzzer VCC | Only for 5V opto-isolated modules | Pin `6` (`GND`) |
| `USB` | USB 3.0 Port | Webcam | — | Host power |

### Schematic Diagram

![Raspberry Pi GPIO Wiring Chart](../assets/diagrams/raspberry-pi-wiring.svg)

```mermaid
flowchart TB
    CAM["USB / Pi Camera"] --> RPI["Raspberry Pi (main.py + OpenCV + MediaPipe)"]
    RPI -->|"GPIO 17 (Pin 11)"| DRV["NPN Driver"]
    DRV --> BUZ["Active Buzzer"]
    RPI -->|"GPIO 27 (Pin 13) + 330Ω"| RLED["Red Alert LED"]
    RPI -->|"GPIO 22 (Pin 15) + 330Ω"| GLED["Green Normal LED"]
    BTN["Mute Button"] -->|"GPIO 23 (Pin 16)"| RPI
```

---

## 5. Electrical Safety & Automotive Power Notes

1. **Common Ground:** Always tie microcontroller `GND` and external power supply `GND` together.
2. **Current Limiting:** Never connect LEDs directly to GPIO pins without a `220 Ω – 330 Ω` series resistor.
3. **Inductive Loads:** Always place a flyback diode (`1N4007`) across motors, relays, or solenoids (cathode stripe toward `+V`).
4. **Automotive Power:** Never power an Arduino/ESP32/Pi directly from a vehicle `12V` battery line (spikes can reach `14.8V+` or transients). Use a fused automotive `12V → 5V` DC-DC buck converter.
5. **Educational Disclaimer:** ZENITHS AI is an educational research prototype, **not** a certified automotive safety device or medical system. Never wire this prototype into vehicle ignition, braking, or steering circuits.

