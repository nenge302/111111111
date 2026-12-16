import { createGiftSprites, drawGifts } from "./snow-gifts.js?v=pearl-christmas";

const fullTurn = Math.PI * 2;
const clamp = (value, lower = 0, upper = 1) => Math.min(upper, Math.max(lower, value));
const smooth = (start, end, value) => {
  const progress = clamp((value - start) / (end - start));
  return progress * progress * (3 - 2 * progress);
};

function branchRadius(level) {
  const tier = Math.min(3, Math.floor(level * 4));
  const alongTier = level * 4 - tier;
  return [0.04, 0.24, 0.42, 0.63][tier] + alongTier * [0.29, 0.33, 0.37, 0.37][tier];
}

function createLights() {
  const colors = {
    jade: ["#ffffff", "#c5dbd4"],
    ice: ["#ffffff", "#dce8ed"],
    white: ["#ffffff", "#fff6ef"],
    gold: ["#fffdf3", "#eacb91"],
    ruby: ["#fff4f8", "#d77a9d"],
    rose: ["#fff9fb", "#f3bdd2"],
  };
  const lights = {};
  for (const [name, [center, color]] of Object.entries(colors)) {
    const sprite = document.createElement("canvas");
    sprite.width = sprite.height = 32;
    const context = sprite.getContext("2d");
    const glow = context.createRadialGradient(16, 16, 0, 16, 16, 16);
    glow.addColorStop(0, center);
    glow.addColorStop(0.24, center);
    glow.addColorStop(0.43, color);
    glow.addColorStop(0.70, color + "75");
    glow.addColorStop(1, color + "00");
    context.fillStyle = glow;
    context.fillRect(0, 0, 32, 32);
    lights[name] = sprite;
  }
  const star = document.createElement("canvas");
  star.width = star.height = 64;
  const context = star.getContext("2d");
  context.beginPath();
  for (let point = 0; point < 10; point += 1) {
    const angle = -Math.PI / 2 + point * fullTurn / 10;
    const radius = point % 2 ? 11 : 28;
    const x = 32 + Math.cos(angle) * radius;
    const y = 32 + Math.sin(angle) * radius;
    if (point === 0) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.closePath();
  const gold = context.createRadialGradient(32, 28, 2, 32, 28, 35);
  gold.addColorStop(0, "#ffffff");
  gold.addColorStop(0.45, "#fff8e4");
  gold.addColorStop(1, "#eacb91");
  context.fillStyle = gold;
  context.fill();
  lights.star = star;
  return lights;
}

const fireworksLayout = [
  { side: -1, rise: 0.052, scale: 0.143, delay: 0, color: "white", count: 36 },
  { side: 1, rise: -0.012, scale: 0.151, delay: 0.30, color: "rose", count: 38 },
  { side: 1, rise: 0.176, scale: 0.108, delay: 1.02, color: "white", count: 27 },
  { side: -1, rise: 0.193, scale: 0.089, delay: 1.34, color: "gold", count: 24 },
];

function createCelebration() {
  const fireworks = fireworksLayout.map((burst) => ({
    ...burst,
    sparks: Array.from({ length: burst.count }, (_, index) => ({
      angle: (index + Math.random() * 0.55) * fullTurn / burst.count,
      speed: 0.70 + Math.random() * 0.49,
      life: 1.21 + Math.random() * 0.65,
      size: 3.6 + Math.random() * 3.8,
    })),
  }));
  const dust = Array.from({ length: 117 }, (_, index) => ({
    x: (Math.random() - 0.5) * (index < 87 ? 2.8 : 2.95),
    y: Math.random(),
    phase: Math.random(),
    size: 1.7 + Math.random() * (index < 87 ? 5.5 : 2.4),
    color: index % 10 === 0 ? "gold" : index % 3 ? "ice" : "white",
    atBase: index < 87,
  }));
  return { start: null, fireworks, dust };
}

export function createSnowTree() {
  const points = [];
  for (let index = 0; index < 790; index += 1) {
    const level = Math.random() ** 0.80;
    const angle = Math.random() * fullTurn;
    const radius = branchRadius(level) * Math.sqrt(Math.random());
    const depth = (Math.sin(angle) + 1) / 2;
    const color = index % 12 === 0 ? "white" : index % 3 ? "jade" : "ice";
    points.push({
      x: Math.cos(angle) * radius, y: level + (depth - 0.5) * radius * 0.065,
      depth, color, size: 2.2 + Math.random() * (color === "white" ? 5.6 : 3.7),
    });
  }
  for (let index = 0; index < 230; index += 1) {
    const level = 0.08 + index * 0.88 / 229;
    const angle = level * fullTurn * 3.3 + 0.75;
    const radius = branchRadius(level) * 1.01;
    const depth = (Math.sin(angle) + 1) / 2;
    points.push({
      x: Math.cos(angle) * radius, y: level + (depth - 0.5) * radius * 0.10,
      depth, color: "gold", size: index % 17 === 0 ? 10.4 : 4.6, ribbon: level,
    });
  }
  for (let index = 0; index < 29; index += 1) {
    const level = 0.23 + index * 0.75 / 29;
    const x = Math.cos(index * 2.4) * branchRadius(level) * 0.84;
    points.push({
      x, y: level, depth: 0.92, color: index % 3 ? "ruby" : "gold", size: 6.4 + level * 4,
      ornament: true,
    });
  }
  for (const point of points) point.twinkle = Math.random() * fullTurn;
  points.sort((a, b) => a.depth - b.depth);
  return { lights: createLights(), gifts: createGiftSprites(), points, celebration: createCelebration() };
}

function paintLight(context, sprite, x, y, size, opacity) {
  context.globalAlpha = opacity;
  context.drawImage(sprite, x - size / 2, y - size / 2, size, size);
}

function paintAtmosphere(context, lights, layout, closure) {
  const mood = smooth(0.29, 0.92, closure);
  if (mood <= 0) return;
  const { width, height, centerX, topY, baseY, halfWidth } = layout;
  context.globalAlpha = mood * 0.25;
  context.fillStyle = "#24232b";
  context.fillRect(0, 0, width, height);
  context.globalAlpha = mood * 0.14;
  context.drawImage(lights.rose, centerX - halfWidth * 1.9, topY - height * 0.09,
    halfWidth * 3.8, baseY - topY + height * 0.20);
  context.globalAlpha = 1;
}

function paintBranches(context, layout, closure) {
  const strength = smooth(0.42, 0.97, closure);
  if (!strength) return;
  const { centerX, topY, baseY, halfWidth } = layout;
  const treeHeight = baseY - topY;
  context.save();
  context.translate(centerX, topY);
  context.scale(halfWidth, treeHeight);
  // Back-to-front boughs form a dimensional, snow-covered silhouette.
  for (let tier = 8; tier >= 0; tier -= 1) {
    const level = 0.18 + tier * 0.095;
    const radius = level * 0.94;
    context.beginPath();
    context.moveTo(0, level - 0.23);
    context.bezierCurveTo(-radius * 0.2, level - 0.11, -radius * 0.61, level - 0.04, -radius, level);
    for (let edge = 0; edge < 8; edge += 1) {
      const x = -radius + edge * radius / 4;
      context.quadraticCurveTo(x + radius / 8, level + 0.032, x + radius / 4, level + (edge % 2 ? 0 : 0.006));
    }
    context.bezierCurveTo(radius * 0.61, level - 0.04, radius * 0.2, level - 0.11, 0, level - 0.23);
    const shade = context.createLinearGradient(-radius, 0, radius, 0);
    shade.addColorStop(0, "#bed3ca");
    shade.addColorStop(0.35, "#5e8678");
    shade.addColorStop(0.7, "#98b4aa");
    shade.addColorStop(1, "#e7efea");
    context.fillStyle = shade;
    context.globalAlpha = strength * 0.64;
    context.fill();
    context.beginPath();
    context.moveTo(-radius, level);
    for (let edge = 0; edge < 8; edge += 1) {
      const x = -radius + edge * radius / 4;
      context.quadraticCurveTo(x + radius / 8, level + 0.032, x + radius / 4, level + (edge % 2 ? 0 : 0.006));
    }
    context.strokeStyle = "#fffaf6";
    context.lineWidth = 0.012;
    context.globalAlpha = strength * 0.9;
    context.stroke();
  }
  context.restore();
}

function paintNeon(context, tree, layout, time, closure) {
  const strength = smooth(0.47, 0.96, closure);
  if (!strength) return;
  const { centerX, topY, baseY, halfWidth, sizeScale } = layout;
  context.save();
  const segments = 180;
  context.beginPath();
  for (let index = 0; index <= segments; index += 1) {
    const level = 0.05 + index / segments * 0.92;
    const angle = level * fullTurn * 4.1 + time / 16000;
    const radius = (0.06 + level * 0.95) * halfWidth;
    const x = centerX + Math.cos(angle) * radius;
    const y = topY + level * (baseY - topY) + Math.sin(angle) * halfWidth * 0.12;
    if (!index) context.moveTo(x, y);
    else context.lineTo(x, y);
  }
  context.globalAlpha = strength * 0.26;
  context.strokeStyle = "#f6bacf";
  context.lineWidth = 7 * sizeScale;
  context.stroke();
  context.globalAlpha = strength * 0.95;
  context.lineWidth = 1.3 * sizeScale;
  context.strokeStyle = "#fff8f4";
  context.stroke();
  for (let ring = 0; ring < 3; ring += 1) {
    context.beginPath();
    context.ellipse(centerX, baseY + 4 * sizeScale, halfWidth * (1.12 + ring * 0.12), halfWidth * (0.15 + ring * 0.035), -0.04, 0, fullTurn);
    context.globalAlpha = strength * (0.75 - ring * 0.16);
    context.strokeStyle = ring === 1 ? "#edb1c7" : "#fff8f4";
    context.lineWidth = (ring === 1 ? 2 : 1) * sizeScale;
    context.stroke();
  }
  context.restore();
}

function paintFirework(context, lights, burst, x, y, radius, age, strength, pixelScale, staticFrame) {
  const { color } = burst;
  if (age < 0) {
    const launch = smooth(-0.42, 0, age);
    if (!launch) return;
    for (let tail = 0; tail < 6; tail += 1) {
      const trailY = y + (1 - launch) * radius * 1.9 + tail * 2.5 * pixelScale;
      paintLight(context, lights[color], x, trailY, (4.5 - tail * 0.44) * pixelScale, strength * (1 - tail / 6) * 0.55);
    }
    return;
  }
  const flash = staticFrame ? 0 : strength * 0.48 * (1 - smooth(0, 0.34, age));
  const bloom = strength * (0.34 * (1 - smooth(0.24, 1.35, age)) + flash * 0.35);
  if (bloom > 0.01) paintLight(context, lights[color], x, y, radius * (1.82 + Math.min(age, 0.7)), bloom);
  if (flash > 0.01) paintLight(context, lights.white, x, y, radius * 0.36, flash);

  for (const [index, spark] of burst.sparks.entries()) {
    if (age >= spark.life) continue;
    const fade = (1 - age / spark.life) ** 0.52;
    const driftX = Math.cos(spark.angle) * radius * spark.speed;
    const driftY = Math.sin(spark.angle) * radius * spark.speed;
    for (let tail = 4; tail >= 0; tail -= 1) {
      const travelTime = age - tail * 0.065;
      if (travelTime < 0) continue;
      const spread = (1 - Math.exp(-3.8 * travelTime));
      const fall = radius * travelTime ** 2 * 0.38;
      const opacity = fade * strength * (1 - tail * 0.155);
      const size = spark.size * pixelScale * (1 - tail * 0.13);
      const head = tail === 0 && index % 3 === 0;
      paintLight(context, lights[head ? "white" : color], x + driftX * spread, y + driftY * spread + fall, size, opacity);
    }
  }
}

function paintCelebration(context, tree, layout, time, closure) {
  const { celebration, lights } = tree;
  const { width, height, centerX, topY, baseY, halfWidth, sizeScale } = layout;
  if (closure < 0.53) celebration.start = null;
  if (closure > 0.80 && celebration.start === null) celebration.start = time;
  const sparkle = smooth(0.36, 0.87, closure);
  if (!sparkle) return;

  const haloWidth = Math.max(halfWidth * 1.35, width * 0.27);
  for (const mote of celebration.dust) {
    const cycle = (time / (mote.atBase ? 2150 : 3900) + mote.phase) % 1;
    const pulse = Math.sin(cycle * Math.PI);
    const x = centerX + mote.x * haloWidth * 0.51 + Math.sin(cycle * fullTurn) * mote.phase * 7;
    const y = mote.atBase
      ? baseY + (mote.y - 0.18) * height * 0.065 - cycle * height * 0.085
      : topY - height * 0.018 + mote.y * (baseY - topY + height * 0.06);
    if (x < 4 || x > width - 4) continue;
    paintLight(context, lights[mote.color], x, y, mote.size * sizeScale, pulse * sparkle * (mote.atBase ? 0.84 : 0.48));
  }

  if (celebration.start === null) return;
  const staticFrame = time === 0;
  const elapsed = Math.max(0, (time - celebration.start) / 1000);
  const wave = (elapsed - 2.6) % 4.4;
  const intensity = smooth(0.54, 0.88, closure);
  for (const burst of celebration.fireworks) {
    const radius = width * burst.scale;
    const edge = radius * 1.34;
    const offset = Math.max(width * 0.235, halfWidth * 0.76 + width * 0.082);
    const x = clamp(centerX + burst.side * offset, edge, width - edge);
    const y = clamp(topY + height * burst.rise, height * 0.20, height * 0.57);
    const age = staticFrame ? 0.42 : wave - burst.delay;
    paintFirework(context, lights, burst, x, y, radius, age, intensity, sizeScale, staticFrame);
  }
}

export function drawSnowTree(context, tree, flakes, flakeCount, snowSprites, hand, width, height, time) {
  const { lights, points } = tree;
  const { closure } = hand;
  const palmX = hand.x * width;
  const palmY = hand.y * height;
  const centerX = clamp(palmX, width * 0.105, width * 0.895);
  const baseY = clamp(palmY + height * 0.08, height * 0.33, height * 0.86);
  const halfWidth = Math.min(width * 0.28, Math.min(centerX, width - centerX) * 0.90);
  const treeHeight = Math.min(height * 0.43, baseY - height * 0.18);
  const topY = baseY - treeHeight;
  const gather = smooth(0, 0.59, closure);
  const curl = 0.77 * gather;
  const cos = Math.cos(curl) * (1 - gather);
  const sin = Math.sin(curl) * (1 - gather);
  const treeLight = smooth(0.16, 0.81, closure);
  const sizeScale = clamp(width / 390, 0.7, 1.35);
  const layout = { width, height, centerX, topY, baseY, halfWidth, sizeScale };
  paintAtmosphere(context, lights, layout, closure);
  paintCelebration(context, tree, layout, time, closure);
  paintBranches(context, layout, closure);
  if (treeLight > 0) {
    paintLight(context, lights.white, centerX, baseY - treeHeight * 0.29, halfWidth * 2.36, treeLight * 0.12);
    context.globalAlpha = treeLight * 0.28;
    context.drawImage(lights.ice, centerX - halfWidth * 1.27, baseY - treeHeight * 0.17, halfWidth * 2.54, treeHeight * 0.31);
  }

  for (const [index, point] of points.entries()) {
    const original = index < flakeCount;
    if (!original && treeLight <= 0.003) break;
    const flake = flakes[index % flakeCount];
    const dx = flake.x * width - palmX;
    const dy = flake.y * height - palmY;
    const gatheredX = palmX + dx * cos - dy * sin;
    const gatheredY = palmY + dx * sin + dy * cos;
    const formation = smooth(0.16 + (1 - point.y) * 0.20, 0.96, closure);
    const x = gatheredX + (centerX + point.x * halfWidth - gatheredX) * formation;
    const y = gatheredY + (topY + point.y * treeHeight - gatheredY) * formation;
    if (original && treeLight < 0.995) {
      const opacity = (0.31 + flake.depth * 0.59) * (1 - treeLight);
      paintLight(context, snowSprites[flake.texture], x, y, flake.size, opacity);
    }
    if (treeLight <= 0.003) continue;
    const twinkle = 0.5 + 0.5 * Math.sin(time / 390 + point.twinkle);
    const opacity = (0.53 + point.depth * 0.29 + twinkle * 0.16) * treeLight;
    let size = point.size * sizeScale * (0.86 + twinkle * 0.23);
    if (point.ribbon !== undefined) {
      const distance = ((time / 1320 - point.ribbon * 3.1) % 1 + 1) % 1;
      size *= 1 + 0.72 * (1 - smooth(0, 0.10, distance));
    }
    const particleStrength = point.ribbon !== undefined ? 0.27 : 0.85;
    paintLight(context, lights[point.color], x, y, size * (point.ribbon !== undefined ? 0.75 : 0.78), opacity * particleStrength);
    if (point.ornament && treeLight > 0.15) {
      paintLight(context, lights.white, x - size * 0.12, y - size * 0.16, size * 0.32, opacity * 0.88);
    }
  }

  paintNeon(context, tree, layout, time, closure);
  const giftElapsed = tree.celebration.start === null ? -1 : (time - tree.celebration.start) / 1000;
  drawGifts(context, tree, layout, giftElapsed, closure, time === 0);

  const starlight = smooth(0.80, 0.98, closure);
  const starY = topY - height * 0.017;
  if (starlight) {
    paintLight(context, lights.gold, centerX, starY, 78 * sizeScale, 0.52 * starlight);
    paintLight(context, lights.star, centerX, starY, (27 + starlight * 12) * sizeScale, starlight);
  }
  context.globalAlpha = 1;
}
