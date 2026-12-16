import { SnowHand, readHandPose } from "./snow-grab.js?v=hand-control";
import { createSnowTree, drawSnowTree } from "./snow-tree.js?v=pearl-green";
import { loadHandTracker } from "./tracking.js?v=hand-recovery";

const snowfallDuration = 18_000;
const fadeDuration = 1_400;
const burstDuration = 1_450;
const handInterval = 1000 / 26;
const fullTurn = Math.PI * 2;

function createField(count, width, height, near = false) {
  const columns = Math.max(1, Math.round(Math.sqrt(count * width / height)));
  const rows = Math.max(1, Math.floor(count / columns));
  return Array.from({ length: rows * columns }, (_, index) => {
    const depth = near ? 0.58 + Math.random() * 0.42 : Math.random();
    const crystal = !near && depth > 0.84 && Math.random() < 0.47;
    const fluffy = near || (!crystal && depth > 0.80);
    const texture = fluffy ? "fluff" : crystal ? "crystal" : "dot";
    const size = fluffy ? 4.3 + depth * 2.7 : crystal ? 9.4 : 1.35 + depth ** 2 * 3.6;
    return {
      x: (index % columns + Math.random()) / columns,
      y: (Math.floor(index / columns) + Math.random()) / rows,
      depth,
      texture,
      size,
      drift: (Math.random() - 0.40) * 0.05,
      sway: Math.random() * fullTurn,
      near,
    };
  });
}

function createSnowSprites() {
  const dot = document.createElement("canvas");
  dot.width = dot.height = 24;
  const dotContext = dot.getContext("2d");
  const edge = dotContext.createRadialGradient(12, 12, 4, 12, 12, 12);
  edge.addColorStop(0, "#f3f9ff");
  edge.addColorStop(0.70, "#f3f9fff0");
  edge.addColorStop(1, "#f3f9ff00");
  dotContext.fillStyle = edge;
  dotContext.fillRect(0, 0, 24, 24);

  const crystal = document.createElement("canvas");
  crystal.width = crystal.height = 32;
  const crystalContext = crystal.getContext("2d");
  crystalContext.drawImage(dot, 13, 13, 6, 6);
  for (let arm = 0; arm < 6; arm += 1) {
    const angle = arm * fullTurn / 6;
    for (const distance of [5.5, 9, 12.5]) {
      const x = 16 + Math.cos(angle) * distance;
      const y = 16 + Math.sin(angle) * distance;
      crystalContext.drawImage(dot, x - 1.7, y - 1.7, 3.4, 3.4);
    }
  }

  const fluff = document.createElement("canvas");
  fluff.width = fluff.height = 32;
  const fluffContext = fluff.getContext("2d");
  for (const [x, y, radius, opacity] of [
    [16, 16, 13, 0.88],
    [11, 13, 8, 0.62],
    [21, 13.5, 8.5, 0.51],
    [17, 21, 9, 0.57],
  ]) {
    const tuft = fluffContext.createRadialGradient(x, y, 0, x, y, radius);
    tuft.addColorStop(0, `rgba(246, 251, 255, ${opacity})`);
    tuft.addColorStop(0.50, `rgba(240, 248, 255, ${opacity * 0.70})`);
    tuft.addColorStop(1, "rgba(230, 243, 255, 0)");
    fluffContext.fillStyle = tuft;
    fluffContext.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  }
  return { dot, crystal, fluff };
}

export function bindSnowfall(stage, giftId, video) {
  const layer = stage.querySelector(".snowfall");
  const canvas = layer.querySelector("canvas");
  const hint = stage.querySelector("#snow-grab-hint");
  const context = canvas.getContext("2d");
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const hand = new SnowHand();
  const cameraActive = () => stage.hasAttribute("data-camera");
  let sprites;
  let flakes = [];
  let steadyCount = 0;
  let burstStart = -Infinity;
  let width = 0;
  let height = 0;
  let frame = 0;
  let lastFrame = 0;
  let fadeTimer = 0;
  let stopTimer = 0;
  let waitingForGrab = false;
  let tree = null;
  let handTracker = null;
  let loadingHands = false;
  let handError = false;
  let handPending = false;
  let grabSession = 0;
  let handInstruction = "";
  let lastHandFrame = 0;
  let lastVideoTime = -1;

  function updateHint() {
    hint.hidden = !waitingForGrab;
    if (!waitingForGrab) return;
    let message = handInstruction || "伸出手掌控制雪花";
    if (!cameraActive()) message = "开启摄像头，用手控制雪花";
    else if (handError) message = "手部模型加载失败，请刷新后重试";
    else if (!handTracker) message = "手势识别加载中…";
    if (hint.textContent !== message) hint.textContent = message;
  }

  async function prepareHands(compatibility = false) {
    if (handTracker || loadingHands) return;
    loadingHands = true;
    handError = false;
    updateHint();
    try {
      handTracker = await loadHandTracker({ compatibility });
      lastHandFrame = performance.now();
      if (waitingForGrab) scheduleFade(snowfallDuration);
    } catch (error) {
      console.error("Hand tracking initialization failed", error);
      handError = true;
    } finally {
      loadingHands = false;
      updateHint();
    }
  }

  function draw(elapsed = 0, time = performance.now()) {
    context.clearRect(0, 0, width, height);
    const pose = hand.read(time, reducedMotion.matches);
    const forming = pose && pose.closure > 0.003 && steadyCount > 0;
    const burst = Math.max(0, 1 - Math.max(0, time - burstStart) / burstDuration);
    if (!burst || reducedMotion.matches) flakes.length = steadyCount;
    for (const [index, flake] of flakes.entries()) {
      flake.sway += elapsed * (0.63 + flake.depth * 0.72);
      const speed = 1 + burst * (flake.near ? 1.7 : 0.65);
      flake.x += elapsed * speed * (flake.drift + Math.sin(flake.sway) * 0.021);
      flake.y += elapsed * speed * (0.052 + flake.depth ** 2 * 0.15);
      if (flake.x < -0.025) flake.x = 1.025;
      if (flake.x > 1.025) flake.x = -0.025;
      if (flake.y > 1.025) {
        flake.y = -0.025;
        flake.x = Math.random();
      }

      if (forming && index < steadyCount) continue;
      const x = flake.x * width;
      const y = flake.y * height;
      const size = flake.size + (flake.near ? burst * 1.2 : 0);
      const sprite = sprites[flake.texture];
      const opacity = 0.31 + flake.depth * 0.59;
      context.globalAlpha = flake.near ? opacity * burst : opacity;
      context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
    }
    if (forming) {
      tree ??= createSnowTree();
      drawSnowTree(context, tree, flakes, steadyCount, sprites, pose, width, height, reducedMotion.matches ? 0 : time);
    }
    context.globalAlpha = 1;
  }

  function resize() {
    const bounds = stage.getBoundingClientRect();
    if (!bounds.width || !bounds.height) return;
    width = bounds.width;
    height = bounds.height;
    const scale = Math.min(devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    if (!flakes.length && !tree) return;
    draw();
  }

  function scheduleFade(duration) {
    clearTimeout(fadeTimer);
    clearTimeout(stopTimer);
    fadeTimer = setTimeout(() => {
      if (cameraActive() && performance.now() <= hand.visibleUntil) {
        scheduleFade(2600);
        return;
      }
      waitingForGrab = false;
      updateHint();
      layer.removeAttribute("data-active");
      stopTimer = setTimeout(stop, fadeDuration);
    }, duration);
  }

  async function readGrab(time) {
    if (handPending || !waitingForGrab || !handTracker || !cameraActive() || video.readyState < 2 ||
        !video.videoWidth || !video.videoHeight || video.currentTime === lastVideoTime ||
        time - lastHandFrame < handInterval) return;
    const tracker = handTracker;
    const session = grabSession;
    handPending = true;
    lastHandFrame = time;
    lastVideoTime = video.currentTime;
    let pose;
    try {
      const result = await tracker.detectForVideo(video, time);
      if (session !== grabSession || !waitingForGrab || !cameraActive()) return;
      pose = readHandPose(result, video, width, height);
    } catch (error) {
      console.error("Hand tracking stopped", error);
      tracker.close();
      handTracker = null;
      hand.reset();
      if (!tracker.compatibility && cameraActive()) {
        prepareHands(true);
      } else {
        handError = true;
        updateHint();
      }
      return;
    } finally {
      handPending = false;
    }
    const receivedAt = performance.now();
    hand.sample(pose, receivedAt, tracker.compatibility ? 460 : 220);
    handInstruction = receivedAt <= hand.visibleUntil ? "合拢聚雪 · 张开散雪" : "把手掌伸进画面";
    updateHint();
  }

  function animate(time) {
    const elapsed = lastFrame ? Math.min((time - lastFrame) / 1000, 0.05) : 0;
    lastFrame = time;
    readGrab(time);
    draw(reducedMotion.matches ? 0 : elapsed, time);
    if (reducedMotion.matches && (!waitingForGrab || !cameraActive())) {
      frame = 0;
      lastFrame = 0;
      return;
    }
    frame = requestAnimationFrame(animate);
  }

  function stop() {
    clearTimeout(fadeTimer);
    clearTimeout(stopTimer);
    cancelAnimationFrame(frame);
    frame = 0;
    lastFrame = 0;
    flakes = [];
    steadyCount = 0;
    burstStart = -Infinity;
    tree = null;
    waitingForGrab = false;
    grabSession += 1;
    handInstruction = "";
    hand.reset();
    updateHint();
    layer.removeAttribute("data-active");
    context.clearRect(0, 0, width, height);
  }

  function syncMotion() {
    if (!flakes.length && !tree) return;
    if (reducedMotion.matches) {
      cancelAnimationFrame(frame);
      frame = 0;
      lastFrame = 0;
      draw();
    }
    if (!frame && (!reducedMotion.matches || (waitingForGrab && cameraActive()))) {
      frame = requestAnimationFrame(animate);
    }
  }

  stage.addEventListener("gift:sent", (event) => {
    if (event.detail?.id !== giftId) return;
    if (!waitingForGrab) {
      tree = null;
      flakes = [];
      grabSession += 1;
      handInstruction = "";
      hand.reset();
    }
    if (!flakes.length) {
      resize();
      if (!width || !height) return;
      sprites ??= createSnowSprites();
      const count = Math.min(210, Math.max(75, Math.round(width * height / 1470)));
      flakes = createField(count, width, height);
      steadyCount = flakes.length;
    }
    if (!reducedMotion.matches) {
      burstStart = performance.now();
      flakes.length = steadyCount;
      const nearCount = Math.min(62, Math.max(32, Math.round(steadyCount * 0.34)));
      flakes.push(...createField(nearCount, width, height, true));
    }
    draw();
    layer.setAttribute("data-active", "");
    waitingForGrab = true;
    if (cameraActive()) prepareHands();
    updateHint();
    syncMotion();
    scheduleFade(snowfallDuration);
  });

  new ResizeObserver(() => { if (flakes.length || tree) resize(); }).observe(stage);
  new MutationObserver(() => {
    grabSession += 1;
    handInstruction = "";
    if (!cameraActive()) hand.visibleUntil = -Infinity;
    lastVideoTime = -1;
    if (cameraActive()) prepareHands();
    updateHint();
    if (reducedMotion.matches) syncMotion();
  }).observe(stage, { attributes: true, attributeFilter: ["data-camera"] });
  reducedMotion.addEventListener("change", syncMotion);
  window.addEventListener("pagehide", stop);
}
