import { createExpeditionLog, findDiscoveryForBody, recordDiscoveryChoice } from './discoveryCodex.js';
import { createHudController } from './hudController.js';
import { renderSpaceScene } from './canvasRenderer.js';
import { createScannerState, emitScanPulse, updateScanWaves, attemptDepotDock } from './scannerSystem.js';
import { computeGravityField, generateStarSector } from './sectorGenerator.js';
import { createExplorerShip, integrateShipMotion, spawnThrustParticles } from './shipPhysics.js';
import { createAudioEngine } from './synthAudio.js';
import { buildPlanetTextureCache } from './planetTextures.js';
import { bakeNebulaBackdrop } from './nebulaBackdrop.js';
import {
  attemptRoverSample,
  createSurfaceExpedition,
  emitRoverRadar,
  findLandableBodyInRange,
  renderSurfaceScene,
  updateSurfaceExpedition,
} from './surfaceRover.js';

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

    const sector = generateStarSector(seed);
    const planetSprites = buildPlanetTextureCache(sector.bodies, seed);
    const nebulaBackdrop = bakeNebulaBackdrop(seed, 640, 360);

    this.state = {
      seed,
      mode: 'space',
      sector,
      planetSprites,
      nebulaBackdrop,
      surface: null,
      surfaceCache: new Map(),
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
    if (this.state && this.state.hud) {
      this.renderFrame(0);
    }
  }

  toggleSurfaceDeployment() {
    const { state } = this;
    if (state.paused || state.titleOpen) return;
    if (state.mode === 'surface') {
      const bodyName = state.surface ? state.surface.body.name : 'PLANET';
      state.mode = 'space';
      state.audio.playScanPing();
      state.notify(`ASCENDED TO ORBIT ABOVE ${bodyName}`);
      return;
    }
    const target = findLandableBodyInRange(state.ship, state.sector.bodies);
    if (!target) {
      state.notify('FLY WITHIN ORBITAL DROP RANGE OF A LANDABLE WORLD TO DEPLOY ROVER [L]');
      return;
    }
    let exp = state.surfaceCache.get(target.id);
    if (!exp) {
      exp = createSurfaceExpedition(target, state.seed);
      state.surfaceCache.set(target.id, exp);
    }
    state.surface = exp;
    state.mode = 'surface';
    state.ship.vx *= 0.2;
    state.ship.vy *= 0.2;
    state.audio.playDiscoveryChord();
    state.notify(`PEREGRINE-7 DEPLOYED ON ${target.name} — DRIVE [WASD] · DRILL [E]`);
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
        if (this.state.mode === 'surface') {
          emitRoverRadar(this.state.surface, this.state.audio);
        } else {
          emitScanPulse(this.state);
        }
      } else if (key === 'l' && !this.state.paused && !this.state.titleOpen) {
        this.toggleSurfaceDeployment();
      } else if (key === 'm' && !this.state.pendingDiscovery && !this.state.titleOpen && this.state.mode === 'space') {
        this.state.audio.playUiClick();
        this.state.hud.setStarChartOpen(this.state, !this.state.starChartOpen);
      } else if (key === 'x' && !this.state.titleOpen && this.state.mode === 'space') {
        this.state.ship.sasEnabled = !this.state.ship.sasEnabled;
        this.state.audio.playUiClick();
        this.state.notify(this.state.ship.sasEnabled ? 'INERTIAL SAS ENGAGED' : 'FREE DRIFT MODE ACTIVE');
      } else if (key === 'e' && !this.state.paused) {
        if (this.state.mode === 'surface') {
          attemptRoverSample(this.state);
        } else {
          attemptDepotDock(this.state);
        }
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

    this.canvas.addEventListener('click', (e) => {
      if (this.state.paused || this.state.mode !== 'space') return;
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

    const mapCanvas = document.getElementById('starmap-canvas');
    mapCanvas.addEventListener('click', (e) => {
      const rect = mapCanvas.getBoundingClientRect();
      const mx = ((e.clientX - rect.left) / rect.width) * mapCanvas.width;
      const my = ((e.clientY - rect.top) / rect.height) * mapCanvas.height;
      const cx = mapCanvas.width * 0.47;
      const cy = mapCanvas.height * 0.53;
      const scale = 0.145;
      for (const body of this.state.sector.bodies) {
        const bx = cx + body.x * scale;
        const by = cy + body.y * scale;
        if (Math.hypot(bx - mx, by - my) < 24) {
          this.state.mapSelectedBodyId = body.id;
          this.state.audio.playUiClick();
          this.state.hud.renderRouteStarChart(this.state);
          break;
        }
      }
    });

    document.getElementById('btn-launch').addEventListener('click', () => this.launchExpedition());
    document.getElementById('btn-scan').addEventListener('click', () => {
      if (this.state.paused) return;
      if (this.state.mode === 'surface') emitRoverRadar(this.state.surface, this.state.audio);
      else emitScanPulse(this.state);
    });
    document.getElementById('btn-land').addEventListener('click', () => this.toggleSurfaceDeployment());
    document.getElementById('btn-map').addEventListener('click', () => {
      if (!this.state.pendingDiscovery && !this.state.titleOpen && this.state.mode === 'space') {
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
    this.state.notify('RV-7 ASTRAEA LAUNCHED — SCAN [SPACE] OR LAND ROVER [L] ON CALDERA IV');
  }

  seedTrailArc(ship, points) {
    ship.trail = points;
    spawnThrustParticles(ship, 16);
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
      // Hero vista: RV-7 banking cleanly between volcanic Caldera IV, Waypoint Archive, and ringed Thalassa Prime + Moon Nireus
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      state.cycle = 4;
      ship.fuel = 68;
      ship.hull = 94;
      ship.x = 835;
      ship.y = -48;
      ship.vx = 138;
      ship.vy = -56;
      ship.angle = -0.38;
      ship.thrusting = true;
      ship.turningLeft = true;
      state.waypointBodyId = 'thalassa';
      state.camera.x = 915;
      state.camera.y = -12;
      const trail = [];
      for (let i = 0; i < 46; i++) {
        const t = i / 45;
        trail.push({
          x: 650 + t * 185,
          y: 122 - t * 170 + Math.sin(t * Math.PI) * 38,
          thrust: i > 18,
        });
      }
      this.seedTrailArc(ship, trail);
      this.time = 4.2;
    } else if (preset === 'scan') {
      // Action shot: gravity slingshot around Thalassa Prime + crisp multi-harmonic scan locking onto Moon Nireus + spectrogram!
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      markLogged('thalassa', 0);
      state.cycle = 6;
      ship.fuel = 58;
      ship.hull = 91;
      ship.x = 1212;
      ship.y = -232;
      ship.vx = 104;
      ship.vy = -82;
      ship.angle = -0.58;
      ship.thrusting = true;
      ship.turningRight = true;
      state.waypointBodyId = 'nireus';
      state.camera.x = 1205;
      state.camera.y = -232;
      const trail = [];
      for (let i = 0; i < 46; i++) {
        const t = i / 45;
        trail.push({
          x: 975 + t * 237,
          y: -78 - t * 154 - Math.sin(t * Math.PI) * 32,
          thrust: i > 16,
        });
      }
      this.seedTrailArc(ship, trail);
      scanner.waves.push({
        x: ship.x,
        y: ship.y,
        radius: 185,
        maxRadius: 520,
        hitBodyIds: new Set(),
        alpha: 0.84,
      });
      scanner.lockEchoes.push({
        x: 1365,
        y: -315,
        radius: 56,
        label: 'MOON NIREUS · ANOMALY LOCK',
        isAnomaly: true,
        life: 1.9,
        maxLife: 2.2,
      });
      state.hud.showToast('GRAVITY SLINGSHOT OFF THALASSA PRIME! (+Δv · +6% FUEL RECOVERED)');
      this.time = 7.4;
    } else if (preset === 'surface') {
      // Playable Planetary Surface Rover Expedition on Cryo-Spire VII with PEREGRINE-7, headlights, tire tracks, drill & side discovery card!
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      markLogged('thalassa', 0);
      markLogged('nireus', 0);
      state.cycle = 7;
      ship.fuel = 52;
      ship.hull = 88;
      const cryoBody = sector.bodies.find((b) => b.id === 'cryospire');
      if (cryoBody) cryoBody.discovered = true;
      const exp = createSurfaceExpedition(cryoBody, state.seed);
      exp.rover.x = 815;
      exp.rover.y = 435;
      exp.rover.angle = -0.22;
      exp.rover.battery = 78;
      exp.rover.drilling = true;
      exp.rover.drillTarget = exp.sites[2];
      exp.sites[0].sampled = true;
      exp.sites[1].sampled = true;
      exp.samplesCollected = 2;
      // Seed realistic curving rover wheel tracks from the upper-left landed RV-7 pod past the cryo-geyser
      for (let i = 0; i <= 40; i++) {
        const t = i / 40;
        const px = 315 + t * 500;
        const py = 285 + t * 150 + Math.sin(t * Math.PI) * 68;
        const ang = Math.atan2(150 + Math.cos(t * Math.PI) * 68 * Math.PI, 500);
        exp.rover.tracks.push({ x: px, y: py, angle: ang });
      }
      exp.radarWaves.push({ x: exp.rover.x, y: exp.rover.y, radius: 145, maxRadius: 340, alpha: 0.72 });
      exp.camera.x = 685;
      exp.camera.y = 410;
      state.surface = exp;
      state.mode = 'surface';
      const cryoDisc = findDiscoveryForBody('cryospire');
      state.pendingDiscovery = cryoDisc;
      state.hud.openDiscoveryModal(state, cryoDisc);
      this.time = 11.4;
    } else if (preset === 'starmap') {
      // Holographic Astrolabe Star Chart with mini 3D-textured planets & curved transfer spline to Aether Gate
      markLogged('caldera', 0);
      markLogged('vespers', 0);
      markLogged('thalassa', 0);
      markLogged('nireus', 0);
      markLogged('cryospire', 0);
      state.cycle = 8;
      ship.fuel = 64;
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
      if (state.mode === 'surface') {
        updateSurfaceExpedition(state, this.controls, dt);
      } else {
        integrateShipMotion(state, this.controls, dt);
        updateScanWaves(state, dt);
        const targetCamX = state.ship.x + state.ship.vx * 0.42 + 80;
        const targetCamY = state.ship.y + state.ship.vy * 0.42;
        state.camera.x += (targetCamX - state.camera.x) * Math.min(1, dt * 4.5);
        state.camera.y += (targetCamY - state.camera.y) * Math.min(1, dt * 4.5);
      }
    }
    if (state.mode === 'surface') {
      renderSurfaceScene(this.ctx, state, this.width, this.height, this.time);
    } else {
      renderSpaceScene(this.ctx, state, this.width, this.height, this.time);
    }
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
