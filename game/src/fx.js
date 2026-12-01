// fx.js — the garden answers at once: droplet sprays when the can pours,
// sparkles when a ripe crop lifts, floating "+1 Tomato" labels, and a little
// scale pop on the bed that was touched. Particles and floats are plain data;
// render.js draws them, main.js advances them.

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

export function addFloat(fx, x, y, text, color = '#fff6df') {
  fx.floats.push({ x, y, text, color, life: 1.5, maxLife: 1.5 });
}

export function updateFx(fx, dt, frozen = false) {
  if (frozen) return; // screenshot staging holds one frame of feedback still
  for (const p of fx.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === 'drop') p.vy += 260 * dt;
    if (p.kind === 'spark') p.vy += 60 * dt;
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
  ctx.font = 'bold 19px system-ui, sans-serif';
  for (const f of fx.floats) {
    const alpha = Math.max(0, Math.min(1, f.life / f.maxLife));
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(51,36,26,0.85)';
    ctx.strokeText(f.text, f.x, f.y);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.restore();
}
