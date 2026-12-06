// Hex Bastion — Complete game balance, towers, enemies, relics, meta upgrades & maps

export const TOWER_TYPES = {
  sentinel: {
    id: 'sentinel',
    name: 'Sentinel',
    role: 'Rapid Bolt',
    hotkey: '1',
    cost: 40,
    color: '#f5b942',
    accent: '#fff1b8',
    dark: '#7a5210',
    damage: 18,
    range: 2.35,       // in hex units
    fireRate: 1.55,    // shots/sec
    projSpeed: 10.5,
    critChance: 0.10,
    critMult: 1.9,
    desc: 'Fast bolts with high single-target DPS & critical hits.',
  },
  pyre: {
    id: 'pyre',
    name: 'Pyre Mortar',
    role: 'Splash AoE',
    hotkey: '2',
    cost: 65,
    color: '#ff5e3a',
    accent: '#ffd0a6',
    dark: '#7d1e10',
    damage: 34,
    range: 2.55,
    fireRate: 0.62,
    projSpeed: 6.4,
    splash: 1.05,      // hex radius
    burnDps: 8,
    burnDur: 2.8,
    desc: 'Explosive shells that burn and shatter clustered swarms.',
  },
  glacier: {
    id: 'glacier',
    name: 'Glacier Spire',
    role: 'Frost Slow',
    hotkey: '3',
    cost: 55,
    color: '#38d9ff',
    accent: '#d6f8ff',
    dark: '#0f5573',
    damage: 14,
    range: 2.25,
    fireRate: 1.0,
    projSpeed: 8.8,
    slowAmt: 0.36,
    slowDur: 2.6,
    splash: 0.72,
    desc: 'Chills enemies in an icy pulse, slowing them by 36%+.',
  },
  volt: {
    id: 'volt',
    name: 'Volt Coil',
    role: 'Chain Arc',
    hotkey: '4',
    cost: 80,
    color: '#b06cff',
    accent: '#ebd6ff',
    dark: '#461a7d',
    damage: 26,
    range: 2.2,
    fireRate: 0.92,
    chains: 3,         // jumps across enemies
    chainRange: 1.55,
    shieldMult: 1.85,
    desc: 'Arcing lightning jumps across 3+ foes & shreds shields.',
  },
  prism: {
    id: 'prism',
    name: 'Prism Lance',
    role: 'Armor Pierce',
    hotkey: '5',
    cost: 95,
    color: '#34f5a8',
    accent: '#d4ffed',
    dark: '#0d6b47',
    damage: 62,
    range: 3.45,
    fireRate: 0.55,
    armorPierce: true,
    bossMult: 1.35,
    desc: 'Long-range beam that pierces armor & melts bosses.',
  },
};

export const TOWER_ORDER = ['sentinel', 'pyre', 'glacier', 'volt', 'prism'];

// Scaling per merge level (Lv 1..8) — merging MUST always feel stronger than two lower towers!
export function getTowerStats(typeId, level, mods, tileBonus) {
  const base = TOWER_TYPES[typeId];
  // 2x Lv1 merged -> Lv2 gets 2.38x damage + faster fire + extra range
  const dmgScale = Math.pow(2.38, level - 1);
  const rateScale = 1 + (level - 1) * 0.11;
  const rangeScale = 1 + (level - 1) * 0.065;

  let damage = base.damage * dmgScale * (mods.damageMult || 1);
  let fireRate = base.fireRate * rateScale * (mods.fireRateMult || 1);
  let range = base.range * rangeScale * (mods.rangeMult || 1);
  let critChance = (base.critChance || 0.04) + (level >= 3 ? 0.06 : 0) + (mods.critChance || 0);
  let critMult = (base.critMult || 1.75) + (mods.critMultBonus || 0);

  if (typeId === 'sentinel' || typeId === 'volt') {
    fireRate *= mods.fastTowerRateMult || 1;
  }
  if (typeId === 'pyre') {
    damage *= mods.aoeDamageMult || 1;
  }

  // Tile rune bonus
  if (tileBonus === 'damage') damage *= 1.28;
  if (tileBonus === 'speed') fireRate *= 1.25;
  if (tileBonus === 'range') range *= 1.24;

  // Adjacent synergy bonus passed in mods.synergyBonus
  if (mods.synergyMult) damage *= mods.synergyMult;

  return {
    damage,
    fireRate,
    range,
    critChance: Math.min(0.85, critChance),
    critMult,
    splash: (base.splash || 0) * (1 + (level - 1) * 0.08) * (mods.splashMult || 1),
    burnDps: (base.burnDps || 0) * Math.pow(2.1, level - 1),
    burnDur: base.burnDur || 0,
    slowAmt: Math.min(0.68, (base.slowAmt || 0) + (level - 1) * 0.045 + (mods.slowBonus || 0)),
    slowDur: (base.slowDur || 0) + (level - 1) * 0.25,
    chains: (base.chains || 0) + Math.floor((level - 1) * 0.85) + (mods.extraChains || 0),
    chainRange: (base.chainRange || 0) + (level - 1) * 0.12,
    shieldMult: base.shieldMult || 1,
    bossMult: (base.bossMult || 1) + (mods.bossDamageBonus || 0),
    armorPierce: !!base.armorPierce || !!mods.globalArmorPierce,
  };
}

export const ENEMY_TYPES = {
  grunt: {
    id: 'grunt',
    name: 'Ash Raider',
    hp: 58,
    speed: 1.05,
    armor: 0,
    shield: 0,
    gold: 7,
    coreDmg: 1,
    radius: 0.24,
    color: '#e85d75',
    stroke: '#ffd1da',
    shape: 'circle',
  },
  swarmer: {
    id: 'swarmer',
    name: 'Skitterling',
    hp: 34,
    speed: 1.62,
    armor: 0,
    shield: 0,
    gold: 5,
    coreDmg: 1,
    radius: 0.18,
    color: '#ff9642',
    stroke: '#ffe3c4',
    shape: 'diamond',
  },
  golem: {
    id: 'golem',
    name: 'Basalt Golem',
    hp: 195,
    speed: 0.64,
    armor: 0.35, // 35% dmg reduction unless armorPierce
    shield: 0,
    gold: 16,
    coreDmg: 2,
    radius: 0.32,
    color: '#7c8ca6',
    stroke: '#d5e2f5',
    shape: 'hex',
  },
  shielded: {
    id: 'shielded',
    name: 'Aegis Walker',
    hp: 105,
    speed: 0.92,
    armor: 0.1,
    shield: 95,
    gold: 14,
    coreDmg: 2,
    radius: 0.27,
    color: '#4ea8ff',
    stroke: '#d4edff',
    shape: 'pentagon',
  },
  splitter: {
    id: 'splitter',
    name: 'Fission Slime',
    hp: 120,
    speed: 0.88,
    armor: 0,
    shield: 0,
    gold: 12,
    coreDmg: 2,
    radius: 0.28,
    color: '#7ce84b',
    stroke: '#e3ffd4',
    shape: 'blob',
    splitsInto: 'swarmer',
    splitCount: 2,
  },
  healer: {
    id: 'healer',
    name: 'Rune Mender',
    hp: 115,
    speed: 0.95,
    armor: 0,
    shield: 35,
    gold: 18,
    coreDmg: 2,
    radius: 0.26,
    color: '#ff66d9',
    stroke: '#ffe0f8',
    shape: 'cross',
    healRate: 14,
    healRadius: 1.35,
  },
  boss_juggernaut: {
    id: 'boss_juggernaut',
    name: 'Iron Juggernaut',
    isBoss: true,
    hp: 1350,
    speed: 0.52,
    armor: 0.28,
    shield: 180,
    gold: 110,
    coreDmg: 6,
    radius: 0.44,
    color: '#ff385c',
    stroke: '#ffd166',
    shape: 'boss',
  },
  boss_wyrm: {
    id: 'boss_wyrm',
    name: 'Frost Wyrm',
    isBoss: true,
    hp: 1750,
    speed: 0.58,
    armor: 0.20,
    shield: 420,
    gold: 155,
    coreDmg: 7,
    radius: 0.46,
    color: '#2dd4ff',
    stroke: '#ffffff',
    shape: 'boss',
  },
  boss_colossus: {
    id: 'boss_colossus',
    name: 'Void Colossus',
    isBoss: true,
    hp: 2200,
    speed: 0.50,
    armor: 0.34,
    shield: 620,
    gold: 220,
    coreDmg: 8,
    radius: 0.48,
    color: '#a855f7',
    stroke: '#ffd166',
    shape: 'boss',
  },
  boss_overlord: {
    id: 'boss_overlord',
    name: 'Obsidian Overlord',
    isBoss: true,
    hp: 2750,
    speed: 0.52,
    armor: 0.36,
    shield: 850,
    gold: 320,
    coreDmg: 10,
    radius: 0.52,
    color: '#ff7b00',
    stroke: '#fff3b0',
    shape: 'boss',
  },
};

export const RELICS = [
  {
    id: 'sharp_bolts',
    name: 'Gilded Fletching',
    rarity: 'common',
    icon: '⚡',
    desc: 'All towers deal +20% Damage.',
    apply: (m) => { m.damageMult *= 1.20; },
  },
  {
    id: 'clockwork',
    name: 'Clockwork Gears',
    rarity: 'common',
    icon: '⚙',
    desc: 'All towers attack +16% faster.',
    apply: (m) => { m.fireRateMult *= 1.16; },
  },
  {
    id: 'eagle_lens',
    name: 'Eagle Eye Lens',
    rarity: 'common',
    icon: '◎',
    desc: '+18% attack range on all towers.',
    apply: (m) => { m.rangeMult *= 1.18; },
  },
  {
    id: 'midas_tax',
    name: 'Midas Toll',
    rarity: 'common',
    icon: '◈',
    desc: '+24% Gold from every enemy defeated.',
    apply: (m) => { m.goldMult *= 1.24; },
  },
  {
    id: 'bastion_mend',
    name: 'Citadel Ward',
    rarity: 'common',
    icon: '♥',
    desc: 'Restore +5 Core HP now and +2 HP after each wave.',
    apply: (m, game) => {
      m.waveRegen += 2;
      if (game) game.coreHp = Math.min(game.maxCoreHp, game.coreHp + 5);
    },
  },
  {
    id: 'frostbite',
    name: 'Shatter Frost',
    rarity: 'rare',
    icon: '❄',
    desc: 'Slowed enemies take +42% bonus damage from all sources.',
    apply: (m) => { m.slowedBonusDmg += 0.42; },
  },
  {
    id: 'chain_reaction',
    name: 'Volatile Core',
    rarity: 'rare',
    icon: '✹',
    desc: 'Defeated enemies explode for 16% of their Max HP in AoE.',
    apply: (m) => { m.deathBlastPct += 0.16; },
  },
  {
    id: 'twin_volley',
    name: 'Twin Volley',
    rarity: 'rare',
    icon: '✦',
    desc: '22% chance for any tower to fire a bonus instant shot.',
    apply: (m) => { m.doubleShotChance = Math.min(0.65, m.doubleShotChance + 0.22); },
  },
  {
    id: 'crit_forge',
    name: 'Runic Edge',
    rarity: 'rare',
    icon: '⚔',
    desc: '+16% Critical Chance and +0.5x Critical Damage.',
    apply: (m) => { m.critChance += 0.16; m.critMultBonus += 0.5; },
  },
  {
    id: 'tesla_coil_plus',
    name: 'Arc Capacitor',
    rarity: 'rare',
    icon: '⚡',
    desc: 'Volt Coils jump +2 extra targets; Sentinel & Volt +18% fire rate.',
    apply: (m) => { m.extraChains += 2; m.fastTowerRateMult *= 1.18; },
  },
  {
    id: 'pyroclasm',
    name: 'Pyroclasm',
    rarity: 'rare',
    icon: '🔥',
    desc: 'Pyre Mortars deal +35% damage and +30% wider blast radius.',
    apply: (m) => { m.aoeDamageMult *= 1.35; m.splashMult *= 1.30; },
  },
  {
    id: 'synergy_prism',
    name: 'Hex Harmony',
    rarity: 'epic',
    icon: '⬡',
    desc: 'Each tower gains +12% Damage per adjacent different tower type.',
    apply: (m) => { m.synergyPerNeighbor += 0.12; },
  },
  {
    id: 'armor_sunder',
    name: 'Sunder Runes',
    rarity: 'epic',
    icon: '❖',
    desc: 'All towers ignore enemy Armor & deal +35% to Bosses.',
    apply: (m) => { m.globalArmorPierce = true; m.bossDamageBonus += 0.35; },
  },
  {
    id: 'execute_mark',
    name: 'Reaper Mark',
    rarity: 'epic',
    icon: '☠',
    desc: 'Enemies below 20% HP are instantly executed (10% for Bosses).',
    apply: (m) => { m.executeThreshold = Math.max(m.executeThreshold, 0.20); },
  },
  {
    id: 'royal_treasury',
    name: 'Royal Treasury',
    rarity: 'epic',
    icon: '♛',
    desc: 'Gain +120 Gold immediately & 12% interest on unspent Gold each wave.',
    apply: (m, game) => {
      m.waveInterest += 0.12;
      if (game) game.gold += 120;
    },
  },
  {
    id: 'forge_blessing',
    name: 'Masterwork Forge',
    rarity: 'legendary',
    icon: '★',
    desc: 'Instantly upgrade your 2 highest-level towers by +1 Level!',
    apply: (m, game) => {
      if (!game) return;
      const sorted = [...game.towers].sort((a, b) => b.level - a.level);
      for (let i = 0; i < Math.min(2, sorted.length); i++) {
        sorted[i].level += 1;
        game.spawnUpgradeBurst(sorted[i]);
      }
    },
  },
  {
    id: 'permafrost',
    name: 'Absolute Zero',
    rarity: 'legendary',
    icon: '❄',
    desc: '+15% Slow strength & all towers gain +28% Damage and +15% Speed.',
    apply: (m) => {
      m.slowBonus += 0.15;
      m.damageMult *= 1.28;
      m.fireRateMult *= 1.15;
    },
  },
  {
    id: 'merchant_pact',
    name: 'Guild Discount',
    rarity: 'rare',
    icon: '⚖',
    desc: 'All tower purchases & hex unlocks cost 20% less Gold.',
    apply: (m) => { m.costMult *= 0.80; },
  },
];

// Permanent Meta Upgrades (bought with Shards — drives Day 1 & Day 7 retention!)
export const META_UPGRADES = [
  {
    id: 'meta_dmg',
    name: 'Runic Might',
    icon: '⚔',
    desc: '+8% Base Tower Damage per rank',
    maxRank: 10,
    baseCost: 25,
    costStep: 20,
    perRank: 0.08,
  },
  {
    id: 'meta_gold',
    name: 'War Chest',
    icon: '◈',
    desc: '+25 Starting Gold per rank',
    maxRank: 8,
    baseCost: 20,
    costStep: 18,
    perRank: 25,
  },
  {
    id: 'meta_hp',
    name: 'Bastion Walls',
    icon: '♥',
    desc: '+4 Max Citadel HP per rank',
    maxRank: 8,
    baseCost: 20,
    costStep: 15,
    perRank: 4,
  },
  {
    id: 'meta_crit',
    name: 'Keen Precision',
    icon: '✦',
    desc: '+3% Base Critical Chance per rank',
    maxRank: 8,
    baseCost: 30,
    costStep: 25,
    perRank: 0.03,
  },
  {
    id: 'meta_shards',
    name: 'Astral Harvest',
    icon: '◆',
    desc: '+15% Shards earned per rank',
    maxRank: 8,
    baseCost: 35,
    costStep: 30,
    perRank: 0.15,
  },
  {
    id: 'meta_vanguard',
    name: 'Vanguard Spire',
    icon: '♛',
    desc: 'Start each run with +1 free Lv1 Sentinel tower (max 3)',
    maxRank: 3,
    baseCost: 60,
    costStep: 80,
    perRank: 1,
  },
];

export const MAPS = [
  {
    id: 'emerald',
    name: 'Emerald Citadel',
    subtitle: 'Winding stone causeway • Great for mastering merges',
    unlockCost: 0,
    shardMult: 1.0,
    targetWaves: 20,
    theme: {
      bgTop: '#0d1624',
      bgBot: '#09101a',
      tileTop: '#1d3247',
      tileSide: '#101d2b',
      tileStroke: '#2e4d6b',
      lockedTop: '#131d2b',
      lockedSide: '#0b111a',
      pathTop: '#2a2233',
      pathSide: '#18121f',
      pathGlow: '#f5b942',
      accent: '#34f5a8',
    },
  },
  {
    id: 'caldera',
    name: 'Obsidian Caldera',
    subtitle: 'Twin volcanic lanes from Wave 1 • +35% Shards',
    unlockCost: 80,
    shardMult: 1.35,
    targetWaves: 20,
    theme: {
      bgTop: '#1f1014',
      bgBot: '#12080a',
      tileTop: '#332028',
      tileSide: '#1c1015',
      tileStroke: '#59333e',
      lockedTop: '#211319',
      lockedSide: '#120a0d',
      pathTop: '#3d1c16',
      pathSide: '#240f0b',
      pathGlow: '#ff6b35',
      accent: '#ff8a3d',
    },
  },
  {
    id: 'astral',
    name: 'Astral Spire',
    subtitle: 'Dual spiral portals & rich Rune Tiles • +70% Shards',
    unlockCost: 220,
    shardMult: 1.70,
    targetWaves: 25,
    theme: {
      bgTop: '#110d26',
      bgBot: '#080614',
      tileTop: '#241e47',
      tileSide: '#14102b',
      tileStroke: '#463b80',
      lockedTop: '#171330',
      lockedSide: '#0d0a1c',
      pathTop: '#1d2d4a',
      pathSide: '#10192b',
      pathGlow: '#38d9ff',
      accent: '#b06cff',
    },
  },
];

export const DAILY_REWARDS = [
  { day: 1, shards: 35, label: '35 Shards' },
  { day: 2, shards: 50, label: '50 Shards' },
  { day: 3, shards: 75, label: '75 Shards' },
  { day: 4, shards: 100, label: '100 Shards' },
  { day: 5, shards: 140, label: '140 Shards' },
  { day: 6, shards: 185, label: '185 Shards' },
  { day: 7, shards: 300, label: '300 Shards ★' },
];
