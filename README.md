# FireWatch AI — Fire & Smoke Detection Website

A local Flask website with laptop webcam preview and an API endpoint for a trained YOLO fire/smoke model.

## Requirements
- Windows 10/11, macOS, or Linux
- Python 3.10–3.12 recommended
- Internet connection for the first package installation
- A compatible trained YOLO model file that detects classes named with `fire` and/or `smoke`

## Start on Windows
1. Extract this ZIP.
2. Open the extracted folder.
3. Double-click `start_windows.bat`.
4. Wait for installation to finish; the browser should open at `http://127.0.0.1:5000`.

Or run in Command Prompt from this folder:
```bat
python -m venv .venv
.venv\Scripts\activate
python -m pip install --upgrade pip
pip install -r requirements.txt
python app.py
```
Then open http://127.0.0.1:5000.

## Start on macOS/Linux
```bash
chmod +x start_unix.sh
./start_unix.sh
```

## Enable actual AI detection
The website starts without model weights, but only shows the webcam preview until a trained model is provided.

1. Create a folder named `models` in the project folder.
2. Copy your trained YOLO weights into it and name the file `best.pt`.
3. Restart the server.

Expected path: `models/best.pt`

The model should be trained for fire/smoke and class labels should include `fire` and/or `smoke` (case-insensitive). General COCO YOLO weights do not detect fire or smoke.

Optional environment variables:
- `YOLO_MODEL`: full path to a different weights file
- `YOLO_CONFIDENCE`: confidence threshold, default `0.35`

## Notes
- Camera access is intended for localhost.
- Stop the camera before closing the page.
- This is an educational prototype, not a certified fire alarm or life-safety system.
