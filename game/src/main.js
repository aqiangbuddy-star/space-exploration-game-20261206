import { createExpeditionLog, findDiscoveryForBody, recordDiscoveryChoice } from './discoveryCodex.js';
import { createHudController } from './hudController.js';
import { renderSpaceScene } from './canvasRenderer.js';
import { createScannerState, emitScanPulse, updateScanWaves, attemptDepotDock } from './scannerSystem.js';
import { computeGravityField, generateStarSector } from './sectorGenerator.js';
import { createExplorerShip, integrateShipMotion, spawnThrustParticles } from './shipPhysics.js';
import { createAudioEngine } from './synthAudio.js';

class SpaceExpeditionGame {
  constructor() {
    this.canvas = document.getElementById('space-canvas');
    this.ctx = this.canvas.getContext('2d');
    this.controls = { forward: false, backward: false, left: false, right: false };
    this.time = 0;
    this.lastFrame = 0;

    const params = new URLSearchParams(window.location.search);
    const seed = Number(params.get('seed')) || 20261206;
    this.shotPreset = params.get('shot');

    this.state = {
      seed,
      sector: generateStarSector(seed),
      ship: createExplorerShip(510, -95),
      scanner: createScannerState(),
      log: createExpeditionLog(),
      audio: createAudioEngine(),
      hud: null,
      camera: { x: 510, y: -95 },
      cycle: 1,
      maxCycles: 12,
      data: 0,
      waypointBodyId: 'caldera',
      mapSelectedBodyId: 'thalassa',
      outerRiftRevealed: false,
      gateCipherUnlocked: false,
      expeditionComplete: false,
      pendingDiscovery: null,
      starChartOpen: false,
      titleOpen: !this.shotPreset,
      paused: !this.shotPreset,
      notify: (msg) => this.state.hud.showToast(msg),
    };

    this.state.hud = createHudController(() => {
      if (this.state.starChartOpen) {
        this.state.hud.renderRouteStarChart(this.state);
      }
    });

    this.bindEvents();
    this.resizeCanvas();

    if (this.shotPreset) {
      this.applyShotPreset(this.shotPreset);
    } else {
      this.state.hud.setTitleOpen(this.state, true);
    }

    this.renderFrame(0.016);
    if (!this.shotPreset) {
      requestAnimationFrame((ts) => this.startLoop(ts));
    }
  }

  resizeCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.canvas.width = Math.floor(this.width * dpr);
    this.canvas.height = Math.floor(this.height * dpr);
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  bindEvents() {
    window.addEventListener('resize', () => this.resizeCanvas());

    window.addEventListener('keydown', (e) => {
      const key = e.key.toLowerCase();
      if (this.state.titleOpen && (key === 'enter' || key === ' ')) {
        e.preventDefault();
        this.launchExpedition();
        return;
      }
      if (key === 'w' || key === 'arrowup') this.controls.forward = true;
      if (key === 's' || key === 'arrowdown') this.controls.backward = true;
      if (key === 'a' || key === 'arrowleft') this.controls.left = true;
      if (key === 'd' || key === 'arrowright') this.controls.right = true;

      if (key === ' ' && !this.state.paused) {
        e.preventDefault();
        emitScanPulse(this.state);
      } else if (key === 'm' && !this.state.pendingDiscovery && !this.state.titleOpen) {
        this.state.audio.playUiClick();
        this.state.hud.setStarChartOpen(this.state, !this.state.starChartOpen);
      } else if (key === 'x' && !this.state.titleOpen) {
        this.state.ship.sasEnabled = !this.state.ship.sasEnabled;
        this.state.audio.playUiClick();
        this.state.notify(this.state.ship.sasEnabled ? 'INERTIAL SAS ENGAGED' : 'FREE DRIFT MODE ACTIVE');
      } else if (key === 'e' && !this.state.paused) {
        attemptDepotDock(this.state);
      } else if (key === 'v') {
        this.state.audio.toggleMute();
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      if (key === 'w' || key === 'arrowup') this.controls.forward = false;
      if (key === 's' || key === 'arrowdown') this.controls.backward = false;
      if (key === 'a' || key === 'arrowleft') this.controls.left = false;
      if (key === 'd' || key === 'arrowright') this.controls.right = false;
    });

    // Click world canvas to lock waypoint onto nearest clicked body
    this.canvas.addEventListener('click', (e) => {
      if (this.state.paused) return;
      const worldX = e.clientX - this.width * 0.5 + this.state.camera.x;
      const worldY = e.clientY - this.height * 0.5 + this.state.camera.y;
      let picked = null;
      let bestDist = 180;
      for (const body of this.state.sector.bodies) {
        const d = Math.hypot(body.x - worldX, body.y - worldY);
        if (d < Math.max(body.radius + 36, bestDist)) {
          bestDist = d;
          picked = body;
        }
      }
      if (picked) {
        this.state.waypointBodyId = picked.id;
        this.state.mapSelectedBodyId = picked.id;
        this.state.audio.playUiClick();
        this.state.notify(`WAYPOINT LOCKED: ${picked.name}`);
      }
    });

    // Click star chart canvas to inspect bodies & fuel burn
    const mapCanvas = document.getElementById('starmap-canvas');
    mapCanvas.addEventListener('click', (e) => {
      const rect = mapCanvas.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * mapCanvas.width;
      const my = ((e.clientY - rect.top) / rect.height) * mapCanvas.height;
      const cx = mapCanvas.width * 0.48;
      const cy = mapCanvas.height * 0.52;
      const scale = 0.145;
      for (const body of this.state.sector.bodies) {
        const bx = cx + body.x * scale;
        const by = cy + body.y * scale;
        if (Math.hypot(bx - mx, by - my) < 22) {
          this.state.mapSelectedBodyId = body.id;
          this.state.audio.playUiClick();
          this.state.hud.renderRouteStarChart(this.state);
          break;
        }
      }
    });

    document.getElementById('btn-launch').addEventListener('click', () => this.launchExpedition());
    document.getElementById('btn-scan').addEventListener('click', () => {
      if (!this.state.paused) emitScanPulse(this.state);
    });
    document.getElementById('btn-map').addEventListener('click', () => {
      if (!this.state.pendingDiscovery && !this.state.titleOpen) {
        this.state.audio.playUiClick();
        this.state.hud.setStarChartOpen(this.state, !this.state.starChartOpen);
      }
    });
    document.getElementById('btn-close-map').addEventListener('click', () => {
      this.state.hud.setStarChartOpen(this.state, false);
    });
    document.getElementById('btn-set-waypoint').addEventListener('click', () => {
      this.state.waypointBodyId = this.state.mapSelectedBodyId;
      const wp = this.state.sector.bodies.find((b) => b.id === this.state.waypointBodyId);
      this.state.hud.setStarChartOpen(this.state, false);
      if (wp) this.state.notify(`ASTROGATION WAYPOINT SET: ${wp.name}`);
    });
    document.getElementById('btn-sas').addEventListener('click', () => {
      this.state.ship.sasEnabled = !this.state.ship.sasEnabled;
      this.state.audio.playUiClick();
    });
    document.getElementById('btn-audio').addEventListener('click', () => {
      this.state.audio.toggleMute();
    });
  }

  launchExpedition() {
    this.state.audio.playScanPing();
    this.state.hud.setTitleOpen(this.state, false);
    this.state.notify('RV-7 ASTRAEA LAUNCHED — SCAN CALDERA IV OR RELAY VESPERS [SPACE]');
  }

  seedTrailArc(ship, points) {
    ship.trail = points;
    spawnThrustParticles(ship, 12);
  }

  applyShotPreset(preset) {
    const { state } = this;
    const { ship, sector, scanner } = state;
    state.titleOpen = false;
    state.paused = true;

    const markLogged = (bodyId, choiceIdx) => {
      const b = sector.bodies.find((item) => item.id === bodyId);
      const disc = findDiscoveryForBody(bodyId);
      if (b && disc) {
        b.scanned = true;
        b.discovered = true;
        recordDiscoveryChoice(state, disc, choiceIdx);
      }
    };

    if (preset === 'cover') {
      // Mid-expedition vista: RV-7 thrusting cleanly past Caldera IV toward ringed giant Thalassa Prime
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      state.cycle = 4;
      ship.fuel = 68;
      ship.hull = 94;
      ship.x = 855;
      ship.y = -40;
      ship.vx = 132;
      ship.vy = -52;
      ship.angle = -0.36;
      ship.thrusting = true;
      state.waypointBodyId = 'thalassa';
      state.camera.x = 965;
      state.camera.y = -45;
      const trail = [];
      for (let i = 0; i < 42; i++) {
        const t = i / 41;
        trail.push({
          x: 690 + t * 165,
          y: 120 - t * 160 + Math.sin(t * Math.PI) * 34,
          thrust: i > 20,
        });
      }
      this.seedTrailArc(ship, trail);
      scanner.waves.push({
        x: ship.x,
        y: ship.y,
        radius: 175,
        maxRadius: 430,
        hitBodyIds: new Set(),
        alpha: 0.62,
      });
      this.time = 4.2;
    } else if (preset === 'scan') {
      // Dramatic active spectral scan sweeping across Thalassa Prime & icy Moon Nireus
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      markLogged('thalassa', 0);
      state.cycle = 6;
      ship.fuel = 54;
      ship.hull = 91;
      ship.x = 1245;
      ship.y = -255;
      ship.vx = 96;
      ship.vy = -78;
      ship.angle = -0.62;
      ship.thrusting = true;
      state.waypointBodyId = 'nireus';
      state.camera.x = 1235;
      state.camera.y = -245;
      const trail = [];
      for (let i = 0; i < 44; i++) {
        const t = i / 43;
        trail.push({
          x: 1020 + t * 225,
          y: -90 - t * 165 - Math.sin(t * Math.PI) * 28,
          thrust: i > 18,
        });
      }
      this.seedTrailArc(ship, trail);
      scanner.waves.push({
        x: ship.x,
        y: ship.y,
        radius: 195,
        maxRadius: 520,
        hitBodyIds: new Set(),
        alpha: 0.78,
      });
      scanner.lockEchoes.push({
        x: 1365,
        y: -315,
        radius: 58,
        label: 'MOON NIREUS · ANOMALY LOCK',
        isAnomaly: true,
        life: 1.9,
        maxLife: 2.2,
      });
      state.hud.showToast('GRAVITY SLINGSHOT OFF THALASSA PRIME! (+Δv · +6% FUEL)');
      this.time = 7.4;
    } else if (preset === 'discovery') {
      // Branching Discovery Field Report modal over the live Cryo-Spire VII & Outer Rift vista
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      markLogged('thalassa', 0);
      markLogged('nireus', 0);
      state.cycle = 7;
      ship.fuel = 46;
      ship.hull = 88;
      ship.x = 1545;
      ship.y = 485;
      ship.vx = 92;
      ship.vy = 52;
      ship.angle = 0.45;
      ship.thrusting = true;
      state.camera.x = 1665;
      state.camera.y = 665;
      const trail = [];
      for (let i = 0; i < 36; i++) {
        const t = i / 35;
        trail.push({
          x: 1380 + t * 165,
          y: 410 + t * 75 - Math.sin(t * Math.PI) * 18,
          thrust: i > 14,
        });
      }
      this.seedTrailArc(ship, trail);
      scanner.lockEchoes.push({
        x: 1690,
        y: 590,
        radius: 80,
        label: 'CRYO-SPIRE VII · DISCOVERY LOCKED',
        isAnomaly: true,
        life: 2.0,
        maxLife: 2.2,
      });
      const cryoBody = sector.bodies.find((b) => b.id === 'cryospire');
      if (cryoBody) cryoBody.discovered = true;
      const cryoDisc = findDiscoveryForBody('cryospire');
      state.pendingDiscovery = cryoDisc;
      state.hud.openDiscoveryModal(state, cryoDisc);
      this.time = 11.1;
    } else if (preset === 'starmap') {
      // Full Pelagus Rift Route Planner & Star Chart showing Outer Rift unlocked and fuel burn vector
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      markLogged('thalassa', 0);
      markLogged('nireus', 0);
      markLogged('cryospire', 0);
      state.cycle = 8;
      ship.fuel = 62;
      ship.hull = 88;
      ship.x = 1180;
      ship.y = -210;
      ship.angle = -0.5;
      state.camera.x = 1180;
      state.camera.y = -210;
      state.mapSelectedBodyId = 'aethergate';
      state.hud.setStarChartOpen(state, true);
      this.time = 14.0;
    }
  }

  renderFrame(dt) {
    const { state } = this;
    const grav = computeGravityField(state.ship.x, state.ship.y, state.sector.bodies);
    if (!state.paused) {
      this.time += dt;
      integrateShipMotion(state, this.controls, dt);
      updateScanWaves(state, dt);
      // Smooth camera lead slightly ahead of ship velocity
      const targetCamX = state.ship.x + state.ship.vx * 0.42 + 80;
      const targetCamY = state.ship.y + state.ship.vy * 0.42;
      state.camera.x += (targetCamX - state.camera.x) * Math.min(1, dt * 4.5);
      state.camera.y += (targetCamY - state.camera.y) * Math.min(1, dt * 4.5);
    }
    renderSpaceScene(this.ctx, state, this.width, this.height, this.time);
    state.hud.renderDiegeticHud(state, grav);
  }

  startLoop(ts) {
    const dt = this.lastFrame ? Math.min((ts - this.lastFrame) / 1000, 0.05) : 0.016;
    this.lastFrame = ts;
    this.renderFrame(dt);
    requestAnimationFrame((nextTs) => this.startLoop(nextTs));
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.__astraeaGame = new SpaceExpeditionGame();
});
