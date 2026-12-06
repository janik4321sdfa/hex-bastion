// Persistent cloud + local save state via PlatformSDK (CrazyGames Data module + localStorage fallback)
import { sdk } from './sdk.js';
import { META_UPGRADES, DAILY_REWARDS } from './config.js';

const SAVE_KEY = 'hex_bastion_save_v1';

export function createDefaultSave() {
  return {
    version: 1,
    shards: 0,
    totalShardsEarned: 0,
    totalKills: 0,
    totalRuns: 0,
    totalMerges: 0,
    highestMergeLevel: 1,
    unlockedMaps: ['emerald'],
    selectedMap: 'emerald',
    bestWave: { emerald: 0, caldera: 0, astral: 0 },
    meta: {
      meta_dmg: 0,
      meta_gold: 0,
      meta_hp: 0,
      meta_crit: 0,
      meta_shards: 0,
      meta_vanguard: 0,
    },
    daily: {
      lastClaimDate: null, // YYYY-MM-DD
      streak: 0,
    },
    settings: {
      muted: false,
      music: true,
      autoWave: false,
      dmgNumbers: true,
    },
    onboardingDone: false,
  };
}

export class SaveManager {
  constructor() {
    this.data = createDefaultSave();
  }

  load() {
    try {
      const raw = sdk.getData(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const def = createDefaultSave();
        this.data = {
          ...def,
          ...parsed,
          bestWave: { ...def.bestWave, ...(parsed.bestWave || {}) },
          meta: { ...def.meta, ...(parsed.meta || {}) },
          daily: { ...def.daily, ...(parsed.daily || {}) },
          settings: { ...def.settings, ...(parsed.settings || {}) },
          unlockedMaps: Array.isArray(parsed.unlockedMaps) && parsed.unlockedMaps.length
            ? parsed.unlockedMaps
            : ['emerald'],
        };
      }
    } catch (_) {
      this.data = createDefaultSave();
    }
    return this.data;
  }

  save() {
    try {
      sdk.setData(SAVE_KEY, JSON.stringify(this.data));
    } catch (_) {}
  }

  getMetaRank(id) {
    return this.data.meta[id] || 0;
  }

  getMetaCost(upg) {
    const rank = this.getMetaRank(upg.id);
    return Math.round(upg.baseCost + rank * upg.costStep * (1 + rank * 0.14));
  }

  buyMeta(id) {
    const upg = META_UPGRADES.find((u) => u.id === id);
    if (!upg) return false;
    const rank = this.getMetaRank(id);
    if (rank >= upg.maxRank) return false;
    const cost = this.getMetaCost(upg);
    if (this.data.shards < cost) return false;
    this.data.shards -= cost;
    this.data.meta[id] = rank + 1;
    this.save();
    return true;
  }

  getTodayStr() {
    const d = new Date();
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  }

  canClaimDaily() {
    return this.data.daily.lastClaimDate !== this.getTodayStr();
  }

  getNextDailyIndex() {
    return this.data.daily.streak % DAILY_REWARDS.length;
  }

  claimDaily() {
    if (!this.canClaimDaily()) return null;
    const idx = this.getNextDailyIndex();
    const reward = DAILY_REWARDS[idx];
    this.data.shards += reward.shards;
    this.data.totalShardsEarned += reward.shards;
    this.data.daily.lastClaimDate = this.getTodayStr();
    this.data.daily.streak += 1;
    this.save();
    return { ...reward, streak: this.data.daily.streak };
  }
}

export const saveManager = new SaveManager();
