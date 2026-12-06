// Hand-tuned wave pacing for 10+ minute engaging sessions with escalating enemy archetypes & Bosses every 5 waves

export function buildWaveSpec(waveNum, mapPaths) {
  const activePaths = mapPaths.filter((p) => waveNum >= p.unlockWave);
  const hpMult = waveNum <= 20
    ? Math.pow(1.225, waveNum - 1) * (1 + Math.floor((waveNum - 1) / 5) * 0.12)
    : Math.pow(1.225, 19) * 1.36 * Math.pow(1.21, waveNum - 20);
  const goldMult = 1 + (waveNum - 1) * 0.08;
  const speedMult = 1 + Math.min(0.42, (waveNum - 1) * 0.014);

  const spawns = [];
  let cursor = 0.25;
  const pickLane = (i) => activePaths[i % activePaths.length].id;

  const pushGroup = (type, count, interval, laneMode = 'alternate') => {
    for (let i = 0; i < count; i++) {
      const laneId = laneMode === 'alternate'
        ? pickLane(i)
        : (laneMode === 'first' ? activePaths[0].id : activePaths[activePaths.length - 1].id);
      spawns.push({ time: cursor, type, laneId });
      cursor += interval;
    }
    cursor += 0.55;
  };

  let title = `Wave ${waveNum}`;
  let bossType = null;
  let subtitle = '';

  if (waveNum === 1) {
    title = 'First Contact';
    subtitle = 'Ash Raiders march toward the Citadel';
    pushGroup('grunt', 7, 0.95);
  } else if (waveNum === 2) {
    title = 'Scouting Pack';
    subtitle = 'Fast Skitterlings join the assault';
    pushGroup('grunt', 6, 0.85);
    pushGroup('swarmer', 7, 0.45);
  } else if (waveNum === 3) {
    title = 'Stone Vanguard';
    subtitle = 'Armored Basalt Golems resist standard bolts';
    pushGroup('grunt', 7, 0.72);
    pushGroup('golem', 3, 1.35);
    pushGroup('swarmer', 6, 0.42);
  } else if (waveNum === 4) {
    title = 'Aegis Phalanx';
    subtitle = 'Shielded walkers — Volt Coils shred shields!';
    pushGroup('shielded', 5, 0.95);
    pushGroup('grunt', 8, 0.62);
    pushGroup('swarmer', 8, 0.36);
  } else if (waveNum === 5) {
    title = 'BOSS: Iron Juggernaut';
    subtitle = 'Heavy armor plating — Prism Lances excel!';
    bossType = 'boss_juggernaut';
    pushGroup('grunt', 6, 0.65);
    spawns.push({ time: cursor, type: 'boss_juggernaut', laneId: activePaths[0].id });
    cursor += 1.4;
    pushGroup('golem', 3, 1.1);
  } else if (waveNum === 6) {
    title = 'Fission Tide';
    subtitle = 'Slimes split on death — Pyre Splash recommended';
    pushGroup('splitter', 6, 0.85);
    pushGroup('swarmer', 12, 0.32);
  } else if (waveNum === 7) {
    title = 'Flank Assault';
    subtitle = activePaths.length > 1 ? 'Multiple portals are now active!' : 'Rune Menders heal nearby allies';
    pushGroup('grunt', 8, 0.55);
    pushGroup('healer', 3, 1.0);
    pushGroup('shielded', 6, 0.75);
  } else if (waveNum === 8) {
    title = 'Armored Stampede';
    subtitle = 'Golems escorted by Rune Menders';
    pushGroup('golem', 6, 1.0);
    pushGroup('healer', 4, 0.9);
    pushGroup('swarmer', 14, 0.28);
  } else if (waveNum === 9) {
    title = 'Aegis & Fission';
    subtitle = 'Shielded front line with splitting slimes';
    pushGroup('shielded', 8, 0.68);
    pushGroup('splitter', 7, 0.7);
    pushGroup('healer', 3, 0.85);
  } else if (waveNum === 10) {
    title = 'BOSS: Frost Wyrm';
    subtitle = 'Massive energy shield — Volt & Prism combo!';
    bossType = 'boss_wyrm';
    pushGroup('shielded', 6, 0.6);
    spawns.push({ time: cursor, type: 'boss_wyrm', laneId: activePaths[0].id });
    cursor += 1.2;
    pushGroup('healer', 4, 0.8);
    pushGroup('swarmer', 12, 0.28);
  } else if (waveNum % 5 === 0) {
    const bossCycle = ['boss_colossus', 'boss_overlord', 'boss_wyrm', 'boss_juggernaut'];
    bossType = waveNum === 15 ? 'boss_colossus' : (waveNum === 20 ? 'boss_overlord' : bossCycle[(waveNum / 5) % bossCycle.length]);
    title = `BOSS WAVE ${waveNum}`;
    subtitle = 'Merge high-tier towers for maximum DPS!';
    const escort = 6 + Math.floor(waveNum * 0.5);
    pushGroup('shielded', Math.min(12, Math.floor(escort * 0.6)), 0.55);
    const bossCount = waveNum >= 25 ? 2 : 1;
    for (let b = 0; b < bossCount; b++) {
      spawns.push({ time: cursor, type: bossType, laneId: pickLane(b) });
      cursor += 1.8;
    }
    pushGroup('healer', Math.min(8, 3 + Math.floor(waveNum / 5)), 0.75);
    pushGroup('golem', Math.min(10, 4 + Math.floor(waveNum / 4)), 0.85);
  } else {
    const themes = [
      {
        title: 'Swarm Surge',
        sub: 'High-speed waves from all portals',
        build: () => {
          pushGroup('swarmer', 14 + waveNum, 0.22);
          pushGroup('splitter', 5 + Math.floor(waveNum * 0.4), 0.62);
          pushGroup('healer', 3 + Math.floor(waveNum * 0.2), 0.8);
        },
      },
      {
        title: 'Iron Siege',
        sub: 'Heavy armored columns with shield escort',
        build: () => {
          pushGroup('golem', 5 + Math.floor(waveNum * 0.45), 0.85);
          pushGroup('shielded', 6 + Math.floor(waveNum * 0.45), 0.62);
          pushGroup('healer', 3 + Math.floor(waveNum * 0.25), 0.75);
        },
      },
      {
        title: 'Chaotic Rift',
        sub: 'Mixed elite legions across active lanes',
        build: () => {
          pushGroup('grunt', 8 + Math.floor(waveNum * 0.6), 0.4);
          pushGroup('splitter', 6 + Math.floor(waveNum * 0.35), 0.58);
          pushGroup('shielded', 6 + Math.floor(waveNum * 0.4), 0.58);
          pushGroup('swarmer', 12 + Math.floor(waveNum * 0.5), 0.24);
        },
      },
      {
        title: 'Mender Crusade',
        sub: 'Destroy Rune Menders before they outheal your DPS',
        build: () => {
          pushGroup('golem', 5 + Math.floor(waveNum * 0.4), 0.8);
          pushGroup('healer', 5 + Math.floor(waveNum * 0.35), 0.6);
          pushGroup('shielded', 7 + Math.floor(waveNum * 0.45), 0.55);
        },
      },
    ];
    const t = themes[(waveNum - 11) % themes.length];
    title = `Wave ${waveNum}: ${t.title}`;
    subtitle = t.sub;
    t.build();
  }

  return {
    waveNum,
    title,
    subtitle,
    bossType,
    isBoss: !!bossType,
    hpMult,
    goldMult,
    speedMult,
    spawns,
    totalCount: spawns.length,
    waveClearBonus: Math.round(28 + waveNum * 11),
  };
}
