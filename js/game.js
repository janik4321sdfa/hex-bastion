// Hex Bastion — Core Simulation Engine (fixed timestep, merge mechanics, combat, VFX, particles)
import { TOWER_TYPES, TOWER_ORDER, ENEMY_TYPES, RELICS, MAPS, getTowerStats } from './config.js';
import { buildMapLayout, hexKey, hexNeighbors } from './hex.js';
import { buildWaveSpec } from './waves.js';
import { sound } from './audio.js';
import { sdk } from './sdk.js';
import { saveManager } from './save.js';

let _uid = 1;

export class GameEngine {
  constructor(callbacks = {}) {
    this.cb = callbacks;
    this.mapId = 'emerald';
    this.mapDef = MAPS[0];
    this.layout = null;

    this.state = 'playing'; // 'playing' | 'paused' | 'relic' | 'victory' | 'gameover'
    this.speed = 1;
    this.autoWave = false;
    this.endless = false;
    this.time = 0;

    this.gold = 140;
    this.coreHp = 20;
    this.maxCoreHp = 20;
    this.wave = 0;
    this.kills = 0;
    this.merges = 0;
    this.shardsEarned = 0;
    this.shardsDoubled = false;
    this.reviveUsed = false;

    this.waveActive = false;
    this.waveSpec = null;
    this.waveElapsed = 0;
    this.spawnCursor = 0;
    this.autoWaveCountdown = 0;

    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.beams = [];
    this.lightnings = [];
    this.rings = [];
    this.decals = [];
    this.muzzles = [];
    this.particles = [];
    this.floaters = [];

    this.relicsOwned = [];
    this.pendingRelicChoices = [];
    this.relicRerollUsed = false;
    this.mods = this._createBaseMods();

    this.selectedTool = 'sentinel'; // tower type id or null
    this.selectedTowerId = null;
    this.hoverTile = null;
    this.dragState = null; // { source: 'shop'|'tower', towerType, towerId, wx, wy, startX, startY, moved }

    // Camera / screen juice
    this.shake = 0;
    this.corePulse = 0;
    this.coreHitFlash = 0;
    this.announcement = null; // { title, subtitle, color, timer, maxTimer }

    // Interactive 3-step micro-onboarding (non-blocking, instant-play!)
    this.onboardingStep = 0; // 0=place 1st tower, 1=place 2nd & merge, 2=start wave, 3=done
  }

  _createBaseMods() {
    const s = saveManager.data;
    return {
      damageMult: 1 + (s.meta.meta_dmg || 0) * 0.08,
      fireRateMult: 1,
      rangeMult: 1,
      critChance: (s.meta.meta_crit || 0) * 0.03,
      critMultBonus: 0,
      goldMult: 1,
      costMult: 1,
      slowedBonusDmg: 0,
      slowBonus: 0,
      deathBlastPct: 0,
      doubleShotChance: 0,
      extraChains: 0,
      fastTowerRateMult: 1,
      aoeDamageMult: 1,
      splashMult: 1,
      synergyPerNeighbor: 0.05, // innate +5% synergy per different neighbor!
      globalArmorPierce: false,
      bossDamageBonus: 0,
      executeThreshold: 0,
      waveRegen: 0,
      waveInterest: 0,
    };
  }

  startRun(mapId = null) {
    this.mapId = mapId || saveManager.data.selectedMap || 'emerald';
    this.mapDef = MAPS.find((m) => m.id === this.mapId) || MAPS[0];
    this.layout = buildMapLayout(this.mapId);

    const s = saveManager.data;
    this.mods = this._createBaseMods();
    this.gold = 140 + (s.meta.meta_gold || 0) * 25;
    this.maxCoreHp = 20 + (s.meta.meta_hp || 0) * 4;
    this.coreHp = this.maxCoreHp;

    this.state = 'playing';
    this.endless = false;
    this.wave = 0;
    this.kills = 0;
    this.merges = 0;
    this.shardsEarned = 0;
    this.shardsDoubled = false;
    this.reviveUsed = false;
    this.autoWave = !!s.settings.autoWave;

    this.waveActive = false;
    this.waveSpec = null;
    this.waveElapsed = 0;
    this.spawnCursor = 0;
    this.autoWaveCountdown = 0;

    this.towers = [];
    this.enemies = [];
    this.projectiles = [];
    this.beams = [];
    this.lightnings = [];
    this.rings = [];
    this.decals = [];
    this.muzzles = [];
    this.particles = [];
    this.floaters = [];

    this.relicsOwned = [];
    this.pendingRelicChoices = [];
    this.selectedTool = 'sentinel';
    this.selectedTowerId = null;
    this.dragState = null;

    this.shake = 0;
    this.corePulse = 0;
    this.coreHitFlash = 0;
    this.announcement = null;

    // Place free Vanguard towers from meta upgrade
    const freeCount = s.meta.meta_vanguard || 0;
    if (freeCount > 0) {
      const candidates = [...this.layout.tiles.values()]
        .filter((t) => t.type === 'build' && t.unlocked && t.dist <= 2)
        .sort((a, b) => a.dist - b.dist);
      for (let i = 0; i < Math.min(freeCount, candidates.length); i++) {
        this._spawnTowerOnTile(candidates[i], 'sentinel', 1, 0);
      }
    }

    this.onboardingStep = s.onboardingDone ? 3 : 0;
    if (this.onboardingStep === 0) {
      // Give a tiny extra starting gold on very first run so first merge feels effortless
      this.gold = Math.max(this.gold, 150);
    }

    this._recomputeAllSynergies();
    this.showAnnouncement(this.mapDef.name, 'Build towers • Drag matching towers to MERGE', this.mapDef.theme.accent, 2.8);
    sdk.gameplayStart();
    this._emitHud();
  }

  getTowerCost(typeId) {
    const base = TOWER_TYPES[typeId].cost;
    return Math.max(15, Math.round(base * this.mods.costMult));
  }

  getHexUnlockCost(tile) {
    return Math.max(15, Math.round(tile.unlockCost * this.mods.costMult));
  }

  getTowerAt(q, r) {
    return this.towers.find((t) => t.q === q && t.r === r) || null;
  }

  getTowerById(id) {
    return this.towers.find((t) => t.id === id) || null;
  }

  getTile(q, r) {
    return this.layout ? this.layout.tiles.get(hexKey(q, r)) || null : null;
  }

  canMerge(towerA, towerB) {
    return towerA && towerB && towerA.id !== towerB.id &&
      towerA.type === towerB.type && towerA.level === towerB.level && towerA.level < 8;
  }

  hasAnyMergePair() {
    for (let i = 0; i < this.towers.length; i++) {
      for (let j = i + 1; j < this.towers.length; j++) {
        if (this.canMerge(this.towers[i], this.towers[j])) {
          return [this.towers[i], this.towers[j]];
        }
      }
    }
    return null;
  }

  mergeFirstPair() {
    const pair = this.hasAnyMergePair();
    if (!pair) return false;
    // Prefer keeping the tower on a bonus tile or closer to core
    const [a, b] = pair;
    const score = (t) => (t.tileBonus ? 10 : 0) - Math.hypot(t.wx, t.wy);
    return score(a) >= score(b) ? this.mergeTowers(b, a) : this.mergeTowers(a, b);
  }

  _spawnTowerOnTile(tile, typeId, level, spentGold) {
    const tower = {
      id: _uid++,
      type: typeId,
      level,
      q: tile.q,
      r: tile.r,
      wx: tile.wx,
      wy: tile.wy,
      tileBonus: tile.bonus,
      cooldown: 0,
      angle: 0,
      recoil: 0,
      spawnAnim: 1.0,
      mergeAnim: 0,
      kills: 0,
      totalDmg: 0,
      investedGold: spentGold,
      targeting: 'first', // 'first' | 'strong' | 'weak'
      synergyCount: 0,
    };
    this.towers.push(tower);
    return tower;
  }

  placeTower(tile, typeId) {
    if (!tile || tile.type !== 'build') return false;
    if (!tile.unlocked) {
      return this.unlockTile(tile);
    }
    const existing = this.getTowerAt(tile.q, tile.r);
    if (existing) {
      // Quick-buy & auto-merge if clicking an Lv1 tower of same type with enough gold!
      if (existing.type === typeId && existing.level === 1) {
        const cost = this.getTowerCost(typeId);
        if (this.gold >= cost) {
          this.gold -= cost;
          existing.level += 1;
          existing.investedGold += cost;
          existing.mergeAnim = 1.0;
          this.merges += 1;
          this._onMergeComplete(existing);
          return true;
        }
      }
      this.selectedTowerId = existing.id;
      this._emitHud();
      return false;
    }

    const cost = this.getTowerCost(typeId);
    if (this.gold < cost) {
      sound.playError();
      this.addFloater(tile.wx, tile.wy - 0.3, `Need ${cost}g`, '#ff6b6b', 1.1);
      return false;
    }

    this.gold -= cost;
    const tower = this._spawnTowerOnTile(tile, typeId, 1, cost);
    this.selectedTowerId = tower.id;
    this._recomputeAllSynergies();
    sound.playPlace();

    const color = TOWER_TYPES[typeId].color;
    this.spawnRing(tile.wx, tile.wy, 0.15, 0.85, color, 0.3);
    this.spawnBurst(tile.wx, tile.wy, color, 10, 2.2);

    if (this.onboardingStep === 0) {
      this.onboardingStep = 1;
    }
    this._emitHud();
    return true;
  }

  mergeTowers(sourceTower, targetTower) {
    if (!this.canMerge(sourceTower, targetTower)) return false;
    // Remove source, upgrade target
    this.towers = this.towers.filter((t) => t.id !== sourceTower.id);
    targetTower.level += 1;
    targetTower.investedGold += sourceTower.investedGold;
    targetTower.kills += sourceTower.kills;
    targetTower.totalDmg += sourceTower.totalDmg;
    targetTower.mergeAnim = 1.0;
    this.merges += 1;
    this.selectedTowerId = targetTower.id;
    this._onMergeComplete(targetTower);
    return true;
  }

  moveTower(tower, destTile) {
    if (!tower || !destTile || destTile.type !== 'build' || !destTile.unlocked) return false;
    const other = this.getTowerAt(destTile.q, destTile.r);
    if (other) {
      if (this.canMerge(tower, other)) {
        return this.mergeTowers(tower, other);
      }
      // Swap positions! Super tactile and strategic!
      const oq = other.q, or = other.r, owx = other.wx, owy = other.wy, ob = other.tileBonus;
      other.q = tower.q; other.r = tower.r; other.wx = tower.wx; other.wy = tower.wy; other.tileBonus = tower.tileBonus;
      tower.q = oq; tower.r = or; tower.wx = owx; tower.wy = owy; tower.tileBonus = ob;
      tower.spawnAnim = 0.55;
      other.spawnAnim = 0.55;
      this._recomputeAllSynergies();
      sound.playPlace();
      this._emitHud();
      return true;
    }
    tower.q = destTile.q;
    tower.r = destTile.r;
    tower.wx = destTile.wx;
    tower.wy = destTile.wy;
    tower.tileBonus = destTile.bonus;
    tower.spawnAnim = 0.55;
    this._recomputeAllSynergies();
    sound.playPlace();
    this._emitHud();
    return true;
  }

  _onMergeComplete(tower) {
    this._recomputeAllSynergies();
    sound.playMerge(tower.level);
    this.shake = Math.min(10, this.shake + 4 + tower.level);
    this.spawnUpgradeBurst(tower);
    this.addFloater(tower.wx, tower.wy - 0.5, `MERGE LV.${tower.level}!`, '#ffe066', 1.45);

    if (tower.level > saveManager.data.highestMergeLevel) {
      saveManager.data.highestMergeLevel = tower.level;
    }
    saveManager.data.totalMerges += 1;
    if (tower.level >= 4) sdk.happytime();

    if (this.onboardingStep === 1) {
      this.onboardingStep = 2;
    }
    this._emitHud();
  }

  spawnUpgradeBurst(tower) {
    const col = TOWER_TYPES[tower.type].color;
    this.spawnRing(tower.wx, tower.wy, 0.2, 1.45, '#ffe066', 0.42);
    this.spawnRing(tower.wx, tower.wy, 0.1, 1.05, col, 0.32);
    this.spawnBurst(tower.wx, tower.wy, '#ffe066', 18, 3.6);
    this.spawnBurst(tower.wx, tower.wy, col, 12, 2.8);
  }

  unlockTile(tile) {
    if (!tile || tile.type !== 'build' || tile.unlocked) return false;
    const cost = this.getHexUnlockCost(tile);
    if (this.gold < cost) {
      sound.playError();
      this.addFloater(tile.wx, tile.wy - 0.3, `Unlock: ${cost}g`, '#ff6b6b', 1.1);
      return false;
    }
    this.gold -= cost;
    tile.unlocked = true;
    sound.playUnlockHex();
    this.spawnRing(tile.wx, tile.wy, 0.1, 1.0, '#34f5a8', 0.38);
    this.spawnBurst(tile.wx, tile.wy, '#34f5a8', 14, 2.8);
    this.addFloater(tile.wx, tile.wy - 0.35, 'HEX UNLOCKED', '#34f5a8', 1.1);
    this._emitHud();
    return true;
  }

  sellTower(towerId) {
    const tower = this.getTowerById(towerId);
    if (!tower) return false;
    const refund = Math.max(15, Math.round(tower.investedGold * 0.78));
    this.gold += refund;
    this.towers = this.towers.filter((t) => t.id !== towerId);
    if (this.selectedTowerId === towerId) this.selectedTowerId = null;
    this._recomputeAllSynergies();
    sound.playSell();
    this.spawnBurst(tower.wx, tower.wy, '#ffd166', 10, 2.2);
    this.addFloater(tower.wx, tower.wy - 0.3, `+${refund}g`, '#ffd166', 1.2);
    this._emitHud();
    return true;
  }

  cycleTowerTargeting(towerId) {
    const tower = this.getTowerById(towerId);
    if (!tower) return;
    const order = ['first', 'strong', 'weak'];
    tower.targeting = order[(order.indexOf(tower.targeting) + 1) % order.length];
    sound.playUiClick();
    this._emitHud();
  }

  _recomputeAllSynergies() {
    for (const t of this.towers) {
      const types = new Set();
      for (const n of hexNeighbors(t.q, t.r)) {
        const nt = this.getTowerAt(n.q, n.r);
        if (nt && nt.type !== t.type) types.add(nt.type);
      }
      t.synergyCount = types.size;
    }
  }

  getComputedStats(tower) {
    const synMult = 1 + tower.synergyCount * (this.mods.synergyPerNeighbor || 0);
    return getTowerStats(tower.type, tower.level, { ...this.mods, synergyMult: synMult }, tower.tileBonus);
  }

  startNextWave(earlyCall = false) {
    if (this.state !== 'playing') return;
    if (this.waveActive && !earlyCall) return;

    // Early-wave bonus if called while wave still active (only allowed after all spawns of current wave finished)
    if (this.waveActive && earlyCall) {
      if (this.spawnCursor < this.waveSpec.spawns.length) return;
      const bonus = 15 + this.wave * 3;
      this.gold += bonus;
      this.addFloater(0, -0.8, `EARLY CALL +${bonus}g`, '#ffd166', 1.3);
    }

    this.wave += 1;
    this.waveSpec = buildWaveSpec(this.wave, this.layout.paths);
    this.waveActive = true;
    this.waveElapsed = 0;
    this.spawnCursor = 0;
    this.autoWaveCountdown = 0;

    if (this.onboardingStep < 3) {
      this.onboardingStep = 3;
      saveManager.data.onboardingDone = true;
      saveManager.save();
    }

    sound.playWaveStart(this.waveSpec.isBoss);
    const col = this.waveSpec.isBoss ? '#ff4d6d' : '#ffd166';
    this.showAnnouncement(this.waveSpec.title, this.waveSpec.subtitle, col, this.waveSpec.isBoss ? 3.0 : 2.1);
    this._emitHud();
  }

  showAnnouncement(title, subtitle, color = '#ffd166', dur = 2.4) {
    this.announcement = { title, subtitle, color, timer: dur, maxTimer: dur };
  }

  // Fixed-timestep update (dt in seconds, already clamped)
  update(dt) {
    if (this.state !== 'playing') return;

    const scaledDt = dt * this.speed;
    this.time += scaledDt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 24);
    if (this.coreHitFlash > 0) this.coreHitFlash = Math.max(0, this.coreHitFlash - dt * 3.2);
    this.corePulse += dt * 2.4;

    if (this.announcement) {
      this.announcement.timer -= dt;
      if (this.announcement.timer <= 0) this.announcement = null;
    }

    // Spawn enemies from active wave
    if (this.waveActive && this.waveSpec) {
      this.waveElapsed += scaledDt;
      while (this.spawnCursor < this.waveSpec.spawns.length &&
             this.waveSpec.spawns[this.spawnCursor].time <= this.waveElapsed) {
        const sp = this.waveSpec.spawns[this.spawnCursor];
        this._spawnEnemy(sp.type, sp.laneId, this.waveSpec);
        this.spawnCursor++;
      }

      // Check wave clear
      if (this.spawnCursor >= this.waveSpec.spawns.length && this.enemies.length === 0) {
        this._onWaveCleared();
      }
    } else if (this.autoWave && this.wave > 0 && this.state === 'playing') {
      this.autoWaveCountdown -= dt;
      if (this.autoWaveCountdown <= 0) {
        this.startNextWave();
      }
    }

    this._updateEnemies(scaledDt);
    this._updateTowers(scaledDt);
    this._updateProjectiles(scaledDt);
    this._updateEffects(dt, scaledDt);
  }

  _spawnEnemy(typeId, laneId, spec, startSeg = 0, startT = 0) {
    const def = ENEMY_TYPES[typeId];
    const path = this.layout.paths.find((p) => p.id === laneId) || this.layout.paths[0];
    const p0 = path.worldPoints[startSeg];
    const p1 = path.worldPoints[Math.min(startSeg + 1, path.worldPoints.length - 1)];
    const wx = p0.x + (p1.x - p0.x) * startT;
    const wy = p0.y + (p1.y - p0.y) * startT;

    const maxHp = Math.round(def.hp * spec.hpMult);
    const maxShield = Math.round(def.shield * spec.hpMult);

    this.enemies.push({
      id: _uid++,
      type: typeId,
      def,
      laneId: path.id,
      pathPoints: path.worldPoints,
      seg: startSeg,
      segT: startT,
      progress: startSeg + startT,
      wx,
      wy,
      angle: Math.atan2(p1.y - p0.y, p1.x - p0.x),
      hp: maxHp,
      maxHp,
      shield: maxShield,
      maxShield,
      armor: def.armor,
      speed: def.speed * spec.speedMult,
      gold: Math.max(2, Math.round(def.gold * spec.goldMult)),
      slowTimer: 0,
      slowAmt: 0,
      burnTimer: 0,
      burnDps: 0,
      hitFlash: 0,
      healPulse: 0,
      wobble: Math.random() * Math.PI * 2,
      dead: false,
    });
  }

  _updateEnemies(dt) {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.dead) {
        this.enemies.splice(i, 1);
        continue;
      }

      if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt * 6);
      if (e.slowTimer > 0) {
        e.slowTimer -= dt;
        if (e.slowTimer <= 0) e.slowAmt = 0;
      }

      // Burn DoT
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        this._damageEnemy(e, e.burnDps * dt, null, { isDot: true, armorPierce: true });
        if (e.dead) {
          this.enemies.splice(i, 1);
          continue;
        }
      }

      // Healer aura
      if (e.def.healRate) {
        e.healPulse += dt;
        if (e.healPulse >= 0.75) {
          e.healPulse = 0;
          const rad = e.def.healRadius;
          const healAmt = e.def.healRate * (this.waveSpec ? this.waveSpec.hpMult * 0.45 : 1);
          let healedAny = false;
          for (const ally of this.enemies) {
            if (ally.dead || ally.hp >= ally.maxHp) continue;
            const d = Math.hypot(ally.wx - e.wx, ally.wy - e.wy);
            if (d <= rad) {
              ally.hp = Math.min(ally.maxHp, ally.hp + healAmt);
              healedAny = true;
            }
          }
          if (healedAny) {
            this.spawnRing(e.wx, e.wy, 0.15, rad * 0.85, '#ff66d9', 0.35);
          }
        }
      }

      // Move along hex path
      const effSpeed = e.speed * (1 - e.slowAmt);
      let move = effSpeed * dt;
      while (move > 0 && e.seg < e.pathPoints.length - 1) {
        const a = e.pathPoints[e.seg];
        const b = e.pathPoints[e.seg + 1];
        e.angle = Math.atan2(b.y - a.y, b.x - a.x);
        const segLen = Math.hypot(b.x - a.x, b.y - a.y) || 0.001;
        const remDist = (1 - e.segT) * segLen;
        if (move < remDist) {
          e.segT += move / segLen;
          move = 0;
        } else {
          move -= remDist;
          e.seg += 1;
          e.segT = 0;
        }
      }

      if (e.seg >= e.pathPoints.length - 1) {
        // Reached Core!
        this._onEnemyHitCore(e);
        this.enemies.splice(i, 1);
        continue;
      }

      const a = e.pathPoints[e.seg];
      const b = e.pathPoints[e.seg + 1];
      e.wx = a.x + (b.x - a.x) * e.segT;
      e.wy = a.y + (b.y - a.y) * e.segT;
      e.progress = e.seg + e.segT;
      e.wobble += dt * 7;
    }
  }

  _onEnemyHitCore(enemy) {
    const dmg = enemy.def.coreDmg || 1;
    this.coreHp = Math.max(0, this.coreHp - dmg);
    this.coreHitFlash = 1.0;
    this.shake = Math.min(14, this.shake + 7);
    sound.playCoreHit();
    this.spawnRing(0, 0, 0.2, 1.6, '#ff385c', 0.45);
    this.spawnBurst(0, 0, '#ff385c', 16, 3.4);
    this.addFloater(0, -0.4, `-${dmg} HP`, '#ff4d6d', 1.45);
    this._emitHud();

    if (this.coreHp <= 0) {
      this._triggerGameOver();
    }
  }

  _updateTowers(dt) {
    for (const t of this.towers) {
      if (t.spawnAnim > 0) t.spawnAnim = Math.max(0, t.spawnAnim - dt * 3.5);
      if (t.mergeAnim > 0) t.mergeAnim = Math.max(0, t.mergeAnim - dt * 2.2);
      if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 6.5);

      t.cooldown -= dt;
      if (t.cooldown > 0 || this.enemies.length === 0) continue;

      const stats = this.getComputedStats(t);
      const target = this._findTarget(t, stats.range);
      if (!target) continue;

      t.angle = Math.atan2(target.wy - t.wy, target.wx - t.wx);
      t.cooldown = 1 / Math.max(0.15, stats.fireRate);
      t.recoil = 1.0;

      this._fireTower(t, target, stats);

      // Twin Volley relic double shot
      if (this.mods.doubleShotChance > 0 && Math.random() < this.mods.doubleShotChance) {
        const secondTarget = target.dead ? this._findTarget(t, stats.range) : target;
        if (secondTarget) {
          this._fireTower(t, secondTarget, stats, true);
        }
      }
    }
  }

  _findTarget(tower, range) {
    let best = null;
    let bestScore = -Infinity;
    for (const e of this.enemies) {
      if (e.dead) continue;
      const d = Math.hypot(e.wx - tower.wx, e.wy - tower.wy);
      if (d > range) continue;
      let score = e.progress;
      if (tower.targeting === 'strong') score = e.hp + e.shield;
      else if (tower.targeting === 'weak') score = -(e.hp + e.shield);
      if (score > bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  _fireTower(tower, target, stats, silent = false) {
    if (!silent) sound.playShot(tower.type);
    const def = TOWER_TYPES[tower.type];

    // Muzzle flash VFX at barrel tip
    this.muzzles.push({
      wx: tower.wx + Math.cos(tower.angle) * 0.28,
      wy: tower.wy - 0.36 + Math.sin(tower.angle) * 0.22,
      angle: tower.angle,
      color: def.color,
      accent: def.accent,
      size: 0.24 + tower.level * 0.04,
      timer: 0.12,
      maxTimer: 0.12,
    });

    // Instant hitscan / chain / beam towers
    if (tower.type === 'volt') {
      const hitSet = new Set([target.id]);
      const chainPts = [{ x: tower.wx, y: tower.wy - 0.42 }, { x: target.wx, y: target.wy - 0.15 }];
      this._damageEnemy(target, stats.damage, tower, {
        critChance: stats.critChance,
        critMult: stats.critMult,
        shieldMult: stats.shieldMult,
        armorPierce: stats.armorPierce,
        bossMult: stats.bossMult,
      });

      let curr = target;
      let mult = 0.85;
      for (let c = 0; c < stats.chains; c++) {
        let next = null;
        let minD = stats.chainRange;
        for (const e of this.enemies) {
          if (e.dead || hitSet.has(e.id)) continue;
          const d = Math.hypot(e.wx - curr.wx, e.wy - curr.wy);
          if (d <= minD) {
            minD = d;
            next = e;
          }
        }
        if (!next) break;
        hitSet.add(next.id);
        chainPts.push({ x: next.wx, y: next.wy - 0.15 });
        this._damageEnemy(next, stats.damage * mult, tower, {
          critChance: stats.critChance * 0.5,
          critMult: stats.critMult,
          shieldMult: stats.shieldMult,
          armorPierce: stats.armorPierce,
          bossMult: stats.bossMult,
        });
        curr = next;
        mult *= 0.84;
      }
      this.lightnings.push({ points: chainPts, color: def.color, timer: 0.22, maxTimer: 0.22 });
      this.spawnBurst(target.wx, target.wy, def.accent, 6, 2.4);
      return;
    }

    if (tower.type === 'prism') {
      this._damageEnemy(target, stats.damage, tower, {
        critChance: stats.critChance,
        critMult: stats.critMult,
        armorPierce: true,
        bossMult: stats.bossMult,
      });
      this.beams.push({
        x1: tower.wx, y1: tower.wy - 0.46,
        x2: target.wx, y2: target.wy - 0.15,
        color: def.color,
        width: 2.8 + tower.level * 0.75,
        timer: 0.24,
        maxTimer: 0.24,
      });
      this.spawnRing(target.wx, target.wy, 0.08, 0.42, def.color, 0.2);
      this.spawnBurst(target.wx, target.wy, def.color, 8, 2.6);
      return;
    }

    // Projectile towers (sentinel, pyre, glacier) with trail & mortar arc
    const startX = tower.wx + Math.cos(tower.angle) * 0.24;
    const startY = tower.wy - 0.36 + Math.sin(tower.angle) * 0.18;
    const initDist = Math.max(0.2, Math.hypot(target.wx - startX, target.wy - startY));
    this.projectiles.push({
      towerId: tower.id,
      tower,
      type: tower.type,
      sx: startX,
      sy: startY,
      wx: startX,
      wy: startY,
      tx: target.wx,
      ty: target.wy,
      targetId: target.id,
      speed: def.projSpeed,
      color: def.color,
      accent: def.accent,
      stats,
      radius: tower.type === 'pyre' ? 0.15 : 0.095,
      initDist,
      traveled: 0,
      arcH: tower.type === 'pyre' ? Math.min(1.15, 0.45 + initDist * 0.22) : 0,
      trail: [{ x: startX, y: startY, z: 0 }],
    });
  }

  _updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const target = this.enemies.find((e) => e.id === p.targetId && !e.dead);
      if (target) {
        p.tx = target.wx;
        p.ty = target.wy;
      }

      const dx = p.tx - p.wx;
      const dy = p.ty - p.wy;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;

      if (dist <= step + 0.12) {
        this._resolveProjectileHit(p, target);
        this.projectiles.splice(i, 1);
      } else {
        p.wx += (dx / dist) * step;
        p.wy += (dy / dist) * step;
        p.traveled += step;
        const tNorm = Math.min(1, p.traveled / Math.max(0.25, p.traveled + dist));
        const z = p.arcH > 0 ? 4 * p.arcH * tNorm * (1 - tNorm) : 0;
        p.z = z;
        if (p.trail) {
          p.trail.push({ x: p.wx, y: p.wy, z });
          if (p.trail.length > 8) p.trail.shift();
        }
      }
    }
  }

  _resolveProjectileHit(p, directTarget) {
    const s = p.stats;
    if (s.splash > 0) {
      if (p.type === 'pyre') {
        sound.playExplosion();
        this.shake = Math.min(8, this.shake + 2.2);
        this.spawnRing(p.tx, p.ty, 0.1, s.splash, '#ff6b35', 0.30);
        this.spawnBurst(p.tx, p.ty, '#ff8a3d', 14, 3.3);
        this.spawnBurst(p.tx, p.ty, '#fff0b8', 5, 1.8);
        this._addDecal(p.tx, p.ty, s.splash * 0.52, 'scorch', 3.2);
      } else if (p.type === 'glacier') {
        this.spawnRing(p.tx, p.ty, 0.1, s.splash, '#38d9ff', 0.28);
        this.spawnBurst(p.tx, p.ty, '#8cebff', 10, 2.2);
        this._addDecal(p.tx, p.ty, s.splash * 0.56, 'frost', 2.8);
      }

      for (const e of this.enemies) {
        if (e.dead) continue;
        const d = Math.hypot(e.wx - p.tx, e.wy - p.ty);
        if (d <= s.splash) {
          const falloff = e === directTarget ? 1 : Math.max(0.55, 1 - (d / s.splash) * 0.45);
          this._damageEnemy(e, s.damage * falloff, p.tower, {
            critChance: s.critChance,
            critMult: s.critMult,
            armorPierce: s.armorPierce,
            bossMult: s.bossMult,
          });
          if (!e.dead && s.slowAmt > 0) {
            e.slowAmt = Math.max(e.slowAmt, s.slowAmt);
            e.slowTimer = Math.max(e.slowTimer, s.slowDur);
          }
          if (!e.dead && s.burnDps > 0) {
            e.burnDps = Math.max(e.burnDps, s.burnDps);
            e.burnTimer = Math.max(e.burnTimer, s.burnDur);
          }
        }
      }
    } else if (directTarget && !directTarget.dead) {
      this._damageEnemy(directTarget, s.damage, p.tower, {
        critChance: s.critChance,
        critMult: s.critMult,
        armorPierce: s.armorPierce,
        bossMult: s.bossMult,
      });
      this.spawnBurst(p.tx, p.ty, p.color, 5, 1.9);
    }
  }

  _damageEnemy(enemy, rawDmg, sourceTower, opts = {}) {
    if (enemy.dead) return;
    let dmg = rawDmg;

    if (enemy.def.isBoss && opts.bossMult && opts.bossMult > 1) {
      dmg *= opts.bossMult;
    }
    if (enemy.slowTimer > 0 && this.mods.slowedBonusDmg > 0) {
      dmg *= 1 + this.mods.slowedBonusDmg;
    }

    let isCrit = false;
    if (!opts.isDot && opts.critChance && Math.random() < opts.critChance) {
      isCrit = true;
      dmg *= opts.critMult || 1.8;
    }

    // Shield absorbs first
    if (enemy.shield > 0) {
      const shDmg = dmg * (opts.shieldMult || 1);
      if (shDmg >= enemy.shield) {
        const overflow = (shDmg - enemy.shield) / (opts.shieldMult || 1);
        enemy.shield = 0;
        this.spawnRing(enemy.wx, enemy.wy, 0.1, 0.6, '#4ea8ff', 0.25);
        dmg = overflow;
      } else {
        enemy.shield -= shDmg;
        enemy.hitFlash = 0.7;
        if (sourceTower) sourceTower.totalDmg += shDmg;
        return;
      }
    }

    // Armor mitigation
    if (!opts.armorPierce && enemy.armor > 0) {
      dmg *= 1 - enemy.armor;
    }

    enemy.hp -= dmg;
    enemy.hitFlash = 1.0;
    if (sourceTower) sourceTower.totalDmg += dmg;

    // Reaper Mark execute
    if (enemy.hp > 0 && this.mods.executeThreshold > 0) {
      const thresh = enemy.def.isBoss ? this.mods.executeThreshold * 0.5 : this.mods.executeThreshold;
      if (enemy.hp / enemy.maxHp <= thresh) {
        enemy.hp = 0;
        this.addFloater(enemy.wx, enemy.wy - 0.35, 'EXECUTE!', '#ff66d9', 1.15);
      }
    }

    if (!opts.isDot && saveManager.data.settings.dmgNumbers && (isCrit || dmg >= 22)) {
      this.addFloater(
        enemy.wx + (Math.random() - 0.5) * 0.25,
        enemy.wy - 0.25,
        isCrit ? `${Math.round(dmg)}!` : `${Math.round(dmg)}`,
        isCrit ? '#ffe066' : '#f0f6ff',
        isCrit ? 1.15 : 0.85
      );
    }

    if (enemy.hp <= 0) {
      this._killEnemy(enemy, sourceTower);
    }
  }

  _killEnemy(enemy, sourceTower) {
    if (enemy.dead) return;
    enemy.dead = true;
    this.kills += 1;
    if (sourceTower) sourceTower.kills += 1;

    const goldGain = Math.max(1, Math.round(enemy.gold * this.mods.goldMult));
    this.gold += goldGain;

    sound.playKill(!!enemy.def.isBoss);
    this.spawnBurst(enemy.wx, enemy.wy, enemy.def.color, enemy.def.isBoss ? 34 : 10, enemy.def.isBoss ? 4.8 : 2.6);
    if (enemy.def.isBoss) {
      this.shake = Math.min(16, this.shake + 11);
      this.spawnRing(enemy.wx, enemy.wy, 0.2, 2.4, '#ffd166', 0.55);
      this.addFloater(enemy.wx, enemy.wy - 0.5, `BOSS SLAIN +${goldGain}g`, '#ffd166', 1.6);
      sdk.happytime();
    } else if (Math.random() < 0.45) {
      this.addFloater(enemy.wx, enemy.wy - 0.15, `+${goldGain}g`, '#ffd166', 0.85);
    }

    // Splitter spawns children
    if (enemy.def.splitsInto && this.waveSpec) {
      for (let k = 0; k < (enemy.def.splitCount || 2); k++) {
        this._spawnEnemy(
          enemy.def.splitsInto,
          enemy.laneId,
          this.waveSpec,
          enemy.seg,
          Math.max(0, enemy.segT - 0.08 * (k + 1))
        );
      }
    }

    // Volatile Core death blast relic
    if (this.mods.deathBlastPct > 0) {
      const blastDmg = enemy.maxHp * this.mods.deathBlastPct;
      const blastRad = 1.15;
      this.spawnRing(enemy.wx, enemy.wy, 0.1, blastRad, '#ff8a3d', 0.25);
      for (const other of this.enemies) {
        if (other.dead || other.id === enemy.id) continue;
        if (Math.hypot(other.wx - enemy.wx, other.wy - enemy.wy) <= blastRad) {
          this._damageEnemy(other, blastDmg, sourceTower, { isDot: true });
        }
      }
    }
  }

  _onWaveCleared() {
    this.waveActive = false;

    // Gold clear bonus + Gold Rune tiles + Royal Treasury interest
    let clearGold = this.waveSpec.waveClearBonus;
    let runeGold = 0;
    for (const t of this.towers) {
      if (t.tileBonus === 'gold') runeGold += 12 * t.level;
    }
    const interest = this.mods.waveInterest > 0 ? Math.min(180, Math.round(this.gold * this.mods.waveInterest)) : 0;
    this.gold += clearGold + runeGold + interest;

    if (this.mods.waveRegen > 0 && this.coreHp < this.maxCoreHp) {
      this.coreHp = Math.min(this.maxCoreHp, this.coreHp + this.mods.waveRegen);
    }

    // Shards earned per wave (scales up nicely + meta Astral Harvest + map mult)
    const harvestMult = 1 + (saveManager.data.meta.meta_shards || 0) * 0.15;
    const waveShards = Math.max(2, Math.round((3 + this.wave * 0.9 + (this.waveSpec.isBoss ? 14 : 0)) * this.mapDef.shardMult * harvestMult));
    this.shardsEarned += waveShards;
    saveManager.data.shards += waveShards;
    saveManager.data.totalShardsEarned += waveShards;
    if (this.wave > (saveManager.data.bestWave[this.mapId] || 0)) {
      saveManager.data.bestWave[this.mapId] = this.wave;
    }
    saveManager.save();

    const extraStr = runeGold + interest > 0 ? ` (+${runeGold + interest}g bonus)` : '';
    this.addFloater(0, -0.7, `WAVE CLEAR +${clearGold}g${extraStr} • +${waveShards}◆`, '#34f5a8', 1.25);

    // Check Campaign Victory (e.g. Wave 20) — offer Endless Mode!
    if (!this.endless && this.wave === this.mapDef.targetWaves) {
      this.state = 'victory';
      sound.playVictory();
      sdk.happytime();
      sdk.gameplayStop();
      this._emitHud();
      if (this.cb.onVictory) this.cb.onVictory();
      return;
    }

    // Offer Relic Draft every 3 waves (Wave 2, 5, 8, 11, 14, 17, 20...) -> fast dopamine hook after Wave 2!
    if (this.wave === 2 || (this.wave > 2 && (this.wave - 2) % 3 === 0)) {
      this._openRelicDraft();
      return;
    }

    // Natural break after boss wave -> request non-intrusive midgame ad (SDK enforces >=3 min cooldown)
    if (this.waveSpec.isBoss) {
      this._maybeMidgameAd();
    }

    if (this.autoWave) {
      this.autoWaveCountdown = 2.6;
    }
    this._emitHud();
  }

  _openRelicDraft() {
    this.state = 'relic';
    this.relicRerollUsed = false;
    this.pendingRelicChoices = this._rollRelics(3);
    sdk.gameplayStop();
    this._emitHud();
    if (this.cb.onRelicDraft) this.cb.onRelicDraft(this.pendingRelicChoices);
  }

  _rollRelics(count) {
    const ownedIds = new Set(this.relicsOwned.map((r) => r.id));
    const pool = RELICS.filter((r) => !ownedIds.has(r.id) || r.rarity === 'common');
    const weighted = [];
    for (const r of pool) {
      const w = r.rarity === 'common' ? 5 : (r.rarity === 'rare' ? 3.5 : (r.rarity === 'epic' ? 2 : 1.1));
      weighted.push({ r, score: Math.random() * w });
    }
    weighted.sort((a, b) => b.score - a.score);
    return weighted.slice(0, count).map((x) => x.r);
  }

  pickRelic(relicId) {
    const relic = this.pendingRelicChoices.find((r) => r.id === relicId);
    if (!relic) return;
    relic.apply(this.mods, this);
    this.relicsOwned.push(relic);
    this.pendingRelicChoices = [];
    this.state = 'playing';
    sound.playRelicPick();
    this.showAnnouncement(relic.name, relic.desc, '#b06cff', 2.4);
    sdk.gameplayStart();
    if (this.autoWave) this.autoWaveCountdown = 2.0;
    this._emitHud();
  }

  rerollRelics(freeViaAd = false) {
    if (!freeViaAd) {
      const cost = 35;
      if (this.gold < cost) return false;
      this.gold -= cost;
    }
    this.relicRerollUsed = true;
    this.pendingRelicChoices = this._rollRelics(3);
    sound.playUiClick();
    this._emitHud();
    if (this.cb.onRelicDraft) this.cb.onRelicDraft(this.pendingRelicChoices);
    return true;
  }

  continueEndless() {
    this.endless = true;
    this.state = 'playing';
    this.showAnnouncement('ENDLESS MODE', 'Survive as long as your Citadel stands!', '#b06cff', 2.6);
    sdk.gameplayStart();
    this._emitHud();
  }

  reviveBastion() {
    if (this.reviveUsed) return false;
    this.reviveUsed = true;
    this.coreHp = Math.max(8, Math.round(this.maxCoreHp * 0.65));
    // Push back / clear nearby enemies with dramatic shockwave
    for (const e of this.enemies) {
      if (!e.def.isBoss && e.seg >= e.pathPoints.length - 4) {
        e.dead = true;
      } else {
        e.seg = Math.max(0, e.seg - 3);
        e.segT = 0;
        const p = e.pathPoints[e.seg];
        e.wx = p.x; e.wy = p.y;
      }
    }
    this.enemies = this.enemies.filter((e) => !e.dead);
    this.state = 'playing';
    this.shake = 12;
    this.spawnRing(0, 0, 0.2, 4.5, '#34f5a8', 0.65);
    this.showAnnouncement('CITADEL REVIVED!', 'Shockwave cleared the gates!', '#34f5a8', 2.4);
    sound.playVictory();
    sdk.gameplayStart();
    this._emitHud();
    return true;
  }

  doubleEndShards() {
    if (this.shardsDoubled || this.shardsEarned <= 0) return false;
    this.shardsDoubled = true;
    const bonus = this.shardsEarned;
    this.shardsEarned += bonus;
    saveManager.data.shards += bonus;
    saveManager.data.totalShardsEarned += bonus;
    saveManager.save();
    sound.playRelicPick();
    this._emitHud();
    return true;
  }

  _triggerGameOver() {
    this.state = 'gameover';
    saveManager.data.totalRuns += 1;
    saveManager.data.totalKills += this.kills;
    saveManager.save();
    sound.playDefeat();
    sdk.gameplayStop();
    this._emitHud();
    if (this.cb.onGameOver) this.cb.onGameOver();
  }

  async _maybeMidgameAd() {
    if (this.cb.onMidgameAd) {
      await this.cb.onMidgameAd();
    }
  }

  // VFX helpers
  spawnRing(wx, wy, r0, r1, color, dur = 0.35) {
    this.rings.push({ wx, wy, r0, r1, color, timer: dur, maxTimer: dur });
  }

  spawnBurst(wx, wy, color, count = 10, speed = 2.4) {
    if (this.particles.length > 260) return;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = (0.35 + Math.random() * 0.85) * speed;
      this.particles.push({
        wx, wy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2.0 + Math.random() * 2.8,
        color,
        timer: 0.28 + Math.random() * 0.34,
        maxTimer: 0.62,
      });
    }
  }

  addFloater(wx, wy, text, color = '#ffffff', scale = 1.0) {
    if (this.floaters.length > 40) this.floaters.shift();
    this.floaters.push({ wx, wy, text, color, scale, timer: 0.95, maxTimer: 0.95 });
  }

  _addDecal(wx, wy, radius, kind, duration = 3.0) {
    if (this.decals.length > 26) this.decals.shift();
    this.decals.push({ wx, wy, radius, kind, timer: duration, maxTimer: duration });
  }

  _updateEffects(dt, scaledDt) {
    for (let i = this.muzzles.length - 1; i >= 0; i--) {
      this.muzzles[i].timer -= dt;
      if (this.muzzles[i].timer <= 0) this.muzzles.splice(i, 1);
    }
    for (let i = this.decals.length - 1; i >= 0; i--) {
      this.decals[i].timer -= dt;
      if (this.decals[i].timer <= 0) this.decals.splice(i, 1);
    }
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].timer -= dt;
      if (this.beams[i].timer <= 0) this.beams.splice(i, 1);
    }
    for (let i = this.lightnings.length - 1; i >= 0; i--) {
      this.lightnings[i].timer -= dt;
      if (this.lightnings[i].timer <= 0) this.lightnings.splice(i, 1);
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      this.rings[i].timer -= dt;
      if (this.rings[i].timer <= 0) this.rings.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.wx += p.vx * scaledDt;
      p.wy += p.vy * scaledDt;
      p.vx *= 0.92;
      p.vy *= 0.92;
      p.timer -= dt;
      if (p.timer <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floaters.length - 1; i >= 0; i--) {
      const f = this.floaters[i];
      f.wy -= 0.7 * dt;
      f.timer -= dt;
      if (f.timer <= 0) this.floaters.splice(i, 1);
    }
  }

  _emitHud() {
    if (this.cb.onHudUpdate) this.cb.onHudUpdate();
  }
}
