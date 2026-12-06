export function createSeededRng(seed = 20261206) {
  let s = seed >>> 0;
  return function nextFloat() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function generateStarSector(seed = 20261206) {
  const rand = createSeededRng(seed);

  const bodies = [
    {
      id: 'helios',
      name: 'HELIOS-9',
      subtitle: 'G2V Golden Primary Star',
      kind: 'star',
      sectorTier: 'core',
      x: 0,
      y: 0,
      radius: 138,
      mass: 260000,
      gravityRadius: 680,
      palette: ['#fffbeb', '#fde68a', '#f59e0b', '#c2410c'],
      description: 'Radiant core star of the Pelagus Rift. Stay clear of its corona unless executing a high-energy slingshot.',
      discovered: true,
      scanned: true,
    },
    {
      id: 'waypoint',
      name: 'WAYPOINT ARCHIVE',
      subtitle: 'Orbital Refuel & Telemetry Depot',
      kind: 'station',
      sectorTier: 'inner',
      x: 430,
      y: -155,
      radius: 34,
      mass: 0,
      gravityRadius: 150,
      palette: ['#e0f2fe', '#38bdf8', '#0284c7', '#0f172a'],
      description: 'Automated survey station. Dock within 140 m and press [E] to refill tanks to 100% and repair hull (costs 1 Cycle).',
      isDepot: true,
      discovered: true,
      scanned: true,
    },
    {
      id: 'caldera',
      name: 'CALDERA IV',
      subtitle: 'Volcanic Obsidian World · Inner Belt',
      kind: 'volcanic',
      sectorTier: 'inner',
      x: 720,
      y: 180,
      radius: 64,
      mass: 76000,
      gravityRadius: 340,
      palette: ['#451a03', '#9a3412', '#f97316', '#fde047'],
      atmosphere: 'rgba(249, 115, 22, 0.34)',
      description: 'Tectonically fractured inner planet glowing with sulfur-helium lava veins. Rich thermal anomaly inside its gravity well.',
      discovered: true,
      scanned: false,
    },
    {
      id: 'vespers',
      name: 'RELAY VESPERS',
      subtitle: 'Ancient Cartography Derelict · Inner Belt',
      kind: 'derelict',
      sectorTier: 'inner',
      x: 340,
      y: 445,
      radius: 28,
      mass: 0,
      gravityRadius: 120,
      palette: ['#cffafe', '#22d3ee', '#0e7490', '#164e63'],
      description: 'Silent pre-collapse beacon adrift in an asteroid pocket. Pulse-scan to decode Outer Rift star coordinates.',
      discovered: true,
      scanned: false,
    },
    {
      id: 'thalassa',
      name: 'THALASSA PRIME',
      subtitle: 'Sapphire Ringed Giant · Mid Frontier',
      kind: 'ringed',
      sectorTier: 'mid',
      x: 1120,
      y: -170,
      radius: 108,
      mass: 155000,
      gravityRadius: 490,
      ringInner: 144,
      ringOuter: 215,
      ringTilt: -0.34,
      palette: ['#0c4a6e', '#0284c7', '#38bdf8', '#bae6fd'],
      atmosphere: 'rgba(56, 189, 248, 0.42)',
      description: 'Colossal sapphire ice giant ringed by shimmering silicate belts. Ideal for free gravity-slingshot trajectories.',
      discovered: true,
      scanned: false,
    },
    {
      id: 'nireus',
      name: 'MOON NIREUS',
      subtitle: 'Glaciated Tidal Moon · Mid Frontier',
      kind: 'ice',
      sectorTier: 'mid',
      x: 1365,
      y: -315,
      radius: 44,
      mass: 38000,
      gravityRadius: 230,
      palette: ['#e0f2fe', '#7dd3fc', '#0369a1', '#082f49'],
      atmosphere: 'rgba(125, 211, 252, 0.35)',
      description: 'Tidal-flexed moon orbiting Thalassa Prime. Deep radar returns hint at an active subsurface cryo-ocean.',
      discovered: true,
      scanned: false,
    },
    {
      id: 'verdant',
      name: 'VERDANT ARCH',
      subtitle: 'Bioluminescent Ocean World · Mid Frontier',
      kind: 'ocean',
      sectorTier: 'mid',
      x: -410,
      y: -760,
      radius: 78,
      mass: 92000,
      gravityRadius: 380,
      palette: ['#064e3b', '#059669', '#34d399', '#a7f3d0'],
      atmosphere: 'rgba(52, 211, 153, 0.38)',
      description: 'Emerald archipelago world swept by luminous cyclonic cloud bands emitting coherent radio harmonics.',
      discovered: true,
      scanned: false,
    },
    {
      id: 'collector',
      name: 'HELIUM COLLECTOR-4',
      subtitle: 'Frontier Fuel Skimmer · Mid Frontier',
      kind: 'station',
      sectorTier: 'mid',
      x: -880,
      y: 260,
      radius: 30,
      mass: 0,
      gravityRadius: 140,
      palette: ['#fef3c7', '#f59e0b', '#b45309', '#1e293b'],
      description: 'Automated deep-sector refueling buoy. Dock and press [E] to replenish fuel reserves before braving the Outer Rift.',
      isDepot: true,
      discovered: true,
      scanned: true,
    },
    {
      id: 'cryospire',
      name: 'CRYO-SPIRE VII',
      subtitle: 'Cryo-Geyser Dwarf World · Outer Rift',
      kind: 'ice',
      sectorTier: 'outer',
      x: 1690,
      y: 590,
      radius: 66,
      mass: 84000,
      gravityRadius: 360,
      palette: ['#f0fdfa', '#2dd4bf', '#0f766e', '#134e4a'],
      atmosphere: 'rgba(45, 212, 191, 0.44)',
      description: 'Frigid Outer Rift world venting twin kilometer-high plasma-ice plumes into a glowing turquoise aurora.',
      discovered: false,
      scanned: false,
    },
    {
      id: 'umbra',
      name: 'UMBRA MONOLITH',
      subtitle: 'Gravitational Anomaly · Outer Rift',
      kind: 'anomaly',
      sectorTier: 'outer',
      x: -1420,
      y: -790,
      radius: 60,
      mass: 185000,
      gravityRadius: 520,
      palette: ['#1e1b4b', '#6d28d9', '#a855f7', '#f5d0fe'],
      atmosphere: 'rgba(168, 85, 247, 0.5)',
      description: 'Warped obsidian singularity spire encircled by violet Einstein lensing rings. High gravitational pull, massive reward.',
      discovered: false,
      scanned: false,
    },
    {
      id: 'aethergate',
      name: 'AETHER GATE',
      subtitle: 'Ancient Star-Chart Nexus · Far Rim',
      kind: 'gate',
      sectorTier: 'outer',
      x: 1960,
      y: -920,
      radius: 76,
      mass: 62000,
      gravityRadius: 380,
      palette: ['#fff7ed', '#fbbf24', '#38bdf8', '#1e3a8a'],
      atmosphere: 'rgba(251, 191, 36, 0.44)',
      description: 'Monumental dormant ring-arch at the edge of the Pelagus Rift. Scan to awaken the spiral-arm atlas.',
      discovered: false,
      scanned: false,
    },
  ];

  // Crystalline asteroid belts along inner/mid transition and outer rim
  const asteroids = [];
  for (let i = 0; i < 150; i++) {
    const band = i < 95 ? 900 + rand() * 320 : 1580 + rand() * 520;
    const angle = rand() * Math.PI * 2;
    const x = Math.cos(angle) * band + (rand() - 0.5) * 140;
    const y = Math.sin(angle) * band + (rand() - 0.5) * 140;
    const tooClose = bodies.some((b) => Math.hypot(b.x - x, b.y - y) < b.radius + 95);
    if (tooClose) continue;
    const radius = 5 + rand() * 14;
    const vertices = [];
    const sides = 6 + Math.floor(rand() * 4);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const r = radius * (0.72 + rand() * 0.42);
      vertices.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
    }
    asteroids.push({
      x,
      y,
      radius,
      rot: rand() * Math.PI * 2,
      rotSpeed: (rand() - 0.5) * 0.25,
      vertices,
      tint: rand() > 0.72 ? '#7dd3fc' : rand() > 0.4 ? '#94a3b8' : '#b45309',
      highlightAlpha: 0,
    });
  }

  // Multi-layer parallax background stars
  const stars = [];
  for (let i = 0; i < 360; i++) {
    const layer = i < 190 ? 0.14 : i < 300 ? 0.3 : 0.52;
    const palette = ['#ffffff', '#bae6fd', '#fde68a', '#e9d5ff', '#cbd5e1'];
    stars.push({
      x: (rand() - 0.5) * 4200,
      y: (rand() - 0.5) * 3000,
      size: layer < 0.2 ? 1 + rand() * 1.1 : layer < 0.35 ? 1.3 + rand() * 1.5 : 1.8 + rand() * 1.6,
      layer,
      alpha: 0.35 + rand() * 0.65,
      twinklePhase: rand() * Math.PI * 2,
      color: palette[Math.floor(rand() * palette.length)],
    });
  }

  // Soft deep-space nebula clouds
  const nebulae = [
    { x: 980, y: -240, r: 740, color: 'rgba(14, 165, 233, 0.13)' },
    { x: 540, y: 260, r: 620, color: 'rgba(234, 88, 12, 0.10)' },
    { x: -720, y: -620, r: 840, color: 'rgba(16, 185, 129, 0.11)' },
    { x: -1250, y: -720, r: 780, color: 'rgba(139, 92, 246, 0.15)' },
    { x: 1780, y: -760, r: 820, color: 'rgba(245, 158, 11, 0.12)' },
    { x: 1480, y: 540, r: 720, color: 'rgba(45, 212, 191, 0.12)' },
  ];

  return { bodies, asteroids, stars, nebulae };
}

export function computeGravityField(x, y, bodies) {
  let ax = 0;
  let ay = 0;
  let dominant = null;
  let maxPull = 0;

  for (const body of bodies) {
    if (!body.mass) continue;
    const dx = body.x - x;
    const dy = body.y - y;
    const distSq = dx * dx + dy * dy;
    const dist = Math.sqrt(distSq);
    if (dist > body.gravityRadius || dist < body.radius * 0.8) continue;
    const softened = Math.max(dist, body.radius + 18);
    const accel = body.mass / (softened * softened);
    const falloff = 1 - Math.pow(dist / body.gravityRadius, 2.2);
    const eff = accel * Math.max(0, falloff);
    ax += (dx / dist) * eff;
    ay += (dy / dist) * eff;
    if (eff > maxPull) {
      maxPull = eff;
      dominant = body;
    }
  }

  return { ax, ay, magnitude: Math.hypot(ax, ay), dominant };
}

export function getSectorBandName(x, y) {
  const r = Math.hypot(x, y);
  if (r < 780) return 'PELAGUS RIFT · INNER BELT';
  if (r < 1480) return 'PELAGUS RIFT · MID FRONTIER';
  return 'PELAGUS RIFT · OUTER RIFT';
}
