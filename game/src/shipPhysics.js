import { computeGravityField } from './sectorGenerator.js';

export function createExplorerShip(x = 510, y = -95) {
  return {
    x,
    y,
    vx: 46,
    vy: -18,
    angle: -0.24,
    angularVel: 0,
    fuel: 100,
    maxFuel: 100,
    hull: 100,
    thrustPower: 185,
    turnPower: 3.1,
    fuelEfficiency: 1.0,
    slingshotBonus: 0.0,
    sasEnabled: true,
    thrusting: false,
    reversing: false,
    turningLeft: false,
    turningRight: false,
    slingshotCooldown: 0,
    trail: [],
    particles: [],
  };
}

export function integrateShipMotion(state, controls, dt) {
  const { ship, sector } = state;
  const clampedDt = Math.min(dt, 0.05);

  ship.turningLeft = Boolean(controls.left);
  ship.turningRight = Boolean(controls.right);
  ship.thrusting = Boolean(controls.forward) && ship.fuel > 0;
  ship.reversing = Boolean(controls.backward) && ship.fuel > 0;

  // Rotational control with smooth RCS damping
  const turnInput = (controls.right ? 1 : 0) - (controls.left ? 1 : 0);
  if (turnInput !== 0) {
    ship.angularVel += turnInput * ship.turnPower * 2.2 * clampedDt;
  } else {
    ship.angularVel *= Math.pow(0.06, clampedDt);
  }
  ship.angularVel = Math.max(-3.6, Math.min(3.6, ship.angularVel));
  ship.angle += ship.angularVel * clampedDt;

  // Main thruster & retro brake impulse
  const cosA = Math.cos(ship.angle);
  const sinA = Math.sin(ship.angle);
  if (ship.thrusting) {
    ship.vx += cosA * ship.thrustPower * clampedDt;
    ship.vy += sinA * ship.thrustPower * clampedDt;
    consumeFuel(ship, 5.4 * clampedDt);
    spawnThrustParticles(ship, 2);
  } else if (ship.reversing) {
    ship.vx -= cosA * ship.thrustPower * 0.58 * clampedDt;
    ship.vy -= sinA * ship.thrustPower * 0.58 * clampedDt;
    consumeFuel(ship, 3.2 * clampedDt);
  }

  // Gravity wells & slingshot detection
  const grav = computeGravityField(ship.x, ship.y, sector.bodies);
  ship.vx += grav.ax * clampedDt;
  ship.vy += grav.ay * clampedDt;

  if (ship.slingshotCooldown > 0) ship.slingshotCooldown -= clampedDt;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (grav.dominant && grav.magnitude > 36 && speed > 130 && ship.slingshotCooldown <= 0) {
    const boost = 1.07 + ship.slingshotBonus * 0.14;
    ship.vx *= boost;
    ship.vy *= boost;
    ship.slingshotCooldown = 4.5;
    if (ship.slingshotBonus > 0) {
      ship.fuel = Math.min(ship.maxFuel, ship.fuel + 6);
    }
    state.notify(`GRAVITY SLINGSHOT OFF ${grav.dominant.name}! (+Δv${ship.slingshotBonus > 0 ? ' · +6% FUEL' : ''})`);
  }

  // Optional subtle inertial SAS damping
  if (ship.sasEnabled && !ship.thrusting && !ship.reversing) {
    const damp = Math.pow(0.84, clampedDt);
    ship.vx *= damp;
    ship.vy *= damp;
  }

  // Clamp peak cruise speed
  const maxSpeed = 340;
  const curSpeed = Math.hypot(ship.vx, ship.vy);
  if (curSpeed > maxSpeed) {
    ship.vx = (ship.vx / curSpeed) * maxSpeed;
    ship.vy = (ship.vy / curSpeed) * maxSpeed;
  }

  ship.x += ship.vx * clampedDt;
  ship.y += ship.vy * clampedDt;

  // Planetary surface & asteroid deflections
  resolveCollisions(state);

  // Update glowing drift ribbon
  ship.trail.push({ x: ship.x, y: ship.y, thrust: ship.thrusting });
  if (ship.trail.length > 72) ship.trail.shift();

  // Update exhaust particles
  for (let i = ship.particles.length - 1; i >= 0; i--) {
    const p = ship.particles[i];
    p.x += p.vx * clampedDt;
    p.y += p.vy * clampedDt;
    p.life -= clampedDt;
    if (p.life <= 0) ship.particles.splice(i, 1);
  }

  return grav;
}

export function consumeFuel(ship, rawUnits) {
  ship.fuel = Math.max(0, ship.fuel - rawUnits * ship.fuelEfficiency);
}

export function spawnThrustParticles(ship, count = 2) {
  const cosA = Math.cos(ship.angle);
  const sinA = Math.sin(ship.angle);
  for (let i = 0; i < count; i++) {
    const spread = (Math.random() - 0.5) * 0.34;
    const speed = 100 + Math.random() * 120;
    const dir = ship.angle + Math.PI + spread;
    ship.particles.push({
      x: ship.x - cosA * 17 + (Math.random() - 0.5) * 4,
      y: ship.y - sinA * 17 + (Math.random() - 0.5) * 4,
      vx: ship.vx * 0.25 + Math.cos(dir) * speed,
      vy: ship.vy * 0.25 + Math.sin(dir) * speed,
      life: 0.28 + Math.random() * 0.26,
      maxLife: 0.54,
      size: 2.2 + Math.random() * 2.8,
      hot: Math.random() > 0.35,
    });
  }
}

function resolveCollisions(state) {
  const { ship, sector } = state;
  for (const body of sector.bodies) {
    const dx = ship.x - body.x;
    const dy = ship.y - body.y;
    const dist = Math.hypot(dx, dy);
    const minDist = body.radius + 17;
    if (dist < minDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      ship.x = body.x + nx * minDist;
      ship.y = body.y + ny * minDist;
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn < 0) {
        ship.vx -= 1.65 * vn * nx;
        ship.vy -= 1.65 * vn * ny;
        if (Math.abs(vn) > 65 && body.kind !== 'station') {
          const dmg = Math.min(18, Math.round((Math.abs(vn) - 55) * 0.14));
          ship.hull = Math.max(10, ship.hull - dmg);
          state.notify(`HULL IMPACT ON ${body.name} (-${dmg}% HULL)`);
        }
      }
    }
  }

  for (const rock of sector.asteroids) {
    const dx = ship.x - rock.x;
    const dy = ship.y - rock.y;
    const dist = Math.hypot(dx, dy);
    const minDist = rock.radius + 13;
    if (dist < minDist && dist > 0.001) {
      const nx = dx / dist;
      const ny = dy / dist;
      ship.x = rock.x + nx * minDist;
      ship.y = rock.y + ny * minDist;
      ship.vx = ship.vx * 0.5 + nx * 65;
      ship.vy = ship.vy * 0.5 + ny * 65;
      ship.hull = Math.max(10, ship.hull - 4);
    }
  }
}

export function computeTrajectoryPreview(ship, bodies, steps = 38, stepDt = 0.09) {
  const pts = [];
  let px = ship.x;
  let py = ship.y;
  let vx = ship.vx;
  let vy = ship.vy;

  for (let i = 0; i < steps; i++) {
    const grav = computeGravityField(px, py, bodies);
    vx += grav.ax * stepDt;
    vy += grav.ay * stepDt;
    px += vx * stepDt;
    py += vy * stepDt;
    pts.push({ x: px, y: py });
  }
  return pts;
}

export function estimateRouteFuelCost(ship, targetBody) {
  const dist = Math.hypot(targetBody.x - ship.x, targetBody.y - ship.y);
  const baseCost = Math.round((dist / 38) * ship.fuelEfficiency);
  return Math.max(4, Math.min(95, baseCost));
}
