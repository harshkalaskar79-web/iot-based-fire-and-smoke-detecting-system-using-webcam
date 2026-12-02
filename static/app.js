const video = document.getElementById("video");
const canvas = document.getElementById("overlay");
const ctx = canvas.getContext("2d");
const startBtn = document.getElementById("startBtn");
const stopBtn = document.getElementById("stopBtn");
const placeholder = document.getElementById("videoPlaceholder");
const liveLabel = document.getElementById("liveLabel");
const notice = document.getElementById("notice");
const historyList = document.getElementById("history");
let stream = null, timer = null, busy = false, modelReady = false;
let previousAlert = false, fireCount = 0, smokeCount = 0, history = [];

async function checkStatus() {
  const dot = document.getElementById("statusDot");
  const label = document.getElementById("modelStatus");
  try {
    const r = await fetch("/api/status");
    const data = await r.json();
    modelReady = data.model_ready;
    label.textContent = modelReady ? "AI model ready" : "Model not configured";
    dot.style.background = modelReady ? "#65d6a1" : "#e2a84b";
    document.getElementById("setupNotice").style.display = modelReady ? "none" : "flex";
    notice.textContent = modelReady ? "AI detection is active while the camera is running." : "Camera preview is available. Add trained YOLO weights to enable AI detection.";
  } catch {
    label.textContent = "Server unavailable";
    dot.style.background = "#e25d65";
  }
}
checkStatus();

startBtn.addEventListener("click", async () => {
  try {
    stream = await navigator.mediaDevices.getUserMedia({video: {facingMode:"environment"}, audio:false});
    video.srcObject = stream;
    await video.play();
    video.style.display = "block";
    placeholder.style.display = "none";
    liveLabel.style.display = "block";
    document.getElementById("cameraBadge").textContent = "Camera on";
    startBtn.disabled = true;
    stopBtn.disabled = false;
    resizeCanvas();
    timer = setInterval(sendFrame, 800);
    notice.textContent = modelReady ? "Monitoring live camera frames." : "Camera is running, but AI detection is disabled until model weights are added.";
  } catch (err) {
    notice.textContent = "Could not access the camera. Check browser permission and ensure you are using localhost.";
  }
});
stopBtn.addEventListener("click", stopCamera);
window.addEventListener("resize", resizeCanvas);
document.getElementById("clearBtn").addEventListener("click", () => {history=[];renderHistory();});

function stopCamera() {
  if (timer) clearInterval(timer);
  timer = null;
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
  video.srcObject = null;
  video.style.display = "none";
  placeholder.style.display = "flex";
  liveLabel.style.display = "none";
  document.getElementById("cameraBadge").textContent = "Camera off";
  startBtn.disabled = false;
  stopBtn.disabled = true;
  ctx.clearRect(0,0,canvas.width,canvas.height);
  setAlert(false, "Camera stopped.");
}
function resizeCanvas() {
  if (!video.videoWidth) return;
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
}
async function sendFrame() {
  if (!modelReady || busy || !stream || video.readyState < 2) return;
  busy = true;
  try {
    const snap = document.createElement("canvas");
    const maxW = 640, scale = Math.min(1, maxW/video.videoWidth);
    snap.width = Math.round(video.videoWidth*scale);
    snap.height = Math.round(video.videoHeight*scale);
    snap.getContext("2d").drawImage(video,0,0,snap.width,snap.height);
    const blob = await new Promise(resolve => snap.toBlob(resolve,"image/jpeg",0.75));
    const form = new FormData(); form.append("frame",blob,"frame.jpg");
    const response = await fetch("/api/detect",{method:"POST",body:form});
    const data = await response.json();
    if (!response.ok || !data.ok) {notice.textContent = data.details || data.error || "Detection request failed."; return;}
    drawDetections(data.detections, data.frame_width, data.frame_height);
  } catch (e) {
    notice.textContent = "Could not reach the detection server.";
  } finally {busy = false;}
}
function drawDetections(items, sourceW, sourceH) {
  ctx.clearRect(0,0,canvas.width,canvas.height);
  let fire = 0, smoke = 0;
  items.forEach(d => {
    const [x1,y1,x2,y2] = d.box;
    const sx = canvas.width/sourceW, sy = canvas.height/sourceH;
    const x=x1*sx,y=y1*sy,w=(x2-x1)*sx,h=(y2-y1)*sy;
    const isFire = d.label.toLowerCase().includes("fire");
    if (isFire) fire++; else smoke++;
    ctx.strokeStyle = isFire ? "#ff565e" : "#ffc857";
    ctx.lineWidth = Math.max(2,canvas.width/400);
    ctx.strokeRect(x,y,w,h);
    const label = `${d.label} ${(d.confidence*100).toFixed(0)}%`;
    ctx.font = "bold 14px sans-serif";
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillRect(x,Math.max(0,y-23),tw+12,23);
    ctx.fillStyle = "#101622";
    ctx.fillText(label,x+6,Math.max(16,y-7));
  });
  document.getElementById("fireCount").textContent = fire;
  document.getElementById("smokeCount").textContent = smoke;
  const active = fire+smoke > 0;
  setAlert(active, active ? `${fire} fire, ${smoke} smoke detection(s) in current frame.` : "No fire or smoke detected in the current frame.");
  if (active) {
    const now = new Date().toLocaleTimeString();
    history.unshift({time:now, label:items.map(d=>d.label).join(", "), count:items.length});
    history = history.slice(0,10); renderHistory();
    if (!previousAlert && document.getElementById("soundToggle").checked) beep();
  }
  previousAlert = active;
}
function setAlert(active, message) {
  const card = document.getElementById("alertCard");
  card.classList.toggle("danger",active);
  document.getElementById("alertTitle").textContent = active ? "Fire / smoke detected" : "No active alert";
  document.getElementById("alertText").textContent = message;
}
function renderHistory() {
  historyList.innerHTML = "";
  if (!history.length) {historyList.innerHTML = '<li class="empty">No detections recorded.</li>';return;}
  history.forEach(item => {
    const li = document.createElement("li");
    const left = document.createElement("span"), right = document.createElement("span");
    left.textContent = `${item.time} · ${item.label}`;
    right.textContent = `${item.count} box(es)`;
    li.append(left,right); historyList.append(li);
  });
}
function beep() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    const audio = new AudioCtx(), osc = audio.createOscillator(), gain = audio.createGain();
    osc.type = "sine"; osc.frequency.value = 880; gain.gain.value = 0.12;
    osc.connect(gain); gain.connect(audio.destination); osc.start();
    setTimeout(()=>{osc.stop();audio.close();},350);
  } catch {}
}
