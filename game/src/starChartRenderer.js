// Holographic Astrolabe Star Chart & Multi-Hop Gravity-Slingshot Route Planner
// Renders mini 3D-textured planet previews, asteroid belt dust bands, polar degree grid,
// Outer Rift storm boundary, and curved gravity-assist transfer splines with delta-V callouts.

import { findDiscoveryForBody } from './discoveryCodex.js';
import { estimateRouteFuelCost } from './shipPhysics.js';
import { isBodyLandable } from './surfaceRover.js';

export function renderHolographicStarChart(canvas, state) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width;
  const h = canvas.height;
  const cx = w * 0.47;
  const cy = h * 0.53;
  const scale = 0.145;

  // 1. Rich cosmic indigo-nebula holographic chart background
  const bg = ctx.createRadialGradient(cx, cy, 18, cx, cy, w * 0.65);
  bg.addColorStop(0, '#0f203d');
  bg.addColorStop(0.45, '#071226');
  bg.addColorStop(1, '#030814');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // Subtle colored nebula clouds on chart
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const [nx, ny, nr, col] of [
    [cx + 150, cy - 50, 175, 'rgba(56, 189, 248, 0.14)'],
    [cx - 170, cy - 85, 165, 'rgba(139, 92, 246, 0.14)'],
    [cx + 210, cy - 120, 155, 'rgba(245, 158, 11, 0.14)'],
    [cx + 180, cy + 90, 145, 'rgba(45, 212, 191, 0.13)'],
  ]) {
    const g = ctx.createRadialGradient(nx, ny, 8, nx, ny, nr);
    g.addColorStop(0, col);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(nx, ny, nr, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // 2. Polar astrolabe coordinate rays & degree ticks
  ctx.save();
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.10)';
  ctx.lineWidth = 1;
  for (let deg = 0; deg < 360; deg += 30) {
    const a = (deg * Math.PI) / 180;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 32, cy + Math.sin(a) * 32);
    ctx.lineTo(cx + Math.cos(a) * 340, cy + Math.sin(a) * 340);
    ctx.stroke();

    if (deg % 60 === 0) {
      ctx.font = '700 9px "Cascadia Mono", Consolas, monospace';
      ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.textAlign = 'center';
      ctx.fillText(`${String(deg).padStart(3, '0')}°`, cx + Math.cos(a) * 326, cy + Math.sin(a) * 326 + 3);
    }
  }

  // Asteroid belt stippled bands
  for (const rock of state.sector.asteroids) {
    const rx = cx + rock.x * scale;
    const ry = cy + rock.y * scale;
    ctx.fillStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.fillRect(rx, ry, 1.8, 1.8);
  }

  // Sector tier rings (Inner Belt, Mid Frontier, Outer Rift Storm Rim)
  const bands = [
    { r: 780, label: 'INNER BELT', color: 'rgba(56, 189, 248, 0.36)', text: '#7dd3fc' },
    { r: 1480, label: 'MID FRONTIER', color: 'rgba(251, 191, 36, 0.34)', text: '#fde68a' },
    { r: 2180, label: 'OUTER RIFT · SOLAR STORM FRONT', color: 'rgba(168, 85, 247, 0.36)', text: '#d8b4fe' },
  ];
  for (const b of bands) {
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([6, 7]);
    ctx.beginPath();
    ctx.arc(cx, cy, b.r * scale, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = '800 10px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = b.text;
    ctx.textAlign = 'left';
    ctx.fillText(b.label, cx + 10, cy - b.r * scale + 13);
  }
  ctx.setLineDash([]);
  ctx.restore();

  // 3. Multi-hop curved gravity-slingshot transfer spline from ship to selected target
  const selected =
    state.sector.bodies.find((b) => b.id === state.mapSelectedBodyId) ??
    state.sector.bodies.find((b) => b.id === 'aethergate');
  const sx = cx + state.ship.x * scale;
  const sy = cy + state.ship.y * scale;

  if (selected) {
    const tx = cx + selected.x * scale;
    const ty = cy + selected.y * scale;
    const dx = tx - sx;
    const dy = ty - sy;
    // Slight orbital gravity-assist curvature control point
    const cpx = (sx + tx) * 0.5 - dy * 0.22;
    const cpy = (sy + ty) * 0.5 + dx * 0.22;

    ctx.save();
    // Luminous outer glow spline
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.26)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cpx, cpy, tx, ty);
    ctx.stroke();

    // Crisp dashed gold trajectory arc
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.quadraticCurveTo(cpx, cpy, tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    // Curved gold transfer arc (callout badge drawn cleanly at top-right after bodies so zero overlap ever!)
    ctx.restore();
  }

  // 4. Plot every celestial body using actual mini 3D-textured planet sprites & status icons
  for (const body of state.sector.bodies) {
    const bx = cx + body.x * scale;
    const by = cy + body.y * scale;
    const hiddenOuter = body.sectorTier === 'outer' && !state.outerRiftRevealed && !body.discovered;
    const hasUnscanned = !body.scanned && Boolean(findDiscoveryForBody(body.id));
    const isSel = selected && selected.id === body.id;

    ctx.save();
    if (isSel) {
      // Rotating brass target reticle on selected destination
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(bx, by, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.35)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(bx, by, 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const sprite = !hiddenOuter && state.planetSprites ? state.planetSprites.get(body.id) : null;
    if (sprite) {
      const dispR = body.kind === 'star' ? 22 : body.kind === 'ringed' ? 15 : Math.max(9, body.radius * 0.16);
      if (body.kind === 'ringed') {
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(-0.32);
        ctx.scale(1, 0.36);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 0, dispR * 1.65, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
      ctx.drawImage(sprite.canvas, bx - dispR * 1.45, by - dispR * 1.45, dispR * 2.9, dispR * 2.9);
    } else if (body.kind === 'gate' && !hiddenOuter) {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(bx, by, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fill();
    } else if (body.isDepot) {
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx - 6, by - 6, 12, 12);
      ctx.fillStyle = '#6ee7b7';
      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = hiddenOuter ? 'rgba(148, 163, 184, 0.38)' : hasUnscanned ? '#fbbf24' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fill();
    }

    // Small status badge (unscanned amber dot or landable teal ring)
    if (!hiddenOuter && hasUnscanned) {
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(bx + 12, by - 10, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (!hiddenOuter && isBodyLandable(body)) {
      ctx.fillStyle = '#2dd4bf';
      ctx.beginPath();
      ctx.arc(bx + 12, by - 10, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp planet name plate (offset Moon Nireus slightly right-up to avoid Thalassa label overlap)
    ctx.font = '800 10px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    const label = hiddenOuter ? 'UNCHARTED SIGNAL' : body.name;
    const lw = ctx.measureText(label).width + 10;
    const lyOff = body.id === 'nireus' ? 14 : 16;
    const lxOff = body.id === 'nireus' ? 38 : 0;
    ctx.fillStyle = 'rgba(4, 10, 22, 0.84)';
    ctx.fillRect(bx + lxOff - lw * 0.5, by + lyOff, lw, 15);
    ctx.fillStyle = hiddenOuter ? '#64748b' : isSel ? '#fde68a' : '#e2e8f0';
    ctx.fillText(label, bx + lxOff, by + lyOff + 11);
    ctx.restore();
  }

  // 5. Ship icon & velocity heading tick
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(-7, -6);
  ctx.lineTo(-4.5, 0);
  ctx.lineTo(-7, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 6. Transfer burn callout badge anchored cleanly in top-right open chart space (zero label overlap!)
  if (selected) {
    const cost = estimateRouteFuelCost(state.ship, selected);
    const disc = findDiscoveryForBody(selected.id);
    const pill = disc && !selected.scanned
      ? `TRANSFER: -${cost}% FUEL · +${disc.dataReward} DATA`
      : `TRANSFER BURN: -${cost}% FUEL`;
    ctx.save();
    ctx.font = '800 11px "Cascadia Mono", Consolas, monospace';
    const pw = ctx.measureText(pill).width + 18;
    const bx = w - pw - 14;
    const by = 14;
    ctx.fillStyle = 'rgba(7, 16, 34, 0.94)';
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 1.4;
    ctx.fillRect(bx, by, pw, 24);
    ctx.strokeRect(bx, by, pw, 24);
    ctx.fillStyle = '#fde68a';
    ctx.textAlign = 'center';
    ctx.fillText(pill, bx + pw * 0.5, by + 16);
    ctx.restore();
  }

  // 7. Compact chart legend at bottom-left of canvas
  ctx.save();
  ctx.fillStyle = 'rgba(6, 13, 28, 0.86)';
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
  ctx.fillRect(14, h - 34, 385, 22);
  ctx.strokeRect(14, h - 34, 385, 22);
  ctx.font = '700 9px "Cascadia Mono", Consolas, monospace';
  const items = [
    ['#fbbf24', 'ANOMALY'],
    ['#2dd4bf', 'LANDABLE'],
    ['#34d399', 'REFUEL DEPOT'],
    ['#38bdf8', 'CATALOGED'],
  ];
  let lx = 26;
  for (const [col, txt] of items) {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(lx, h - 23, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillText(txt, lx + 8, h - 20);
    lx += txt.length * 6.5 + 32;
  }
  ctx.restore();
}
