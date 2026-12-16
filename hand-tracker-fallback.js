const assetDirectory = new URL("./vendor/hand-cpu/", import.meta.url);
const asset = (filename) => new URL(filename, assetDirectory).href;

function loadScript(filename) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = asset(filename);
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      reject(new Error(`Could not load ${filename}`));
    };
    document.head.append(script);
  });
}

export async function loadHandTrackerFallback() {
  if (!globalThis.tf) await loadScript("tf.min.js");
  const { tf } = globalThis;
  if (!globalThis.handPoseDetection) await loadScript("hand-pose-detection.min.js");
  const { handPoseDetection } = globalThis;
  try {
    if (!tf.wasm) await loadScript("backend-wasm.min.js");
    tf.wasm.setWasmPaths(assetDirectory.href);
    if (!await tf.setBackend("wasm")) throw new Error("TensorFlow.js WASM is unavailable");
    await tf.ready();
  } catch (error) {
    console.warn("Hand tracking WASM backend could not start", error);
    await tf.setBackend("cpu");
    await tf.ready();
  }

  const input = document.createElement("canvas");
  input.width = input.height = 96;
  const context = input.getContext("2d");
  const detector = await handPoseDetection.createDetector(handPoseDetection.SupportedModels.MediaPipeHands, {
    runtime: "tfjs",
    modelType: "lite",
    maxHands: 1,
    detectorModelUrl: asset("detector/model.json"),
    landmarkModelUrl: asset("landmark/model.json"),
  });
  try {
    await detector.estimateHands(input);
  } catch (error) {
    // Some embedded browsers can initialize WASM but cannot execute the graph.
    if (tf.getBackend() === "cpu") {
      detector.dispose();
      throw error;
    }
    await tf.setBackend("cpu");
    await tf.ready();
    try {
      await detector.estimateHands(input);
    } catch (cpuError) {
      detector.dispose();
      throw cpuError;
    }
  }

  return {
    compatibility: true,
    async detectForVideo(video) {
      const scale = Math.min(1, 416 / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      if (input.width !== width || input.height !== height) {
        input.width = width;
        input.height = height;
      }
      context.drawImage(video, 0, 0, width, height);
      const hands = await detector.estimateHands(input);
      return {
        landmarks: hands.map(({ keypoints }) => keypoints.map(({ x, y, z }) => ({
          x: x / width, y: y / height, z: (z ?? 0) / width,
        }))),
        worldLandmarks: hands.map((hand) => hand.keypoints3D),
      };
    },
    close() { detector.dispose(); },
  };
}
