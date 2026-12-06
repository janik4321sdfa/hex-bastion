// Hex Bastion — Application bootstrap, UI bindings, responsive input, modals, & CrazyGames SDK hooks
import { sdk } from './sdk.js';
import { sound } from './audio.js';
import { saveManager } from './save.js';
import { TOWER_TYPES, TOWER_ORDER, META_UPGRADES, MAPS, DAILY_REWARDS } from './config.js';
import { worldToAxial } from './hex.js';
import { GameEngine } from './game.js';
import { GameRenderer } from './renderer.js';

const $ = (id) => document.getElementById(id);

let engine = null;
let renderer = null;
let rafId = null;
let lastFrame = 0;
let adBlockedState = false;
let preAdGameState = null;

async function boot() {
  // 1. Initialize CrazyGames SDK (falls back cleanly offline / itch.io)
  await sdk.init();
  saveManager.load();

  sound.setSdkMuted(sdk.sdkMuted);
  sound.setUserMuted(!!saveManager.data.settings.muted);
  sound.setMusicEnabled(saveManager.data.settings.music !== false);

  sdk.onMuteChange = (muted) => {
    sound.setSdkMuted(muted);
    updateMuteButtons();
  };

  sdk.onAdStateChange = (blocked, audioMuted) => {
    adBlockedState = blocked;
    sound.setAdMuted(audioMuted);
    const overlay = $('ad-overlay');
    if (overlay) overlay.classList.toggle('hidden', !blocked);
    if (blocked) {
      if (engine && engine.state === 'playing') {
        preAdGameState = 'playing';
        engine.state = 'paused';
      }
    } else if (preAdGameState === 'playing') {
      preAdGameState = null;
      if (engine && engine.state === 'paused') {
        engine.state = 'playing';
      }
    }
  };

  // 2. Setup Engine & Renderer
  const canvas = $('game-canvas');
  engine = new GameEngine({
    onHudUpdate: () => renderHud(),
    onRelicDraft: (choices) => openRelicModal(choices),
    onVictory: () => openEndModal(true),
    onGameOver: () => openEndModal(false),
    onMidgameAd: async () => {
      await sdk.requestAd('midgame');
    },
  });
  renderer = new GameRenderer(canvas, engine);

  // 3. Build static UI & wire events
  buildTowerDock();
  bindControls(canvas);
  handleResize();
  window.addEventListener('resize', handleResize);

  // Instant-play: jump straight into gameplay on Emerald Citadel (0 clicks to play per CrazyGames Full Requirements!)
  engine.startRun(saveManager.data.selectedMap || 'emerald');
  renderHud();
  updateMuteButtons();

  // Show Daily Reward badge if claimable (non-blocking — player can claim anytime!)
  updateDailyBadge();

  // Expose debug handle for automated Playwright verification
  window.__HEX_BASTION__ = { engine, renderer, saveManager, sdk };

  // 4. Fixed-timestep loop (consistent physics across 60/120/144/165 Hz!)
  lastFrame = performance.now();
  const FIXED_DT = 1 / 60;
  let accum = 0;

  function loop(now) {
    const rawDt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (!adBlockedState) {
      accum += rawDt;
      let steps = 0;
      while (accum >= FIXED_DT && steps < 6) {
        engine.update(FIXED_DT);
        accum -= FIXED_DT;
        steps++;
      }
    }
    renderer.render();
    rafId = requestAnimationFrame(loop);
  }
  rafId = requestAnimationFrame(loop);
}

function handleResize() {
  const wrap = $('game-stage');
  if (!wrap || !renderer) return;
  renderer.resize(wrap.clientWidth, wrap.clientHeight);
}

// ==================== TOWER DOCK & HUD ====================

const TOWER_ICONS = {
  sentinel: `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
    <ellipse cx="16" cy="24" rx="11" ry="5" fill="#1e293b" stroke="#f5b942" stroke-width="1.5"/>
    <rect x="17" y="9" width="11" height="3.2" rx="1.2" fill="#cbd5e1"/>
    <rect x="17" y="14" width="11" height="3.2" rx="1.2" fill="#cbd5e1"/>
    <rect x="25" y="9" width="3.5" height="3.2" fill="#fff1b8"/>
    <rect x="25" y="14" width="3.5" height="3.2" fill="#fff1b8"/>
    <polygon points="8,10 18,8 21,14 18,20 8,18 6,14" fill="#334155" stroke="#f5b942" stroke-width="1.6"/>
    <circle cx="13.5" cy="14" r="3" fill="#f5b942"/>
  </svg>`,
  pyre: `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
    <ellipse cx="16" cy="24" rx="11" ry="5" fill="#2a161b" stroke="#ff5e3a" stroke-width="1.5"/>
    <circle cx="15" cy="18" r="7.5" fill="#432227" stroke="#ff8a4c" stroke-width="1.6"/>
    <rect x="14" y="5" width="7" height="12" rx="2.5" transform="rotate(24 17 11)" fill="#1f151b" stroke="#ff9a5c" stroke-width="1.5"/>
    <circle cx="15" cy="18" r="3.6" fill="#ff9436"/>
    <circle cx="20.5" cy="7.5" r="2.2" fill="#fff0b3"/>
  </svg>`,
  glacier: `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
    <ellipse cx="16" cy="25" rx="10" ry="4.5" fill="#10293d" stroke="#38d9ff" stroke-width="1.5"/>
    <polygon points="16,3 23,16 16,24 9,16" fill="#38d9ff" stroke="#d6f8ff" stroke-width="1.4"/>
    <polygon points="16,3 16,24 9,16" fill="#a8f6ff"/>
    <polygon points="6,13 8,16 6,19 4,16" fill="#d6f8ff"/>
    <polygon points="26,13 28,16 26,19 24,16" fill="#d6f8ff"/>
  </svg>`,
  volt: `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
    <ellipse cx="16" cy="25" rx="10" ry="4.5" fill="#1d1433" stroke="#b06cff" stroke-width="1.5"/>
    <rect x="14" y="10" width="4" height="14" fill="#334155"/>
    <ellipse cx="16" cy="19" rx="7" ry="2.6" fill="#6d28d9" stroke="#e9d5ff" stroke-width="1.2"/>
    <ellipse cx="16" cy="14" rx="5.5" ry="2.2" fill="#7c3aed" stroke="#e9d5ff" stroke-width="1.2"/>
    <circle cx="16" cy="8" r="4.2" fill="#f3e8ff" stroke="#b06cff" stroke-width="1.6"/>
  </svg>`,
  prism: `<svg viewBox="0 0 32 32" width="24" height="24" aria-hidden="true">
    <ellipse cx="16" cy="25" rx="10" ry="4.5" fill="#0d2b24" stroke="#34f5a8" stroke-width="1.5"/>
    <path d="M11 23 Q7 15 11 9 M21 23 Q25 15 21 9" fill="none" stroke="#a7f3d0" stroke-width="2" stroke-linecap="round"/>
    <polygon points="16,4 21,12 16,20 11,12" fill="#34f5a8" stroke="#ffffff" stroke-width="1.4"/>
    <polygon points="16,7 18.5,12 16,17 13.5,12" fill="#ffffff"/>
  </svg>`,
};

function buildTowerDock() {
  const dock = $('tower-dock');
  dock.innerHTML = '';

  for (const typeId of TOWER_ORDER) {
    const def = TOWER_TYPES[typeId];
    const btn = document.createElement('button');
    btn.className = 'tower-card';
    btn.dataset.type = typeId;
    btn.style.setProperty('--tcol', def.color);
    btn.innerHTML = `
      <span class="tc-key">${def.hotkey}</span>
      <span class="tc-icon">${TOWER_ICONS[typeId] || ''}</span>
      <span class="tc-name">${def.name}</span>
      <span class="tc-role">${def.role}</span>
      <span class="tc-cost" id="cost-${typeId}">${def.cost}g</span>
    `;
    btn.addEventListener('pointerdown', (ev) => {
      sound.unlock();
      if (engine.state !== 'playing') return;
      engine.selectedTool = typeId;
      engine.selectedTowerId = null;
      sound.playUiClick();
      renderHud();

      // Enable drag-from-dock straight onto any hex!
      const rect = $('game-canvas').getBoundingClientRect();
      const sx = ev.clientX - rect.left;
      const sy = ev.clientY - rect.top;
      const w = renderer.screenToWorld(sx, sy);
      engine.dragState = {
        source: 'shop',
        towerType: typeId,
        wx: w.wx,
        wy: w.wy,
        startX: ev.clientX,
        startY: ev.clientY,
        moved: false,
      };
    });
    dock.appendChild(btn);
  }
}

function renderHud() {
  if (!engine) return;
  $('hud-wave').textContent = engine.endless
    ? `Wave ${engine.wave} ∞`
    : `Wave ${engine.wave}/${engine.mapDef.targetWaves}`;
  $('hud-gold').textContent = `${Math.floor(engine.gold)}`;
  $('hud-hp').textContent = `${engine.coreHp}/${engine.maxCoreHp}`;
  $('hud-shards').textContent = `${saveManager.data.shards}`;

  // Tower dock costs & active state
  for (const typeId of TOWER_ORDER) {
    const cost = engine.getTowerCost(typeId);
    const el = $(`cost-${typeId}`);
    if (el) el.textContent = `${cost}g`;
    const card = document.querySelector(`.tower-card[data-type="${typeId}"]`);
    if (card) {
      card.classList.toggle('selected', engine.selectedTool === typeId && !engine.selectedTowerId);
      card.classList.toggle('cant-afford', engine.gold < cost);
    }
  }

  // Wave button state
  const waveBtn = $('btn-wave');
  if (engine.waveActive) {
    const canEarly = engine.waveSpec && engine.spawnCursor >= engine.waveSpec.spawns.length;
    waveBtn.textContent = canEarly ? `Next Wave (+${15 + engine.wave * 3}g)` : `Wave ${engine.wave} Live`;
    waveBtn.disabled = !canEarly;
    waveBtn.classList.toggle('pulse-cta', canEarly);
  } else {
    waveBtn.disabled = false;
    waveBtn.textContent = engine.wave === 0 ? 'Start Wave 1' : `Start Wave ${engine.wave + 1}`;
    waveBtn.classList.toggle('pulse-cta', engine.towers.length > 0);
  }

  // Speed, Auto & Quick Merge button
  $('btn-speed').textContent = `${engine.speed}x`;
  $('btn-auto').classList.toggle('active', engine.autoWave);
  const mergeAllBtn = $('btn-merge-all');
  if (mergeAllBtn) {
    const pair = engine.hasAnyMergePair();
    mergeAllBtn.classList.toggle('hidden', !pair);
  }

  // Selected tower inspector bar
  const inspector = $('tower-inspector');
  const sel = engine.selectedTowerId ? engine.getTowerById(engine.selectedTowerId) : null;
  if (sel && engine.state === 'playing') {
    const def = TOWER_TYPES[sel.type];
    const st = engine.getComputedStats(sel);
    const refund = Math.max(15, Math.round(sel.investedGold * 0.78));
    const quickMergeCost = sel.level === 1 ? engine.getTowerCost(sel.type) : null;
    inspector.classList.remove('hidden');
    inspector.innerHTML = `
      <div class="ti-head">
        <span class="ti-badge" style="background:${def.color}">L${sel.level}</span>
        <strong>${def.name}</strong>
        <span class="ti-sub">DMG ${Math.round(st.damage)} • SPD ${st.fireRate.toFixed(1)}/s • Kills ${sel.kills}</span>
      </div>
      <div class="ti-actions">
        ${quickMergeCost !== null ? `<button class="ti-btn merge" id="ti-merge" ${engine.gold < quickMergeCost ? 'disabled' : ''}>Merge L2 (${quickMergeCost}g)</button>` : ''}
        <button class="ti-btn" id="ti-target">Target: ${sel.targeting.toUpperCase()}</button>
        <button class="ti-btn sell" id="ti-sell">Sell +${refund}g</button>
        <button class="ti-btn close" id="ti-close">✕</button>
      </div>
    `;
    const mergeBtn = $('ti-merge');
    if (mergeBtn) {
      mergeBtn.onclick = () => {
        sound.unlock();
        const tile = engine.getTile(sel.q, sel.r);
        engine.placeTower(tile, sel.type);
      };
    }
    $('ti-target').onclick = () => { sound.unlock(); engine.cycleTowerTargeting(sel.id); };
    $('ti-sell').onclick = () => { sound.unlock(); engine.sellTower(sel.id); };
    $('ti-close').onclick = () => { engine.selectedTowerId = null; renderHud(); };
  } else {
    inspector.classList.add('hidden');
  }

  // Owned relics strip
  const strip = $('relic-strip');
  if (engine.relicsOwned.length > 0) {
    strip.innerHTML = engine.relicsOwned
      .map((r) => `<span class="relic-chip ${r.rarity}" title="${r.name}: ${r.desc}">${r.icon}</span>`)
      .join('');
  } else {
    strip.innerHTML = '';
  }

  updateDailyBadge();
}

function updateMuteButtons() {
  const muted = sound.isEffectivelyMuted();
  const btn = $('btn-mute');
  if (btn) {
    btn.textContent = muted ? '🔇' : '🔊';
    btn.title = sdk.sdkMuted ? 'Muted by platform' : (muted ? 'Unmute audio' : 'Mute audio');
  }
}

function updateDailyBadge() {
  const btn = $('btn-daily');
  if (!btn) return;
  const ready = saveManager.canClaimDaily();
  btn.classList.toggle('has-dot', ready);
}

// ==================== INPUT (MOUSE, TOUCH, KEYBOARD) ====================

function bindControls(canvas) {
  const getTileFromClient = (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    const w = renderer.screenToWorld(sx, sy);
    const ax = worldToAxial(w.wx, w.wy);
    return { tile: engine.getTile(ax.q, ax.r), wx: w.wx, wy: w.wy };
  };

  canvas.addEventListener('pointerdown', (ev) => {
    sound.unlock();
    if (engine.state !== 'playing' || adBlockedState) return;
    ev.preventDefault();
    const { tile, wx, wy } = getTileFromClient(ev.clientX, ev.clientY);
    if (!tile) return;

    const existing = engine.getTowerAt(tile.q, tile.r);
    if (existing) {
      // Begin potential drag-to-merge / drag-to-swap
      engine.dragState = {
        source: 'tower',
        towerId: existing.id,
        wx, wy,
        startX: ev.clientX,
        startY: ev.clientY,
        moved: false,
      };
      engine.selectedTowerId = existing.id;
      renderHud();
    } else if (tile.type === 'build') {
      if (!tile.unlocked) {
        engine.unlockTile(tile);
      } else if (engine.selectedTool) {
        engine.placeTower(tile, engine.selectedTool);
      }
    } else {
      engine.selectedTowerId = null;
      renderHud();
    }
  });

  window.addEventListener('pointermove', (ev) => {
    if (!engine || !renderer) return;
    const { tile, wx, wy } = getTileFromClient(ev.clientX, ev.clientY);
    engine.hoverTile = tile;

    if (engine.dragState) {
      engine.dragState.wx = wx;
      engine.dragState.wy = wy;
      const distPx = Math.hypot(ev.clientX - engine.dragState.startX, ev.clientY - engine.dragState.startY);
      if (distPx > 10) engine.dragState.moved = true;
    }
  });

  window.addEventListener('pointerup', (ev) => {
    if (!engine || !engine.dragState) return;
    const drag = engine.dragState;
    engine.dragState = null;

    if (!drag.moved) return;
    const { tile } = getTileFromClient(ev.clientX, ev.clientY);
    if (!tile || tile.type !== 'build') return;

    if (drag.source === 'tower') {
      const tower = engine.getTowerById(drag.towerId);
      if (tower && (tile.q !== tower.q || tile.r !== tower.r)) {
        engine.moveTower(tower, tile);
      }
    } else if (drag.source === 'shop') {
      engine.placeTower(tile, drag.towerType);
    }
  });

  // Top HUD & Action buttons
  $('btn-wave').onclick = () => {
    sound.unlock();
    engine.startNextWave(engine.waveActive);
  };
  const mergeAllBtn = $('btn-merge-all');
  if (mergeAllBtn) {
    mergeAllBtn.onclick = () => {
      sound.unlock();
      if (engine.state === 'playing') engine.mergeFirstPair();
    };
  }
  $('btn-speed').onclick = () => {
    sound.unlock();
    engine.speed = engine.speed === 1 ? 2 : (engine.speed === 2 ? 3 : 1);
    sound.playUiClick();
    renderHud();
  };
  $('btn-auto').onclick = () => {
    sound.unlock();
    engine.autoWave = !engine.autoWave;
    saveManager.data.settings.autoWave = engine.autoWave;
    saveManager.save();
    sound.playUiClick();
    renderHud();
  };
  $('btn-forge').onclick = () => { sound.unlock(); openForgeModal(); };
  $('btn-maps').onclick = () => { sound.unlock(); openMapsModal(); };
  $('btn-daily').onclick = () => { sound.unlock(); openDailyModal(); };
  $('btn-pause').onclick = () => { sound.unlock(); togglePause(); };
  $('btn-mute').onclick = () => {
    sound.unlock();
    if (sdk.sdkMuted) return; // Platform mute takes priority per CrazyGames docs
    const next = !saveManager.data.settings.muted;
    saveManager.data.settings.muted = next;
    saveManager.save();
    sound.setUserMuted(next);
    updateMuteButtons();
  };

  // Keyboard shortcuts (NO Escape, NO Ctrl+W per CrazyGames Restricted Keys!)
  window.addEventListener('keydown', (ev) => {
    if (adBlockedState) return;
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    const key = ev.key.toLowerCase();

    if (key >= '1' && key <= '5') {
      sound.unlock();
      engine.selectedTool = TOWER_ORDER[parseInt(key, 10) - 1];
      engine.selectedTowerId = null;
      sound.playUiClick();
      renderHud();
    } else if (key === ' ') {
      ev.preventDefault();
      sound.unlock();
      if (engine.state === 'playing') engine.startNextWave(engine.waveActive);
    } else if (key === 'f') {
      sound.unlock();
      engine.speed = engine.speed === 1 ? 2 : (engine.speed === 2 ? 3 : 1);
      renderHud();
    } else if (key === 'g') {
      sound.unlock();
      if (engine.state === 'playing') engine.mergeFirstPair();
    } else if (key === 'p') {
      sound.unlock();
      togglePause();
    } else if (key === 'm') {
      sound.unlock();
      if (!sdk.sdkMuted) {
        const next = !saveManager.data.settings.muted;
        saveManager.data.settings.muted = next;
        saveManager.save();
        sound.setUserMuted(next);
        updateMuteButtons();
      }
    }
  });
}

// ==================== MODALS ====================

function showModal(html, allowBackdropClose = false) {
  const modal = $('modal-root');
  const box = $('modal-box');
  box.innerHTML = html;
  modal.classList.remove('hidden');
  modal.onclick = (e) => {
    if (allowBackdropClose && e.target === modal) closeModal();
  };
}

function closeModal(resume = true) {
  $('modal-root').classList.add('hidden');
  if (resume && engine && engine.state === 'paused') {
    engine.state = 'playing';
    sdk.gameplayStart();
    renderHud();
  }
}

function togglePause() {
  if (!engine) return;
  if (engine.state === 'playing') {
    engine.state = 'paused';
    sdk.gameplayStop();
    showModal(`
      <h2>Citadel Paused</h2>
      <p class="modal-sub">Wave ${engine.wave} • ${engine.mapDef.name} • ${engine.kills} foes vanquished</p>
      <div class="pause-opts">
        <label class="toggle-row">
          <input type="checkbox" id="opt-music" ${saveManager.data.settings.music !== false ? 'checked' : ''}/>
          <span>Ambient Music</span>
        </label>
        <label class="toggle-row">
          <input type="checkbox" id="opt-dmg" ${saveManager.data.settings.dmgNumbers ? 'checked' : ''}/>
          <span>Floating Damage Numbers</span>
        </label>
      </div>
      <div class="modal-actions">
        <button class="btn primary" id="m-resume">Resume Battle</button>
        <button class="btn" id="m-restart">Restart Run</button>
      </div>
    `, true);
    $('opt-music').onchange = (e) => {
      saveManager.data.settings.music = e.target.checked;
      saveManager.save();
      sound.setMusicEnabled(e.target.checked);
    };
    $('opt-dmg').onchange = (e) => {
      saveManager.data.settings.dmgNumbers = e.target.checked;
      saveManager.save();
    };
    $('m-resume').onclick = () => closeModal(true);
    $('m-restart').onclick = async () => {
      closeModal(false);
      await sdk.requestAd('midgame');
      engine.startRun(engine.mapId);
    };
  } else if (engine.state === 'paused') {
    closeModal(true);
  }
}

function openRelicModal(choices) {
  const canGoldReroll = engine.gold >= 35;
  showModal(`
    <div class="modal-tag">WAVE ${engine.wave} REWARD</div>
    <h2>Choose a Runic Relic</h2>
    <p class="modal-sub">Permanent power-up for this run</p>
    <div class="relic-grid">
      ${choices.map((r) => `
        <button class="relic-card ${r.rarity}" data-id="${r.id}">
          <span class="rc-rarity">${r.rarity}</span>
          <span class="rc-icon">${r.icon}</span>
          <strong>${r.name}</strong>
          <p>${r.desc}</p>
        </button>
      `).join('')}
    </div>
    ${!engine.relicRerollUsed ? `
      <div class="modal-actions equal-pair">
        <button class="btn" id="r-reroll-gold" ${canGoldReroll ? '' : 'disabled'}>Reroll (35 Gold)</button>
        <button class="btn" id="r-reroll-ad">▶ Watch Ad: Free Reroll</button>
      </div>
    ` : ''}
  `, false);

  document.querySelectorAll('.relic-card').forEach((el) => {
    el.onclick = () => {
      closeModal(false);
      engine.pickRelic(el.dataset.id);
    };
  });

  const goldBtn = $('r-reroll-gold');
  if (goldBtn) goldBtn.onclick = () => engine.rerollRelics(false);

  const adBtn = $('r-reroll-ad');
  if (adBtn) {
    adBtn.onclick = async () => {
      const res = await sdk.requestAd('rewarded');
      if (res.rewarded) {
        engine.rerollRelics(true);
      } else {
        engine.addFloater(0, -0.5, 'Ad unavailable right now', '#94a3b8', 1.0);
      }
    };
  }
}

function openForgeModal() {
  const wasPlaying = engine.state === 'playing';
  if (wasPlaying) {
    engine.state = 'paused';
    sdk.gameplayStop();
  }
  const s = saveManager.data;
  const rows = META_UPGRADES.map((u) => {
    const rank = saveManager.getMetaRank(u.id);
    const maxed = rank >= u.maxRank;
    const cost = saveManager.getMetaCost(u);
    const canBuy = !maxed && s.shards >= cost;
    return `
      <div class="forge-row">
        <div class="fr-icon">${u.icon}</div>
        <div class="fr-info">
          <strong>${u.name} <span class="fr-rank">Lv.${rank}/${u.maxRank}</span></strong>
          <span>${u.desc}</span>
        </div>
        <button class="btn ${canBuy ? 'primary' : ''}" data-buy="${u.id}" ${canBuy ? '' : 'disabled'}>
          ${maxed ? 'MAX' : `${cost} ◆`}
        </button>
      </div>
    `;
  }).join('');

  showModal(`
    <div class="modal-tag">PERMANENT UPGRADES</div>
    <h2>Astral Forge — <span class="shard-txt">${s.shards} ◆</span></h2>
    <p class="modal-sub">Upgrades persist across every run & map</p>
    <div class="forge-list">${rows}</div>
    <div class="modal-actions">
      <button class="btn primary" id="f-close">Back to Battle</button>
    </div>
  `, true);

  document.querySelectorAll('[data-buy]').forEach((btn) => {
    btn.onclick = () => {
      if (saveManager.buyMeta(btn.dataset.buy)) {
        sound.playMerge(3);
        // Immediately apply damage/crit upgrades to live run too!
        const st = saveManager.data;
        engine.mods.damageMult = (1 + (st.meta.meta_dmg || 0) * 0.08) *
          engine.relicsOwned.reduce((acc, r) => acc * (r.id === 'sharp_bolts' ? 1.2 : r.id === 'permafrost' ? 1.28 : 1), 1);
        renderHud();
        openForgeModal();
      }
    };
  });
  $('f-close').onclick = () => closeModal(true);
}

function openMapsModal() {
  const wasPlaying = engine.state === 'playing';
  if (wasPlaying) {
    engine.state = 'paused';
    sdk.gameplayStop();
  }
  const s = saveManager.data;
  const cards = MAPS.map((m) => {
    const unlocked = s.unlockedMaps.includes(m.id);
    const active = engine.mapId === m.id;
    const best = s.bestWave[m.id] || 0;
    const canUnlock = !unlocked && s.shards >= m.unlockCost;
    return `
      <div class="map-card ${active ? 'active' : ''}" style="--mcol:${m.theme.accent}">
        <div class="mc-top">
          <strong>${m.name}</strong>
          <span class="mc-best">Best: Wave ${best}/${m.targetWaves}</span>
        </div>
        <p>${m.subtitle}</p>
        <div class="mc-foot">
          ${unlocked
            ? `<button class="btn ${active ? '' : 'primary'}" data-play-map="${m.id}">${active ? 'Current Map (Restart)' : 'Play Map'}</button>`
            : `<button class="btn ${canUnlock ? 'primary' : ''}" data-unlock-map="${m.id}" ${canUnlock ? '' : 'disabled'}>Unlock (${m.unlockCost} ◆)</button>`
          }
        </div>
      </div>
    `;
  }).join('');

  showModal(`
    <div class="modal-tag">REALMS</div>
    <h2>Select Citadel — <span class="shard-txt">${s.shards} ◆</span></h2>
    <div class="map-grid">${cards}</div>
    <div class="modal-actions">
      <button class="btn" id="map-close">Close</button>
    </div>
  `, true);

  document.querySelectorAll('[data-unlock-map]').forEach((b) => {
    b.onclick = () => {
      const m = MAPS.find((x) => x.id === b.dataset.unlockMap);
      if (m && saveManager.data.shards >= m.unlockCost) {
        saveManager.data.shards -= m.unlockCost;
        saveManager.data.unlockedMaps.push(m.id);
        saveManager.save();
        sound.playUnlockHex();
        renderHud();
        openMapsModal();
      }
    };
  });
  document.querySelectorAll('[data-play-map]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.playMap;
      saveManager.data.selectedMap = id;
      saveManager.save();
      closeModal(false);
      engine.startRun(id);
    };
  });
  $('map-close').onclick = () => closeModal(true);
}

function openDailyModal() {
  const wasPlaying = engine.state === 'playing';
  if (wasPlaying) {
    engine.state = 'paused';
    sdk.gameplayStop();
  }
  const canClaim = saveManager.canClaimDaily();
  const nextIdx = saveManager.getNextDailyIndex();

  showModal(`
    <div class="modal-tag">DAILY SUPPLY</div>
    <h2>Citadel Streak — Day ${saveManager.data.daily.streak + (canClaim ? 1 : 0)}</h2>
    <p class="modal-sub">Return each day to claim Astral Shards for permanent Forge upgrades</p>
    <div class="daily-grid">
      ${DAILY_REWARDS.map((d, i) => `
        <div class="daily-cell ${i < nextIdx ? 'claimed' : ''} ${i === nextIdx && canClaim ? 'today' : ''}">
          <span class="dc-day">Day ${d.day}</span>
          <strong>+${d.shards} ◆</strong>
        </div>
      `).join('')}
    </div>
    <div class="modal-actions">
      ${canClaim
        ? `<button class="btn primary" id="d-claim">Claim +${DAILY_REWARDS[nextIdx].shards} ◆</button>`
        : `<button class="btn" disabled>Claimed Today ✓</button>`}
      <button class="btn" id="d-close">Close</button>
    </div>
  `, true);

  const claimBtn = $('d-claim');
  if (claimBtn) {
    claimBtn.onclick = () => {
      const res = saveManager.claimDaily();
      if (res) {
        sound.playVictory();
        renderHud();
        openDailyModal();
      }
    };
  }
  $('d-close').onclick = () => closeModal(true);
}

function openEndModal(isVictory) {
  const canRevive = !isVictory && !engine.reviveUsed;
  const canDouble = !engine.shardsDoubled && engine.shardsEarned > 0;
  const reviveShardCost = 25;
  const canShardRevive = saveManager.data.shards >= reviveShardCost;

  showModal(`
    <div class="modal-tag ${isVictory ? 'win' : 'lose'}">${isVictory ? 'CITADEL VICTORIOUS' : 'CITADEL BREACHED'}</div>
    <h2>${isVictory ? `${engine.mapDef.name} Secured!` : `Fell on Wave ${engine.wave}`}</h2>
    <div class="end-stats">
      <div><span>Waves</span><strong>${engine.wave}</strong></div>
      <div><span>Slain</span><strong>${engine.kills}</strong></div>
      <div><span>Merges</span><strong>${engine.merges}</strong></div>
      <div><span>Shards</span><strong class="shard-txt">+${engine.shardsEarned} ◆</strong></div>
    </div>
    ${canRevive ? `
      <div class="modal-actions equal-pair">
        <button class="btn" id="e-revive-shards" ${canShardRevive ? '' : 'disabled'}>Revive (${reviveShardCost} ◆)</button>
        <button class="btn" id="e-revive-ad">▶ Watch Ad: Revive Citadel</button>
      </div>
    ` : ''}
    ${canDouble ? `
      <div class="modal-actions equal-pair">
        <button class="btn" id="e-keep">Keep +${engine.shardsEarned} ◆</button>
        <button class="btn" id="e-double-ad">▶ Watch Ad: 2× Shards (+${engine.shardsEarned} ◆)</button>
      </div>
    ` : ''}
    <div class="modal-actions">
      ${isVictory ? `<button class="btn primary" id="e-endless">Continue Endless Mode ∞</button>` : ''}
      <button class="btn ${isVictory ? '' : 'primary'}" id="e-retry">Play Again</button>
      <button class="btn" id="e-forge">Astral Forge (${saveManager.data.shards} ◆)</button>
    </div>
  `, false);

  const revShards = $('e-revive-shards');
  if (revShards) {
    revShards.onclick = () => {
      if (saveManager.data.shards >= reviveShardCost) {
        saveManager.data.shards -= reviveShardCost;
        saveManager.save();
        closeModal(false);
        engine.reviveBastion();
      }
    };
  }
  const revAd = $('e-revive-ad');
  if (revAd) {
    revAd.onclick = async () => {
      const res = await sdk.requestAd('rewarded');
      if (res.rewarded) {
        closeModal(false);
        engine.reviveBastion();
      }
    };
  }
  const keepBtn = $('e-keep');
  if (keepBtn) keepBtn.onclick = () => { engine.shardsDoubled = true; openEndModal(isVictory); };

  const dblBtn = $('e-double-ad');
  if (dblBtn) {
    dblBtn.onclick = async () => {
      const res = await sdk.requestAd('rewarded');
      if (res.rewarded) {
        engine.doubleEndShards();
        openEndModal(isVictory);
      }
    };
  }

  const endBtn = $('e-endless');
  if (endBtn) {
    endBtn.onclick = () => {
      closeModal(false);
      engine.continueEndless();
    };
  }
  $('e-retry').onclick = async () => {
    closeModal(false);
    await sdk.requestAd('midgame');
    engine.startRun(engine.mapId);
  };
  $('e-forge').onclick = () => {
    openForgeModal();
  };
}

boot();
