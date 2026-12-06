import { computeTrajectoryPreview } from './shipPhysics.js';
import { findDiscoveryForBody } from './discoveryCodex.js';

export function renderSpaceScene(ctx, state, width, height, time) {
  const { ship, sector, scanner, camera } = state;

  // 1. Deep space backdrop
  const bg = ctx.createRadialGradient(
    width * 0.42,
    height * 0.45,
    40,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.85
  );
  bg.addColorStop(0, '#0a162c');
  bg.addColorStop(0.55, '#060d1d');
  bg.addColorStop(1, '#03060f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Parallax nebula clouds & starfield
  renderNebulae(ctx, sector.nebulae, camera, width, height);
  renderStarfield(ctx, sector.stars, camera, width, height, time);

  // World-space transform
  ctx.save();
  ctx.translate(width * 0.5 - camera.x, height * 0.5 - camera.y);

  // 3. Subtle orbital zone circles & astrogation crosshairs around Helios-9
  renderOrbitalGrid(ctx, state.outerRiftRevealed);

  // 4. Waypoint guide line
  if (state.waypointBodyId) {
    const wp = sector.bodies.find((b) => b.id === state.waypointBodyId);
    if (wp) renderWaypointBeam(ctx, ship, wp, time);
  }

  // 5. Asteroid belt rocks
  renderAsteroids(ctx, sector.asteroids, time);

  // 6. Celestial bodies & gravity wells
  for (const body of sector.bodies) {
    renderCelestialBody(ctx, body, time, state);
  }

  // 7. Predictive gravity-curved trajectory & glowing drift trail
  const preview = computeTrajectoryPreview(ship, sector.bodies, 36, 0.085);
  renderTrajectoryArc(ctx, preview);
  renderShipDriftTrail(ctx, ship);

  // 8. Spectral scan pulse waves & target lock echoes
  renderScanTelemetry(ctx, scanner, time);

  // 9. Explorer ship RV-7 Astraea + thruster particles
  renderExhaustParticles(ctx, ship.particles);
  renderExplorerShip(ctx, ship, time);

  ctx.restore();

  // 10. Diegetic Sector Radar in bottom-left
  renderSectorRadar(ctx, state, width, height, time);
}

function renderNebulae(ctx, nebulae, camera, width, height) {
  for (const neb of nebulae) {
    const sx = width * 0.5 + (neb.x - camera.x) * 0.65;
    const sy = height * 0.5 + (neb.y - camera.y) * 0.65;
    if (sx < -neb.r || sx > width + neb.r || sy < -neb.r || sy > height + neb.r) continue;
    const grad = ctx.createRadialGradient(sx, sy, neb.r * 0.08, sx, sy, neb.r);
    grad.addColorStop(0, neb.color);
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(sx, sy, neb.r, 0, Math.PI * 2);
    ctx.fill();
  }
}

function renderStarfield(ctx, stars, camera, width, height, time) {
  for (const star of stars) {
    const px = ((star.x - camera.x * star.layer) % (width + 240) + width + 240) % (width + 240) - 120;
    const py = ((star.y - camera.y * star.layer) % (height + 240) + height + 240) % (height + 240) - 120;
    const twinkle = 0.72 + 0.28 * Math.sin(time * 2.1 + star.twinklePhase);
    ctx.globalAlpha = star.alpha * twinkle;
    ctx.fillStyle = star.color;
    ctx.beginPath();
    ctx.arc(px, py, star.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function renderOrbitalGrid(ctx, outerRevealed) {
  const rings = [
    { r: 780, label: 'INNER BELT BOUNDARY', color: 'rgba(56, 189, 248, 0.14)' },
    { r: 1480, label: outerRevealed ? 'OUTER RIFT CORRIDOR (CHARTED)' : 'OUTER RIFT BOUNDARY', color: 'rgba(245, 158, 11, 0.16)' },
    { r: 2180, label: 'FAR RIM', color: 'rgba(168, 85, 247, 0.14)' },
  ];
  ctx.save();
  ctx.setLineDash([8, 12]);
  ctx.lineWidth = 1;
  for (const ring of rings) {
    ctx.strokeStyle = ring.color;
    ctx.beginPath();
    ctx.arc(0, 0, ring.r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function renderWaypointBeam(ctx, ship, target, time) {
  ctx.save();
  const grad = ctx.createLinearGradient(ship.x, ship.y, target.x, target.y);
  grad.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
  grad.addColorStop(1, 'rgba(245, 158, 11, 0.55)');
  ctx.strokeStyle = grad;
  ctx.lineWidth = 1.6;
  ctx.setLineDash([7, 9]);
  ctx.lineDashOffset = -time * 28;
  ctx.beginPath();
  ctx.moveTo(ship.x, ship.y);
  ctx.lineTo(target.x, target.y);
  ctx.stroke();
  ctx.restore();
}

function renderAsteroids(ctx, asteroids, time) {
  for (const rock of asteroids) {
    ctx.save();
    ctx.translate(rock.x, rock.y);
    ctx.rotate(rock.rot + time * rock.rotSpeed);
    ctx.beginPath();
    rock.vertices.forEach((v, idx) => {
      if (idx === 0) ctx.moveTo(v.x, v.y);
      else ctx.lineTo(v.x, v.y);
    });
    ctx.closePath();
    ctx.fillStyle = '#1e293b';
    ctx.fill();
    ctx.lineWidth = rock.highlightAlpha > 0.05 ? 2 : 1.1;
    ctx.strokeStyle =
      rock.highlightAlpha > 0.05
        ? `rgba(125, 211, 252, ${0.4 + rock.highlightAlpha * 0.6})`
        : rock.tint;
    ctx.stroke();
    ctx.restore();
  }
}

export function renderCelestialBody(ctx, body, time, state) {
  ctx.save();
  ctx.translate(body.x, body.y);

  // Gravity well ring
  if (body.mass > 0) {
    ctx.save();
    ctx.strokeStyle =
      body.kind === 'anomaly'
        ? 'rgba(168, 85, 247, 0.22)'
        : body.kind === 'star'
          ? 'rgba(251, 191, 36, 0.16)'
          : 'rgba(56, 189, 248, 0.15)';
    ctx.lineWidth = 1;
    ctx.setLineDash([5, 9]);
    ctx.beginPath();
    ctx.arc(0, 0, body.gravityRadius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Sunlight direction from Helios-9 at (0,0)
  const sunAngle = Math.atan2(-body.y, -body.x);

  if (body.kind === 'star') {
    renderStar(ctx, body, time);
  } else if (body.kind === 'ringed') {
    renderRingedPlanet(ctx, body, sunAngle, time);
  } else if (body.kind === 'station') {
    renderOrbitalStation(ctx, body, time);
  } else if (body.kind === 'derelict') {
    renderDerelictProbe(ctx, body, time);
  } else if (body.kind === 'anomaly') {
    renderUmbraMonolith(ctx, body, time);
  } else if (body.kind === 'gate') {
    renderAetherGate(ctx, body, time);
  } else {
    renderRockyOrIcePlanet(ctx, body, sunAngle, time);
  }

  // Target selection / anomaly beacon ring
  const hasUnscanned = !body.scanned && Boolean(findDiscoveryForBody(body.id));
  if (hasUnscanned) {
    const pulse = 0.5 + 0.5 * Math.sin(time * 3.2);
    ctx.strokeStyle = `rgba(251, 191, 36, ${0.42 + pulse * 0.48})`;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 0, body.radius + 14 + pulse * 7, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Diegetic world label
  const distToShip = Math.hypot(body.x - state.ship.x, body.y - state.ship.y);
  ctx.font = '700 12px "Cascadia Mono", Consolas, monospace';
  ctx.textAlign = 'center';
  const labelY = body.radius + (body.kind === 'ringed' ? 42 : 24);
  const tagText = body.isDepot
    ? `${body.name} · REFUEL [E]`
    : hasUnscanned
      ? `${body.name} · ANOMALY`
      : `${body.name}${body.kind !== 'star' ? ' · LOGGED' : ''}`;

  const tw = ctx.measureText(tagText).width;
  ctx.fillStyle = 'rgba(6, 13, 27, 0.8)';
  ctx.fillRect(-tw / 2 - 8, labelY - 12, tw + 16, 18);
  ctx.strokeStyle = hasUnscanned
    ? 'rgba(245, 158, 11, 0.6)'
    : body.isDepot
      ? 'rgba(52, 211, 153, 0.6)'
      : 'rgba(56, 189, 248, 0.4)';
  ctx.lineWidth = 1;
  ctx.strokeRect(-tw / 2 - 8, labelY - 12, tw + 16, 18);
  ctx.fillStyle = hasUnscanned ? '#fde68a' : body.isDepot ? '#a7f3d0' : '#bae6fd';
  ctx.fillText(tagText, 0, labelY + 1);

  if (distToShip < 680 && body.kind !== 'star') {
    ctx.font = '600 10px "Cascadia Mono", Consolas, monospace';
    ctx.fillStyle = '#93acc8';
    ctx.fillText(`${Math.round(distToShip)} m`, 0, labelY + 18);
  }

  ctx.restore();
}

function renderStar(ctx, body, time) {
  const r = body.radius;
  const corona = ctx.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.4);
  corona.addColorStop(0, 'rgba(255, 251, 235, 0.98)');
  corona.addColorStop(0.35, 'rgba(251, 191, 36, 0.55)');
  corona.addColorStop(0.68, 'rgba(234, 88, 12, 0.18)');
  corona.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = corona;
  ctx.beginPath();
  ctx.arc(0, 0, r * 2.4, 0, Math.PI * 2);
  ctx.fill();

  const core = ctx.createRadialGradient(-r * 0.2, -r * 0.2, r * 0.1, 0, 0, r);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.55, '#fde68a');
  core.addColorStop(0.88, '#f59e0b');
  core.addColorStop(1, '#ea580c');
  ctx.fillStyle = core;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  // Animated solar flare arcs
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.45)';
  ctx.lineWidth = 2.4;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + time * 0.18;
    ctx.beginPath();
    ctx.arc(0, 0, r + 9 + Math.sin(time * 2 + i) * 5, a, a + 0.52);
    ctx.stroke();
  }
}

function renderRingedPlanet(ctx, body, sunAngle, time) {
  const r = body.radius;
  // Back half of rings
  drawPlanetRings(ctx, body, true);

  // Atmospheric glow
  const halo = ctx.createRadialGradient(0, 0, r * 0.85, 0, 0, r * 1.38);
  halo.addColorStop(0, body.atmosphere);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38, 0, Math.PI * 2);
  ctx.fill();

  // Planet sphere clipped with banded clouds & sunlight shading
  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  const lx = Math.cos(sunAngle) * r * 0.45;
  const ly = Math.sin(sunAngle) * r * 0.45;
  const grad = ctx.createRadialGradient(lx, ly, r * 0.12, 0, 0, r * 1.2);
  grad.addColorStop(0, body.palette[3]);
  grad.addColorStop(0.45, body.palette[2]);
  grad.addColorStop(0.78, body.palette[1]);
  grad.addColorStop(1, '#041224');
  ctx.fillStyle = grad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Swirling atmospheric bands
  ctx.rotate(body.ringTilt);
  const bands = [-0.62, -0.34, -0.08, 0.18, 0.48];
  bands.forEach((b, idx) => {
    ctx.fillStyle = idx % 2 === 0 ? 'rgba(186, 230, 253, 0.16)' : 'rgba(7, 35, 66, 0.24)';
    ctx.fillRect(-r * 1.2, b * r + Math.sin(time * 0.4 + idx) * 2, r * 2.4, r * 0.15);
  });

  // Night terminator shadow
  const shadow = ctx.createRadialGradient(-lx * 1.3, -ly * 1.3, r * 0.2, 0, 0, r * 1.1);
  shadow.addColorStop(0, 'rgba(2, 6, 18, 0.72)');
  shadow.addColorStop(0.55, 'rgba(2, 6, 18, 0.15)');
  shadow.addColorStop(1, 'rgba(2, 6, 18, 0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // Crisp sunlit crescent rim
  ctx.strokeStyle = 'rgba(186, 230, 253, 0.65)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, sunAngle - 1.15, sunAngle + 1.15);
  ctx.stroke();

  // Front half of rings
  drawPlanetRings(ctx, body, false);
}

function drawPlanetRings(ctx, body, isBack) {
  ctx.save();
  ctx.rotate(body.ringTilt);
  ctx.scale(1, 0.34);
  const start = isBack ? Math.PI : 0;
  const end = isBack ? Math.PI * 2 : Math.PI;

  const layers = [
    { rad: body.ringInner + 8, width: 13, color: 'rgba(186, 230, 253, 0.34)' },
    { rad: body.ringInner + 28, width: 18, color: 'rgba(56, 189, 248, 0.28)' },
    { rad: body.ringOuter - 14, width: 10, color: 'rgba(253, 230, 138, 0.22)' },
  ];
  for (const layer of layers) {
    ctx.strokeStyle = layer.color;
    ctx.lineWidth = layer.width;
    ctx.beginPath();
    ctx.arc(0, 0, layer.rad, start, end);
    ctx.stroke();
  }
  ctx.restore();
}

function renderRockyOrIcePlanet(ctx, body, sunAngle, time) {
  const r = body.radius;

  // Atmospheric rim halo
  if (body.atmosphere) {
    const halo = ctx.createRadialGradient(0, 0, r * 0.8, 0, 0, r * 1.42);
    halo.addColorStop(0, body.atmosphere);
    halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.42, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.clip();

  const lx = Math.cos(sunAngle) * r * 0.42;
  const ly = Math.sin(sunAngle) * r * 0.42;
  const grad = ctx.createRadialGradient(lx, ly, r * 0.1, 0, 0, r * 1.2);
  grad.addColorStop(0, body.palette[3]);
  grad.addColorStop(0.42, body.palette[2]);
  grad.addColorStop(0.75, body.palette[1]);
  grad.addColorStop(1, body.palette[0]);
  ctx.fillStyle = grad;
  ctx.fillRect(-r, -r, r * 2, r * 2);

  // Biome-specific surface details
  if (body.kind === 'volcanic') {
    ctx.strokeStyle = `rgba(253, 224, 71, ${0.55 + 0.25 * Math.sin(time * 2.5)})`;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.55, -r * 0.22);
    ctx.lineTo(-r * 0.12, r * 0.05);
    ctx.lineTo(r * 0.35, -r * 0.15);
    ctx.moveTo(-r * 0.12, r * 0.05);
    ctx.lineTo(r * 0.18, r * 0.48);
    ctx.stroke();
  } else if (body.kind === 'ice') {
    ctx.strokeStyle = 'rgba(240, 253, 250, 0.42)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(-r * 0.2, -r * 0.1, r * 0.45, 0.2, 2.2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(r * 0.25, r * 0.22, r * 0.32, 3.1, 5.2);
    ctx.stroke();
  } else if (body.kind === 'ocean') {
    ctx.fillStyle = 'rgba(167, 243, 208, 0.22)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.18, -r * 0.25, r * 0.42, r * 0.14, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.2, r * 0.24, r * 0.48, r * 0.12, 0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Night terminator
  const night = ctx.createRadialGradient(-lx * 1.4, -ly * 1.4, r * 0.18, 0, 0, r * 1.15);
  night.addColorStop(0, 'rgba(2, 6, 18, 0.78)');
  night.addColorStop(0.55, 'rgba(2, 6, 18, 0.18)');
  night.addColorStop(1, 'rgba(2, 6, 18, 0)');
  ctx.fillStyle = night;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();

  // Sunlit rim highlight
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, r - 0.5, sunAngle - 1.1, sunAngle + 1.1);
  ctx.stroke();
}

function renderOrbitalStation(ctx, body, time) {
  const r = body.radius;
  // Docking perimeter circle
  ctx.save();
  ctx.strokeStyle = 'rgba(52, 211, 153, 0.36)';
  ctx.lineWidth = 1.4;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(0, 0, r + 96, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.rotate(time * 0.35);
  // Outer octagonal habitat ring
  ctx.strokeStyle = body.palette[1];
  ctx.lineWidth = 4;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();

  // Spokes & core reactor
  ctx.lineWidth = 2;
  ctx.strokeStyle = body.palette[0];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -r, Math.sin(a) * -r);
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.stroke();
  }
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = body.palette[1];
  ctx.beginPath();
  ctx.arc(0, 0, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderDerelictProbe(ctx, body, time) {
  ctx.save();
  ctx.rotate(0.45 + Math.sin(time * 0.5) * 0.08);
  // Broken solar wings
  ctx.fillStyle = '#0e7490';
  ctx.strokeStyle = '#67e8f9';
  ctx.lineWidth = 1.5;
  ctx.fillRect(-34, -7, 22, 14);
  ctx.strokeRect(-34, -7, 22, 14);
  ctx.fillRect(12, -5, 19, 10);
  ctx.strokeRect(12, -5, 19, 10);

  // Core probe dish
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(0, 0, 13, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#38bdf8';
  ctx.stroke();

  // Pulsing distress beacon
  const blink = 0.4 + 0.6 * Math.abs(Math.sin(time * 3.8));
  ctx.fillStyle = `rgba(34, 211, 238, ${blink})`;
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function renderUmbraMonolith(ctx, body, time) {
  const r = body.radius;
  const glow = ctx.createRadialGradient(0, 0, r * 0.3, 0, 0, r * 1.9);
  glow.addColorStop(0, 'rgba(168, 85, 247, 0.55)');
  glow.addColorStop(0.6, 'rgba(109, 40, 217, 0.22)');
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.9, 0, Math.PI * 2);
  ctx.fill();

  // Einstein lensing rings
  ctx.strokeStyle = 'rgba(245, 208, 254, 0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating faceted obsidian prism
  ctx.save();
  ctx.rotate(time * 0.3);
  ctx.fillStyle = '#090717';
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.85);
  ctx.lineTo(r * 0.56, 0);
  ctx.lineTo(0, r * 0.85);
  ctx.lineTo(-r * 0.56, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderAetherGate(ctx, body, time) {
  const r = body.radius;
  const aura = ctx.createRadialGradient(0, 0, r * 0.25, 0, 0, r * 1.85);
  aura.addColorStop(0, 'rgba(56, 189, 248, 0.45)');
  aura.addColorStop(0.55, 'rgba(251, 191, 36, 0.24)');
  aura.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.85, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.rotate(time * 0.25);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.85, 0.25, Math.PI * 2 - 0.25);
  ctx.stroke();
  ctx.rotate(-time * 0.55);
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 3;
  ctx.setLineDash([16, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function renderTrajectoryArc(ctx, points) {
  if (points.length < 2) return;
  ctx.save();
  for (let i = 1; i < points.length; i += 2) {
    const t = 1 - i / points.length;
    ctx.fillStyle = `rgba(125, 211, 252, ${t * 0.62})`;
    ctx.beginPath();
    ctx.arc(points[i].x, points[i].y, 2.2 * t + 0.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function renderShipDriftTrail(ctx, ship) {
  const pts = ship.trail;
  if (pts.length < 2) return;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 1; i < pts.length; i++) {
    const ratio = i / pts.length;
    ctx.strokeStyle = pts[i].thrust
      ? `rgba(251, 191, 36, ${ratio * 0.72})`
      : `rgba(56, 189, 248, ${ratio * 0.5})`;
    ctx.lineWidth = 1.5 + ratio * 4.2;
    ctx.beginPath();
    ctx.moveTo(pts[i - 1].x, pts[i - 1].y);
    ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }
  ctx.restore();
}

function renderExhaustParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.hot
      ? `rgba(253, 224, 71, ${a * 0.9})`
      : `rgba(56, 189, 248, ${a * 0.85})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * a, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function renderExplorerShip(ctx, ship, time) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);

  // Main plasma thruster flame when thrusting
  if (ship.thrusting) {
    const flicker = 0.84 + 0.32 * Math.sin(time * 42);
    const flameLen = 28 * flicker;
    const flame = ctx.createLinearGradient(-15, 0, -15 - flameLen, 0);
    flame.addColorStop(0, '#ffffff');
    flame.addColorStop(0.28, '#fde047');
    flame.addColorStop(0.65, '#38bdf8');
    flame.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(-14, -6);
    ctx.lineTo(-14 - flameLen, 0);
    ctx.lineTo(-14, 6);
    ctx.closePath();
    ctx.fill();
  }

  // RCS rotational puffs
  if (ship.turningLeft) {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.8)';
    ctx.beginPath();
    ctx.moveTo(11, 5);
    ctx.lineTo(15, 16);
    ctx.lineTo(7, 6);
    ctx.fill();
  }
  if (ship.turningRight) {
    ctx.fillStyle = 'rgba(186, 230, 253, 0.8)';
    ctx.beginPath();
    ctx.moveTo(11, -5);
    ctx.lineTo(15, -16);
    ctx.lineTo(7, -6);
    ctx.fill();
  }

  // Swept exploration wings (sculpted distinctive silhouette)
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(22, 0);
  ctx.lineTo(5, -7);
  ctx.lineTo(-8, -17);
  ctx.lineTo(-15, -15);
  ctx.lineTo(-12, -5);
  ctx.lineTo(-16, -4);
  ctx.lineTo(-16, 4);
  ctx.lineTo(-12, 5);
  ctx.lineTo(-15, 15);
  ctx.lineTo(-8, 17);
  ctx.lineTo(5, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Central titanium spine
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(21, 0);
  ctx.lineTo(-11, -5);
  ctx.lineTo(-11, 5);
  ctx.closePath();
  ctx.fill();

  // Twin glowing ion nacelle tips
  ctx.fillStyle = '#0ea5e9';
  ctx.fillRect(-15, -14, 5, 3);
  ctx.fillRect(-15, 11, 5, 3);

  // Illuminated amber survey cockpit canopy
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.ellipse(6, 0, 6, 3.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fef3c7';
  ctx.beginPath();
  ctx.ellipse(7.5, -0.7, 2.5, 1.1, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function renderScanTelemetry(ctx, scanner, time) {
  // Expanding concentric pulse rings
  for (const wave of scanner.waves) {
    ctx.save();
    const grad = ctx.createRadialGradient(
      wave.x,
      wave.y,
      Math.max(1, wave.radius - 38),
      wave.x,
      wave.y,
      wave.radius
    );
    grad.addColorStop(0, 'rgba(56, 189, 248, 0)');
    grad.addColorStop(0.75, `rgba(56, 189, 248, ${wave.alpha * 0.25})`);
    grad.addColorStop(1, `rgba(125, 211, 252, ${wave.alpha * 0.85})`);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = `rgba(186, 230, 253, ${wave.alpha * 0.95})`;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
    ctx.stroke();

    if (wave.radius > 42) {
      ctx.strokeStyle = `rgba(251, 191, 36, ${wave.alpha * 0.55})`;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.arc(wave.x, wave.y, wave.radius - 22, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Target lock reticle brackets on scanned bodies
  for (const echo of scanner.lockEchoes) {
    const a = Math.max(0, echo.life / echo.maxLife);
    const r = echo.radius + (1 - a) * 10;
    ctx.save();
    ctx.translate(echo.x, echo.y);
    ctx.strokeStyle = echo.isAnomaly
      ? `rgba(251, 191, 36, ${a})`
      : `rgba(56, 189, 248, ${a})`;
    ctx.lineWidth = 2.2;
    const corner = 12;
    for (let k = 0; k < 4; k++) {
      ctx.rotate(Math.PI / 2);
      ctx.beginPath();
      ctx.moveTo(r - corner, -r);
      ctx.lineTo(r, -r);
      ctx.lineTo(r, -r + corner);
      ctx.stroke();
    }
    ctx.font = '800 11px "Cascadia Mono", Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillStyle = echo.isAnomaly
      ? `rgba(253, 230, 138, ${a})`
      : `rgba(186, 230, 253, ${a})`;
    ctx.fillText(echo.label, 0, -r - 9);
    ctx.restore();
  }
}

export function renderSectorRadar(ctx, state, width, height, time) {
  const rad = 78;
  const cx = 14 + rad + 10;
  const cy = height - 66 - rad - 8;
  const worldSpan = 2350;
  const scale = (rad - 10) / worldSpan;

  ctx.save();
  // Radar housing
  ctx.fillStyle = 'rgba(7, 14, 29, 0.88)';
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(cx, cy, rad, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Concentric range rings
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
  ctx.lineWidth = 1;
  [0.33, 0.66].forEach((f) => {
    ctx.beginPath();
    ctx.arc(cx, cy, rad * f, 0, Math.PI * 2);
    ctx.stroke();
  });

  // Rotating subtle sweep line
  const sweepA = (time * 0.85) % (Math.PI * 2);
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.32)';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(sweepA) * (rad - 4), cy + Math.sin(sweepA) * (rad - 4));
  ctx.stroke();

  // Bodies plotted on radar
  for (const body of state.sector.bodies) {
    if (body.sectorTier === 'outer' && !state.outerRiftRevealed && !body.discovered) continue;
    const rx = cx + body.x * scale;
    const ry = cy + body.y * scale;
    const isUnscanned = !body.scanned && Boolean(findDiscoveryForBody(body.id));
    ctx.fillStyle =
      body.kind === 'star'
        ? '#fde047'
        : body.isDepot
          ? '#34d399'
          : isUnscanned
            ? '#f59e0b'
            : '#38bdf8';
    ctx.beginPath();
    ctx.arc(rx, ry, body.kind === 'star' ? 5 : isUnscanned ? 3.8 : 2.8, 0, Math.PI * 2);
    ctx.fill();
  }

  // Ship chevron on radar
  const sx = cx + state.ship.x * scale;
  const sy = cy + state.ship.y * scale;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(state.ship.angle);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-4, -3.5);
  ctx.lineTo(-4, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Radar caption
  ctx.font = '800 10px "Cascadia Mono", Consolas, monospace';
  ctx.fillStyle = '#7dd3fc';
  ctx.textAlign = 'center';
  ctx.fillText('SECTOR RADAR', cx, cy + rad - 10);
  ctx.restore();
}
