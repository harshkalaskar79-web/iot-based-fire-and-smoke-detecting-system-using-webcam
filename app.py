from pathlib import Path
import os
import time

import cv2
import numpy as np
from flask import Flask, jsonify, render_template, request

app = Flask(__name__)
app.config["MAX_CONTENT_LENGTH"] = 8 * 1024 * 1024

BASE_DIR = Path(__file__).resolve().parent
MODEL_PATH = Path(os.getenv("YOLO_MODEL", str(BASE_DIR / "models" / "best.pt")))
CONFIDENCE = float(os.getenv("YOLO_CONFIDENCE", "0.35"))

model = None
model_error = None

try:
    from ultralytics import YOLO
    if MODEL_PATH.exists():
        model = YOLO(str(MODEL_PATH))
    else:
        model_error = f"Model weights not found: {MODEL_PATH}. Add your trained fire/smoke YOLO weights there."
except Exception as exc:
    model_error = f"YOLO could not be loaded: {exc}"


@app.route("/")
def home():
    return render_template("index.html")


@app.get("/api/status")
def status():
    return jsonify({
        "model_ready": model is not None,
        "model_path": str(MODEL_PATH),
        "message": "YOLO model ready." if model is not None else model_error,
        "confidence": CONFIDENCE,
    })


@app.post("/api/detect")
def detect():
    if model is None:
        return jsonify({
            "ok": False,
            "error": "Detection model is not configured.",
            "details": model_error,
            "detections": [],
        }), 503

    if "frame" not in request.files:
        return jsonify({"ok": False, "error": "No frame was uploaded."}), 400

    raw = request.files["frame"].read()
    arr = np.frombuffer(raw, dtype=np.uint8)
    frame = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if frame is None:
        return jsonify({"ok": False, "error": "Could not decode camera frame."}), 400

    try:
        results = model.predict(frame, conf=CONFIDENCE, verbose=False)
        found = []
        result = results[0]
        names = result.names
        if result.boxes is not None:
            for box in result.boxes:
                cls_id = int(box.cls[0].item())
                label = str(names.get(cls_id, cls_id))
                score = float(box.conf[0].item())
                xyxy = [int(v) for v in box.xyxy[0].tolist()]
                # Include only classes whose labels indicate fire or smoke.
                lower = label.lower()
                if "fire" in lower or "smoke" in lower:
                    found.append({
                        "label": label,
                        "confidence": round(score, 4),
                        "box": xyxy,
                    })
        return jsonify({
            "ok": True,
            "detections": found,
            "timestamp": time.strftime("%H:%M:%S"),
            "frame_width": int(frame.shape[1]),
            "frame_height": int(frame.shape[0]),
        })
    except Exception as exc:
        return jsonify({"ok": False, "error": f"Inference failed: {exc}"}), 500


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=5000, debug=False)
