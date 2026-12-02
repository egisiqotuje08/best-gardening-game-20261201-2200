// fx.js — the garden answers at once: a pouring arc of droplets and a
// splash ring when the can tips, gold sparkles when a prime crop lifts,
// floating "+1 Tomato" labels, and a little scale pop on the bed that was
// touched. Particles and floats are plain data; render.js draws them,
// main.js advances them.

export function makeFx() {
  return { particles: [], floats: [] };
}

export function spawnDroplets(fx, x, y, count = 14) {
  for (let i = 0; i < count; i++) {
    fx.particles.push({
      kind: 'drop',
      x: x + (Math.random() - 0.5) * 10,
      y,
      vx: (Math.random() - 0.5) * 60,
      vy: 40 + Math.random() * 90,
      life: 0.55 + Math.random() * 0.3,
      maxLife: 0.85,
      size: 2 + Math.random() * 2.5,
    });
  }
}

// The pour itself: droplets leave the can's rose in an arc and land across
// the bed, so a still frame shows water mid-flight, not just a wet label.
export function spawnPourArc(fx, x, y, count = 26) {
  for (let i = 0; i < count; i++) {
    const t = i / count;
    fx.particles.push({
      kind: 'drop',
      x: x - t * 34 + (Math.random() - 0.5) * 6,
      y: y + t * 26 + (Math.random() - 0.5) * 5,
      vx: -26 - Math.random() * 22,
      vy: 26 + t * 66,
      life: 0.6 + Math.random() * 0.35,
      maxLife: 0.95,
      size: 2.6 + Math.random() * 2.8,
    });
  }
}

// A ring spreading over the soil where the water lands.
export function spawnSplashRing(fx, x, y) {
  fx.particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.7, maxLife: 0.7, size: 8 });
  fx.particles.push({ kind: 'ring', x, y, vx: 0, vy: 0, life: 0.5, maxLife: 0.5, size: 4 });
}

export function spawnSparkles(fx, x, y, count = 12) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    fx.particles.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(angle) * (30 + Math.random() * 50),
      vy: Math.sin(angle) * (30 + Math.random() * 50) - 30,
      life: 0.5 + Math.random() * 0.35,
      maxLife: 0.85,
      size: 2 + Math.random() * 2,
    });
  }
}

// Prime harvests get a taller, brighter burst: quality you can see.
export function spawnPrimeSparkles(fx, x, y, count = 20) {
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2;
    fx.particles.push({
      kind: 'spark',
      x,
      y,
      vx: Math.cos(angle) * (44 + Math.random() * 64),
      vy: Math.sin(angle) * (44 + Math.random() * 64) - 52,
      life: 0.65 + Math.random() * 0.4,
      maxLife: 1.05,
      size: 2.6 + Math.random() * 2.6,
    });
  }
}

export function spawnSoilPuff(fx, x, y, count = 8) {
  for (let i = 0; i < count; i++) {
    fx.particles.push({
      kind: 'soil',
      x: x + (Math.random() - 0.5) * 46,
      y: y + (Math.random() - 0.5) * 16,
      vx: (Math.random() - 0.5) * 26,
      vy: -14 - Math.random() * 26,
      life: 0.4 + Math.random() * 0.25,
      maxLife: 0.65,
      size: 2.5 + Math.random() * 3,
    });
  }
}

export function spawnPetalBurst(fx, x, y, count = 9) {
  // a soft ring of leaves when a ripe crop lifts out of the soil
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    fx.particles.push({
      kind: 'leaf',
      x,
      y,
      vx: Math.cos(angle) * (22 + Math.random() * 34),
      vy: Math.sin(angle) * (22 + Math.random() * 34) - 44,
      life: 0.6 + Math.random() * 0.3,
      maxLife: 0.9,
      size: 3 + Math.random() * 2.5,
    });
  }
}

// Frost glitter for winter beds: pale blue sparks that drift and settle.
export function spawnFrostSparkle(fx, x, y, count = 8) {
  for (let i = 0; i < count; i++) {
    fx.particles.push({
      kind: 'frost',
      x: x + (Math.random() - 0.5) * 90,
      y: y + (Math.random() - 0.5) * 40,
      vx: (Math.random() - 0.5) * 12,
      vy: 8 + Math.random() * 14,
      life: 0.8 + Math.random() * 0.5,
      maxLife: 1.3,
      size: 1.6 + Math.random() * 1.8,
    });
  }
}

export function addFloat(fx, x, y, text, color = '#fff6df', size = 19) {
  fx.floats.push({ x, y, text, color, size, life: 1.5, maxLife: 1.5 });
}

export function updateFx(fx, dt, frozen = false) {
  if (frozen) return; // screenshot staging holds one frame of feedback still
  for (const p of fx.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'drop') p.vy += 260 * dt;
    if (p.kind === 'spark') p.vy += 60 * dt;
    if (p.kind === 'ring') p.size += 46 * dt;
  }
  fx.particles = fx.particles.filter((p) => p.life > 0);
  for (const f of fx.floats) {
    f.life -= dt;
    f.y -= 26 * dt;
  }
  fx.floats = fx.floats.filter((f) => f.life > 0);
}

export function drawFx(ctx, fx) {
  for (const p of fx.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife));
    ctx.save();
    ctx.globalAlpha = alpha;
    if (p.kind === 'drop') {
      ctx.fillStyle = '#4db8e8';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 0.7, p.size * 1.25, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = '#ffcf3f';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'frost') {
      ctx.fillStyle = '#dff2ff';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    } else if (p.kind === 'ring') {
      ctx.strokeStyle = '#bde8ff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.7, p.size * 0.62, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (p.kind === 'leaf') {
      ctx.fillStyle = '#57b24a';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, p.size * 1.4, p.size * 0.7, p.life * 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#8a6242';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.save();
  ctx.textAlign = 'center';
  // floats never print over each other or off the canvas: each label is
  // clamped inside the frame and stepped up 22px past any label it would
  // collide with, so two harvests in one frame stay two readable lines
  const placed = [];
  for (const f of fx.floats) {
    const alpha = Math.max(0, Math.min(1, f.life / f.maxLife));
    ctx.globalAlpha = alpha;
    ctx.font = `bold ${f.size || 19}px system-ui, sans-serif`;
    const half = ctx.measureText(f.text).width / 2;
    const fxX = Math.max(half + 8, Math.min(1272 - half, f.x));
    let fy = f.y;
    for (const p of placed) {
      if (Math.abs(fxX - p.x) < 300 && Math.abs(fy - p.y) < 24) fy = p.y - 22;
    }
    placed.push({ x: fxX, y: fy });
    // a dark pill behind the label: the float reads as feedback in
    // the air, never as text printed on a bed or a plant
    const size = f.size || 19;
    const pw = half * 2 + 22;
    const ph = size + 11;
    ctx.fillStyle = 'rgba(61,44,30,0.88)';
    ctx.beginPath();
    ctx.roundRect(fxX - pw / 2, fy - ph / 2, pw, ph, ph / 2);
    ctx.fill();
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, fxX, fy);
  }
  ctx.restore();
}
