"""ZENITHS AI — ESP32-CAM Detection Server Bridge

Reads frames from the ESP32-CAM MJPEG stream (or a local webcam for testing),
runs MediaPipe FaceMesh (468 landmarks) with the exact EAR & Head Yaw math
used in the web app, applies a temporal debounce timer, and sends JSON alerts
to the main ESP32 Audio Node (which drives the Bluetooth A2DP speaker).

Example:
    python server/detection_server.py \
        --cam-url http://192.168.1.50/stream \
        --esp-url http://192.168.1.60/api/alert \
        --show
"""

import argparse
import json
import sys
import time
import urllib.error
import urllib.request

import cv2
import mediapipe as mp
import numpy as np

LEFT_EYE = [33, 160, 158, 133, 153, 144]
RIGHT_EYE = [362, 385, 387, 263, 373, 380]


def distance(a, b) -> float:
    return float(np.linalg.norm(np.array(a) - np.array(b)))


def eye_ratio(points, ids) -> float:
    a, b, c, d, e, f = [points[i] for i in ids]
    return (distance(b, f) + distance(c, e)) / (2.0 * distance(a, d) + 1e-6)


def compute_metrics(points) -> tuple[float, float]:
    ear = (eye_ratio(points, LEFT_EYE) + eye_ratio(points, RIGHT_EYE)) / 2.0
    nose_x = points[1][0]
    left_x = points[33][0]
    right_x = points[263][0]
    yaw_ratio = (nose_x - left_x) / (right_x - left_x + 1e-6)
    return ear, yaw_ratio


def send_alert(esp_url: str, state: str, reason: str, duration: float, message: str) -> None:
    payload = json.dumps({
        "state": state,
        "reason": reason,
        "duration": round(duration, 2),
        "message": message,
    }).encode("utf-8")
    req = urllib.request.Request(
        esp_url,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=2.0) as resp:
            resp.read()
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        print(f"[WARN] Could not reach ESP32 at {esp_url}: {exc}")


def main() -> int:
    parser = argparse.ArgumentParser(description="ZENITHS AI ESP32-CAM Detection Server")
    parser.add_argument("--cam-url", default="0", help="ESP32-CAM MJPEG URL or webcam index (default: 0)")
    parser.add_argument("--esp-url", required=True, help="Main ESP32 alert endpoint, e.g. http://192.168.1.60/api/alert")
    parser.add_argument("--ear-threshold", type=float, default=0.20, help="Eye closure EAR threshold")
    parser.add_argument("--yaw-left", type=float, default=0.40, help="Lower yaw ratio threshold")
    parser.add_argument("--yaw-right", type=float, default=0.60, help="Upper yaw ratio threshold")
    parser.add_argument("--alert-duration", type=float, default=3.0, help="Debounce seconds before alerting")
    parser.add_argument("--show", action="store_true", help="Display annotated OpenCV preview window")
    args = parser.parse_args()

    source = int(args.cam_url) if args.cam_url.isdigit() else args.cam_url
    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        print(f"[ERROR] Could not open camera source: {args.cam_url}")
        return 1

    print(f"[INFO] Streaming from {args.cam_url} -> Alerting {args.esp_url}")

    mp_face = mp.solutions.face_mesh
    eye_start = None
    head_start = None
    active_state = "NORMAL"

    with mp_face.FaceMesh(
        max_num_faces=1,
        refine_landmarks=True,
        min_detection_confidence=0.5,
        min_tracking_confidence=0.5,
    ) as face_mesh:
        try:
            while True:
                ok, frame = cap.read()
                if not ok:
                    print("[WARN] Frame grab failed, retrying...")
                    time.sleep(0.2)
                    continue

                rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                result = face_mesh.process(rgb)
                now = time.monotonic()

                next_state = "NORMAL"
                reason = "NONE"
                elapsed = 0.0
                label = "NO FACE"

                if result.multi_face_landmarks:
                    pts = [(p.x, p.y) for p in result.multi_face_landmarks[0].landmark]
                    ear, yaw = compute_metrics(pts)
                    label = f"EAR:{ear:.2f} YAW:{yaw:.2f}"

                    if ear < args.ear_threshold:
                        eye_start = eye_start or now
                        if now - eye_start >= args.alert_duration:
                            next_state = "DROWSY"
                            reason = "EYES_CLOSED"
                            elapsed = now - eye_start
                    else:
                        eye_start = None

                    if yaw < args.yaw_left or yaw > args.yaw_right:
                        head_start = head_start or now
                        if next_state == "NORMAL" and (now - head_start >= args.alert_duration):
                            next_state = "DISTRACTED"
                            reason = "LOOK_RIGHT" if yaw < args.yaw_left else "LOOK_LEFT"
                            elapsed = now - head_start
                    else:
                        head_start = None
                else:
                    eye_start = None
                    head_start = None

                if next_state != active_state:
                    active_state = next_state
                    msg = (
                        "Wake up! Eyes closed detected." if next_state == "DROWSY"
                        else "Stay alert! Eyes on the road." if next_state == "DISTRACTED"
                        else "Nominal vigilance"
                    )
                    print(f"[STATE] {active_state} ({reason})")
                    send_alert(args.esp_url, active_state, reason, elapsed, msg)

                if args.show:
                    color = (0, 200, 0) if active_state == "NORMAL" else (0, 0, 255)
                    cv2.putText(frame, f"{active_state} | {label}", (16, 36), cv2.FONT_HERSHEY_SIMPLEX, 0.8, color, 2)
                    cv2.imshow("ZENITHS AI — Server Preview", frame)
                    if cv2.waitKey(1) & 0xFF == ord("q"):
                        break
        except KeyboardInterrupt:
            pass
        finally:
            send_alert(args.esp_url, "NORMAL", "SHUTDOWN", 0.0, "Server stopped")
            cap.release()
            cv2.destroyAllWindows()

    return 0


if __name__ == "__main__":
    sys.exit(main())
