import { DISCOVERY_CATALOG, recordDiscoveryChoice } from './discoveryCodex.js';
import { getSectorBandName } from './sectorGenerator.js';
import { estimateRouteFuelCost } from './shipPhysics.js';
import { renderHolographicStarChart } from './starChartRenderer.js';
import { findLandableBodyInRange, isBodyLandable } from './surfaceRover.js';

export function createHudController(onChoiceResolved) {
  const el = {
    vesselBadge: document.getElementById('vessel-badge'),
    vesselName: document.getElementById('vessel-name'),
    sectorReadout: document.getElementById('sector-readout'),
    fuelLabel: document.getElementById('fuel-label'),
    fuelValue: document.getElementById('fuel-value'),
    fuelBar: document.getElementById('fuel-bar'),
    hullLabel: document.getElementById('hull-label'),
    hullValue: document.getElementById('hull-value'),
    hullBar: document.getElementById('hull-bar'),
    cycleValue: document.getElementById('cycle-value'),
    dataValue: document.getElementById('data-value'),
    discoveryCount: document.getElementById('discovery-count'),
    discoveryList: document.getElementById('discovery-list'),
    upgradeChips: document.getElementById('upgrade-chips'),
    velReadout: document.getElementById('vel-readout'),
    gravReadout: document.getElementById('grav-readout'),
    nearestReadout: document.getElementById('nearest-readout'),
    scannerReadout: document.getElementById('scanner-readout'),
    keyhintStrip: document.getElementById('keyhint-strip'),
    toast: document.getElementById('toast-banner'),
    btnScan: document.getElementById('btn-scan'),
    btnLand: document.getElementById('btn-land'),
    btnSas: document.getElementById('btn-sas'),
    btnAudio: document.getElementById('btn-audio'),
    discoveryModal: document.getElementById('discovery-modal'),
    modalTitle: document.getElementById('modal-title'),
    modalMeta: document.getElementById('modal-meta'),
    modalBody: document.getElementById('modal-body'),
    modalChoices: document.getElementById('modal-choices'),
    starmapModal: document.getElementById('starmap-modal'),
    starmapCanvas: document.getElementById('starmap-canvas'),
    mapSelectedName: document.getElementById('map-selected-name'),
    mapSelectedType: document.getElementById('map-selected-type'),
    mapSelectedRoute: document.getElementById('map-selected-route'),
    mapSelectedDesc: document.getElementById('map-selected-desc'),
    mapMilestones: document.getElementById('map-milestones'),
    titleOverlay: document.getElementById('title-overlay'),
  };

  let lastLogSignature = '';
  let lastMode = '';
  let toastTimer = null;

  function renderDiegeticHud(state, grav) {
    const { ship, scanner, sector, surface } = state;
    const isSurface = state.mode === 'surface' && Boolean(surface);

    if (isSurface) {
      el.vesselBadge.textContent = 'ROVER-7';
      el.vesselName.textContent = 'PEREGRINE-7 ROVER';
      el.sectorReadout.textContent = `${surface.body.name} · SURFACE EXPEDITION`;
      el.fuelLabel.textContent = 'BATTERY';
      const batPct = Math.round(surface.rover.battery);
      el.fuelValue.textContent = `${batPct}%`;
      el.fuelBar.style.width = `${batPct}%`;
      el.fuelBar.classList.toggle('low', batPct < 28);

      el.hullLabel.textContent = 'SHIP FUEL';
      const shipFuelPct = Math.round(ship.fuel);
      el.hullValue.textContent = `${shipFuelPct}%`;
      el.hullBar.style.width = `${Math.min(100, (ship.fuel / ship.maxFuel) * 100)}%`;

      el.velReadout.textContent = `${Math.round(Math.abs(surface.rover.speed))} km/h`;
      el.gravReadout.textContent = `0.38 G`;
      el.nearestReadout.textContent = `SAMPLES ${surface.samplesCollected} / ${surface.sites.length}`;
      el.scannerReadout.textContent = surface.rover.drilling ? 'DRILLING CORE' : 'RADAR READY';
      el.btnScan.textContent = 'RADAR [SPACE]';
      el.btnLand.textContent = 'ASCEND [L]';
      el.btnLand.classList.add('active-amber');
      el.btnLand.classList.remove('dimmed');
    } else {
      el.vesselBadge.textContent = 'RV-7';
      el.vesselName.textContent = 'ASTRAEA DRIFT';
      el.sectorReadout.textContent = getSectorBandName(ship.x, ship.y);
      el.fuelLabel.textContent = 'FUEL';
      const fuelPct = Math.round(ship.fuel);
      el.fuelValue.textContent = `${fuelPct}%`;
      el.fuelBar.style.width = `${Math.min(100, (ship.fuel / ship.maxFuel) * 100)}%`;
      el.fuelBar.classList.toggle('low', ship.fuel < 30);

      el.hullLabel.textContent = 'HULL';
      const hullPct = Math.round(ship.hull);
      el.hullValue.textContent = `${hullPct}%`;
      el.hullBar.style.width = `${hullPct}%`;

      el.velReadout.textContent = `${Math.round(Math.hypot(ship.vx, ship.vy))} m/s`;
      el.gravReadout.textContent = `${(grav.magnitude / 120).toFixed(2)} G`;
      el.scannerReadout.textContent =
        scanner.cooldown > 0.05 ? `CHARGING ${scanner.cooldown.toFixed(1)}s` : 'READY';

      let nearest = sector.bodies[1];
      let bestD = Infinity;
      for (const body of sector.bodies) {
        if (body.kind === 'star') continue;
        const d = Math.hypot(body.x - ship.x, body.y - ship.y);
        if (d < bestD) {
          bestD = d;
          nearest = body;
        }
      }
      if (nearest) {
        el.nearestReadout.textContent = `${nearest.name} (${Math.round(bestD)} m)`;
      }

      const landTarget = findLandableBodyInRange(ship, sector.bodies);
      el.btnScan.textContent = 'SCAN [SPACE]';
      el.btnLand.textContent = landTarget ? 'LAND ROVER [L]' : 'ROVER [L]';
      el.btnLand.classList.toggle('active-amber', Boolean(landTarget));
      el.btnLand.classList.toggle('dimmed', !landTarget);
    }

    if (lastMode !== state.mode) {
      lastMode = state.mode;
      el.keyhintStrip.innerHTML = isSurface
        ? '<span><kbd>W/A/S/D</kbd> Drive Rover</span><span><kbd>SPACE</kbd> Ground Radar</span><span><kbd>E</kbd> Drill Core</span><span><kbd>L</kbd> Launch to Orbit</span>'
        : '<span><kbd>W/A/S/D</kbd> Thrust &amp; Steer</span><span><kbd>SPACE</kbd> Spectral Scan</span><span><kbd>L</kbd> Deploy Rover</span><span><kbd>E</kbd> Refuel</span><span><kbd>M</kbd> Star Chart</span>';
    }

    const padCycle = String(state.cycle).padStart(2, '0');
    const padMax = String(state.maxCycles).padStart(2, '0');
    el.cycleValue.textContent = `${padCycle} / ${padMax}`;
    el.dataValue.textContent = String(state.data);

    el.btnSas.classList.toggle('active', ship.sasEnabled);
    el.btnAudio.textContent = state.audio.isMuted() ? 'AUDIO OFF [V]' : 'AUDIO ON [V]';

    renderDiscoveryLogPanel(state);
  }

  function renderDiscoveryLogPanel(state) {
    const sig = `${state.log.entries.length}|${state.log.activeSystems.join(',')}`;
    if (sig === lastLogSignature) return;
    lastLogSignature = sig;

    el.discoveryCount.textContent = `${state.log.entries.length} / ${DISCOVERY_CATALOG.length}`;
    el.discoveryList.innerHTML = '';

    if (state.log.entries.length === 0) {
      const li = document.createElement('li');
      li.className = 'discovery-entry empty';
      li.textContent =
        'No anomalies cataloged yet. Scan Caldera IV or Relay Vespers [SPACE], or land PEREGRINE-7 [L] on a world.';
      el.discoveryList.appendChild(li);
    } else {
      for (const entry of state.log.entries.slice(0, 4)) {
        const li = document.createElement('li');
        li.className = `discovery-entry ${entry.sectorTier === 'outer' ? 'tier-outer' : ''}`;
        li.innerHTML = `
          <div class="disc-top">
            <span class="disc-name">${entry.title}</span>
            <span class="disc-world">${entry.world}</span>
          </div>
          <div class="disc-effect">[+] ${entry.shortEffect}</div>
        `;
        el.discoveryList.appendChild(li);
      }
    }

    el.upgradeChips.innerHTML = '';
    for (const chip of state.log.activeSystems) {
      const span = document.createElement('span');
      span.className = 'upgrade-chip';
      span.textContent = chip;
      el.upgradeChips.appendChild(span);
    }
  }

  function openDiscoveryModal(state, discovery) {
    el.modalTitle.textContent = discovery.title;
    el.modalMeta.textContent = `${discovery.world} · +${discovery.dataReward} SURVEY DATA · CYCLE ${state.cycle}/${state.maxCycles}`;
    el.modalBody.textContent = discovery.summary;
    el.modalChoices.innerHTML = '';

    discovery.choices.forEach((choice, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'choice-btn';
      btn.innerHTML = `
        <div class="choice-tag ${idx === 1 ? 'amber' : ''}">${choice.tag}</div>
        <div class="choice-title">${choice.title}</div>
        <div class="choice-desc">${choice.desc}</div>
      `;
      btn.addEventListener('click', () => {
        const picked = recordDiscoveryChoice(state, discovery, idx);
        closeDiscoveryModal(state);
        state.notify(`LOGGED: ${discovery.title} — ${picked.shortEffect}`);
        if (onChoiceResolved) onChoiceResolved(state, discovery, picked);
      });
      el.modalChoices.appendChild(btn);
    });

    el.discoveryModal.classList.remove('hidden');
  }

  function closeDiscoveryModal(state) {
    el.discoveryModal.classList.add('hidden');
    state.pendingDiscovery = null;
    state.paused = false;
  }

  function renderRouteStarChart(state) {
    renderHolographicStarChart(el.starmapCanvas, state);

    const selected =
      state.sector.bodies.find((b) => b.id === state.mapSelectedBodyId) ??
      state.sector.bodies.find((b) => b.id === 'aethergate');

    if (selected) {
      const dist = Math.round(Math.hypot(selected.x - state.ship.x, selected.y - state.ship.y));
      const estFuel = estimateRouteFuelCost(state.ship, selected);
      const surfaceTag = isBodyLandable(selected) ? 'ROVER LANDABLE' : selected.isDepot ? 'REFUEL DEPOT' : 'ORBITAL SCAN';
      el.mapSelectedName.textContent = selected.name;
      el.mapSelectedType.textContent = selected.subtitle;
      el.mapSelectedDesc.textContent = selected.description;
      el.mapSelectedRoute.innerHTML = `
        <div class="route-stat"><span>DISTANCE</span><strong>${dist} m</strong></div>
        <div class="route-stat"><span>EST. BURN</span><strong>${estFuel}% FUEL</strong></div>
        <div class="route-stat"><span>SURVEY OPS</span><strong>${surfaceTag}</strong></div>
        <div class="route-stat"><span>STATUS</span><strong>${selected.scanned ? 'SCANNED' : 'ANOMALY'}</strong></div>
      `;
    }

    const logged = state.log.entries.length;
    const milestones = [
      { label: 'Survey 2 Inner Belt Anomalies', done: logged >= 2 },
      { label: 'Chart Outer Rift Coordinates', done: state.outerRiftRevealed },
      { label: 'Deploy Surface Rover & Log 5 Sites', done: logged >= 5 },
      { label: 'Awaken the Aether Gate Nexus', done: state.log.discoveredIds.has('aether_nexus') },
    ];
    el.mapMilestones.innerHTML = milestones
      .map(
        (m) =>
          `<div class="milestone-row ${m.done ? 'done' : ''}"><span>${m.label}</span><span>${m.done ? 'DONE' : 'OPEN'}</span></div>`
      )
      .join('');
  }

  function showToast(text) {
    el.toast.textContent = text;
    el.toast.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.classList.add('hidden');
    }, 3400);
  }

  function setStarChartOpen(state, open) {
    state.starChartOpen = open;
    state.paused = open || Boolean(state.pendingDiscovery) || state.titleOpen;
    el.starmapModal.classList.toggle('hidden', !open);
    if (open) renderRouteStarChart(state);
  }

  function setTitleOpen(state, open) {
    state.titleOpen = open;
    state.paused = open;
    el.titleOverlay.classList.toggle('hidden', !open);
  }

  return {
    el,
    renderDiegeticHud,
    renderDiscoveryLogPanel,
    openDiscoveryModal,
    closeDiscoveryModal,
    renderRouteStarChart,
    showToast,
    setStarChartOpen,
    setTitleOpen,
  };
}
