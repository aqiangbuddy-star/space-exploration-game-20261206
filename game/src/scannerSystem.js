import { findDiscoveryForBody } from './discoveryCodex.js';

export function createScannerState() {
  return {
    maxRadius: 430,
    waveSpeed: 390,
    cooldown: 0,
    cooldownDuration: 1.6,
    deepLock: false,
    waves: [],
    lockEchoes: [],
  };
}

export function emitScanPulse(state) {
  const { ship, scanner } = state;
  if (scanner.cooldown > 0) return false;
  scanner.cooldown = scanner.cooldownDuration;
  scanner.waves.push({
    x: ship.x,
    y: ship.y,
    radius: 22,
    maxRadius: scanner.maxRadius,
    hitBodyIds: new Set(),
    alpha: 1,
  });
  state.audio.playScanPing();
  return true;
}

export function updateScanWaves(state, dt) {
  const { scanner, sector } = state;
  if (scanner.cooldown > 0) {
    scanner.cooldown = Math.max(0, scanner.cooldown - dt);
  }

  for (let i = scanner.waves.length - 1; i >= 0; i--) {
    const wave = scanner.waves[i];
    wave.radius += scanner.waveSpeed * dt;
    wave.alpha = Math.max(0, 1 - wave.radius / wave.maxRadius);

    // Illuminate asteroids briefly as the pulse sweeps over them
    for (const rock of sector.asteroids) {
      const dist = Math.hypot(rock.x - wave.x, rock.y - wave.y);
      if (Math.abs(dist - wave.radius) < 34) {
        rock.highlightAlpha = 1.0;
      }
    }

    // Check celestial bodies & anomalies hit by this scan ring
    for (const body of sector.bodies) {
      if (wave.hitBodyIds.has(body.id)) continue;
      const dist = Math.hypot(body.x - wave.x, body.y - wave.y);
      if (dist <= wave.radius + body.radius * 0.65) {
        wave.hitBodyIds.add(body.id);
        body.discovered = true;
        scanner.lockEchoes.push({
          x: body.x,
          y: body.y,
          radius: body.radius + 14,
          label: body.scanned ? `${body.name} · CATALOGED` : `${body.name} · ANOMALY LOCK`,
          isAnomaly: !body.scanned && Boolean(findDiscoveryForBody(body.id)),
          life: 2.2,
          maxLife: 2.2,
        });
        evaluateDiscoveryTrigger(state, body);
      }
    }

    if (wave.radius >= wave.maxRadius) {
      scanner.waves.splice(i, 1);
    }
  }

  for (let i = scanner.lockEchoes.length - 1; i >= 0; i--) {
    scanner.lockEchoes[i].life -= dt;
    if (scanner.lockEchoes[i].life <= 0) scanner.lockEchoes.splice(i, 1);
  }

  for (const rock of sector.asteroids) {
    if (rock.highlightAlpha > 0) {
      rock.highlightAlpha = Math.max(0, rock.highlightAlpha - dt * 1.4);
    }
  }
}

export function evaluateDiscoveryTrigger(state, body) {
  if (body.scanned) return;
  const discovery = findDiscoveryForBody(body.id);
  if (!discovery) return;

  body.scanned = true;
  state.pendingDiscovery = discovery;
  state.paused = true;
  state.audio.playDiscoveryChord();
  state.hud.openDiscoveryModal(state, discovery);
}

export function attemptDepotDock(state) {
  const { ship, sector } = state;
  const depot = sector.bodies.find(
    (b) => b.isDepot && Math.hypot(b.x - ship.x, b.y - ship.y) < b.radius + 135
  );
  if (!depot) {
    state.notify('NO REFUELING DEPOT IN DOCKING RANGE');
    return false;
  }
  if (state.cycle >= state.maxCycles) {
    state.notify('SOLAR STORM IMMINENT — NO CYCLES LEFT FOR DOCKING');
    return false;
  }
  ship.fuel = ship.maxFuel;
  ship.hull = 100;
  ship.vx *= 0.25;
  ship.vy *= 0.25;
  state.cycle += 1;
  state.audio.playDiscoveryChord();
  state.notify(`DOCKED AT ${depot.name}: FUEL 100% · HULL 100% (CYCLE ${state.cycle}/${state.maxCycles})`);
  return true;
}
