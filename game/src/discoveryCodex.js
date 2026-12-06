export const DISCOVERY_CATALOG = [
  {
    id: 'caldera_core',
    bodyId: 'caldera',
    title: 'Basalt Thermal Vein',
    world: 'CALDERA IV',
    sectorTier: 'inner',
    dataReward: 120,
    summary:
      'Active magma conduits pulse in rhythmic harmonics beneath the obsidian crust, venting superheated ionized helium.',
    choices: [
      {
        id: 'upgrade',
        tag: 'SHIP SYSTEM UPGRADE',
        title: 'Install Ion Recuperator',
        desc: 'Cuts main thruster fuel burn by 22% across the rest of the expedition.',
        shortEffect: '-22% Thruster Fuel Burn',
        systemChip: 'ION RECUPERATOR',
        apply(state) {
          state.ship.fuelEfficiency *= 0.78;
        },
      },
      {
        id: 'harvest',
        tag: 'ROUTE RESERVE',
        title: 'Skim Vent Plume (+36% Fuel)',
        desc: 'Refill propellant tanks directly from the volcanic corona without costing a cycle.',
        shortEffect: '+36% Fuel Harvested',
        systemChip: null,
        apply(state) {
          state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 36);
        },
      },
    ],
  },
  {
    id: 'vespers_relay',
    bodyId: 'vespers',
    title: 'Vespers Astrolabe Relay',
    world: 'RELAY VESPERS',
    sectorTier: 'inner',
    dataReward: 160,
    summary:
      'A pre-collapse cartography probe holds intact vector tables mapping three deep-space anomalies beyond the Mid Frontier.',
    choices: [
      {
        id: 'upgrade',
        tag: 'CHART UNLOCK',
        title: 'Decrypt Outer Rift Charts',
        desc: 'Reveals hidden Outer Rift coordinates on your Star Chart and boosts scanner range +35%.',
        shortEffect: 'Outer Rift Revealed · +35% Scan',
        systemChip: 'RIFT ASTROLABE',
        apply(state) {
          state.scanner.maxRadius *= 1.35;
          state.outerRiftRevealed = true;
        },
      },
      {
        id: 'harvest',
        tag: 'TELEMETRY BURST',
        title: 'Extract Raw Archive (+180 Data)',
        desc: 'Download dense historical telemetry for maximum expedition survey score.',
        shortEffect: '+180 Bonus Survey Data',
        systemChip: null,
        apply(state) {
          state.data += 180;
        },
      },
    ],
  },
  {
    id: 'thalassa_rings',
    bodyId: 'thalassa',
    title: 'Crystalline Ring Resonator',
    world: 'THALASSA PRIME',
    sectorTier: 'mid',
    dataReward: 190,
    summary:
      'Suspended inside the sapphire ice rings sits a self-stabilizing harmonic lattice amplifying gravitational flyby momentum.',
    choices: [
      {
        id: 'upgrade',
        tag: 'PROPULSION UPGRADE',
        title: 'Mount Gravity-Sling Booster',
        desc: 'Planetary slingshot burns yield +40% free velocity and regenerate +6% fuel per flyby.',
        shortEffect: '+40% Slingshot · +6% Flyby Fuel',
        systemChip: 'SLING BOOSTER',
        apply(state) {
          state.ship.slingshotBonus += 0.4;
        },
      },
      {
        id: 'harvest',
        tag: 'RESERVE SYNTHESIS',
        title: 'Condense Ring Ice (+42% Fuel)',
        desc: 'Crack pure deuterium ice crystals into immediate propellant reserves.',
        shortEffect: '+42% Deuterium Fuel',
        systemChip: null,
        apply(state) {
          state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 42);
        },
      },
    ],
  },
  {
    id: 'nireus_cavern',
    bodyId: 'nireus',
    title: 'Subglacial Cryo-Vault',
    world: 'MOON NIREUS',
    sectorTier: 'mid',
    dataReward: 210,
    summary:
      'Spectral sonar pierces 4 km of nitrogen ice, revealing a pressurized liquid ocean teeming with bioluminescent filaments.',
    choices: [
      {
        id: 'upgrade',
        tag: 'SENSOR UPGRADE',
        title: 'Calibrate Deep-Wave Array',
        desc: 'Halves spectral pulse cooldown and unlocks long-range anomaly lock indicators.',
        shortEffect: '2x Pulse Speed · Deep Lock',
        systemChip: 'DEEP-WAVE ARRAY',
        apply(state) {
          state.scanner.cooldownDuration *= 0.5;
          state.scanner.deepLock = true;
        },
      },
      {
        id: 'harvest',
        tag: 'HULL & FUEL',
        title: 'Synthesize Hull Polymer (+30% Hull & Fuel)',
        desc: 'Reinforce micro-meteorite plating and top up reaction mass before entering the Outer Rift.',
        shortEffect: '+30% Hull · +30% Fuel',
        systemChip: null,
        apply(state) {
          state.ship.hull = Math.min(100, state.ship.hull + 30);
          state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 30);
        },
      },
    ],
  },
  {
    id: 'verdant_bloom',
    bodyId: 'verdant',
    title: 'Pelagic Spore Choir',
    world: 'VERDANT ARCH',
    sectorTier: 'mid',
    dataReward: 200,
    summary:
      'Orbiting storm bands carry electrically charged micro-spores that emit coherent radio chords across the entire sector.',
    choices: [
      {
        id: 'upgrade',
        tag: 'CLOCK EXTENSION',
        title: 'Predict Solar Storm Shear (+2 Cycles)',
        desc: 'Storm-phase modeling buys 2 extra expedition cycles before the corridor closes.',
        shortEffect: '+2 Expedition Cycles',
        systemChip: 'STORM FORECAST',
        apply(state) {
          state.maxCycles += 2;
        },
      },
      {
        id: 'harvest',
        tag: 'BIO-CATALYST',
        title: 'Refine Bio-Propellant (+45% Fuel)',
        desc: 'Convert upper-atmosphere organic aerosols into high-impulse hydrazine.',
        shortEffect: '+45% Bio-Fuel',
        systemChip: null,
        apply(state) {
          state.ship.fuel = Math.min(state.ship.maxFuel, state.ship.fuel + 45);
        },
      },
    ],
  },
  {
    id: 'cryo_spire',
    bodyId: 'cryospire',
    title: 'Geyser Magnetosphere Core',
    world: 'CRYO-SPIRE VII',
    sectorTier: 'outer',
    dataReward: 260,
    summary:
      'Kilometer-high cryo-geysers shoot ionized ice needles into space, sculpting a miniature aurora visible across the Outer Rift.',
    choices: [
      {
        id: 'upgrade',
        tag: 'THRUSTER OVERDRIVE',
        title: 'Supercool Plasma Nozzles',
        desc: 'Increases peak thrust acceleration +28% for nimble maneuvering around Outer Rift wells.',
        shortEffect: '+28% Thrust Impulse',
        systemChip: 'CRYO NOZZLES',
        apply(state) {
          state.ship.thrustPower *= 1.28;
        },
      },
      {
        id: 'harvest',
        tag: 'RIFT TELEMETRY',
        title: 'Sample Aurora Core (+240 Data)',
        desc: 'Capture ultra-rare magnetosphere spectra worth massive research value.',
        shortEffect: '+240 Outer Rift Data',
        systemChip: null,
        apply(state) {
          state.data += 240;
        },
      },
    ],
  },
  {
    id: 'umbra_monolith',
    bodyId: 'umbra',
    title: 'Umbra Singularity Prism',
    world: 'UMBRA MONOLITH',
    sectorTier: 'outer',
    dataReward: 340,
    summary:
      'A faceted obsidian spire bends starlight into twin Einstein rings. Its harmonic signature matches the Aether Gate.',
    choices: [
      {
        id: 'upgrade',
        tag: 'CIPHER KEY',
        title: 'Attune Harmonic Gate Key',
        desc: 'Unlocks full harmonic resonance at Aether Gate and expands fuel capacity to 130%.',
        shortEffect: 'Gate Cipher · 130% Max Fuel',
        systemChip: 'GATE CIPHER',
        apply(state) {
          state.ship.maxFuel = 130;
          state.ship.fuel = Math.min(130, state.ship.fuel + 35);
          state.gateCipherUnlocked = true;
        },
      },
      {
        id: 'harvest',
        tag: 'GRAVITY ARCHIVE',
        title: 'Record Lensing Matrix (+320 Data)',
        desc: 'Archive spacetime curvature telemetry for unprecedented scientific renown.',
        shortEffect: '+320 Lensing Data',
        systemChip: null,
        apply(state) {
          state.data += 320;
        },
      },
    ],
  },
  {
    id: 'aether_nexus',
    bodyId: 'aethergate',
    title: 'Aether Star-Chart Nexus',
    world: 'AETHER GATE',
    sectorTier: 'outer',
    dataReward: 500,
    summary:
      'The dormant ring-arch awakens as your pulse hits its focal mirror, projecting a complete map of the neighboring spiral arm.',
    choices: [
      {
        id: 'upgrade',
        tag: 'EXPEDITION TRIUMPH',
        title: 'Transmit Sector Atlas (+400 Data)',
        desc: 'Beam the complete Pelagus Rift atlas back to Waypoint Archive and claim master cartographer rank.',
        shortEffect: 'Sector Atlas Transmitted',
        systemChip: 'PELAGUS ATLAS',
        apply(state) {
          state.data += 400;
          state.expeditionComplete = true;
        },
      },
      {
        id: 'harvest',
        tag: 'ENDLESS SURVEY',
        title: 'Tap Gate Capacitor (+100% Fuel & +2 Cycles)',
        desc: 'Fully recharge ship reserves to sweep every remaining anomaly in the Pelagus Rift.',
        shortEffect: 'Full Fuel · +2 Cycles',
        systemChip: 'CAPACITOR LINK',
        apply(state) {
          state.ship.fuel = state.ship.maxFuel;
          state.maxCycles += 2;
        },
      },
    ],
  },
];

export function createExpeditionLog() {
  return {
    entries: [],
    discoveredIds: new Set(),
    activeSystems: ['MK-I SCANNER', 'INERTIAL SAS'],
  };
}

export function findDiscoveryForBody(bodyId) {
  return DISCOVERY_CATALOG.find((item) => item.bodyId === bodyId) ?? null;
}

export function recordDiscoveryChoice(state, discovery, choiceIndex) {
  const choice = discovery.choices[choiceIndex] ?? discovery.choices[0];
  state.data += discovery.dataReward;
  choice.apply(state);
  state.log.discoveredIds.add(discovery.id);
  state.log.entries.unshift({
    id: discovery.id,
    title: discovery.title,
    world: discovery.world,
    sectorTier: discovery.sectorTier,
    shortEffect: choice.shortEffect,
    cycle: state.cycle,
  });
  if (choice.systemChip && !state.log.activeSystems.includes(choice.systemChip)) {
    state.log.activeSystems.push(choice.systemChip);
  }
  return choice;
}
