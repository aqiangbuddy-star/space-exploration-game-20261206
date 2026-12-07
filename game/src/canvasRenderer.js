// High-craft orbital deep-space renderer:
// Volumetric FBM nebula, 3D ray-shaded planets with ring umbra shadows, detailed RV-7 Astraea hull,
// crisp multi-harmonic spectral scan waves, sunlit 3D asteroids, live spectrogram & sector radar.

import { computeTrajectoryPreview } from './shipPhysics.js';
import { findDiscoveryForBody } from './discoveryCodex.js';
import { drawVolumetricBackdrop } from './nebulaBackdrop.js';
import { drawPlanetaryRingHalf } from './planetTextures.js';
import { isBodyLandable } from './surfaceRover.js';

export function renderSpaceScene(ctx, state, width, height, time) {
  const { sector, ship, scanner, camera } = state;

  // 1. Volumetric FBM cosmic nebula, coordinate astrolabe arcs, and 4-layer diffraction starfield
  if (state.nebulaBackdrop) {
    drawVolumetricBackdrop(ctx, state.nebulaBackdrop, camera, width, height, sector, time);
  } else {
    ctx.fillStyle = '#050a16';
    ctx.fillRect(0, 0, width, height);
  }

  ctx.save();
  ctx.translate(width * 0.5 - camera.x, height * 0.5 - camera.y);

  // 2. Gravity-well contour rings & orbital paths for planets
  drawGravityWells(ctx, sector.bodies, ship, time);

  // 3. Sunlit 3D-shaded rocky & crystalline asteroids
  drawAsteroids(ctx, sector.asteroids, time);

  // 4. Celestial bodies: blazing Helios-9 star, 3D-lit planets with front/back rings, stations, relics
  for (const body of sector.bodies) {
    drawCelestialBody(ctx, body, state, time);
  }

  // 5. Predictive curved orbital trajectory & active waypoint guidance vector
  drawWaypointAndTrajectory(ctx, state, time);

  // 6. Glowing amber-cyan drift ribbon & plasma exhaust particles
  drawShipTrailAndParticles(ctx, ship);

  // 7. Signature RV-7 Astraea science-vessel silhouette with twin plasma plumes & RCS puffs
  drawExplorerShip(ctx, ship, time);

  // 8. Crisp multi-harmonic spectral scan waves & anomaly targeting brackets
  drawScanWavesAndLocks(ctx, scanner, time);

  ctx.restore();

  // 9. Diegetic Orbital Sector Radar (bottom-left) & Live Spectral Oscilloscope (when scanning/locked)
  drawSectorRadar(ctx, state, 86, height - 122, 62, time);
  if (scanner.waves.length > 0 || scanner.lockEchoes.length > 0) {
    drawSpectralOscilloscope(ctx, state, 166, height - 166, 210, 88, time);
  }
}

function drawGravityWells(ctx, bodies, ship, time) {
  for (const body of bodies) {
    if (!body.mass) continue;
    const dist = Math.hypot(ship.x - body.x, ship.y - body.y);
    const inWell = dist < body.gravityRadius;

    ctx.save();
    ctx.strokeStyle = inWell
      ? 'rgba(251, 191, 36, 0.34)'
      : body.kind === 'star'
        ? 'rgba(245, 158, 11, 0.14)'
        : 'rgba(125, 211, 252, 0.12)';
    ctx.lineWidth = inWell ? 1.5 : 1.0;
    ctx.setLineDash(inWell ? [8, 6] : [4, 10]);
    ctx.beginPath();
    ctx.arc(body.x, body.y, body.gravityRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Inner slingshot sweet-spot ring when approaching a planet
    if (inWell && body.kind !== 'star') {
      const slingR = body.radius + 95;
      ctx.strokeStyle = `rgba(251, 191, 36, ${0.28 + 0.12 * Math.sin(time * 3.5)})`;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 7]);
      ctx.beginPath();
      ctx.arc(body.x, body.y, slingR, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function drawAsteroids(ctx, asteroids, time) {
  for (const rock of asteroids) {
    const lightAng = Math.atan2(-rock.y, -rock.x);
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rot + time * rock.rotSpeed);

    // 3D sunlit directional shading gradient facing Helios-9
    const lx = Math.cos(lightAng - (rock.rot + time * rock.rotSpeed)) * rock.radius;
    const ly = Math.sin(lightAng - (rock.rot + time * rock.rotSpeed)) * rock.radius;
    const g = ctx.createLinearGradient(lx, ly, -lx, -ly);
    if (rock.tint === '#7dd3fc') {
      g.addColorStop(0, '#bae6fd');
      g.addColorStop(0.5, '#335c7d');
      g.addColorStop(1, '#0b1526');
    } else if (rock.tint === '#b45309') {
      g.addColorStop(0, '#f59e0b');
      g.addColorStop(0.5, '#5c3317');
      g.addColorStop(1, '#120b09');
    } else {
      g.addColorStop(0, '#cbd5e1');
      g.addColorStop(0.5, '#475569');
      g.addColorStop(1, '#0c1220');
    }

    ctx.fillStyle = g;
    ctx.beginPath();
    rock.vertices.forEach((v, i) => (i === 0 ? ctx.moveTo(v.x, v.y) : ctx.lineTo(v.x, v.y)));
    ctx.closePath();
    ctx.fill();

    // Sunlit rim highlight or active sonar flash
    if (rock.highlightAlpha > 0.02) {
      ctx.strokeStyle = `rgba(56, 224, 248, ${0.4 + rock.highlightAlpha * 0.6})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    } else {
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.22)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawCelestialBody(ctx, body, state, time) {
  const { ship, planetSprites } = state;
  const sprite = planetSprites ? planetSprites.get(body.id) : null;

  ctx.save();
  ctx.translate(body.x, body.y);

  // Back half of planetary rings (with real planet umbra shadow!) drawn behind sphere
  if (body.kind === 'ringed') {
    drawPlanetaryRingHalf(ctx, body, false);
  }

  // Blazing star coronal rays & solar prominence loops
  if (body.kind === 'star') {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const rays = ctx.createRadialGradient(0, 0, body.radius * 0.9, 0, 0, body.radius * 3.1);
    rays.addColorStop(0, 'rgba(255, 237, 170, 0.55)');
    rays.addColorStop(0.35, 'rgba(245, 158, 11, 0.22)');
    rays.addColorStop(0.7, 'rgba(234, 88, 12, 0.06)');
    rays.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = rays;
    ctx.beginPath();
    ctx.arc(0, 0, body.radius * 3.1, 0, Math.PI * 2);
    ctx.fill();

    // Solar flare prominence arcs
    ctx.strokeStyle = 'rgba(253, 186, 116, 0.45)';
    ctx.lineWidth = 3;
    for (let k = 0; k < 5; k++) {
      const a = k * 1.28 + time * 0.08;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * (body.radius * 0.95), Math.sin(a) * (body.radius * 0.95), 24 + (k % 2) * 10, a - 1.1, a + 1.1);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (body.kind === 'station') {
    drawOrbitalStation(ctx, body, time);
  } else if (body.kind === 'derelict') {
    drawDerelictRelay(ctx, body, time);
  } else if (body.kind === 'gate') {
    drawAetherGate(ctx, body, time);
  } else if (body.kind === 'anomaly') {
    drawUmbraMonolith(ctx, body, sprite, time);
  } else if (sprite) {
    // Draw pre-baked 3D ray-shaded planet sphere sprite
    ctx.drawImage(sprite.canvas, -sprite.offset, -sprite.offset);

    // Extra live atmospheric accents: cryo-geysers on Cryo-Spire VII, volcanic embers on Caldera IV
    if (body.id === 'cryospire') {
      drawCryoPlumes(ctx, body.radius, time);
    } else if (body.id === 'caldera') {
      drawVolcanicEmbers(ctx, body.radius, time);
    }
  } else {
    ctx.fillStyle = body.palette[1];
    ctx.beginPath();
    ctx.arc(0, 0, body.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Front half of planetary rings drawn cleanly in front of sphere + sparkling ring dust
  if (body.kind === 'ringed') {
    drawPlanetaryRingHalf(ctx, body, true);
    drawRingIceGlints(ctx, body, time);
  }

  // Subtle brass anomaly pulse ring on unscanned discovery worlds
  const hasAnomaly = !body.scanned && Boolean(findDiscoveryForBody(body.id));
  if (hasAnomaly) {
    const pulseR = body.radius + 13 + Math.sin(time * 3.1) * 4;
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Diegetic world placard with distance, anomaly status, or [L] LAND ROVER prompt
  const distToShip = Math.hypot(body.x - ship.x, body.y - ship.y);
  const canLand = isBodyLandable(body) && distToShip <= body.radius + 175;
  const labelY = body.radius + (body.kind === 'ringed' ? 42 : 28);

  if (body.kind !== 'star' || distToShip < 820) {
    const tag = body.isDepot
      ? `${body.name} · REFUEL [E]`
      : canLand
        ? `${body.name} · LAND ROVER [L]`
        : hasAnomaly
          ? `${body.name} · ANOMALY`
          : body.scanned
            ? `${body.name} · LOGGED`
            : body.name;

    ctx.font = '800 11px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(tag).width + 18;
    ctx.fillStyle = 'rgba(6, 13, 26, 0.84)';
    ctx.strokeStyle = canLand
      ? 'rgba(45, 212, 191, 0.85)'
      : hasAnomaly
        ? 'rgba(251, 191, 36, 0.75)'
        : body.isDepot
          ? 'rgba(52, 211, 153, 0.65)'
          : 'rgba(125, 211, 252, 0.35)';
    ctx.lineWidth = 1.1;
    ctx.fillRect(-tw * 0.5, labelY - 12, tw, 20);
    ctx.strokeRect(-tw * 0.5, labelY - 12, tw, 20);

    ctx.fillStyle = canLand ? '#5eead4' : hasAnomaly ? '#fde68a' : body.isDepot ? '#6ee7b7' : '#e2e8f0';
    ctx.fillText(tag, 0, labelY + 2);

    ctx.font = '700 10px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
    ctx.fillText(`${Math.round(distToShip)} m`, 0, labelY + 22);
  }

  ctx.restore();
}

function drawRingIceGlints(ctx, body, time) {
  ctx.save();
  ctx.rotate(body.ringTilt || -0.34);
  ctx.scale(1, 0.34);
  const rIn = body.ringInner || body.radius * 1.35;
  const rOut = body.ringOuter || body.radius * 2.05;
  for (let i = 0; i < 28; i++) {
    const a = (i * 0.41 + time * (0.08 + (i % 4) * 0.02)) % (Math.PI * 2);
    if (a < 0.08 || a > Math.PI - 0.08) continue;
    const rr = rIn + ((i * 37) % 100) / 100 * (rOut - rIn);
    const sparkle = 0.35 + 0.65 * Math.abs(Math.sin(time * 2.7 + i * 1.9));
    ctx.fillStyle = i % 3 === 0 ? `rgba(254, 243, 199, ${sparkle})` : `rgba(224, 242, 254, ${sparkle})`;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rr, Math.sin(a) * rr, i % 5 === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawCryoPlumes(ctx, radius, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const ang of [-1.18, -0.78, 0.92]) {
    const len = 42 + Math.sin(time * 4 + ang * 3) * 8;
    const bx = Math.cos(ang) * (radius - 2);
    const by = Math.sin(ang) * (radius - 2);
    const tx = Math.cos(ang) * (radius + len);
    const ty = Math.sin(ang) * (radius + len);
    const g = ctx.createLinearGradient(bx, by, tx, ty);
    g.addColorStop(0, 'rgba(204, 251, 241, 0.85)');
    g.addColorStop(0.55, 'rgba(45, 212, 191, 0.35)');
    g.addColorStop(1, 'rgba(45, 212, 191, 0)');
    ctx.strokeStyle = g;
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.lineTo(tx, ty);
    ctx.stroke();
  }
  ctx.restore();
}

function drawVolcanicEmbers(ctx, radius, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (let i = 0; i < 12; i++) {
    const a = i * 0.55 + time * 0.12;
    const lift = ((time * 14 + i * 11) % 28);
    const alpha = Math.max(0, 1 - lift / 28) * 0.8;
    ctx.fillStyle = `rgba(251, 146, 60, ${alpha})`;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * (radius + lift), Math.sin(a) * (radius + lift), 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawOrbitalStation(ctx, body, time) {
  // Docking corridor halo
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.25)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, body.radius + 95, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  // Twin photovoltaic solar wings with structural trusses
  ctx.save();
  ctx.rotate(-0.35);
  ctx.fillStyle = '#0f2942';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.4;
  for (const side of [-1, 1]) {
    ctx.fillRect(side > 0 ? 18 : -54, -9, 36, 18);
    ctx.strokeRect(side > 0 ? 18 : -54, -9, 36, 18);
    // Solar cell grid lines
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.35)';
    ctx.beginPath();
    ctx.moveTo(side > 0 ? 18 : -54, 0);
    ctx.lineTo(side > 0 ? 54 : -18, 0);
    for (let x = 27; x < 54; x += 9) {
      const gx = side > 0 ? x : -x;
      ctx.moveTo(gx, -9);
      ctx.lineTo(gx, 9);
    }
    ctx.stroke();
    ctx.strokeStyle = '#38bdf8';
  }
  ctx.restore();

  // Rotating octagonal habitat ring
  ctx.save();
  ctx.rotate(time * 0.22);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * 21;
    const y = Math.sin(a) * 21;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.stroke();

  // Spokes & central docking hub
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(-Math.cos(a) * 20, -Math.sin(a) * 20);
    ctx.lineTo(Math.cos(a) * 20, Math.sin(a) * 20);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = body.palette[1];
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const blink = 0.55 + 0.45 * Math.sin(time * 4.5);
  ctx.fillStyle = `rgba(52, 211, 153, ${blink})`;
  ctx.beginPath();
  ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
  ctx.fill();
}

function drawDerelictRelay(ctx, body, time) {
  ctx.save();
  ctx.rotate(time * 0.16);
  // Broken parabolic dish & spine
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, -4, 18, Math.PI * 0.15, Math.PI * 0.85);
  ctx.stroke();

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -20);
  ctx.lineTo(0, 22);
  ctx.moveTo(-14, 8);
  ctx.lineTo(14, 8);
  ctx.stroke();

  const ping = 0.5 + 0.5 * Math.sin(time * 5.2);
  ctx.fillStyle = `rgba(34, 211, 238, ${ping})`;
  ctx.beginPath();
  ctx.arc(0, -21, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawUmbraMonolith(ctx, body, sprite, time) {
  // Warped violet-gold accretion disk
  ctx.save();
  ctx.rotate(-0.42);
  ctx.scale(1, 0.36);
  const acc = ctx.createRadialGradient(0, 0, body.radius * 0.8, 0, 0, body.radius * 2.4);
  acc.addColorStop(0, 'rgba(245, 208, 254, 0.92)');
  acc.addColorStop(0.4, 'rgba(168, 85, 247, 0.55)');
  acc.addColorStop(0.75, 'rgba(99, 102, 241, 0.18)');
  acc.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = acc;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (sprite) {
    ctx.drawImage(sprite.canvas, -sprite.offset, -sprite.offset);
  }
  // Event horizon dark core + Einstein lensing ring
  ctx.fillStyle = '#03010a';
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 0.62, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = `rgba(245, 208, 254, ${0.7 + 0.25 * Math.sin(time * 3)})`;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 0.68, 0, Math.PI * 2);
  ctx.stroke();
}

function drawAetherGate(ctx, body, time) {
  // Radiant golden-cyan inner vortex
  const v = ctx.createRadialGradient(0, 0, 4, 0, 0, body.radius * 1.45);
  v.addColorStop(0, 'rgba(254, 243, 199, 0.92)');
  v.addColorStop(0.35, 'rgba(56, 189, 248, 0.45)');
  v.addColorStop(0.75, 'rgba(245, 158, 11, 0.14)');
  v.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = v;
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 1.45, 0, Math.PI * 2);
  ctx.fill();

  // Concentric carved brass-gold astrolabe rings
  ctx.save();
  ctx.rotate(time * 0.24);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 5;
  ctx.setLineDash([28, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 0.92, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate(-time * 0.38);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, body.radius * 0.66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.setLineDash([]);
  ctx.fillStyle = '#fffbeb';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
}

function drawWaypointAndTrajectory(ctx, state, time) {
  const { ship, sector, waypointBodyId } = state;

  // Curved predictive gravitational trajectory spline
  const pts = computeTrajectoryPreview(ship, sector.bodies, 42, 0.085);
  ctx.save();
  for (let i = 0; i < pts.length; i += 2) {
    const t = i / pts.length;
    ctx.fillStyle = `rgba(125, 211, 252, ${(1 - t) * 0.65})`;
    ctx.beginPath();
    ctx.arc(pts[i].x, pts[i].y, 2.2 * (1 - t * 0.4), 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle brass vector line & pulsing diamond on locked waypoint
  const wp = sector.bodies.find((b) => b.id === waypointBodyId);
  if (wp) {
    const dist = Math.hypot(wp.x - ship.x, wp.y - ship.y);
    if (dist > wp.radius + 75) {
      const ang = Math.atan2(wp.y - ship.y, wp.x - ship.x);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([6, 10]);
      ctx.beginPath();
      ctx.moveTo(ship.x + Math.cos(ang) * 34, ship.y + Math.sin(ang) * 34);
      ctx.lineTo(wp.x - Math.cos(ang) * (wp.radius + 26), wp.y - Math.sin(ang) * (wp.radius + 26));
      ctx.stroke();
      ctx.setLineDash([]);

      // Rotating brass waypoint diamond around ship compass ring
      const rx = ship.x + Math.cos(ang) * 52;
      const ry = ship.y + Math.sin(ang) * 52;
      ctx.translate(rx, ry);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(251, 191, 36, ${0.75 + 0.25 * Math.sin(time * 4)})`;
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(-4, -4.5);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-4, 4.5);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawShipTrailAndParticles(ctx, ship) {
  // Smooth glowing ribbon trail with warm amber-gold core on active thrust
  if (ship.trail.length > 2) {
    ctx.save();
    for (let i = 1; i < ship.trail.length; i++) {
      const a = ship.trail[i - 1];
      const b = ship.trail[i];
      const frac = i / ship.trail.length;
      ctx.strokeStyle = b.thrust
        ? `rgba(251, 191, 36, ${frac * 0.78})`
        : `rgba(56, 189, 248, ${frac * 0.42})`;
      ctx.lineWidth = (b.thrust ? 5.2 : 2.6) * frac;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Luminous plasma exhaust & RCS puffs
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  for (const p of ship.particles) {
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.hot
      ? `rgba(253, 224, 71, ${alpha * 0.85})`
      : `rgba(56, 189, 248, ${alpha * 0.75})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * (0.5 + alpha * 0.6), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawExplorerShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);

  // Twin cobalt-gold plasma engine plumes with Mach shock diamonds when thrusting
  if (ship.thrusting) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const flicker = 0.88 + 0.24 * Math.sin(time * 38);
    const len = 34 * flicker;
    for (const ey of [-6.5, 6.5]) {
      const g = ctx.createLinearGradient(-14, ey, -14 - len, ey);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
      g.addColorStop(0.28, 'rgba(253, 224, 71, 0.92)');
      g.addColorStop(0.65, 'rgba(56, 189, 248, 0.65)');
      g.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(-14, ey - 3.6);
      ctx.lineTo(-14 - len, ey);
      ctx.lineTo(-14, ey + 3.6);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // Crisp white RCS attitude puffs when steering
  if (ship.turningLeft || ship.turningRight) {
    ctx.save();
    ctx.fillStyle = 'rgba(224, 242, 254, 0.72)';
    const dir = ship.turningRight ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(11, dir * 5);
    ctx.lineTo(14, dir * 18);
    ctx.lineTo(8, dir * 16);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Swept articulated science-vessel wings (dark slate + golden trim booms)
  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(6, -5);
  ctx.lineTo(-10, -21);
  ctx.lineTo(-17, -18);
  ctx.lineTo(-12, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(6, 5);
  ctx.lineTo(-10, 21);
  ctx.lineTo(-17, 18);
  ctx.lineTo(-12, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden astrolabe wingtip sensor booms
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-9, -19);
  ctx.lineTo(3, -15);
  ctx.moveTo(-9, 19);
  ctx.lineTo(3, 15);
  ctx.stroke();

  // Twin engine nacelles
  ctx.fillStyle = '#334155';
  ctx.fillRect(-16, -9.5, 9, 5);
  ctx.fillRect(-16, 4.5, 9, 5);

  // Main ceramic-ivory sculpted fuselage
  const hullGrad = ctx.createLinearGradient(0, -10, 0, 10);
  hullGrad.addColorStop(0, '#f8fafc');
  hullGrad.addColorStop(0.55, '#cbd5e1');
  hullGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = hullGrad;
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(23, 0);
  ctx.lineTo(9, -7.5);
  ctx.lineTo(-13, -7);
  ctx.lineTo(-16, 0);
  ctx.lineTo(-13, 7);
  ctx.lineTo(9, 7.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass dorsal survey stripe
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(-9, -2.2, 13, 4.4);

  // Glowing sapphire cockpit visor
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.ellipse(10.5, 0, 5.5, 2.8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#e0f2fe';
  ctx.beginPath();
  ctx.ellipse(12, -0.7, 2.2, 1.0, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawScanWavesAndLocks(ctx, scanner, time) {
  // Crisp multi-harmonic spectral scan rings (thin luminous arcs, never obscuring planets!)
  for (const w of scanner.waves) {
    ctx.save();
    // Primary sharp cyan wavefront
    ctx.strokeStyle = `rgba(56, 224, 248, ${w.alpha * 0.92})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.stroke();

    // Subtle thin glowing band right inside wavefront
    const innerR = Math.max(2, w.radius - 26);
    const band = ctx.createRadialGradient(w.x, w.y, innerR, w.x, w.y, w.radius);
    band.addColorStop(0, 'rgba(56, 189, 248, 0)');
    band.addColorStop(0.82, `rgba(56, 189, 248, ${w.alpha * 0.14})`);
    band.addColorStop(1, `rgba(186, 230, 253, ${w.alpha * 0.32})`);
    ctx.fillStyle = band;
    ctx.beginPath();
    ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
    ctx.fill();

    // Secondary golden harmonic dashed ring + sweeping calibration ticks
    ctx.strokeStyle = `rgba(251, 191, 36, ${w.alpha * 0.58})`;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([12, 10]);
    ctx.beginPath();
    ctx.arc(w.x, w.y, Math.max(4, w.radius - 12), time * 0.6, time * 0.6 + Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // High-precision brass targeting brackets on locked anomalies
  for (const e of scanner.lockEchoes) {
    const a = Math.min(1, e.life / (e.maxLife * 0.5));
    const r = e.radius;
    ctx.save();
    ctx.translate(e.x, e.y);
    ctx.strokeStyle = e.isAnomaly ? `rgba(251, 191, 36, ${a})` : `rgba(56, 189, 248, ${a})`;
    ctx.lineWidth = 2.1;

    // 4 precision corner brackets
    const b = r + 10;
    const arm = 14;
    for (const [sx, sy] of [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ]) {
      ctx.beginPath();
      ctx.moveTo(sx * b, sy * (b - arm));
      ctx.lineTo(sx * b, sy * b);
      ctx.lineTo(sx * (b - arm), sy * b);
      ctx.stroke();
    }

    ctx.font = '800 11px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(e.label).width + 16;
    ctx.fillStyle = `rgba(6, 13, 26, ${a * 0.88})`;
    ctx.fillRect(-tw * 0.5, -b - 25, tw, 20);
    ctx.strokeRect(-tw * 0.5, -b - 25, tw, 20);
    ctx.fillStyle = e.isAnomaly ? `rgba(253, 230, 138, ${a})` : `rgba(186, 230, 253, ${a})`;
    ctx.fillText(e.label, 0, -b - 11);
    ctx.restore();
  }
}

function drawSpectralOscilloscope(ctx, state, x, y, w, h, time) {
  ctx.save();
  ctx.fillStyle = 'rgba(6, 14, 28, 0.88)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.fillRect(x, y, w, h);
  ctx.strokeRect(x, y, w, h);

  // Header
  ctx.font = '800 9px "Cascadia Mono", Consolas, monospace';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('SPECTRAL ECHO TELEMETRY', x + 9, y + 14);
  ctx.fillStyle = '#38bdf8';
  ctx.textAlign = 'right';
  ctx.fillText('LOCK 98.4%', x + w - 9, y + 14);
  ctx.textAlign = 'left';

  // Live harmonic resonance waveform
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x + 8, y + 40);
  ctx.lineTo(x + w - 8, y + 40);
  ctx.stroke();

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let i = 0; i <= 54; i++) {
    const t = i / 54;
    const px = x + 8 + t * (w - 16);
    const env = Math.sin(t * Math.PI);
    const py =
      y +
      40 +
      env *
        (Math.sin(t * 22 + time * 6) * 11 +
          Math.sin(t * 43 - time * 9) * 5 +
          Math.cos(t * 11 + time * 3) * 4);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();

  // Composition spectral readout bars
  const bars = [
    { k: 'H2O', pct: 0.64, col: '#38bdf8' },
    { k: 'Xe', pct: 0.42, col: '#2dd4bf' },
    { k: 'RELIC', pct: 0.84, col: '#fbbf24' },
  ];
  bars.forEach((b, idx) => {
    const bx = x + 9 + idx * 66;
    const by = y + 66;
    ctx.font = '700 8px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = '#94a3b8';
    ctx.fillText(b.k, bx, by);
    ctx.fillStyle = 'rgba(148, 163, 184, 0.2)';
    ctx.fillRect(bx, by + 4, 56, 5);
    ctx.fillStyle = b.col;
    ctx.fillRect(bx, by + 4, 56 * b.pct, 5);
  });

  ctx.restore();
}

function drawSectorRadar(ctx, state, cx, cy, r, time) {
  const { sector, ship, outerRiftRevealed } = state;
  const scale = r / 2350;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 13, 26, 0.88)';
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner concentric sector rings
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  for (const frac of [0.35, 0.68]) {
    ctx.beginPath();
    ctx.arc(cx, cy, r * frac, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Sweeping radar cone
  const sweep = (time * 0.95) % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.42)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweep) * r, cy + Math.sin(sweep) * r);
  ctx.stroke();

  for (const body of sector.bodies) {
    if (body.sectorTier === 'outer' && !outerRiftRevealed && !body.discovered) continue;
    const bx = cx + body.x * scale;
    const by = cy + body.y * scale;
    const hasAnom = !body.scanned && Boolean(findDiscoveryForBody(body.id));
    ctx.fillStyle =
      body.kind === 'star'
        ? '#fde047'
        : body.isDepot
          ? '#34d399'
          : hasAnom
            ? '#f59e0b'
            : '#38bdf8';
    ctx.beginPath();
    ctx.arc(bx, by, body.kind === 'star' ? 4.4 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ship arrow marker
  const sx = cx + ship.x * scale;
  const sy = cy + ship.y * scale;
  ctx.translate(sx, sy);
  ctx.rotate(ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -3.5);
  ctx.lineTo(-2.5, 0);
  ctx.lineTo(-4, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.font = '800 9px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('SECTOR RADAR', cx, cy + r + 13);
  ctx.restore();
}
