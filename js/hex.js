// Axial Hex Grid math (pointy-top hexes) + Handcrafted Strategic Map Layouts

export const HEX_DIRS = [
  [1, 0], [1, -1], [0, -1],
  [-1, 0], [-1, 1], [0, 1],
];

export function hexKey(q, r) {
  return `${q},${r}`;
}

export function hexDist(q1, r1, q2, r2) {
  return (Math.abs(q1 - q2) + Math.abs(q1 + r1 - q2 - r2) + Math.abs(r1 - r2)) / 2;
}

// Pointy-top axial -> world coordinates (unit size = 1)
// Vertical squash gives subtle 2.5D isometric board depth
export const ISO_Y_SCALE = 0.84;

export function axialToWorld(q, r) {
  const x = Math.sqrt(3) * (q + r / 2);
  const y = 1.5 * r * ISO_Y_SCALE;
  return { x, y };
}

export function worldToAxial(wx, wy) {
  const y = wy / ISO_Y_SCALE;
  const q = (Math.sqrt(3) / 3 * wx - 1 / 3 * y);
  const r = (2 / 3 * y);
  return axialRound(q, r);
}

export function axialRound(fq, fr) {
  const fs = -fq - fr;
  let rq = Math.round(fq);
  let rr = Math.round(fr);
  let rs = Math.round(fs);
  const dq = Math.abs(rq - fq);
  const dr = Math.abs(rr - fr);
  const ds = Math.abs(rs - fs);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return { q: rq, r: rr };
}

export function hexNeighbors(q, r) {
  return HEX_DIRS.map(([dq, dr]) => ({ q: q + dq, r: r + dr }));
}

// Build handcrafted maps with guaranteed clean winding paths, portals, and strategic rune tiles
export function buildMapLayout(mapId) {
  const radius = 3; // 37 hexes — fits 16:9 screens crisply with big, juicy touch-friendly hexes
  const tiles = new Map();

  for (let q = -radius; q <= radius; q++) {
    const r1 = Math.max(-radius, -q - radius);
    const r2 = Math.min(radius, -q + radius);
    for (let r = r1; r <= r2; r++) {
      const dist = hexDist(q, r, 0, 0);
      tiles.set(hexKey(q, r), {
        q,
        r,
        key: hexKey(q, r),
        dist,
        type: dist === 0 ? 'core' : 'build',
        unlocked: dist <= 2, // Ring 1 & 2 unlocked immediately; Ring 3 unlockable for Gold!
        unlockCost: dist === 3 ? 45 : 0,
        bonus: null,         // 'damage' | 'speed' | 'range' | 'gold'
        pathIndex: -1,
      });
    }
  }

  let paths = [];
  let bonusSpec = [];

  if (mapId === 'emerald') {
    // Lane 1 (from Wave 1): dramatic S-curve from West-North sweeping around to Core
    const lane1 = [
      [-3, 1], [-2, 0], [-2, -1], [-1, -2], [0, -2], [1, -2],
      [2, -2], [2, -1], [1, 0], [1, 1], [0, 1], [0, 0],
    ];
    // Lane 2 (unlocks at Wave 7!): Southern flank ambush
    const lane2 = [
      [-1, 3], [-1, 2], [-2, 2], [-2, 1], [-1, 1], [0, 1], [0, 0],
    ];
    paths = [
      { id: 0, unlockWave: 1, coords: lane1 },
      { id: 1, unlockWave: 7, coords: lane2 },
    ];
    bonusSpec = [
      { q: 0, r: -1, bonus: 'damage' },
      { q: -1, r: 0, bonus: 'speed' },
      { q: 1, r: -1, bonus: 'range' },
      { q: 2, r: 0, bonus: 'gold' },
      { q: 0, r: 2, bonus: 'damage' },
      { q: -3, r: 2, bonus: 'range' },
      { q: 3, r: -2, bonus: 'speed' },
    ];
  } else if (mapId === 'caldera') {
    // Two volcanic lanes active from Wave 1!
    const lane1 = [
      [-3, 0], [-2, -1], [-1, -1], [0, -2], [1, -2], [1, -1], [0, -1], [0, 0],
    ];
    const lane2 = [
      [3, 0], [2, 1], [1, 1], [0, 2], [-1, 2], [-1, 1], [0, 1], [0, 0],
    ];
    paths = [
      { id: 0, unlockWave: 1, coords: lane1 },
      { id: 1, unlockWave: 1, coords: lane2 },
    ];
    bonusSpec = [
      { q: -1, r: 0, bonus: 'damage' },
      { q: 1, r: 0, bonus: 'damage' },
      { q: 0, r: -3, bonus: 'range' },
      { q: 0, r: 3, bonus: 'range' },
      { q: 2, r: -1, bonus: 'speed' },
      { q: -2, r: 1, bonus: 'speed' },
      { q: 2, r: -2, bonus: 'gold' },
      { q: -2, r: 2, bonus: 'gold' },
    ];
  } else {
    // Astral Spire: twin converging spirals + rich rune tiles
    const lane1 = [
      [0, -3], [1, -3], [2, -3], [2, -2], [2, -1], [1, -1], [1, 0], [0, 0],
    ];
    const lane2 = [
      [0, 3], [-1, 3], [-2, 3], [-2, 2], [-2, 1], [-1, 1], [-1, 0], [0, 0],
    ];
    const lane3 = [
      [-3, 1], [-3, 0], [-2, 0], [-1, -1], [0, -1], [0, 0],
    ];
    paths = [
      { id: 0, unlockWave: 1, coords: lane1 },
      { id: 1, unlockWave: 1, coords: lane2 },
      { id: 2, unlockWave: 9, coords: lane3 },
    ];
    bonusSpec = [
      { q: 0, r: -2, bonus: 'speed' },
      { q: 0, r: 2, bonus: 'speed' },
      { q: 1, r: 1, bonus: 'damage' },
      { q: -1, r: -2, bonus: 'damage' },
      { q: 2, r: 0, bonus: 'range' },
      { q: -2, r: -1, bonus: 'range' },
      { q: 3, r: -2, bonus: 'gold' },
      { q: -3, r: 2, bonus: 'gold' },
    ];
  }

  // Mark path tiles & portals
  for (const p of paths) {
    p.worldPoints = p.coords.map(([q, r]) => axialToWorld(q, r));
    p.coords.forEach(([q, r], idx) => {
      const tile = tiles.get(hexKey(q, r));
      if (!tile) return;
      if (q === 0 && r === 0) {
        tile.type = 'core';
        tile.unlocked = true;
      } else if (idx === 0) {
        tile.type = 'portal';
        tile.portalLane = p.id;
        tile.unlockWave = p.unlockWave;
        tile.unlocked = true;
      } else {
        tile.type = 'path';
        tile.unlocked = true;
        tile.pathLane = p.id;
        tile.pathUnlockWave = Math.min(tile.pathUnlockWave || 99, p.unlockWave);
      }
    });
  }

  // Apply bonus runes only onto build tiles
  for (const b of bonusSpec) {
    const tile = tiles.get(hexKey(b.q, b.r));
    if (tile && tile.type === 'build') {
      tile.bonus = b.bonus;
    }
  }

  // Precompute world positions
  for (const tile of tiles.values()) {
    const pos = axialToWorld(tile.q, tile.r);
    tile.wx = pos.x;
    tile.wy = pos.y;
  }

  return { tiles, paths, radius };
}
