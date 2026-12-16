import { bindSnowfall } from "./snowfall.js?v=pearl-green";

const stage = document.querySelector("#stage");
const video = document.querySelector("#video");
const camera = document.querySelector("#camera");
const cameraLabel = camera.querySelector("span");
const cameraMessage = document.querySelector("#camera-message");
const liveStatus = document.querySelector("#live-status");
const hostLikes = document.querySelector("#host-likes");
const followButton = document.querySelector("#follow");
const messages = document.querySelector("#messages");
const chatForm = document.querySelector("#chat-form");
const chatInput = document.querySelector("#chat-input");
const likeButton = document.querySelector("#like");
const likeCount = document.querySelector("#like-count");
const emojiButton = document.querySelector("#emoji");
const shareButton = document.querySelector("#share");
const giftButton = document.querySelector("#gift");
const giftDialog = document.querySelector("#gift-dialog");
const sendGift = document.querySelector("#send-gift");
const giftCount = document.querySelector("#gift-count");
const toast = document.querySelector("#toast");

const snowfall = { id: "snowfall", name: "Snowfall" };
bindSnowfall(stage, snowfall.id, video);
let stream = null;
let cameraRequest = 0;
let toastTimer = 0;

function showCameraMessage(message = "") {
  cameraMessage.textContent = message;
  cameraMessage.hidden = !message;
}

function announce(message) {
  clearTimeout(toastTimer);
  toast.hidden = false;
  toast.textContent = message;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 2600);
}

function stopCamera() {
  cameraRequest += 1;
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
  video.srcObject = null;
  stage.removeAttribute("data-camera");
  camera.disabled = false;
  camera.setAttribute("aria-label", "开启摄像头");
  cameraLabel.textContent = "开启摄像头";
  liveStatus.textContent = "本地预览";
}

camera.addEventListener("click", async () => {
  if (stream) {
    stopCamera();
    showCameraMessage();
    return;
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    showCameraMessage("请在 localhost 或 HTTPS 页面开启摄像头。");
    return;
  }

  const request = ++cameraRequest;
  camera.disabled = true;
  showCameraMessage("等待摄像头授权…");
  try {
    const opened = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 1280 } },
      audio: false,
    });
    if (request !== cameraRequest) {
      opened.getTracks().forEach((track) => track.stop());
      return;
    }

    stream = opened;
    opened.getVideoTracks()[0]?.addEventListener("ended", () => {
      if (stream !== opened) return;
      stopCamera();
      showCameraMessage("摄像头已断开，可以重新开启。");
    }, { once: true });
    video.srcObject = opened;
    await video.play();
    if (request !== cameraRequest) return;
    camera.disabled = false;
    stage.setAttribute("data-camera", "");
    camera.setAttribute("aria-label", "关闭摄像头");
    cameraLabel.textContent = "关闭摄像头";
    liveStatus.textContent = "摄像头预览";
    showCameraMessage();
  } catch (error) {
    if (request !== cameraRequest) return;
    stopCamera();
    if (error.name === "NotAllowedError") showCameraMessage("请允许摄像头权限后重试。");
    else showCameraMessage("摄像头启动失败，请检查设备后重试。");
  }
});

function appendMessage(author, text, isGift = false) {
  const message = document.createElement("li");
  message.className = "chat-message";
  message.toggleAttribute("data-gift", isGift);
  const avatar = document.createElement("span");
  avatar.className = "chat-avatar avatar-self";
  avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = isGift ? "❄" : "你";
  const bubble = document.createElement("span");
  bubble.className = "chat-bubble";
  const name = document.createElement("strong");
  name.textContent = author;
  const body = document.createElement("span");
  body.textContent = text;
  bubble.append(name, body);
  message.append(avatar, bubble);
  messages.append(message);
  if (messages.childElementCount > 30) messages.firstElementChild.remove();
  messages.scrollTop = messages.scrollHeight;
}

chatForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  appendMessage("你", text);
  chatInput.value = "";
});

emojiButton.addEventListener("click", () => {
  const { selectionStart, selectionEnd, maxLength, value } = chatInput;
  if (value.length - (selectionEnd - selectionStart) < maxLength) {
    chatInput.setRangeText("❄", selectionStart, selectionEnd, "end");
  }
  chatInput.focus();
});

shareButton.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(window.location.href);
    announce("已复制本地预览链接");
  } catch {
    announce("请从地址栏复制预览链接");
  }
});

followButton.addEventListener("click", () => {
  const followed = followButton.getAttribute("aria-pressed") === "false";
  followButton.setAttribute("aria-pressed", String(followed));
  followButton.textContent = followed ? "已关注" : "关注";
});

likeButton.addEventListener("click", () => {
  likeCount.textContent = Number(likeCount.textContent) + 1;
  hostLikes.textContent = `${likeCount.textContent} 次赞`;
  likeButton.setAttribute("data-liked", "");
  likeButton.classList.add("pulse");
  if (stage.querySelectorAll(".floating-like").length >= 6) return;
  const heart = document.createElement("span");
  heart.className = "floating-like";
  heart.setAttribute("aria-hidden", "true");
  heart.textContent = "♥";
  stage.append(heart);
  setTimeout(() => heart.remove(), 850);
});
likeButton.addEventListener("animationend", () => likeButton.classList.remove("pulse"));

giftButton.addEventListener("click", () => giftDialog.showModal());
giftDialog.addEventListener("click", (event) => {
  if (event.target !== giftDialog) return;
  const { left, top, right, bottom } = giftDialog.getBoundingClientRect();
  if (event.clientX < left || event.clientX > right || event.clientY < top || event.clientY > bottom) {
    giftDialog.close();
  }
});
sendGift.addEventListener("click", () => {
  giftDialog.close();
  giftCount.textContent = Number(giftCount.textContent) + 1;
  appendMessage("你", `送出了 ${snowfall.name}`, true);
  announce(`${snowfall.name} 已模拟送出`);
  stage.dispatchEvent(new CustomEvent("gift:sent", { bubbles: true, detail: { ...snowfall } }));
});

window.addEventListener("pagehide", stopCamera);
