// Volumetric multi-layer FBM emission nebula backdrop & diffraction starfield
// Pre-baked to offscreen tiles for crisp 60 FPS deep-space atmospheric depth.

import { fbm3D } from './planetTextures.js';

export function bakeNebulaBackdrop(seed = 20261206, width = 640, height = 360) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;

  for (let y = 0; y < height; y++) {
    const ny = y / height;
    for (let x = 0; x < width; x++) {
      const nx = x / width;
      // Domain-warped FBM clouds creating warm copper-amber & deep teal-indigo cosmic dust pillars
      const wx = fbm3D(nx * 3.2, ny * 3.2, 0.4, seed + 11, 3);
      const wy = fbm3D(nx * 3.2 + 5.2, ny * 3.2 + 1.3, 0.9, seed + 29, 3);

      const nTeal = fbm3D(nx * 2.8 + wx * 1.15, ny * 2.8 + wy * 1.15, 1.4, seed + 71, 4);
      const nAmber = fbm3D(nx * 2.4 - wy * 0.95 + 2.0, ny * 2.4 + wx * 0.95, 2.2, seed + 149, 4);
      const nViolet = fbm3D(nx * 3.6 + wx * 0.6, ny * 3.6 - wy * 0.7, 3.1, seed + 211, 3);
      const dustLane = fbm3D(nx * 5.0 + wx * 0.7, ny * 5.0 + wy * 0.7, 4.0, seed + 307, 3);

      const tealGlow = Math.pow(Math.max(0, nTeal - 0.34) / 0.66, 1.85);
      const amberGlow = Math.pow(Math.max(0, nAmber - 0.42) / 0.58, 2.15);
      const violetGlow = Math.pow(Math.max(0, nViolet - 0.48) / 0.52, 2.1);
      const laneCut = 1 - Math.max(0, (dustLane - 0.56) * 1.35);

      const r = Math.min(255, (5 + tealGlow * 18 + amberGlow * 124 + violetGlow * 68) * laneCut);
      const g = Math.min(255, (10 + tealGlow * 76 + amberGlow * 62 + violetGlow * 28) * laneCut);
      const b = Math.min(255, (24 + tealGlow * 118 + amberGlow * 32 + violetGlow * 108) * laneCut);

      const idx = (y * width + x) * 4;
      data[idx] = r | 0;
      data[idx + 1] = g | 0;
      data[idx + 2] = b | 0;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas;
}

export function drawVolumetricBackdrop(ctx, backdropCanvas, camera, width, height, sector, time) {
  // Draw smoothly panned high-craft FBM cosmic nebula
  const ox = -(((camera.x * 0.045) % width) + width) % width;
  const oy = -(((camera.y * 0.045) % height) + height) % height;

  ctx.save();
  ctx.imageSmoothingEnabled = true;
  for (let gx = -1; gx <= 1; gx++) {
    for (let gy = -1; gy <= 1; gy++) {
      ctx.drawImage(backdropCanvas, ox + gx * width, oy + gy * height, width + 1, height + 1);
    }
  }

  // Localized color-graded sector emission nebulae
  ctx.globalCompositeOperation = 'screen';
  for (const n of sector.nebulae) {
    const sx = n.x - camera.x * 0.42 + width * 0.5;
    const sy = n.y - camera.y * 0.42 + height * 0.5;
    if (sx < -n.r || sx > width + n.r || sy < -n.r || sy > height + n.r) continue;
    const g = ctx.createRadialGradient(sx, sy, n.r * 0.04, sx, sy, n.r);
    g.addColorStop(0, n.color);
    g.addColorStop(0.55, n.color.replace(/[\d.]+\)$/, '0.04)'));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, n.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';

  // Subtle astrogation coordinate arcs radiating from Helios-9
  const sunX = -camera.x + width * 0.5;
  const sunY = -camera.y + height * 0.5;
  ctx.strokeStyle = 'rgba(186, 214, 240, 0.06)';
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 14]);
  for (const r of [780, 1480, 2180]) {
    ctx.beginPath();
    ctx.arc(sunX, sunY, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Radial astrolabe degree rays from primary star
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.035)';
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(sunX + Math.cos(a) * 180, sunY + Math.sin(a) * 180);
    ctx.lineTo(sunX + Math.cos(a) * 2400, sunY + Math.sin(a) * 2400);
    ctx.stroke();
  }

  // Multi-layer parallax starfield with diffraction crosses on bright stars
  for (const st of sector.stars) {
    let sx = (st.x - camera.x * st.layer) % (width + 240);
    let sy = (st.y - camera.y * st.layer) % (height + 240);
    if (sx < -120) sx += width + 240;
    if (sy < -120) sy += height + 240;
    const tw = 0.68 + 0.32 * Math.sin(time * 2.1 + st.twinklePhase);
    ctx.globalAlpha = st.alpha * tw;
    ctx.fillStyle = st.color;
    ctx.beginPath();
    ctx.arc(sx, sy, st.size, 0, Math.PI * 2);
    ctx.fill();

    if (st.size > 2.35) {
      ctx.strokeStyle = st.color;
      ctx.globalAlpha = st.alpha * tw * 0.42;
      ctx.lineWidth = 0.8;
      const spike = st.size * 4.4;
      ctx.beginPath();
      ctx.moveTo(sx - spike, sy);
      ctx.lineTo(sx + spike, sy);
      ctx.moveTo(sx, sy - spike);
      ctx.lineTo(sx, sy + spike);
      ctx.stroke();
    }
  }
  ctx.restore();
}
