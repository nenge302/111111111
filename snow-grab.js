import { coverFrame } from "./presenter.js";

const wrist = 0;
const fingerBases = [5, 9, 13, 17];
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, (a.z ?? 0) - (b.z ?? 0));
const clamp = (value) => Math.max(0, Math.min(1, value));

export function readHandPose(result, video, width, height) {
  const points = result.landmarks?.[0];
  if (!points) return null;

  const frame = coverFrame(video.videoWidth, video.videoHeight, width, height);
  const palmPoints = [wrist, ...fingerBases].map((index) => points[index]);
  const palmX = palmPoints.reduce((sum, point) => sum + point.x, 0) / palmPoints.length;
  const palmY = palmPoints.reduce((sum, point) => sum + point.y, 0) / palmPoints.length;
  const x = (frame.x + (1 - palmX) * frame.width) / width;
  const y = (frame.y + palmY * frame.height) / height;
  if (x < 0.05 || x > 0.95 || y < 0.06 || y > 0.94) return null;

  const videoRatio = video.videoWidth / video.videoHeight;
  const geometry = result.worldLandmarks?.[0] ??
    points.map((point) => ({ x: point.x * videoRatio, y: point.y, z: (point.z ?? 0) * videoRatio }));
  const palmLength = distance(geometry[wrist], geometry[9]);
  if (palmLength < 0.01) return null;

  let curl = 0;
  for (const base of fingerBases) {
    const [root, joint, distal, tip] = geometry.slice(base, base + 4);
    const length = distance(root, joint) + distance(joint, distal) + distance(distal, tip);
    if (length <= 0) continue;
    const reach = distance(root, tip) / length;
    const fingertipReach = distance(geometry[wrist], tip) / Math.max(0.001, distance(geometry[wrist], joint));
    const bend = clamp((0.985 - reach) / 0.32);
    const tuck = clamp((1.30 - fingertipReach) / 0.37);
    curl += bend * 0.78 + tuck * 0.22;
  }

  const closure = clamp((curl / fingerBases.length - 0.035) / 0.79);
  return { closure, x, y };
}

export class SnowHand {
  reset() {
    this.target = null;
    this.position = null;
    this.visibleUntil = -Infinity;
    this.lastFrame = null;
  }

  constructor() {
    this.reset();
  }

  sample(pose, time, hold = 240) {
    if (!pose) return;
    this.target = pose;
    this.position ??= { x: pose.x, y: pose.y, closure: 0 };
    this.visibleUntil = time + hold;
  }

  read(time, immediately = false) {
    if (!this.position) return null;
    const elapsed = this.lastFrame === null ? 16 : Math.min(64, Math.max(0, time - this.lastFrame));
    this.lastFrame = time;
    const visible = time <= this.visibleUntil;
    const closure = visible ? this.target.closure : 0;
    const positionWeight = immediately ? 1 : 1 - Math.exp(-elapsed / 44);
    const closureWeight = immediately ? 1 : 1 - Math.exp(-elapsed / (visible ? 61 : 110));
    this.position.x += (this.target.x - this.position.x) * positionWeight;
    this.position.y += (this.target.y - this.position.y) * positionWeight;
    this.position.closure += (closure - this.position.closure) * closureWeight;
    if (!visible && this.position.closure < 0.004) {
      this.reset();
      return null;
    }
    return { ...this.position, visible };
  }
}
