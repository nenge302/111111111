import { Glass } from "./glass.js";
import { Presenter } from "./presenter.js";
import { BreathDetector, getHandGesture, loadTrackers } from "./tracking.js";

const stage = document.querySelector("#stage");
const cameraButton = document.querySelector("#camera");
const giftButton = document.querySelector("#gift");
const cameraStatus = document.querySelector("#camera-status");
const cameraState = document.querySelector("#camera-state");
const phaseStatus = document.querySelector("#phase-status");
const video = document.querySelector("#video");
const presenter = new Presenter(document.querySelector("#presenter"), stage);
const glass = new Glass(document.querySelector("#fog"), document.querySelector("#drops"), document.querySelector("#cursor"));
const breath = new BreathDetector();

const maxQueue = 4;
const revealDuration = 650;
const fadeDuration = 2100;
const drawingDuration = 24_000;
const drawingGrace = 8_000;
const holdAfterDrawing = 4300;
const handInterval = 1000 / 24;
const faceInterval = 1000 / 16;

let phase = "idle";
let deadline = 0;
let queuedGifts = 0;
let drawingStarted = 0;
let lastStroke = null;
let stream = null;
let trackers = null;
let trackerPromise = null;
let lastVideoTime = -1;
let lastInference = 0;
let cameraEpoch = 0;

new ResizeObserver(([entry]) => {
  const { width, height } = entry.contentRect;
  if (!width || !height) return;
  const scale = Math.min(1, 850 / Math.max(width, height));
  presenter.resize(width, height);
  glass.resize(Math.round(width * scale), Math.round(height * scale), phase === "drawing" || phase === "fading");
}).observe(stage);

function informCamera(message, error = false) {
  cameraStatus.textContent = message;
  cameraStatus.toggleAttribute("data-error", error);
}

function describePhase(message) {
  if (phaseStatus.textContent !== message) phaseStatus.textContent = message;
}

function changePhase(next, message) {
  phase = next;
  stage.dataset.phase = next;
  describePhase(message);
  lastInference = 0;
  lastVideoTime = -1;
}

function waitingMessage() {
  if (!stream) return "开启摄像头，向玻璃哈气";
  if (!trackers) return "正在加载动作识别";
  return "靠近镜头，拢圆嘴唇哈气";
}

function updateGiftButton() {
  giftButton.querySelector("span").textContent = queuedGifts ? `模拟送礼 · 待播放 ${queuedGifts}` : "模拟送礼";
  giftButton.disabled = queuedGifts >= maxQueue;
}

function beginGift(now) {
  glass.reset();
  breath.reset();
  deadline = now + revealDuration;
  changePhase("reveal", "圣诞布景已送达");
}

giftButton.addEventListener("click", () => {
  if (phase === "idle") beginGift(performance.now());
  else if (queuedGifts < maxQueue) queuedGifts += 1;
  updateGiftButton();
});

function stopCamera() {
  cameraEpoch += 1;
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
  stage.removeAttribute("data-camera");
  cameraState.textContent = "摄像头关闭";
  presenter.reset();
  cameraButton.querySelector("span").textContent = "开启摄像头";
  cameraButton.disabled = false;
  glass.endStroke();
  breath.reset(true);
  lastVideoTime = -1;
  if (phase === "idle") describePhase("开启摄像头进入直播画面");
  if (phase === "waiting") describePhase(waitingMessage());
  if (phase === "drawing") describePhase("重新开启摄像头可继续");
}

cameraButton.addEventListener("click", async () => {
  if (stream) {
    stopCamera();
    informCamera("摄像头已关闭");
    return;
  }

  const startedAt = ++cameraEpoch;
  cameraButton.disabled = true;
  informCamera("正在请求摄像头权限");
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error("请通过 localhost 或 HTTPS 打开网页。");
    }
    const nextStream = await navigator.mediaDevices.getUserMedia({
      audio: false,
      video: { facingMode: "user", width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    });
    if (cameraEpoch !== startedAt) {
      nextStream.getTracks().forEach((track) => track.stop());
      return;
    }
    stream = nextStream;
    stream.getVideoTracks()[0]?.addEventListener("ended", () => {
      if (stream !== nextStream) return;
      stopCamera();
      informCamera("摄像头已断开，可以重新开启。", true);
    }, { once: true });
    video.srcObject = stream;
    await video.play();
    if (cameraEpoch !== startedAt) return;
    stage.setAttribute("data-camera", "");
    cameraState.textContent = "直播预览";
    cameraButton.querySelector("span").textContent = "关闭摄像头";
    cameraButton.disabled = false;

    if (!trackers) {
      informCamera("正在加载本地人物分割与动作识别");
      if (phase === "waiting") describePhase(waitingMessage());
      trackerPromise ??= loadTrackers().catch((error) => {
        trackerPromise = null;
        throw error;
      });
      trackers = await trackerPromise;
    }
    if (cameraEpoch !== startedAt) return;
    informCamera("摄像头已开启 · 画面在本机处理");
    if (phase === "idle") describePhase("送出礼物，切换圣诞布景");
    if (phase === "waiting") describePhase(waitingMessage());
    if (phase === "drawing") describePhase("伸食指画画，张开手掌擦雾");
  } catch (error) {
    if (cameraEpoch !== startedAt) return;
    console.error(error);
    const wasOpen = Boolean(stream);
    stopCamera();
    if (wasOpen) informCamera("摄像头或识别模型启动失败，请重新开启。", true);
    else if (error.name === "NotAllowedError") informCamera("未获得摄像头权限。请在浏览器地址栏允许后重试。", true);
    else if (error.name === "NotFoundError" || error.name === "NotReadableError") informCamera("摄像头不可用或正被占用，请检查后重试。", true);
    else informCamera(error.message || "启动失败，请重试。", true);
  }
});

function checkFace(now) {
  const face = trackers.face.detectForVideo(video, now);
  const result = breath.sample(face, now, phase === "waiting");
  if (phase !== "waiting") return;

  if (result.state === "breath") {
    glass.mistAt(presenter.mapPoint(result.mouth, video));
    drawingStarted = now;
    lastStroke = null;
    deadline = now + drawingDuration;
    changePhase("drawing", "伸食指画画，张开手掌擦雾");
  } else if (result.state === "holding") {
    describePhase("保持一下，让玻璃起雾");
  } else if (result.state === "no-face" || result.state === "far") {
    describePhase("让脸进入镜头，再靠近一点");
  } else {
    describePhase(waitingMessage());
  }
}

function checkHand(now) {
  const gesture = getHandGesture(trackers.hand.detectForVideo(video, now));
  if (glass.stroke(gesture && presenter.mapPoint(gesture, video), now)) lastStroke = now;
}

function recoverTracking(error) {
  console.error(error);
  for (const tracker of Object.values(trackers)) tracker.close();
  trackers = null;
  trackerPromise = null;
  stopCamera();
  informCamera("画面处理已中断，请重新开启摄像头。", true);
}

function runInference(now) {
  if (!stream || !trackers || video.readyState < 2 || video.currentTime === lastVideoTime) return;
  if (phase !== "drawing" && phase !== "waiting" && phase !== "idle") return;
  const interval = phase === "drawing" ? handInterval : faceInterval;
  if (now - lastInference < interval) return;
  lastInference = now;
  lastVideoTime = video.currentTime;
  try {
    if (phase === "drawing") checkHand(now);
    else checkFace(now);
  } catch (error) {
    recoverTracking(error);
  }
}

function tick(now) {
  if (phase === "reveal" && now >= deadline) changePhase("waiting", waitingMessage());
  if (phase === "drawing") {
    const leftAfterStroke = lastStroke !== null && now - drawingStarted >= drawingGrace &&
      now - lastStroke >= holdAfterDrawing && glass.cursor.hidden;
    if (now >= deadline || leftAfterStroke) {
      glass.endStroke();
      deadline = now + fadeDuration;
      changePhase("fading", "雾正在散去");
    }
  }
  if (phase === "fading" && now >= deadline) {
    if (queuedGifts > 0) {
      queuedGifts -= 1;
      updateGiftButton();
      beginGift(now);
    } else {
      glass.reset();
      presenter.reset();
      changePhase("idle", stream ? "送出礼物，切换圣诞布景" : "开启摄像头进入直播画面");
    }
  }
  runInference(now);
  if (phase !== "idle" && stream && trackers) {
    try {
      presenter.render(video, trackers.segmenter, now);
    } catch (error) {
      recoverTracking(error);
    }
  }
  if (phase === "drawing" || phase === "fading") glass.renderDrops(now);
  requestAnimationFrame(tick);
}

window.addEventListener("pagehide", stopCamera);
requestAnimationFrame(tick);
