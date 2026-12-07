// Playable planetary surface rover expedition mode (PEREGRINE-7 6-wheel survey rover)
// Generates biome-matched 2.5D topographic alien terrain with impact craters, glowing
// cryo-geysers / magma veins, landed ascent pod, dual headlight cones, tire tracks, and core drilling.

import { fbm3D } from './planetTextures.js';
import { createSeededRng } from './sectorGenerator.js';
import { findDiscoveryForBody } from './discoveryCodex.js';

const LANDABLE_KINDS = new Set(['volcanic', 'ice', 'ocean']);

export function isBodyLandable(body) {
  return Boolean(body && LANDABLE_KINDS.has(body.kind));
}

export function findLandableBodyInRange(ship, bodies) {
  for (const body of bodies) {
    if (!isBodyLandable(body)) continue;
    const d = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (d <= body.radius + 175) return body;
  }
  return null;
}

function getBiomeStyle(kind) {
  if (kind === 'volcanic') {
    return {
      low: [24, 14, 16],
      mid: [58, 30, 26],
      high: [112, 58, 42],
      vein: [255, 118, 28],
      contour: 'rgba(251, 146, 60, 0.16)',
      accent: '#fb923c',
      glow: 'rgba(249, 115, 22, 0.42)',
      hazardLabel: 'THERMAL VENT',
      relicLabel: 'BASALT OBELISK',
      ambientTint: 'rgba(18, 6, 4, 0.28)',
    };
  }
  if (kind === 'ocean') {
    return {
      low: [8, 36, 48],
      mid: [18, 72, 68],
      high: [44, 118, 92],
      vein: [52, 235, 178],
      contour: 'rgba(52, 211, 153, 0.17)',
      accent: '#34d399',
      glow: 'rgba(16, 185, 129, 0.40)',
      hazardLabel: 'SPORE REEF',
      relicLabel: 'CHORAL MONOLITH',
      ambientTint: 'rgba(4, 18, 16, 0.24)',
    };
  }
  // Ice / Cryo-Spire biome
  return {
    low: [10, 28, 46],
    mid: [24, 62, 86],
    high: [64, 122, 148],
    vein: [45, 232, 222],
    contour: 'rgba(103, 232, 249, 0.18)',
    accent: '#2dd4bf',
    glow: 'rgba(45, 212, 191, 0.46)',
    hazardLabel: 'CRYO-GEYSER',
    relicLabel: 'AURORA SPIRE',
    ambientTint: 'rgba(5, 14, 28, 0.26)',
  };
}

function bakeSurfaceTerrain(body, seed, width, height) {
  const style = getBiomeStyle(body.kind);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  const img = ctx.createImageData(width, height);
  const data = img.data;
  const bSeed = seed + body.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 23, 0);

  // Sample half-res height grid for crisp normal-mapped topographic shading + contour lines
  const step = 2;
  const gw = Math.ceil(width / step) + 1;
  const gh = Math.ceil(height / step) + 1;
  const hGrid = new Float32Array(gw * gh);
  const vGrid = new Float32Array(gw * gh);

  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const nx = (gx * step) / width;
      const ny = (gy * step) / height;
      const h = fbm3D(nx * 5.2, ny * 3.8, 0.6, bSeed, 4);
      const ridge = fbm3D(nx * 7.6 + h * 0.9, ny * 5.6 - h * 0.7, 1.8, bSeed + 97, 3);
      hGrid[gy * gw + gx] = h;
      vGrid[gy * gw + gx] = Math.max(0, 1 - Math.abs(ridge - 0.5) * 18.0);
    }
  }

  for (let y = 0; y < height; y++) {
    const gy = Math.min(gh - 2, (y / step) | 0);
    for (let x = 0; x < width; x++) {
      const gx = Math.min(gw - 2, (x / step) | 0);
      const i = gy * gw + gx;
      const h = hGrid[i];
      const hx = hGrid[i + 1] - hGrid[Math.max(0, i - 1)];
      const hy = hGrid[i + gw] - hGrid[Math.max(0, i - gw)];
      // Directional oblique sunlight from top-left for strong 2.5D relief
      const light = Math.max(0.45, Math.min(1.42, 0.92 - hx * 6.5 - hy * 5.5));
      const vein = Math.pow(vGrid[i], 2.1);

      // Subtle topographic contour line every 0.08 elevation step
      const contourFrac = (h * 13) % 1;
      const isContour = contourFrac < 0.045 ? 1 : 0;

      let r, g, b;
      if (h < 0.5) {
        const t = h * 2;
        r = style.low[0] + (style.mid[0] - style.low[0]) * t;
        g = style.low[1] + (style.mid[1] - style.low[1]) * t;
        b = style.low[2] + (style.mid[2] - style.low[2]) * t;
      } else {
        const t = (h - 0.5) * 2;
        r = style.mid[0] + (style.high[0] - style.mid[0]) * t;
        g = style.mid[1] + (style.high[1] - style.mid[1]) * t;
        b = style.mid[2] + (style.high[2] - style.mid[2]) * t;
      }

      r = r * light + style.vein[0] * vein * 0.78 + isContour * 24;
      g = g * light + style.vein[1] * vein * 0.78 + isContour * 36;
      b = b * light + style.vein[2] * vein * 0.78 + isContour * 42;

      const idx = (y * width + x) * 4;
      data[idx] = r > 255 ? 255 : r < 0 ? 0 : r | 0;
      data[idx + 1] = g > 255 ? 255 : g < 0 ? 0 : g | 0;
      data[idx + 2] = b > 255 ? 255 : b < 0 ? 0 : b | 0;
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Stamp crisp 2.5D shaded impact craters onto the baked terrain
  const rand = createSeededRng(bSeed + 503);
  for (let c = 0; c < 22; c++) {
    const cx = 90 + rand() * (width - 180);
    const cy = 90 + rand() * (height - 180);
    const cr = 18 + rand() * 54;
    ctx.save();
    // Outer raised sunlit rim
    const rimGrad = ctx.createLinearGradient(cx - cr, cy - cr, cx + cr, cy + cr);
    rimGrad.addColorStop(0, 'rgba(220, 245, 255, 0.24)');
    rimGrad.addColorStop(0.5, 'rgba(0, 0, 0, 0)');
    rimGrad.addColorStop(1, 'rgba(2, 6, 16, 0.45)');
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Inner recessed bowl with directional crescent shadow
    const bowlGrad = ctx.createRadialGradient(cx + cr * 0.25, cy + cr * 0.25, cr * 0.12, cx, cy, cr);
    bowlGrad.addColorStop(0, 'rgba(6, 14, 26, 0.56)');
    bowlGrad.addColorStop(0.75, 'rgba(4, 10, 20, 0.36)');
    bowlGrad.addColorStop(1, 'rgba(186, 230, 253, 0.14)');
    ctx.fillStyle = bowlGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, cr * 0.92, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  return canvas;
}

export function createSurfaceExpedition(body, seed = 20261206) {
  const width = 1440;
  const height = 900;
  const style = getBiomeStyle(body.kind);
  const bSeed = seed + body.id.split('').reduce((a, c) => a + c.charCodeAt(0) * 31, 0);
  const rand = createSeededRng(bSeed);

  const lander = { x: 280, y: 270 };
  const rover = {
    x: 440,
    y: 340,
    vx: 0,
    vy: 0,
    angle: 0.22,
    speed: 0,
    battery: 100,
    maxBattery: 100,
    drilling: false,
    drillTarget: null,
    tracks: [],
  };

  // Three rich surface survey sites (geyser vent, buried mineral core, ancient spire monolith)
  const sites = [
    {
      id: `${body.id}_vent`,
      kind: 'geyser',
      name: style.hazardLabel,
      x: 745,
      y: 355,
      radius: 36,
      rewardData: 95,
      rewardFuel: 14,
      sampled: false,
      revealed: true,
    },
    {
      id: `${body.id}_core`,
      kind: 'core',
      name: 'ISOTOPE CORE VEIN',
      x: 545,
      y: 230,
      radius: 28,
      rewardData: 110,
      rewardFuel: 18,
      sampled: false,
      revealed: true,
    },
    {
      id: `${body.id}_relic`,
      kind: 'relic',
      name: style.relicLabel,
      x: 920,
      y: 410,
      radius: 42,
      rewardData: 180,
      rewardFuel: 10,
      sampled: false,
      revealed: true,
      triggersDiscovery: true,
    },
  ];

  // Scattered 2.5D rock outcrops & ice formations
  const rocks = [];
  for (let i = 0; i < 42; i++) {
    const rx = 80 + rand() * (width - 160);
    const ry = 80 + rand() * (height - 160);
    if (Math.hypot(rx - lander.x, ry - lander.y) < 120) continue;
    if (sites.some((s) => Math.hypot(rx - s.x, ry - s.y) < 95)) continue;
    const rad = 8 + rand() * 18;
    const verts = [];
    const sides = 5 + Math.floor(rand() * 3);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const rr = rad * (0.68 + rand() * 0.45);
      verts.push({ x: Math.cos(a) * rr, y: Math.sin(a) * rr });
    }
    rocks.push({ x: rx, y: ry, radius: rad, verts, isCrystal: rand() > 0.65 });
  }

  // Drifting surface atmospheric snow / volcanic ember particles
  const motes = [];
  for (let i = 0; i < 75; i++) {
    motes.push({
      x: rand() * width,
      y: rand() * height,
      vx: 14 + rand() * 24,
      vy: -8 + rand() * 16,
      size: 1.2 + rand() * 2.2,
      alpha: 0.25 + rand() * 0.55,
    });
  }

  return {
    body,
    style,
    width,
    height,
    terrain: bakeSurfaceTerrain(body, seed, width, height),
    lander,
    rover,
    sites,
    rocks,
    motes,
    radarWaves: [],
    samplesCollected: 0,
    camera: { x: rover.x, y: rover.y },
  };
}

export function emitRoverRadar(surface, audio) {
  surface.radarWaves.push({
    x: surface.rover.x,
    y: surface.rover.y,
    radius: 18,
    maxRadius: 340,
    alpha: 1,
  });
  if (audio) audio.playScanPing();
}

export function attemptRoverSample(state) {
  const surface = state.surface;
  if (!surface) return false;
  const { rover, sites, body } = surface;
  const target = sites.find((s) => !s.sampled && Math.hypot(s.x - rover.x, s.y - rover.y) < s.radius + 78);
  if (!target) {
    state.notify('DRIVE CLOSER TO A SURFACE SITE TO DRILL CORE SAMPLE [E]');
    return false;
  }

  target.sampled = true;
  surface.samplesCollected += 1;
  rover.drilling = true;
  rover.drillTarget = target;
  state.data += target.rewardData;
  state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + target.rewardFuel);
  state.audio.playDiscoveryChord();
  state.notify(`CORE EXTRACTED: ${target.name} (+${target.rewardData} DATA · +${target.rewardFuel}% SHIP FUEL)`);

  if (target.triggersDiscovery && !body.scanned) {
    const disc = findDiscoveryForBody(body.id);
    if (disc) {
      body.scanned = true;
      body.discovered = true;
      state.pendingDiscovery = disc;
      state.paused = true;
      state.hud.openDiscoveryModal(state, disc);
    }
  }
  return true;
}

export function updateSurfaceExpedition(state, controls, dt) {
  const surface = state.surface;
  if (!surface) return;
  const { rover, lander, rocks, motes, radarWaves, width, height } = surface;
  const cdt = Math.min(dt, 0.05);

  const turn = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
  rover.angle += turn * 2.45 * cdt;

  const accel = controls.forward && rover.battery > 0 ? 155 : controls.backward && rover.battery > 0 ? -95 : 0;
  if (accel !== 0) {
    rover.speed += accel * cdt;
    rover.battery = Math.max(0, rover.battery - 2.4 * cdt);
    rover.drilling = false;
  } else {
    rover.speed *= Math.pow(0.08, cdt);
  }
  rover.speed = Math.max(-75, Math.min(135, rover.speed));

  rover.vx = Math.cos(rover.angle) * rover.speed;
  rover.vy = Math.sin(rover.angle) * rover.speed;
  rover.x = Math.max(50, Math.min(width - 50, rover.x + rover.vx * cdt));
  rover.y = Math.max(50, Math.min(height - 50, rover.y + rover.vy * cdt));

  // Soft boulder deflection
  for (const rock of rocks) {
    const dx = rover.x - rock.x;
    const dy = rover.y - rock.y;
    const d = Math.hypot(dx, dy);
    const minD = rock.radius + 16;
    if (d < minD && d > 0.001) {
      rover.x = rock.x + (dx / d) * minD;
      rover.y = rock.y + (dy / d) * minD;
      rover.speed *= 0.4;
    }
  }

  // Recharge rover battery when parked beside lander ascent pod
  if (Math.hypot(rover.x - lander.x, rover.y - lander.y) < 88) {
    rover.battery = Math.min(rover.maxBattery, rover.battery + 18 * cdt);
  }

  // Etch dual wheel tracks into surface regolith
  if (Math.abs(rover.speed) > 10) {
    const last = rover.tracks[rover.tracks.length - 1];
    if (!last || Math.hypot(rover.x - last.x, rover.y - last.y) > 9) {
      rover.tracks.push({ x: rover.x, y: rover.y, angle: rover.angle });
      if (rover.tracks.length > 140) rover.tracks.shift();
    }
  }

  // Update ground-penetrating radar waves
  for (let i = radarWaves.length - 1; i >= 0; i--) {
    const w = radarWaves[i];
    w.radius += 260 * cdt;
    w.alpha = Math.max(0, 1 - w.radius / w.maxRadius);
    if (w.radius >= w.maxRadius) radarWaves.splice(i, 1);
  }

  // Drifting atmospheric particles
  for (const m of motes) {
    m.x = (m.x + m.vx * cdt + width) % width;
    m.y = (m.y + m.vy * cdt + height) % height;
  }

  // Smooth camera tracking
  surface.camera.x += (rover.x + 80 - surface.camera.x) * Math.min(1, cdt * 4.5);
  surface.camera.y += (rover.y - surface.camera.y) * Math.min(1, cdt * 4.5);
}

export function renderSurfaceScene(ctx, state, viewW, viewH, time) {
  const surface = state.surface;
  if (!surface) return;
  const { terrain, rover, lander, sites, rocks, motes, radarWaves, style, body } = surface;

  // Clamp camera inside baked terrain bounds
  const camX = Math.max(viewW * 0.5, Math.min(surface.width - viewW * 0.5, surface.camera.x));
  const camY = Math.max(viewH * 0.5, Math.min(surface.height - viewH * 0.5, surface.camera.y));
  const ox = viewW * 0.5 - camX;
  const oy = viewH * 0.5 - camY;

  ctx.save();
  ctx.fillStyle = '#050c18';
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.translate(ox, oy);
  ctx.drawImage(terrain, 0, 0);

  // Subtle aurora shimmer bands sweeping across Cryo-Spire / ice worlds
  if (body.kind === 'ice') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const aur = ctx.createLinearGradient(200, 100, 1180, 620);
    aur.addColorStop(0, 'rgba(45, 212, 191, 0)');
    aur.addColorStop(0.32, 'rgba(45, 212, 191, 0.14)');
    aur.addColorStop(0.55, 'rgba(56, 189, 248, 0.12)');
    aur.addColorStop(0.78, 'rgba(167, 139, 250, 0.10)');
    aur.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = aur;
    ctx.fillRect(0, 0, surface.width, surface.height);
    ctx.restore();
  }

  // Persistent dual tire tread tracks etched in the alien regolith
  if (rover.tracks.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(4, 10, 20, 0.56)';
    ctx.lineWidth = 3.2;
    ctx.setLineDash([4, 4]);
    for (const side of [-9, 9]) {
      ctx.beginPath();
      for (let i = 0; i < rover.tracks.length; i++) {
        const pt = rover.tracks[i];
        const px = pt.x - Math.sin(pt.angle) * side;
        const py = pt.y + Math.cos(pt.angle) * side;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  // Shaded 2.5D terrain rock & crystal outcrops with cast ground shadows
  for (const rock of rocks) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    // Cast shadow to lower-right
    ctx.fillStyle = 'rgba(3, 8, 18, 0.52)';
    ctx.beginPath();
    rock.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x + 6, v.y + 7) : ctx.lineTo(v.x + 6, v.y + 7)));
    ctx.closePath();
    ctx.fill();

    // Faceted rock / crystal fill
    const g = ctx.createLinearGradient(-rock.radius, -rock.radius, rock.radius, rock.radius);
    if (rock.isCrystal) {
      g.addColorStop(0, '#cffafe');
      g.addColorStop(0.5, style.accent);
      g.addColorStop(1, '#0f2b3c');
    } else {
      g.addColorStop(0, '#94a3b8');
      g.addColorStop(0.5, '#334155');
      g.addColorStop(1, '#0f172a');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    rock.verts.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = rock.isCrystal ? 'rgba(165, 243, 252, 0.65)' : 'rgba(203, 213, 225, 0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  // Landed RV-7 ASTRAEA Ascent Pod with scorch blast pad & blinking beacon ring
  drawLandedPod(ctx, lander, time);

  // Surface survey sites: cryo-geysers, isotope veins, ancient crystal monolith spires
  for (const site of sites) {
    drawSurfaceSite(ctx, site, style, time);
  }

  // Ground-penetrating radar waves
  for (const w of radarWaves) {
    ctx.save();
    ctx.strokeStyle = `rgba(45, 212, 191, ${w.alpha * 0.85})`;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(251, 191, 36, ${w.alpha * 0.45})`;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([8, 8]);
    ctx.beginPath();
    ctx.arc(w.x, w.y, Math.max(4, w.radius - 14), 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Active core-drill plasma laser beam from rover to target
  if (rover.drilling && rover.drillTarget) {
    ctx.save();
    const t = rover.drillTarget;
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(rover.x + Math.cos(rover.angle) * 18, rover.y + Math.sin(rover.angle) * 18);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();

    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(rover.x + Math.cos(rover.angle) * 18, rover.y + Math.sin(rover.angle) * 18);
    ctx.lineTo(t.x, t.y);
    ctx.stroke();

    // Sparks at impact point
    const sp = ctx.createRadialGradient(t.x, t.y, 1, t.x, t.y, 26);
    sp.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    sp.addColorStop(0.45, 'rgba(45, 212, 191, 0.65)');
    sp.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = sp;
    ctx.beginPath();
    ctx.arc(t.x, t.y, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Dual volumetric warm-amber headlight cones illuminating alien terrain ahead of PEREGRINE-7
  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.rotate(rover.angle);
  ctx.globalCompositeOperation = 'screen';
  for (const offset of [-7, 7]) {
    const beam = ctx.createRadialGradient(14, offset, 2, 110, offset * 2.2, 215);
    beam.addColorStop(0, 'rgba(254, 243, 199, 0.52)');
    beam.addColorStop(0.45, 'rgba(251, 191, 36, 0.20)');
    beam.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(14, offset);
    ctx.lineTo(220, offset - 58);
    ctx.lineTo(220, offset + 58);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Detailed 6-wheel articulated survey rover PEREGRINE-7
  drawPeregrineRover(ctx, rover, time);

  // Drifting atmospheric snow / ionized ice crystals
  ctx.save();
  for (const m of motes) {
    ctx.fillStyle = body.kind === 'volcanic' ? `rgba(251, 146, 60, ${m.alpha})` : `rgba(207, 250, 254, ${m.alpha})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();

  // Atmospheric vignette & compact surface topo-radar in bottom-left
  const vig = ctx.createRadialGradient(viewW * 0.5, viewH * 0.5, viewH * 0.35, viewW * 0.5, viewH * 0.5, viewW * 0.72);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(2, 6, 16, 0.52)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, viewW, viewH);

  drawSurfaceRadar(ctx, surface, 88, viewH - 122, 62, time);
}

function drawLandedPod(ctx, lander, time) {
  ctx.save();
  ctx.translate(lander.x, lander.y);

  // Blast scorch pad
  const pad = ctx.createRadialGradient(0, 0, 8, 0, 0, 62);
  pad.addColorStop(0, 'rgba(15, 23, 42, 0.78)');
  pad.addColorStop(0.65, 'rgba(30, 41, 59, 0.35)');
  pad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = pad;
  ctx.beginPath();
  ctx.arc(0, 0, 62, 0, Math.PI * 2);
  ctx.fill();

  // Launch zone perimeter ring
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, 56, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // 4 landing struts & footpads
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 3.2;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI * 0.25;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 14, Math.sin(a) * 14);
    ctx.lineTo(Math.cos(a) * 34, Math.sin(a) * 34);
    ctx.stroke();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * 35, Math.sin(a) * 35, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  // Octagonal lander hull + gold thermal foil
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();

  // Blinking cockpit dome
  const blink = 0.65 + 0.35 * Math.sin(time * 4.2);
  ctx.fillStyle = `rgba(56, 189, 248, ${blink})`;
  ctx.beginPath();
  ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '800 10px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('RV-7 LANDER · LAUNCH [L]', 0, 72);
  ctx.restore();
}

function drawSurfaceSite(ctx, site, style, time) {
  ctx.save();
  ctx.translate(site.x, site.y);

  // Ambient bioluminescent / thermal ground pool
  const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, site.radius * 2.1);
  glow.addColorStop(0, site.sampled ? 'rgba(56, 189, 248, 0.32)' : style.glow);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, site.radius * 2.1, 0, Math.PI * 2);
  ctx.fill();

  if (site.kind === 'geyser') {
    // Erupting cryo-geyser / volcanic fumarole plume
    ctx.fillStyle = '#082f49';
    ctx.strokeStyle = style.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 20, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Twin vertical ionized vapor plumes
    const plumeH = 68 + Math.sin(time * 5.2) * 8;
    const pg = ctx.createLinearGradient(0, 4, 0, -plumeH);
    pg.addColorStop(0, 'rgba(240, 253, 250, 0.92)');
    pg.addColorStop(0.5, style.glow);
    pg.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.quadraticCurveTo(-18, -plumeH * 0.5, -24, -plumeH);
    ctx.lineTo(24, -plumeH);
    ctx.quadraticCurveTo(18, -plumeH * 0.5, 7, 0);
    ctx.closePath();
    ctx.fill();
  } else if (site.kind === 'relic') {
    // Towering ancient crystalline monolith spire with orbiting harmonic ring
    ctx.fillStyle = 'rgba(2, 6, 18, 0.58)';
    ctx.beginPath();
    ctx.ellipse(16, 12, 26, 12, 0.2, 0, Math.PI * 2);
    ctx.fill();

    // Faceted crystal spire body
    const sp = ctx.createLinearGradient(-16, -54, 16, 12);
    sp.addColorStop(0, '#f0fdfa');
    sp.addColorStop(0.45, style.accent);
    sp.addColorStop(1, '#134e4a');
    ctx.fillStyle = sp;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.lineTo(16, -6);
    ctx.lineTo(8, 12);
    ctx.lineTo(-10, 12);
    ctx.lineTo(-16, -8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Orbiting golden glyph halo
    ctx.save();
    ctx.translate(0, -24);
    ctx.rotate(time * 0.7);
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([9, 6]);
    ctx.beginPath();
    ctx.ellipse(0, 0, 32, 11, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  } else {
    // Glowing isotope mineral crystal cluster
    for (const [dx, dy, ang, h] of [
      [-9, 4, -0.45, 22],
      [0, -2, 0.05, 28],
      [10, 5, 0.42, 20],
    ]) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(ang);
      ctx.fillStyle = style.accent;
      ctx.beginPath();
      ctx.moveTo(0, -h);
      ctx.lineTo(6, 0);
      ctx.lineTo(-6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Diegetic targeting brackets & label
  const bSize = site.radius + 8;
  ctx.strokeStyle = site.sampled ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.85)';
  ctx.lineWidth = 1.5;
  for (const [sx, sy] of [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ]) {
    ctx.beginPath();
    ctx.moveTo(sx * bSize, sy * (bSize - 9));
    ctx.lineTo(sx * bSize, sy * bSize);
    ctx.lineTo(sx * (bSize - 9), sy * bSize);
    ctx.stroke();
  }

  ctx.font = '800 10px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  const tag = site.sampled ? `${site.name} · SAMPLED` : `${site.name} · DRILL [E]`;
  const tw = ctx.measureText(tag).width + 12;
  ctx.fillStyle = 'rgba(5, 12, 26, 0.84)';
  ctx.fillRect(-tw * 0.5, bSize + 6, tw, 18);
  ctx.fillStyle = site.sampled ? '#7dd3fc' : '#fde68a';
  ctx.fillText(tag, 0, bSize + 19);
  ctx.restore();
}

function drawPeregrineRover(ctx, rover, time) {
  ctx.save();
  ctx.translate(rover.x, rover.y);
  ctx.rotate(rover.angle);

  // Soft ground shadow beneath chassis
  ctx.fillStyle = 'rgba(2, 6, 16, 0.65)';
  ctx.beginPath();
  ctx.ellipse(2, 4, 24, 15, 0, 0, Math.PI * 2);
  ctx.fill();

  // 6 articulated suspension wheels (3 per side)
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.4;
  for (const wx of [-14, 0, 14]) {
    for (const wy of [-13, 13]) {
      ctx.fillRect(wx - 4.5, wy - 2.6, 9, 5.2);
      ctx.strokeRect(wx - 4.5, wy - 2.6, 9, 5.2);
    }
  }

  // Main ivory-and-gold armored chassis
  ctx.fillStyle = '#e2e8f0';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(19, -6);
  ctx.lineTo(22, 0);
  ctx.lineTo(19, 6);
  ctx.lineTo(-16, 9);
  ctx.lineTo(-20, 5);
  ctx.lineTo(-20, -5);
  ctx.lineTo(-16, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rear golden RTG thermal radiator fins
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-17, -6, 7, 12);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-15, -4, 3, 8);

  // Twin solar deck panels
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(-7, -8, 12, 4);
  ctx.fillRect(-7, 4, 12, 4);

  // Forward sensor mast & glowing cyan optical camera eye
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(9, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  const pulse = 0.78 + 0.22 * Math.sin(time * 6);
  ctx.fillStyle = `rgba(56, 189, 248, ${pulse})`;
  ctx.beginPath();
  ctx.arc(10.5, 0, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Dual warm headlight emitters
  ctx.fillStyle = '#fef08a';
  ctx.beginPath();
  ctx.arc(19, -5, 2.2, 0, Math.PI * 2);
  ctx.arc(19, 5, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawSurfaceRadar(ctx, surface, cx, cy, r, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 14, 28, 0.86)';
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Sweeping sonar line
  const ang = (time * 1.4) % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(45, 212, 191, 0.35)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r);
  ctx.stroke();

  const scale = r / 780;
  // Lander marker
  const lx = cx + (surface.lander.x - surface.rover.x) * scale;
  const ly = cy + (surface.lander.y - surface.rover.y) * scale;
  if (Math.hypot(lx - cx, ly - cy) < r - 4) {
    ctx.fillStyle = '#34d399';
    ctx.fillRect(lx - 3, ly - 3, 6, 6);
  }

  // Site markers
  for (const s of surface.sites) {
    const sx = cx + (s.x - surface.rover.x) * scale;
    const sy = cy + (s.y - surface.rover.y) * scale;
    if (Math.hypot(sx - cx, sy - cy) > r - 4) continue;
    ctx.fillStyle = s.sampled ? '#38bdf8' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(sx, sy, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rover center blip
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '800 9px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#5eead4';
  ctx.fillText('SURFACE RADAR', cx, cy + r - 6);
  ctx.restore();
}
