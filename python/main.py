
import cv2
import mediapipe as mp
import numpy as np
import time
import joblib
import os

from sklearn.ensemble import RandomForestClassifier

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
MODEL_DIR = os.path.join(BASE_DIR, "model")
MODEL_PATH = os.path.join(MODEL_DIR, "alert_ai_model.pkl")
os.makedirs(MODEL_DIR, exist_ok=True)

mp_face = mp.solutions.face_mesh

# Eye landmark groups
LEFT_EYE = [33, 160, 158, 133, 153, 144]
RIGHT_EYE = [362, 385, 387, 263, 373, 380]


def distance(a, b):
    return np.linalg.norm(np.array(a) - np.array(b))


def eye_ratio(points, ids):
    a, b, c, d, e, f = [points[i] for i in ids]
    return (
        distance(b, f) + distance(c, e)
    ) / (2 * distance(a, d) + 1e-6)


def extract_features(points):
    left = eye_ratio(points, LEFT_EYE)
    right = eye_ratio(points, RIGHT_EYE)

    ear = (left + right) / 2

    # Approximate horizontal face orientation
    nose = points[1][0]
    left_side = points[33][0]
    right_side = points[263][0]

    ratio = (nose - left_side) / (
        right_side - left_side + 1e-6
    )

    return [ear, ratio]


def train_model():
    print("\nALERT AI TRAINING")
    print("Collect samples by following the instructions.")

    features = []
    labels = []

    cap = cv2.VideoCapture(0)

    if not cap.isOpened():
        print("Camera not available.")
        return

    categories = [
        ("NORMAL", 0),
        ("EYES CLOSED", 1),
        ("LOOK LEFT", 2),
        ("LOOK RIGHT", 3)
    ]

    with mp_face.FaceMesh(
        max_num_faces=1,
        refine_landmarks=True,
        min_detection_confidence=0.5
    ) as face_mesh:

        for name, label in categories:
            print("\nPrepare:", name)
            input("Press ENTER when ready...")

            collected = 0

            failed_reads = 0
            while collected < 30:
                success, frame = cap.read()

                if not success:
                    failed_reads += 1
                    if failed_reads >= 30:
                        cap.release()
                        cv2.destroyAllWindows()
                        print("Camera disconnected during training.")
                        return
                    continue
                failed_reads = 0

                rgb = cv2.cvtColor(
                    frame, cv2.COLOR_BGR2RGB
                )

                result = face_mesh.process(rgb)

                if result.multi_face_landmarks:
                    points = [
                        (p.x, p.y)
                        for p in result.multi_face_landmarks[0].landmark
                    ]

                    feature = extract_features(points)

                    features.append(feature)
                    labels.append(label)
                    collected += 1

                cv2.putText(
                    frame,
                    f"{name}: {collected}/30",
                    (20, 40),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    1,
                    (0, 255, 0),
                    2
                )

                cv2.imshow("ALERT AI TRAINING", frame)

                if cv2.waitKey(1) & 0xFF == ord("q"):
                    cap.release()
                    cv2.destroyAllWindows()
                    print("Training cancelled.")
                    return

    cap.release()
    cv2.destroyAllWindows()

    if len(features) < 20:
        print("Not enough samples.")
        return

    classifier = RandomForestClassifier(
        n_estimators=100,
        random_state=42
    )

    classifier.fit(features, labels)

    joblib.dump(classifier, MODEL_PATH)

    print("\nMODEL TRAINED AND SAVED!")
    print("Location:", MODEL_PATH)


def run_detection():
    if not os.path.exists(MODEL_PATH):
        print("Train the model first using option 1.")
        return

    classifier = joblib.load(MODEL_PATH)

    cap = cv2.VideoCapture(0)

    if not cap.isOpened():
        print("Camera not available.")
        return

    labels = {
        0: "NORMAL",
        1: "EYES CLOSED",
        2: "LOOK LEFT",
        3: "LOOK RIGHT"
    }

    with mp_face.FaceMesh(
        max_num_faces=1,
        refine_landmarks=True
    ) as face_mesh:

        while True:
            success, frame = cap.read()

            if not success:
                break

            rgb = cv2.cvtColor(
                frame, cv2.COLOR_BGR2RGB
            )

            result = face_mesh.process(rgb)

            prediction = "NO FACE"

            if result.multi_face_landmarks:
                points = [
                    (p.x, p.y)
                    for p in result.multi_face_landmarks[0].landmark
                ]

                features = extract_features(points)
                output = classifier.predict([features])[0]

                prediction = labels[output]

            cv2.putText(
                frame,
                prediction,
                (20, 40),
                cv2.FONT_HERSHEY_SIMPLEX,
                1,
                (0, 255, 0),
                2
            )

            cv2.imshow("ALERT AI", frame)

            if cv2.waitKey(1) & 0xFF == ord("q"):
                break

    cap.release()
    cv2.destroyAllWindows()


def menu():
    while True:
        print("\n========================")
        print("       ALERT AI")
        print("========================")
        print("1. Train Model")
        print("2. Run Detection")
        print("3. Exit")

        choice = input("Choose: ")

        if choice == "1":
            train_model()

        elif choice == "2":
            run_detection()

        elif choice == "3":
            break

        else:
            print("Invalid option.")


if __name__ == "__main__":
    menu()
