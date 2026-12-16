const fullTurn = Math.PI * 2;
const clamp = (value) => Math.max(0, Math.min(1, value));
const ease = (value) => {
  const t = clamp(value);
  return t * t * (3 - 2 * t);
};

function polygon(context, points, color) {
  context.beginPath();
  context.moveTo(...points[0]);
  for (const point of points.slice(1)) context.lineTo(...point);
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

export function createGiftSprites() {
  return [
    { paper: "#fff8f1", side: "#cebdba", ribbon: "#c76b91" },
    { paper: "#df9fb5", side: "#a7607e", ribbon: "#fff5e7" },
    { paper: "#f4e6cc", side: "#c2a882", ribbon: "#c9869e" },
  ].map((palette) => {
    const makeCanvas = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 128;
      return canvas;
    };
    const body = makeCanvas();
    const context = body.getContext("2d");
    const paper = context.createLinearGradient(20, 55, 76, 114);
    paper.addColorStop(0, "#fffaf6");
    paper.addColorStop(0.38, palette.paper);
    paper.addColorStop(1, palette.side);
    polygon(context, [[20, 57], [76, 65], [76, 113], [20, 104]], paper);
    polygon(context, [[76, 65], [108, 49], [108, 97], [76, 113]], palette.side);
    polygon(context, [[20, 57], [52, 41], [108, 49], [76, 65]], "#765763");
    polygon(context, [[26, 56], [52, 45], [101, 51], [75, 61]], "#382c36");
    polygon(context, [[43, 60], [54, 62], [54, 109], [43, 108]], palette.ribbon);
    polygon(context, [[87, 59], [95, 55], [95, 103], [87, 107]], palette.ribbon);
    context.fillStyle = "#ffffff90";
    for (let index = 0; index < 18; index += 1) {
      context.beginPath();
      context.arc(27 + (index % 6) * 8, 74 + Math.floor(index / 6) * 11, 0.9, 0, fullTurn);
      context.fill();
    }
    const lid = makeCanvas();
    const lidContext = lid.getContext("2d");
    polygon(lidContext, [[16, 48], [50, 31], [112, 40], [78, 58]], palette.paper);
    polygon(lidContext, [[16, 48], [78, 58], [78, 68], [16, 59]], palette.side);
    polygon(lidContext, [[78, 58], [112, 40], [112, 50], [78, 68]], palette.side);
    polygon(lidContext, [[40, 36], [51, 31], [91, 51], [80, 57]], palette.ribbon);
    polygon(lidContext, [[39, 52], [51, 54], [85, 36], [73, 34]], palette.ribbon);
    polygon(lidContext, [[40, 52], [52, 54], [52, 64], [40, 62]], palette.ribbon);
    lidContext.lineWidth = 5;
    lidContext.strokeStyle = palette.ribbon;
    for (const direction of [-1, 1]) {
      lidContext.beginPath();
      lidContext.moveTo(64, 42);
      lidContext.bezierCurveTo(64 + direction * 29, 15, 64 + direction * 31, 44, 64, 42);
      lidContext.stroke();
    }
    return { body, lid };
  });
}

const gifts = [
  { x: -0.84, depth: -0.02, size: 55, delay: 0.75, palette: 0, tilt: -0.18 },
  { x: 0.82, depth: -0.02, size: 60, delay: 1.05, palette: 1, tilt: 0.16 },
  { x: -0.42, depth: 0.02, size: 67, delay: 1.33, palette: 1, tilt: -0.10 },
  { x: 0.40, depth: 0.025, size: 62, delay: 1.58, palette: 0, tilt: 0.14 },
  { x: 0, depth: 0.035, size: 50, delay: 1.86, palette: 2, tilt: -0.06 },
];

export function drawGifts(context, tree, layout, elapsed, closure, staticFrame) {
  if (elapsed < 0 || closure < 0.54) return;
  const { centerX, baseY, halfWidth, height, sizeScale } = layout;
  const strength = ease((closure - 0.54) / 0.40);
  context.save();
  for (const [index, gift] of gifts.entries()) {
    const age = staticFrame ? 4 : elapsed - gift.delay;
    if (age < 0) continue;
    const fall = clamp(age / 0.8);
    const landed = age - 0.8;
    const bounce = landed > 0 ? Math.sin(landed * 15) * Math.exp(-landed * 7) * 7 : 0;
    const size = gift.size * sizeScale;
    const x = centerX + gift.x * halfWidth;
    const y = baseY + gift.depth * height - (1 - fall * fall) * height * 0.62 - bounce;
    const opening = ease((age - 1.38) / 0.62);
    const sprite = tree.gifts[gift.palette];
    context.save();
    context.translate(x, y);
    context.rotate((1 - fall) * gift.tilt * 3);
    context.globalAlpha = strength * ease(age / 0.15);
    context.drawImage(sprite.body, -size / 2, -size * 0.88, size, size);
    context.save();
    context.translate(opening * gift.tilt * size * 0.9, -opening * size * 0.64);
    context.rotate(opening * gift.tilt * 1.8);
    context.drawImage(sprite.lid, -size / 2, -size * 0.88, size, size);
    context.restore();
    if (opening > 0) {
      context.globalAlpha = strength * opening * 0.36;
      context.drawImage(tree.lights.rose, -size * 0.55, -size * 1.05, size * 1.1, size);
      for (let spark = 0; spark < 9; spark += 1) {
        const cycle = (Math.max(0, age - 1.38) * 0.53 + spark / 9) % 1;
        const sparkX = Math.sin(spark * 2.4 + index) * size * cycle * 0.61;
        const sparkY = -size * 0.46 - cycle * size * 1.5;
        const sparkSize = (spark % 3 === 0 ? 9 : 4) * sizeScale;
        context.globalAlpha = strength * opening * Math.sin(cycle * Math.PI) * 0.85;
        context.drawImage(spark % 3 === 0 ? tree.lights.star : tree.lights.white,
          sparkX - sparkSize / 2, sparkY, sparkSize, sparkSize);
      }
    }
    context.restore();
  }
  context.restore();
}
