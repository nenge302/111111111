const maskInterval = 1000 / 20;
const maskInputLimit = 384;
const outputLimit = 960;

export function coverFrame(sourceWidth, sourceHeight, width, height) {
  const scale = Math.max(width / sourceWidth, height / sourceHeight);
  const frameWidth = sourceWidth * scale;
  const frameHeight = sourceHeight * scale;
  return { x: (width - frameWidth) / 2, y: (height - frameHeight) / 2, width: frameWidth, height: frameHeight };
}

export class Presenter {
  constructor(canvas, stage) {
    this.canvas = canvas;
    this.stage = stage;
    this.context = canvas.getContext("2d");
    this.input = document.createElement("canvas");
    this.inputContext = this.input.getContext("2d");
    this.mask = document.createElement("canvas");
    this.maskContext = this.mask.getContext("2d");
    this.maskData = null;
    this.reset();
  }

  resize(width, height) {
    const scale = Math.min(1, outputLimit / Math.max(width, height));
    this.canvas.width = Math.max(1, Math.round(width * scale));
    this.canvas.height = Math.max(1, Math.round(height * scale));
    this.lastVideoTime = -1;
  }

  reset() {
    this.context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.stage.removeAttribute("data-composite");
    this.lastVideoTime = -1;
    this.lastMask = -Infinity;
    this.hasMask = false;
  }

  mapPoint(point, video) {
    const { width, height } = this.canvas;
    const frame = coverFrame(video.videoWidth, video.videoHeight, width, height);
    return {
      ...point,
      x: (frame.x + point.x * frame.width) / width,
      y: (frame.y + point.y * frame.height) / height,
    };
  }

  storeMask(confidence) {
    const { width, height } = confidence;
    if (this.mask.width !== width || this.mask.height !== height || !this.maskData) {
      this.mask.width = width;
      this.mask.height = height;
      this.maskData = this.maskContext.createImageData(width, height);
    }
    const pixels = this.maskData.data;
    const values = confidence.getAsFloat32Array();
    for (let i = 0; i < values.length; i += 1) {
      pixels[i * 4 + 3] = (values[i] - 0.43) * (255 / 0.34);
    }
    this.maskContext.putImageData(this.maskData, 0, 0);
    this.hasMask = true;
  }

  render(video, segmenter, now) {
    if (video.readyState < 2 || video.currentTime === this.lastVideoTime) return;
    this.lastVideoTime = video.currentTime;

    if (now - this.lastMask >= maskInterval) {
      const scale = Math.min(1, maskInputLimit / Math.max(video.videoWidth, video.videoHeight));
      const width = Math.round(video.videoWidth * scale);
      const height = Math.round(video.videoHeight * scale);
      if (this.input.width !== width || this.input.height !== height) {
        this.input.width = width;
        this.input.height = height;
      }
      this.inputContext.drawImage(video, 0, 0, width, height);
      segmenter.segmentForVideo(this.input, now, ({ confidenceMasks }) => {
        // The bundled binary model returns a single foreground confidence plane.
        const foreground = confidenceMasks?.at(-1);
        if (foreground) this.storeMask(foreground);
      });
      this.lastMask = now;
    }
    if (!this.hasMask) return;

    const { width, height } = this.canvas;
    const frame = coverFrame(video.videoWidth, video.videoHeight, width, height);
    const ctx = this.context;
    ctx.clearRect(0, 0, width, height);
    ctx.save();
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, frame.x, frame.y, frame.width, frame.height);
    ctx.globalCompositeOperation = "destination-in";
    ctx.drawImage(this.mask, frame.x, frame.y, frame.width, frame.height);
    ctx.restore();
    this.stage.setAttribute("data-composite", "");
  }
}
