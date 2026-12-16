const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const dropLimit = 54;

export class Glass {
  constructor(fog, drops, cursor) {
    this.fog = fog.getContext("2d");
    this.effects = drops.getContext("2d");
    this.cursor = cursor;
    this.width = fog.width;
    this.height = fog.height;
    this.droplets = [];
    this.lastDrop = 0;
    this.previous = null;
    this.lastEffectFrame = null;
  }

  reset() {
    this.endStroke();
    this.fog.clearRect(0, 0, this.width, this.height);
    this.effects.clearRect(0, 0, this.width, this.height);
    this.droplets.length = 0;
    this.lastDrop = 0;
    this.lastEffectFrame = null;
  }

  resize(width, height, retainFog) {
    if (width === this.width && height === this.height) return;
    const xScale = width / this.width;
    const yScale = height / this.height;
    const previous = document.createElement("canvas");
    if (retainFog) {
      previous.width = this.width;
      previous.height = this.height;
      previous.getContext("2d").drawImage(this.fog.canvas, 0, 0);
    }
    this.width = this.fog.canvas.width = this.effects.canvas.width = width;
    this.height = this.fog.canvas.height = this.effects.canvas.height = height;
    if (retainFog) this.fog.drawImage(previous, 0, 0, width, height);
    for (const drop of this.droplets) {
      drop.x *= xScale;
      drop.y *= yScale;
    }
    this.endStroke();
  }

  mistAt(point) {
    this.reset();
    const x = clamp(point.x, 0.12, 0.88) * this.width;
    const y = clamp(point.y, 0.18, 0.77) * this.height;
    const stretch = this.width / this.height;
    const size = Math.min(this.width, this.height) / 480;
    this.paintCloud(x, y, Math.max(1.15, stretch * 0.94), 1.43, 350 * size, 0.69);
    this.paintCloud(x - 73 * size, y + 45 * size, 1.3, 1.45, 235 * size, 0.34);
    this.paintCloud(x + 86 * size, y - 9 * size, 1.15, 1.38, 210 * size, 0.28);
    for (let n = 0; n < 24; n += 1) {
      const offset = (Math.random() - 0.5) * 270;
      const vertical = 15 + Math.random() * 250;
      this.addDrop(x + offset * size, y + vertical * size, 0.64 + Math.random() * 0.85, Math.random() * 1.5);
    }
  }

  paintCloud(x, y, scaleX, scaleY, radius, strength) {
    const ctx = this.fog;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scaleX, scaleY);
    const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);
    mist.addColorStop(0, `rgba(224, 235, 239, ${strength})`);
    mist.addColorStop(0.45, `rgba(207, 224, 235, ${strength * 0.88})`);
    mist.addColorStop(0.76, `rgba(179, 204, 216, ${strength * 0.41})`);
    mist.addColorStop(1, "rgba(179, 204, 216, 0)");
    ctx.fillStyle = mist;
    ctx.fillRect(-radius, -radius, radius * 2, radius * 2);
    ctx.restore();
  }

  endStroke() {
    this.cursor.hidden = true;
    this.previous = null;
  }

  stroke(gesture, now) {
    if (!gesture || gesture.x < 0 || gesture.x > 1 || gesture.y < 0 || gesture.y > 1) {
      this.endStroke();
      return false;
    }
    const { kind } = gesture;
    const target = { x: gesture.x * this.width, y: gesture.y * this.height };
    const prior = this.previous;
    const passage = prior && prior.kind === kind && now - prior.now < 135 &&
      Math.hypot(target.x - prior.x, target.y - prior.y) < 124;
    const start = passage ? prior : target;
    const x = passage ? prior.x * 0.26 + target.x * 0.74 : target.x;
    const y = passage ? prior.y * 0.26 + target.y * 0.74 : target.y;
    const radius = Math.min(this.height, this.width) / 480 * (kind === "palm" ? 41 : 7);
    const ctx = this.fog;
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.lineCap = "round";
    ctx.lineWidth = radius * 2;
    ctx.strokeStyle = "#000";
    ctx.fillStyle = "#000";
    ctx.beginPath();
    if (!passage) {
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(x, y);
      ctx.stroke();
    }
    ctx.restore();

    this.previous = { x, y, kind, now };
    this.cursor.style.left = `${x * 100 / this.width}%`;
    this.cursor.style.top = `${y * 100 / this.height}%`;
    this.cursor.dataset.gesture = kind;
    this.cursor.hidden = false;

    const travelled = Math.hypot(x - start.x, y - start.y);
    if ((!passage || travelled > 4) && now - this.lastDrop > (kind === "palm" ? 60 : 115)) {
      this.addDrop(x + radius * (Math.random() - 0.5), y + radius + 2, kind === "palm" ? 2.1 : 1.45, 10);
      this.lastDrop = now;
    }
    return !passage || travelled > 2.4;
  }

  addDrop(x, y, radius, velocity) {
    if (this.droplets.length >= dropLimit) this.droplets.shift();
    this.droplets.push({ x, y, radius, velocity, age: 0, lifetime: 1.75 + Math.random() * 2.6 });
  }

  renderDrops(now) {
    const dt = this.lastEffectFrame === null ? 0 : Math.min((now - this.lastEffectFrame) / 1000, 0.04);
    this.lastEffectFrame = now;
    const ctx = this.effects;
    ctx.clearRect(0, 0, this.width, this.height);
    for (let index = this.droplets.length - 1; index >= 0; index -= 1) {
      const drop = this.droplets[index];
      drop.age += dt;
      drop.velocity = Math.min(drop.velocity + dt * 17 * drop.radius, 65);
      drop.y += drop.velocity * dt;
      if (drop.y > this.height || drop.age >= drop.lifetime) {
        this.droplets.splice(index, 1);
        continue;
      }
      const alpha = Math.min(1, (drop.lifetime - drop.age) * 1.5);
      ctx.beginPath();
      ctx.ellipse(drop.x, drop.y, drop.radius, drop.radius + drop.velocity * 0.033, 0, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(231,245,255,${alpha * 0.49})`;
      ctx.fill();
      ctx.strokeStyle = `rgba(40,62,83,${alpha * 0.39})`;
      ctx.lineWidth = 0.7;
      ctx.stroke();
    }
  }
}
