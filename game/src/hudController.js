import { DISCOVERY_CATALOG, findDiscoveryForBody, recordDiscoveryChoice } from './discoveryCodex.js';
import { getSectorBandName } from './sectorGenerator.js';
import { estimateRouteFuelCost } from './shipPhysics.js';

export function createHudController(onChoiceResolved) {
  const el = {
    sectorReadout: document.getElementById('sector-readout'),
    fuelValue: document.getElementById('fuel-value'),
    fuelBar: document.getElementById('fuel-bar'),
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
    toast: document.getElementById('toast-banner'),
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
  let toastTimer = null;

  function renderDiegeticHud(state, grav) {
    const { ship, scanner, sector } = state;
    el.sectorReadout.textContent = getSectorBandName(ship.x, ship.y);

    const fuelPct = Math.round(ship.fuel);
    const fuelWidth = Math.min(100, (ship.fuel / ship.maxFuel) * 100);
    el.fuelValue.textContent = `${fuelPct}%`;
    el.fuelBar.style.width = `${fuelWidth}%`;
    el.fuelBar.classList.toggle('low', ship.fuel < 30);

    const hullPct = Math.round(ship.hull);
    el.hullValue.textContent = `${hullPct}%`;
    el.hullBar.style.width = `${hullPct}%`;

    const padCycle = String(state.cycle).padStart(2, '0');
    const padMax = String(state.maxCycles).padStart(2, '0');
    el.cycleValue.textContent = `${padCycle} / ${padMax}`;
    el.dataValue.textContent = String(state.data);

    el.velReadout.textContent = `${Math.round(Math.hypot(ship.vx, ship.vy))} m/s`;
    el.gravReadout.textContent = `${(grav.magnitude / 120).toFixed(2)} G`;
    el.scannerReadout.textContent =
      scanner.cooldown > 0.05 ? `CHARGING ${scanner.cooldown.toFixed(1)}s` : 'READY';

    // Nearest named celestial body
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
        'No anomalies cataloged yet. Fly near Caldera IV or Relay Vespers and press [SPACE] to emit a spectral scan pulse.';
      el.discoveryList.appendChild(li);
    } else {
      for (const entry of state.log.entries) {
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
    const canvas = el.starmapCanvas;
    const ctx = canvas.getContext('2d');
    const w = canvas.width;
    const h = canvas.height;
    const cx = w * 0.48;
    const cy = h * 0.52;
    const scale = 0.145;

    ctx.fillStyle = '#040814';
    ctx.fillRect(0, 0, w, h);

    // Orbital sector rings
    const bands = [
      { r: 780, label: 'INNER BELT', color: 'rgba(56, 189, 248, 0.28)' },
      { r: 1480, label: 'MID FRONTIER', color: 'rgba(245, 158, 11, 0.28)' },
      { r: 2180, label: 'OUTER RIFT', color: 'rgba(168, 85, 247, 0.28)' },
    ];
    ctx.save();
    for (const b of bands) {
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 7]);
      ctx.beginPath();
      ctx.arc(cx, cy, b.r * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = '700 10px "Cascadia Mono", Consolas, monospace';
      ctx.fillStyle = b.color.replace('0.28', '0.85');
      ctx.fillText(b.label, cx + 6, cy - b.r * scale + 13);
    }
    ctx.setLineDash([]);
    ctx.restore();

    // Active route line from ship to selected body
    const selected =
      state.sector.bodies.find((b) => b.id === state.mapSelectedBodyId) ??
      state.sector.bodies.find((b) => b.id === 'thalassa');

    const sx = cx + state.ship.x * scale;
    const sy = cy + state.ship.y * scale;
    if (selected) {
      const tx = cx + selected.x * scale;
      const ty = cy + selected.y * scale;
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.setLineDash([]);

      // Fuel delta-v pill at midpoint
      const mx = (sx + tx) * 0.5;
      const my = (sy + ty) * 0.5;
      const cost = estimateRouteFuelCost(state.ship, selected);
      const pill = `EST. BURN: ${cost}% FUEL`;
      ctx.font = '800 11px "Cascadia Mono", Consolas, monospace';
      const pw = ctx.measureText(pill).width + 14;
      ctx.fillStyle = 'rgba(10, 22, 44, 0.94)';
      ctx.fillRect(mx - pw / 2, my - 11, pw, 20);
      ctx.strokeStyle = '#f59e0b';
      ctx.strokeRect(mx - pw / 2, my - 11, pw, 20);
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.fillText(pill, mx, my + 3);
      ctx.restore();
    }

    // Plot all celestial bodies
    for (const body of state.sector.bodies) {
      const bx = cx + body.x * scale;
      const by = cy + body.y * scale;
      const hiddenOuter = body.sectorTier === 'outer' && !state.outerRiftRevealed && !body.discovered;
      const hasUnscanned = !body.scanned && Boolean(findDiscoveryForBody(body.id));

      ctx.save();
      if (selected && selected.id === body.id) {
        ctx.strokeStyle = '#fde68a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 14, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = hiddenOuter
        ? 'rgba(148, 163, 184, 0.35)'
        : body.kind === 'star'
          ? '#fde047'
          : body.isDepot
            ? '#34d399'
            : hasUnscanned
              ? '#f59e0b'
              : '#38bdf8';
      ctx.beginPath();
      ctx.arc(bx, by, body.kind === 'star' ? 11 : body.kind === 'ringed' ? 8 : 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.font = '700 10px "Cascadia Mono", Consolas, monospace';
      ctx.textAlign = 'center';
      ctx.fillStyle = hiddenOuter ? '#64748b' : '#e2e8f0';
      ctx.fillText(hiddenOuter ? 'UNCHARTED SIGNAL' : body.name, bx, by + 19);
      ctx.restore();
    }

    // Ship marker
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(state.ship.angle);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -5);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-6, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Update sidebar details
    if (selected) {
      const dist = Math.round(Math.hypot(selected.x - state.ship.x, selected.y - state.ship.y));
      const estFuel = estimateRouteFuelCost(state.ship, selected);
      el.mapSelectedName.textContent = selected.name;
      el.mapSelectedType.textContent = selected.subtitle;
      el.mapSelectedDesc.textContent = selected.description;
      el.mapSelectedRoute.innerHTML = `
        <div class="route-stat"><span>DISTANCE</span><strong>${dist} m</strong></div>
        <div class="route-stat"><span>EST. BURN</span><strong>${estFuel}% FUEL</strong></div>
        <div class="route-stat"><span>SECTOR</span><strong>${selected.sectorTier.toUpperCase()}</strong></div>
        <div class="route-stat"><span>STATUS</span><strong>${selected.scanned ? 'SCANNED' : 'ANOMALY'}</strong></div>
      `;
    }

    // Expedition milestones
    const logged = state.log.entries.length;
    const milestones = [
      { label: 'Survey 2 Inner Belt Anomalies', done: logged >= 2 },
      { label: 'Chart Outer Rift Coordinates', done: state.outerRiftRevealed },
      { label: 'Discover 5 Rift Landmarks', done: logged >= 5 },
      { label: 'Awaken the Aether Gate', done: state.log.discoveredIds.has('aether_nexus') },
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
