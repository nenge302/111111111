const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const midpoint = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

async function videoTrackingRuntime() {
  const runtime = await import("./vendor/vision_bundle.mjs");
  const wasm = new URL("./vendor/wasm", import.meta.url).href;
  const vision = await runtime.FilesetResolver.forVisionTasks(wasm);
  const create = (Landmarker, filename, { baseOptions, ...options }) => Landmarker.createFromOptions(vision, {
    baseOptions: { modelAssetPath: new URL(`./vendor/${filename}`, import.meta.url).href, ...baseOptions },
    runningMode: "VIDEO",
    ...options,
  });
  return { runtime, create };
}

async function loadMediaPipeHandTracker() {
  const { runtime, create } = await videoTrackingRuntime();
  const sample = document.createElement("canvas");
  sample.width = sample.height = 64;
  const canvases = [undefined, document.createElement("canvas")];
  let failure;
  for (const canvas of canvases) {
    let tracker;
    try {
      tracker = await create(runtime.HandLandmarker, "hand_landmarker.task", {
        baseOptions: { delegate: "CPU" },
        numHands: 1,
        canvas,
      });
      tracker.detectForVideo(sample, 0);
      return tracker;
    } catch (error) {
      failure = error;
      tracker?.close();
    }
  }
  throw failure;
}

export async function loadHandTracker({ compatibility = false } = {}) {
  if (!compatibility) {
    try {
      return await loadMediaPipeHandTracker();
    } catch (error) {
      console.warn("MediaPipe hand tracking could not start", error);
    }
  }
  const { loadHandTrackerFallback } = await import("./hand-tracker-fallback.js");
  return loadHandTrackerFallback();
}

export async function loadTrackers() {
  const { runtime, create } = await videoTrackingRuntime();
  const { FaceLandmarker, HandLandmarker, ImageSegmenter } = runtime;
  const results = await Promise.allSettled([
    create(FaceLandmarker, "face_landmarker.task", { numFaces: 1, outputFaceBlendshapes: true }),
    create(HandLandmarker, "hand_landmarker.task", { numHands: 1 }),
    create(ImageSegmenter, "selfie_segmenter.tflite", { outputCategoryMask: false, outputConfidenceMasks: true }),
  ]);
  const failure = results.find((result) => result.status === "rejected");
  if (failure) {
    for (const result of results) {
      if (result.status === "fulfilled") result.value.close();
    }
    throw failure.reason;
  }
  return { face: results[0].value, hand: results[1].value, segmenter: results[2].value };
}

export class BreathDetector {
  eyeBaseline = null;
  startedAt = null;
  lastFrame = null;

  reset(clearBaseline = false) {
    this.startedAt = null;
    this.lastFrame = null;
    if (clearBaseline) this.eyeBaseline = null;
  }

  sample(result, now, waiting) {
    const face = result.faceLandmarks[0];
    if (!face) {
      this.reset();
      return { state: "no-face" };
    }

    const eyes = distance(face[33], face[263]);
    const visible = eyes > 0.075 && face[1].x > 0.10 && face[1].x < 0.90;
    if (!visible) {
      this.reset();
      return { state: "far" };
    }

    const shapes = result.faceBlendshapes?.[0]?.categories ?? [];
    const score = (name) => shapes.find((category) => category.categoryName === name)?.score ?? 0;
    const pucker = score("mouthPucker");
    const funnel = score("mouthFunnel");
    const jaw = score("jawOpen");
    const smile = Math.max(score("mouthSmileLeft"), score("mouthSmileRight"));
    const opening = distance(face[13], face[14]);
    const width = distance(face[61], face[291]);
    const roundOpening = opening > eyes * 0.043 && opening > width * 0.12 && width < eyes * 0.68;

    if (!waiting && pucker < 0.24 && funnel < 0.24 && jaw < 0.25) {
      this.eyeBaseline = this.eyeBaseline === null ? eyes : this.eyeBaseline * 0.89 + eyes * 0.11;
    }

    const leanedIn = this.eyeBaseline === null ? eyes > 0.15 : eyes > this.eyeBaseline * 1.07;
    const rounded = smile < 0.42 && jaw < 0.72 &&
      ((pucker > 0.50 && (roundOpening || funnel > 0.20)) ||
       (roundOpening && (funnel > 0.43 || (leanedIn && (pucker > 0.26 || funnel > 0.27)))));

    if (!waiting || !rounded) {
      this.reset();
      return { state: "ready", leanedIn };
    }

    if (this.lastFrame === null || now - this.lastFrame > 260) this.startedAt = now;
    this.lastFrame = now;
    const held = now - this.startedAt;
    if (held < (leanedIn ? 200 : 300)) return { state: "holding" };

    const mouth = midpoint(face[13], face[14]);
    this.reset();
    return { state: "breath", mouth: { x: 1 - mouth.x, y: mouth.y } };
  }
}

export function getHandGesture(result) {
  const points = result.landmarks[0];
  if (!points) return null;

  function extended(base) {
    const [mcp, pip, dip, tip] = points.slice(base, base + 4);
    const direct = distance(mcp, tip);
    const chain = distance(mcp, pip) + distance(pip, dip) + distance(dip, tip);
    return direct > chain * 0.87 && distance(points[0], tip) > distance(points[0], pip) * 1.08;
  }

  const index = extended(5);
  const middle = extended(9);
  const ring = extended(13);
  const little = extended(17);
  if (!index) return null;

  const kind = middle && (ring || little) ? "palm" : "finger";
  if (kind === "finger" && (middle || ring || little)) return null;

  const point = kind === "palm" ? midpoint(points[0], points[9]) : points[8];
  return { kind, x: 1 - point.x, y: point.y };
}
