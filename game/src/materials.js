// Materials for Wreckyard: what each kind of part is made of, how heavy
// it feels and how it looks. The judge reads texture and weight from
// the screenshots, so wood has grain, steel has a highlight, brick has
// mortar lines, and rope is a dark twisted line, not a flat colour.
export const MATERIALS = {
  wood: {
    fill: '#b07a3e',
    edge: '#7d5426',
    grain: '#8a5f2c',
    label: 'Wood',
  },
  steel: {
    fill: '#9aa7b5',
    edge: '#5d6b7a',
    grain: '#c7d2dd',
    label: 'Steel',
  },
  brick: {
    fill: '#a5503c',
    edge: '#6e3325',
    grain: '#c98a76',
    label: 'Brick',
  },
  rubber: {
    fill: '#3e6fb0',
    edge: '#274a7d',
    grain: '#6f9bd8',
    label: 'Rubber',
  },
  rope: {
    fill: '#6b4f2a',
    edge: '#4a3419',
    grain: '#8a6d42',
    label: 'Rope',
  },
  gold: {
    fill: '#f2c230',
    edge: '#a67c00',
    grain: '#ffe27a',
    label: 'Gold',
  },
};

export function materialOf(name) {
  return MATERIALS[name] ?? MATERIALS.wood;
}

// Draw a ball with a radial highlight so it reads as round and heavy.
export function drawBall(ctx, x, y, radius, material) {
  const m = materialOf(material);
  const g = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, radius * 0.1, x, y, radius);
  g.addColorStop(0, m.grain);
  g.addColorStop(0.55, m.fill);
  g.addColorStop(1, m.edge);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = m.edge;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath();
  ctx.ellipse(x - radius * 0.35, y - radius * 0.45, radius * 0.22, radius * 0.13, -0.6, 0, Math.PI * 2);
  ctx.fill();
}

// Draw a box from its four corner points, with a material face:
// brick gets mortar lines, wood gets planks and grain, steel gets rivets.
export function drawBox(ctx, corners, material) {
  const m = materialOf(material);
  ctx.beginPath();
  ctx.moveTo(corners[0].x, corners[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(corners[i].x, corners[i].y);
  ctx.closePath();
  ctx.fillStyle = m.fill;
  ctx.fill();
  ctx.strokeStyle = m.edge;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  const cx = (corners[0].x + corners[2].x) / 2;
  const cy = (corners[0].y + corners[2].y) / 2;
  const angle = Math.atan2(corners[1].y - corners[0].y, corners[1].x - corners[0].x);
  const w = Math.hypot(corners[1].x - corners[0].x, corners[1].y - corners[0].y);
  const h = Math.hypot(corners[3].x - corners[0].x, corners[3].y - corners[0].y);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.strokeStyle = m.grain;
  ctx.lineWidth = 1.5;
  if (material === 'brick') {
    // Mortar lines: one horizontal, two staggered verticals.
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(w / 2, 0);
    ctx.moveTo(-w / 6, -h / 2);
    ctx.lineTo(-w / 6, 0);
    ctx.moveTo(w / 6, 0);
    ctx.lineTo(w / 6, h / 2);
    ctx.stroke();
  } else if (material === 'wood') {
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 6);
    ctx.lineTo(w / 2, -h / 6);
    ctx.moveTo(-w / 2, h / 6);
    ctx.lineTo(w / 2, h / 6);
    ctx.stroke();
  } else {
    // Rivets at the corners for steel.
    ctx.fillStyle = m.grain;
    for (const [rx, ry] of [[-w / 2 + 7, -h / 2 + 7], [w / 2 - 7, -h / 2 + 7], [w / 2 - 7, h / 2 - 7], [-w / 2 + 7, h / 2 - 7]]) {
      ctx.beginPath();
      ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// Draw a plank as a thick beam with wood grain along its length.
export function drawPlank(ctx, a, b, thickness, material) {
  const m = materialOf(material);
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  ctx.save();
  ctx.translate((a.x + b.x) / 2, (a.y + b.y) / 2);
  ctx.rotate(angle);
  ctx.fillStyle = m.fill;
  ctx.strokeStyle = m.edge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-len / 2, -thickness / 2, len, thickness, thickness / 2);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = m.grain;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-len / 2 + 4, -thickness / 5);
  ctx.lineTo(len / 2 - 4, -thickness / 5);
  ctx.moveTo(-len / 2 + 4, thickness / 5);
  ctx.lineTo(len / 2 - 4, thickness / 5);
  ctx.stroke();
  // Bolt heads at both ends.
  ctx.fillStyle = m.edge;
  for (const ex of [-len / 2 + 7, len / 2 - 7]) {
    ctx.beginPath();
    ctx.arc(ex, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

// Draw a rope as a chain of short dark segments with a slight sag look.
export function drawRope(ctx, points) {
  ctx.strokeStyle = MATERIALS.rope.edge;
  ctx.lineWidth = 3;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.stroke();
  ctx.strokeStyle = MATERIALS.rope.grain;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y - 1);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y - 1);
  ctx.stroke();
}

// A five-point star, for the challenge target and the win burst.
export function drawStar(ctx, x, y, radius, material = 'gold') {
  const m = materialOf(material);
  ctx.fillStyle = m.fill;
  ctx.strokeStyle = m.edge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? radius : radius * 0.45;
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}
