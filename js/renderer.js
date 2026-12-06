// Hex Bastion — Studio-Grade 2.5D Isometric Canvas Renderer (v2.5)
import { TOWER_TYPES, ENEMY_TYPES } from './config.js';
import { ISO_Y_SCALE } from './hex.js';

function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

function hash2(q, r) {
  const n = Math.sin(q * 127.1 + r * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function hexToRgba(hex, alpha = 1) {
  if (!hex || hex[0] !== '#') return `rgba(255,255,255,${alpha})`;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

function shade(hex, delta) {
  if (!hex || hex[0] !== '#') return hex;
  let h = hex.slice(1);
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16);
  const r = clamp(((n >> 16) & 255) + delta, 0, 255);
  const g = clamp(((n >> 8) & 255) + delta, 0, 255);
  const b = clamp((n & 255) + delta, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function fmtNum(n) {
  return Math.max(0, Math.ceil(n)).toLocaleString('en-US');
}

// Pointy-top hex corners with isometric Y foreshortening
function hexCorners(cx, cy, radius) {
  const pts = [];
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i - Math.PI / 6; // 0: right-top, 1: right-bot, 2: bot, 3: left-bot, 4: left-top, 5: top
    pts.push({
      x: cx + Math.cos(a) * radius,
      y: cy + Math.sin(a) * radius * ISO_Y_SCALE,
    });
  }
  return pts;
}

const RUNE_META = {
  damage: { label: 'DMG', color: '#ff6b4a' },
  speed:  { label: 'SPD', color: '#38d9ff' },
  range:  { label: 'RNG', color: '#c084fc' },
  gold:   { label: 'GLD', color: '#fbbf24' },
};

const BIOME_PALETTES = {
  emerald: {
    skyTop: '#071b24',
    skyMid: '#0e3038',
    skyBot: '#08141c',
    sunColor: 'rgba(130, 255, 200, 0.15)',
    underglow: 'rgba(42, 224, 174, 0.28)',
    cliffLight: '#2a4643',
    cliffMid: '#1a2f30',
    cliffDark: '#0e1b1e',
    veinColor: '#34f5a8',
    buildTopA: '#31654f',
    buildTopB: '#1f4739',
    buildRim: '#6bd4a6',
    buildWallL: '#244d3e',
    buildWallM: '#18362c',
    buildWallR: '#0f241d',
    lockedTopA: '#234238',
    lockedTopB: '#172e28',
    lockedRim: '#3f6e5f',
    pathTopA: '#2c3440',
    pathTopB: '#1d242e',
    pathWall: '#121820',
    pathBorder: '#64748b',
    pathGlow: '#4ef0b8',
    accent: '#34f5a8',
    propKind: 'forest',
  },
  caldera: {
    skyTop: '#1c090e',
    skyMid: '#331216',
    skyBot: '#110508',
    sunColor: 'rgba(255, 138, 66, 0.17)',
    underglow: 'rgba(255, 92, 36, 0.38)',
    cliffLight: '#43272c',
    cliffMid: '#2a171c',
    cliffDark: '#160b0e',
    veinColor: '#ff6e2e',
    buildTopA: '#513337',
    buildTopB: '#362024',
    buildRim: '#c47864',
    buildWallL: '#3d2529',
    buildWallM: '#29181b',
    buildWallR: '#190e10',
    lockedTopA: '#392428',
    lockedTopB: '#25161a',
    lockedRim: '#75464a',
    pathTopA: '#451f18',
    pathTopB: '#28100d',
    pathWall: '#190a08',
    pathBorder: '#9a4c36',
    pathGlow: '#ff7e3a',
    accent: '#ff7a3c',
    propKind: 'volcanic',
  },
  astral: {
    skyTop: '#08091f',
    skyMid: '#161740',
    skyBot: '#080818',
    sunColor: 'rgba(130, 175, 255, 0.17)',
    underglow: 'rgba(138, 102, 255, 0.34)',
    cliffLight: '#31305c',
    cliffMid: '#1f1e40',
    cliffDark: '#111126',
    veinColor: '#66d9ff',
    buildTopA: '#393a75',
    buildTopB: '#252652',
    buildRim: '#8b95e8',
    buildWallL: '#2c2d5e',
    buildWallM: '#1d1e42',
    buildWallR: '#12132b',
    lockedTopA: '#282954',
    lockedTopB: '#1a1b3b',
    lockedRim: '#5a5ea6',
    pathTopA: '#1d274d',
    pathTopB: '#121936',
    pathWall: '#0b1024',
    pathBorder: '#5776bd',
    pathGlow: '#5ce1ff',
    accent: '#5ce1ff',
    propKind: 'crystal',
  },
};

export class GameRenderer {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.engine = engine;

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;
    this.originX = 640;
    this.originY = 360;
    this.hexSize = 54;

    // Background ambience
    this.stars = Array.from({ length: 80 }, (_, i) => ({
      x: hash2(i, 1.3),
      y: hash2(i, 4.7),
      r: 0.7 + hash2(i, 8.2) * 1.6,
      phase: hash2(i, 11.4) * Math.PI * 2,
      speed: 0.7 + hash2(i, 15.1) * 1.4,
    }));

    this.clouds = Array.from({ length: 7 }, (_, i) => ({
      x: hash2(i, 21.3),
      y: 0.12 + hash2(i, 29.7) * 0.76,
      rx: 150 + hash2(i, 33.1) * 190,
      ry: 40 + hash2(i, 41.2) * 46,
      speed: 0.004 + hash2(i, 45.9) * 0.006,
      alpha: 0.05 + hash2(i, 52.1) * 0.045,
    }));

    this.floaters = Array.from({ length: 12 }, (_, i) => {
      const ang = (i / 12) * Math.PI * 2 + 0.22;
      const dist = 0.8 + hash2(i, 61.1) * 0.28;
      return {
        ang,
        dist,
        size: 11 + hash2(i, 67.4) * 16,
        bob: hash2(i, 71.9) * Math.PI * 2,
        speed: 0.7 + hash2(i, 75.3) * 0.9,
        hasCrystal: hash2(i, 81.2) > 0.42,
      };
    });

    this.motes = Array.from({ length: 36 }, (_, i) => ({
      x: hash2(i, 91.2),
      y: hash2(i, 97.6),
      vy: 0.014 + hash2(i, 103.5) * 0.026,
      vx: (hash2(i, 107.1) - 0.5) * 0.012,
      size: 1.2 + hash2(i, 112.8) * 2.4,
      phase: hash2(i, 119.3) * Math.PI * 2,
    }));
  }

  resize(width, height) {
    this.width = Math.max(320, width);
    this.height = Math.max(240, height);
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    const topPad = this.height < 520 ? 50 : 66;
    const botPad = this.height < 520 ? 80 : 112;
    const usableW = this.width - 56;
    const usableH = this.height - topPad - botPad;

    const sizeByW = usableW / 12.8;
    const sizeByH = usableH / (11.5 * ISO_Y_SCALE);
    this.hexSize = clamp(Math.min(sizeByW, sizeByH), 25, 62);
    this.originX = this.width * 0.5;
    this.originY = topPad + usableH * 0.485;
  }

  worldToScreen(wx, wy) {
    return {
      x: this.originX + wx * this.hexSize,
      y: this.originY + wy * this.hexSize,
    };
  }

  screenToWorld(sx, sy) {
    return {
      wx: (sx - this.originX) / this.hexSize,
      wy: (sy - this.originY) / this.hexSize,
    };
  }

  getPalette() {
    return BIOME_PALETTES[this.engine.mapId] || BIOME_PALETTES.emerald;
  }

  // ==================== MAIN FRAME ====================

  render() {
    const ctx = this.ctx;
    const eng = this.engine;
    if (!eng.layout) return;
    const pal = this.getPalette();
    const t = eng.time;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    this.drawBackdrop(ctx, pal, t);

    // Camera shake
    let shakeX = 0;
    let shakeY = 0;
    if (eng.shake > 0.05) {
      shakeX = (Math.random() - 0.5) * eng.shake * 1.4;
      shakeY = (Math.random() - 0.5) * eng.shake * 1.1;
    }

    ctx.save();
    ctx.translate(shakeX, shakeY);

    this.drawFloatingUnderIsland(ctx, pal, t);
    this.drawBoardTiles(ctx, pal, t);
    this.drawPathsOverlay(ctx, pal, t);
    this.drawDecals(ctx);
    this.drawSynergyLinks(ctx, t);
    this.drawRangeIndicator(ctx, t);

    // Depth-sorted entities: biome scenery, portals, citadel, towers, enemies
    this.drawWorldEntitiesSorted(ctx, pal, t);

    this.drawRings(ctx);
    this.drawBeams(ctx);
    this.drawLightnings(ctx, t);
    this.drawProjectiles(ctx);
    this.drawMuzzleFlashes(ctx);
    this.drawParticles(ctx);
    this.drawDragGhost(ctx, t);
    this.drawFloaters(ctx);
    this.drawOnboardingCallout(ctx, t);

    ctx.restore(); // end shake

    this.drawAtmosphericForeground(ctx, pal, t);
    this.drawBossBanner(ctx);
    this.drawAnnouncement(ctx);

    ctx.restore();
  }

  // ==================== BACKDROP & ATMOSPHERE ====================

  drawBackdrop(ctx, pal, t) {
    const w = this.width;
    const h = this.height;

    const bg = ctx.createRadialGradient(
      this.originX, this.originY - this.hexSize * 1.4, this.hexSize * 1.2,
      this.originX, this.originY, Math.max(w, h) * 0.85
    );
    bg.addColorStop(0, pal.skyMid);
    bg.addColorStop(0.55, pal.skyTop);
    bg.addColorStop(1, pal.skyBot);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    // Top-left directional sunlight wash
    const ray = ctx.createRadialGradient(w * 0.16, h * 0.08, 12, w * 0.24, h * 0.2, Math.max(w, h) * 0.65);
    ray.addColorStop(0, pal.sunColor);
    ray.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ray;
    ctx.fillRect(0, 0, w, h);

    // Drifting sky nebula / mist ribbons
    for (const c of this.clouds) {
      const cx = (((c.x + t * c.speed) % 1.35) - 0.17) * w;
      const cy = c.y * h;
      const cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, c.rx);
      cg.addColorStop(0, hexToRgba(pal.veinColor, c.alpha));
      cg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, c.ry / c.rx);
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, c.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Arcane astrolabe compass rings behind the floating island
    ctx.save();
    ctx.translate(this.originX, this.originY + this.hexSize * 0.15);
    ctx.scale(1, ISO_Y_SCALE);
    const outerR = this.hexSize * 6.85;
    ctx.strokeStyle = hexToRgba(pal.veinColor, 0.12);
    ctx.lineWidth = 1.2;
    ctx.setLineDash([7, 11]);
    ctx.beginPath();
    ctx.arc(0, 0, outerR, t * 0.03, t * 0.03 + Math.PI * 2);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.strokeStyle = hexToRgba(pal.veinColor, 0.07);
    ctx.beginPath();
    ctx.arc(0, 0, outerR * 1.12, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + t * 0.015;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (outerR - 6), Math.sin(a) * (outerR - 6));
      ctx.lineTo(Math.cos(a) * (outerR + 8), Math.sin(a) * (outerR + 8));
      ctx.stroke();
    }
    ctx.restore();

    // Twinkling stars
    for (const s of this.stars) {
      const alpha = 0.18 + 0.36 * (0.5 + 0.5 * Math.sin(t * s.speed + s.phase));
      ctx.fillStyle = `rgba(226, 240, 255, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Orbiting satellite rocks with mini crystals
    for (const f of this.floaters) {
      const rx = this.hexSize * 6.95 * f.dist;
      const ry = rx * ISO_Y_SCALE;
      const fx = this.originX + Math.cos(f.ang + t * 0.012) * rx;
      const fy = this.originY + Math.sin(f.ang + t * 0.012) * ry + Math.sin(t * f.speed + f.bob) * 5;
      if (fx < -40 || fx > w + 40 || fy < -40 || fy > h + 40) continue;

      const s = f.size * (this.hexSize / 52);
      ctx.save();
      ctx.translate(fx, fy);
      ctx.fillStyle = pal.cliffMid;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.45);
      ctx.lineTo(s * 0.85, -s * 0.1);
      ctx.lineTo(s * 0.45, s * 0.95);
      ctx.lineTo(-s * 0.1, s * 1.15);
      ctx.lineTo(-s * 0.8, 0);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.buildTopA;
      ctx.beginPath();
      ctx.moveTo(0, -s * 0.45);
      ctx.lineTo(s * 0.85, -s * 0.1);
      ctx.lineTo(0, s * 0.25);
      ctx.lineTo(-s * 0.8, 0);
      ctx.closePath();
      ctx.fill();

      if (f.hasCrystal) {
        ctx.fillStyle = pal.veinColor;
        ctx.beginPath();
        ctx.moveTo(0, -s * 0.95);
        ctx.lineTo(s * 0.24, -s * 0.2);
        ctx.lineTo(-s * 0.2, -s * 0.15);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ==================== FLOATING ISLAND UNDERSIDE ====================

  drawFloatingUnderIsland(ctx, pal, t) {
    const cx = this.originX;
    const cy = this.originY + this.hexSize * 0.45;
    const rx = this.hexSize * 5.8;
    const ry = rx * ISO_Y_SCALE;

    const glow = ctx.createRadialGradient(cx, cy + this.hexSize * 1.35, this.hexSize * 0.4, cx, cy + this.hexSize * 1.1, rx * 1.18);
    glow.addColorStop(0, pal.underglow);
    glow.addColorStop(0.55, hexToRgba(pal.veinColor, 0.09));
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.ellipse(cx, cy + this.hexSize * 1.1, rx * 1.18, ry * 1.05, 0, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted rock spires beneath the front perimeter of the hex fortress
    const spikes = [
      { x: -3.7, y: 2.35, h: 1.55 },
      { x: -2.4, y: 3.15, h: 2.25 },
      { x: -0.9, y: 3.45, h: 2.85 },
      { x: 0.7, y: 3.45, h: 2.65 },
      { x: 2.2, y: 3.1, h: 2.1 },
      { x: 3.5, y: 2.35, h: 1.5 },
    ];
    for (let i = 0; i < spikes.length; i++) {
      const sp = spikes[i];
      const bx = cx + sp.x * this.hexSize;
      const by = cy + sp.y * this.hexSize * ISO_Y_SCALE;
      const bw = this.hexSize * 1.08;
      const bh = sp.h * this.hexSize * 0.78;

      ctx.fillStyle = pal.cliffLight;
      ctx.beginPath();
      ctx.moveTo(bx - bw, by - 12);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx, by - 18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.cliffDark;
      ctx.beginPath();
      ctx.moveTo(bx + bw, by - 12);
      ctx.lineTo(bx, by + bh);
      ctx.lineTo(bx, by - 18);
      ctx.closePath();
      ctx.fill();

      const pulse = 0.35 + 0.35 * Math.sin(t * 2.2 + i * 1.1);
      ctx.strokeStyle = hexToRgba(pal.veinColor, pulse);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - bw * 0.15, by);
      ctx.lineTo(bx + bw * 0.08, by + bh * 0.42);
      ctx.lineTo(bx - bw * 0.04, by + bh * 0.75);
      ctx.stroke();
    }
  }

  // ==================== HEX BOARD TILES (3D EXTRUDED) ====================

  drawBoardTiles(ctx, pal, t) {
    const tiles = [...this.engine.layout.tiles.values()].sort((a, b) => a.wy - b.wy || a.wx - b.wx);
    for (const tile of tiles) {
      this.drawSingleHex(ctx, tile, pal, t);
    }
  }

  drawSingleHex(ctx, tile, pal, t) {
    const pos = this.worldToScreen(tile.wx, tile.wy);
    const r = this.hexSize * 0.968;
    const isPath = tile.type === 'path' || tile.type === 'portal';
    const isCore = tile.type === 'core';
    const isLocked = tile.type === 'build' && !tile.unlocked;
    const isHovered = this.engine.hoverTile && this.engine.hoverTile.key === tile.key;

    // Recessed walkway creates crisp 3D relief between path & elevated tower bastions
    const yOffset = isPath ? 5 : isCore ? -3 : 0;
    const depth = (isPath ? 0.24 : isCore ? 0.40 : 0.35) * this.hexSize;
    const cx = pos.x;
    const cy = pos.y + yOffset;

    const pts = hexCorners(cx, cy, r);

    // 1) Three visible front extruded faces (edges 2-3 left-front, 1-2 front-right, 0-1 right)
    const wallColors = isPath
      ? [pal.pathWall, shade(pal.pathWall, -8), shade(pal.pathWall, -16)]
      : isLocked
        ? [shade(pal.buildWallL, -10), shade(pal.buildWallM, -10), shade(pal.buildWallR, -10)]
        : [pal.buildWallL, pal.buildWallM, pal.buildWallR];

    const frontEdges = [
      [2, 3, wallColors[0]], // bottom-left sunlit
      [1, 2, wallColors[1]], // bottom-right mid
      [0, 1, wallColors[2]], // right shadow
    ];
    for (const [i0, i1, col] of frontEdges) {
      const p0 = pts[i0];
      const p1 = pts[i1];
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(p1.x, p1.y);
      ctx.lineTo(p1.x, p1.y + depth);
      ctx.lineTo(p0.x, p0.y + depth);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.34)';
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // 2) Top face directional gradient
    const grad = ctx.createLinearGradient(cx - r * 0.72, cy - r * 0.75, cx + r * 0.72, cy + r * 0.75);
    if (isPath) {
      grad.addColorStop(0, pal.pathTopA);
      grad.addColorStop(1, pal.pathTopB);
    } else if (isCore) {
      grad.addColorStop(0, '#3e4778');
      grad.addColorStop(1, '#1e2242');
    } else if (isLocked) {
      grad.addColorStop(0, pal.lockedTopA);
      grad.addColorStop(1, pal.lockedTopB);
    } else {
      grad.addColorStop(0, pal.buildTopA);
      grad.addColorStop(1, pal.buildTopB);
    }

    ctx.fillStyle = grad;
    this.tracePoly(ctx, pts);
    ctx.fill();

    // 3) Inner architectural bevel / mounting socket
    const innerPts = hexCorners(cx, cy, r * 0.84);
    if (isPath) {
      ctx.strokeStyle = hexToRgba(pal.pathBorder, 0.34);
      ctx.lineWidth = 1.2;
      this.tracePoly(ctx, innerPts);
      ctx.stroke();

      const seed = hash2(tile.q, tile.r);
      ctx.fillStyle = 'rgba(255,255,255,0.04)';
      ctx.beginPath();
      ctx.ellipse(cx + (seed - 0.5) * r * 0.32, cy + (seed - 0.5) * r * 0.18, r * 0.22, r * 0.11, 0.28, 0, Math.PI * 2);
      ctx.fill();
    } else if (tile.type === 'build' && !isLocked) {
      ctx.fillStyle = 'rgba(255,255,255,0.038)';
      this.tracePoly(ctx, innerPts);
      ctx.fill();
      ctx.strokeStyle = hexToRgba(pal.buildRim, 0.30);
      ctx.lineWidth = 1.1;
      ctx.stroke();

      this.drawTileSurfaceDetail(ctx, tile, cx, cy, r, pal);

      // Subtle circular turret mount when empty
      if (!this.engine.getTowerAt(tile.q, tile.r) && !tile.bonus) {
        ctx.strokeStyle = hexToRgba(pal.buildRim, 0.24);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 0.42, r * 0.42 * ISO_Y_SCALE, 0, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = hexToRgba(pal.buildRim, 0.3);
        for (let i = 0; i < 4; i++) {
          const a = i * Math.PI * 0.5 + Math.PI * 0.25;
          ctx.beginPath();
          ctx.arc(cx + Math.cos(a) * r * 0.54, cy + Math.sin(a) * r * 0.54 * ISO_Y_SCALE, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // 4) Top-left crisp specular bevel highlight
    ctx.strokeStyle = isPath
      ? hexToRgba(pal.pathBorder, 0.45)
      : isCore
        ? 'rgba(255, 224, 130, 0.78)'
        : isLocked
          ? hexToRgba(pal.lockedRim, 0.44)
          : hexToRgba(pal.buildRim, 0.66);
    ctx.lineWidth = isHovered ? 2.4 : 1.3;
    ctx.beginPath();
    ctx.moveTo(pts[3].x, pts[3].y);
    ctx.lineTo(pts[4].x, pts[4].y);
    ctx.lineTo(pts[5].x, pts[5].y);
    ctx.lineTo(pts[0].x, pts[0].y);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(0,0,0,0.48)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    ctx.lineTo(pts[1].x, pts[1].y);
    ctx.lineTo(pts[2].x, pts[2].y);
    ctx.lineTo(pts[3].x, pts[3].y);
    ctx.stroke();

    // 5) Bonus Rune glowing floor inlay
    if (tile.bonus && !isLocked) {
      const rdef = RUNE_META[tile.bonus];
      if (rdef) {
        const pulse = 0.65 + 0.35 * Math.sin(t * 3.2 + tile.q);
        const rg = ctx.createRadialGradient(cx, cy, 2, cx, cy, r * 0.74);
        rg.addColorStop(0, hexToRgba(rdef.color, 0.44 * pulse));
        rg.addColorStop(0.62, hexToRgba(rdef.color, 0.14 * pulse));
        rg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 0.74, r * 0.74 * ISO_Y_SCALE, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = hexToRgba(rdef.color, 0.88);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(cx, cy, r * 0.46, r * 0.46 * ISO_Y_SCALE, 0, 0, Math.PI * 2);
        ctx.stroke();

        if (!this.engine.getTowerAt(tile.q, tile.r)) {
          ctx.fillStyle = rdef.color;
          ctx.font = `800 ${Math.max(10, Math.round(this.hexSize * 0.23))}px Inter, system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(rdef.label, cx, cy + 0.5);
        }
      }
    }

    // 6) Locked tile unlock cost badge
    if (isLocked) {
      const cost = this.engine.getHexUnlockCost(tile);
      const canAfford = this.engine.gold >= cost;
      const alpha = isHovered ? 0.98 : canAfford ? 0.85 : 0.56;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = 'rgba(10, 16, 26, 0.82)';
      ctx.strokeStyle = canAfford ? '#f5b942' : '#64748b';
      ctx.lineWidth = isHovered ? 1.8 : 1.1;
      const bw = Math.max(36, this.hexSize * 0.74);
      const bh = 18;
      this.roundRect(ctx, cx - bw / 2, cy + r * 0.22, bw, bh, 9);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = canAfford ? '#fde68a' : '#cbd5e1';
      ctx.font = '800 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${cost}g`, cx, cy + r * 0.22 + bh / 2 + 0.5);
      ctx.restore();
    }

    // 7) Hover / selected / merge highlight
    const tower = this.engine.getTowerAt(tile.q, tile.r);
    const isSelected = tower && tower.id === this.engine.selectedTowerId;

    if (isSelected) {
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2.8;
      this.tracePoly(ctx, pts);
      ctx.stroke();
    } else if (isHovered && tile.type === 'build') {
      const drag = this.engine.dragState;
      const dragTower = drag && drag.source === 'tower' ? this.engine.getTowerById(drag.towerId) : null;
      let col = 'rgba(255,255,255,0.68)';
      if (dragTower && tower && this.engine.canMerge(dragTower, tower)) {
        col = '#4ef0b8';
      } else if (isLocked) {
        col = '#f5b942';
      } else if (!tower && this.engine.selectedTool) {
        const def = TOWER_TYPES[this.engine.selectedTool];
        col = def ? def.color : '#fff';
      }
      ctx.fillStyle = hexToRgba(col, 0.16);
      this.tracePoly(ctx, pts);
      ctx.fill();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }
  }

  drawTileSurfaceDetail(ctx, tile, cx, cy, r, pal) {
    const h = hash2(tile.q * 3.1, tile.r * 5.7);
    if (pal.propKind === 'forest') {
      ctx.strokeStyle = 'rgba(134, 239, 172, 0.28)';
      ctx.lineWidth = 1.2;
      const gx = cx + (h - 0.5) * r * 0.68;
      const gy = cy + (hash2(tile.r, tile.q) - 0.5) * r * 0.34;
      ctx.beginPath();
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx - 3, gy - 5);
      ctx.moveTo(gx, gy);
      ctx.lineTo(gx + 2, gy - 6);
      ctx.stroke();
    } else if (pal.propKind === 'volcanic') {
      if (h > 0.32) {
        ctx.strokeStyle = 'rgba(255, 114, 52, 0.32)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(cx - r * 0.44, cy - r * 0.12);
        ctx.lineTo(cx - r * 0.08, cy + r * 0.06);
        ctx.lineTo(cx + r * 0.32, cy - r * 0.08);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = 'rgba(165, 180, 252, 0.26)';
      ctx.beginPath();
      ctx.arc(cx + (h - 0.5) * r * 0.65, cy + (hash2(tile.r, tile.q) - 0.5) * r * 0.3, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ==================== PATH ENERGY CONDUIT ====================

  drawPathsOverlay(ctx, pal, t) {
    for (const path of this.engine.layout.paths) {
      if (!path.worldPoints || path.worldPoints.length < 2) continue;
      const active = this.engine.wave === 0 ? path.unlockWave <= 1 : this.engine.wave >= path.unlockWave;
      const pts = path.worldPoints.map((wp) => {
        const p = this.worldToScreen(wp.x, wp.y);
        return { x: p.x, y: p.y + 5 };
      });

      ctx.save();
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Carved recessed dark stone channel
      ctx.strokeStyle = 'rgba(4, 8, 16, 0.58)';
      ctx.lineWidth = Math.max(10, this.hexSize * 0.25);
      this.tracePolyline(ctx, pts);
      ctx.stroke();

      // Soft energy glow wash
      ctx.strokeStyle = hexToRgba(pal.pathGlow, active ? 0.26 : 0.10);
      ctx.lineWidth = Math.max(5.5, this.hexSize * 0.13);
      this.tracePolyline(ctx, pts);
      ctx.stroke();

      // Crisp inner conduit beam
      ctx.strokeStyle = hexToRgba(pal.pathGlow, active ? 0.66 : 0.22);
      ctx.lineWidth = 2;
      this.tracePolyline(ctx, pts);
      ctx.stroke();

      // Animated directional chevrons flowing portal -> citadel
      if (active) {
        const speed = 0.58;
        const step = 1.15;
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          const frac = ((t * speed + i * 0.37) % step) / step;
          const mx = a.x + (b.x - a.x) * frac;
          const my = a.y + (b.y - a.y) * frac;
          const alpha = Math.sin(frac * Math.PI) * 0.88;

          ctx.save();
          ctx.translate(mx, my);
          ctx.rotate(ang);
          ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.85);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-4, -3.5);
          ctx.lineTo(2, 0);
          ctx.lineTo(-4, 3.5);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  // ==================== GROUND DECALS ====================

  drawDecals(ctx) {
    for (const d of this.engine.decals) {
      const p = this.worldToScreen(d.wx, d.wy);
      const alpha = clamp(d.timer / d.maxTimer, 0, 1);
      const rad = d.radius * this.hexSize * 0.92;

      ctx.save();
      ctx.translate(p.x, p.y + 4);
      ctx.scale(1, ISO_Y_SCALE);
      if (d.kind === 'scorch') {
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rad);
        g.addColorStop(0, `rgba(20, 8, 4, ${(alpha * 0.72).toFixed(3)})`);
        g.addColorStop(0.55, `rgba(255, 102, 42, ${(alpha * 0.36).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const g = ctx.createRadialGradient(0, 0, 2, 0, 0, rad);
        g.addColorStop(0, `rgba(180, 245, 255, ${(alpha * 0.52).toFixed(3)})`);
        g.addColorStop(0.6, `rgba(56, 217, 255, ${(alpha * 0.24).toFixed(3)})`);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // ==================== SYNERGY LINKS & RANGE ====================

  drawSynergyLinks(ctx, t) {
    const towers = this.engine.towers;
    if (towers.length < 2) return;
    ctx.save();
    for (let i = 0; i < towers.length; i++) {
      const a = towers[i];
      for (let j = i + 1; j < towers.length; j++) {
        const b = towers[j];
        const dq = a.q - b.q;
        const dr = a.r - b.r;
        const dist = (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
        if (dist !== 1) continue;

        const pa = this.worldToScreen(a.wx, a.wy);
        const pb = this.worldToScreen(b.wx, b.wy);
        const same = a.type === b.type;
        const col = same ? TOWER_TYPES[a.type].color : '#a5f3fc';
        const pulse = 0.26 + 0.16 * Math.sin(t * 4 + i + j);

        ctx.strokeStyle = hexToRgba(col, pulse);
        ctx.lineWidth = same ? 2.2 : 1.3;
        ctx.setLineDash(same ? [5, 5] : [3, 6]);
        ctx.beginPath();
        ctx.moveTo(pa.x, pa.y - 3);
        ctx.lineTo(pb.x, pb.y - 3);
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawRangeIndicator(ctx, t) {
    let cx = 0;
    let cy = 0;
    let rangeWorld = 0;
    let col = '#66d9ff';

    const sel = this.engine.selectedTowerId ? this.engine.getTowerById(this.engine.selectedTowerId) : null;
    if (sel) {
      const p = this.worldToScreen(sel.wx, sel.wy);
      cx = p.x;
      cy = p.y;
      rangeWorld = this.engine.getComputedStats(sel).range;
      col = TOWER_TYPES[sel.type].color;
    } else if (
      this.engine.hoverTile &&
      this.engine.hoverTile.type === 'build' &&
      this.engine.hoverTile.unlocked &&
      !this.engine.getTowerAt(this.engine.hoverTile.q, this.engine.hoverTile.r) &&
      this.engine.selectedTool
    ) {
      const p = this.worldToScreen(this.engine.hoverTile.wx, this.engine.hoverTile.wy);
      const def = TOWER_TYPES[this.engine.selectedTool];
      cx = p.x;
      cy = p.y;
      rangeWorld = def.range;
      col = def.color;
    } else {
      return;
    }

    const rx = rangeWorld * this.hexSize;
    const ry = rx * ISO_Y_SCALE;
    ctx.save();
    const rg = ctx.createRadialGradient(cx, cy, rx * 0.1, cx, cy, rx);
    rg.addColorStop(0, hexToRgba(col, 0.03));
    rg.addColorStop(0.82, hexToRgba(col, 0.11));
    rg.addColorStop(1, hexToRgba(col, 0.22));
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = hexToRgba(col, 0.72);
    ctx.lineWidth = 1.7;
    ctx.setLineDash([7, 6]);
    ctx.lineDashOffset = -t * 22;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // ==================== DEPTH-SORTED WORLD ENTITIES ====================

  drawWorldEntitiesSorted(ctx, pal, t) {
    const items = [];
    const dragTowerId = this.engine.dragState && this.engine.dragState.source === 'tower' && this.engine.dragState.moved
      ? this.engine.dragState.towerId
      : null;

    for (const tile of this.engine.layout.tiles.values()) {
      const p = this.worldToScreen(tile.wx, tile.wy);
      if (tile.type === 'build' && !tile.unlocked) {
        items.push({ y: p.y - 2, kind: 'prop', tile, x: p.x, py: p.y });
      } else if (tile.type === 'portal') {
        items.push({ y: p.y + 4, kind: 'portal', tile, x: p.x, py: p.y + 4 });
      } else if (tile.type === 'core') {
        items.push({ y: p.y + 2, kind: 'core', tile, x: p.x, py: p.y - 3 });
      }
    }

    for (const tw of this.engine.towers) {
      if (tw.id === dragTowerId) continue;
      const p = this.worldToScreen(tw.wx, tw.wy);
      items.push({ y: p.y + 3, kind: 'tower', tower: tw, x: p.x, py: p.y });
    }

    for (const e of this.engine.enemies) {
      if (e.dead) continue;
      const p = this.worldToScreen(e.wx, e.wy);
      items.push({ y: p.y + 8, kind: 'enemy', enemy: e, x: p.x, py: p.y + 4 });
    }

    items.sort((a, b) => a.y - b.y);

    for (const it of items) {
      if (it.kind === 'prop') this.drawLockedBiomeProp(ctx, it.tile, it.x, it.py, pal, t);
      else if (it.kind === 'portal') this.drawPortal(ctx, it.tile, it.x, it.py, t);
      else if (it.kind === 'core') this.drawBastionCore(ctx, it.x, it.py, pal, t);
      else if (it.kind === 'tower') this.drawTower(ctx, it.tower, it.x, it.py, t);
      else if (it.kind === 'enemy') this.drawEnemy(ctx, it.enemy, it.x, it.py, t);
    }
  }

  drawLockedBiomeProp(ctx, tile, x, y, pal, t) {
    const s = this.hexSize * 0.42;
    const h = hash2(tile.q * 7.1, tile.r * 3.9);
    ctx.save();
    ctx.translate(x, y - s * 0.25);

    if (pal.propKind === 'forest') {
      const drawPine = (ox, oy, sc) => {
        ctx.fillStyle = 'rgba(0,0,0,0.34)';
        ctx.beginPath();
        ctx.ellipse(ox + 3, oy + 4, sc * 0.55, sc * 0.26, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#4e342e';
        ctx.fillRect(ox - sc * 0.1, oy - sc * 0.15, sc * 0.2, sc * 0.45);
        for (let k = 0; k < 3; k++) {
          const ty = oy - sc * (0.28 + k * 0.36);
          const tw = sc * (0.64 - k * 0.14);
          const th = sc * 0.56;
          ctx.fillStyle = k === 2 ? '#34d399' : '#10b981';
          ctx.beginPath();
          ctx.moveTo(ox, ty - th);
          ctx.lineTo(ox - tw, ty);
          ctx.lineTo(ox, ty + th * 0.16);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = k === 2 ? '#15803d' : '#065f46';
          ctx.beginPath();
          ctx.moveTo(ox, ty - th);
          ctx.lineTo(ox + tw, ty);
          ctx.lineTo(ox, ty + th * 0.16);
          ctx.closePath();
          ctx.fill();
        }
      };
      drawPine(-s * 0.34, -s * 0.04, s * 0.72);
      drawPine(s * 0.32, s * 0.08, s * 0.58);
    } else if (pal.propKind === 'volcanic') {
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.beginPath();
      ctx.ellipse(0, 4, s * 0.7, s * 0.34, 0, 0, Math.PI * 2);
      ctx.fill();

      const drawSpike = (ox, oy, w, hh, colA, colB) => {
        ctx.fillStyle = colA;
        ctx.beginPath();
        ctx.moveTo(ox, oy - hh);
        ctx.lineTo(ox - w, oy);
        ctx.lineTo(ox, oy + w * 0.35);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = colB;
        ctx.beginPath();
        ctx.moveTo(ox, oy - hh);
        ctx.lineTo(ox + w, oy);
        ctx.lineTo(ox, oy + w * 0.35);
        ctx.closePath();
        ctx.fill();
      };
      drawSpike(-s * 0.22, 0, s * 0.28, s * 1.15, '#ff8a4c', '#b91c1c');
      drawSpike(s * 0.24, 2, s * 0.22, s * 0.85, '#fbbf24', '#ea580c');
    } else {
      const bob = Math.sin(t * 2.2 + h * 6) * 2.5;
      ctx.fillStyle = 'rgba(0,0,0,0.34)';
      ctx.beginPath();
      ctx.ellipse(0, 5, s * 0.55, s * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#818cf8';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.25 + bob);
      ctx.lineTo(-s * 0.3, -s * 0.3 + bob);
      ctx.lineTo(0, s * 0.1 + bob);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#4338ca';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.25 + bob);
      ctx.lineTo(s * 0.3, -s * 0.3 + bob);
      ctx.lineTo(0, s * 0.1 + bob);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#e0e7ff';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.25 + bob);
      ctx.lineTo(-s * 0.14, -s * 0.52 + bob);
      ctx.lineTo(0, -s * 0.32 + bob);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  // ==================== PORTALS ====================

  drawPortal(ctx, tile, x, y, t) {
    const unlockW = tile.unlockWave || 1;
    const active = this.engine.wave === 0 ? unlockW <= 1 : this.engine.wave >= unlockW;
    const s = this.hexSize * 0.52;
    const col = active ? '#ff3b6b' : '#64748b';
    const pulse = 0.78 + 0.22 * Math.sin(t * 4.5 + (tile.portalLane || 0));

    ctx.save();
    ctx.translate(x, y);

    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, s * 1.35);
    g.addColorStop(0, hexToRgba(active ? '#ffd6e0' : '#94a3b8', active ? 0.9 * pulse : 0.35));
    g.addColorStop(0.42, hexToRgba(col, active ? 0.62 * pulse : 0.22));
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, s * 1.28, s * 1.28 * ISO_Y_SCALE, 0, 0, Math.PI * 2);
    ctx.fill();

    if (active) {
      ctx.save();
      ctx.scale(1, ISO_Y_SCALE);
      ctx.rotate(t * 1.6);
      ctx.strokeStyle = 'rgba(255, 190, 210, 0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 7]);
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    for (const dir of [-1, 1]) {
      const px = dir * s * 0.82;
      ctx.fillStyle = '#1e2436';
      ctx.strokeStyle = active ? '#ff6b8b' : '#475569';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px - 4.5, 4);
      ctx.lineTo(px - 3, -s * 0.75);
      ctx.lineTo(px + 3, -s * 0.75);
      ctx.lineTo(px + 4.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = active ? '#ff9db3' : '#64748b';
      ctx.beginPath();
      ctx.arc(px, -s * 0.78, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    if (active) {
      ctx.strokeStyle = hexToRgba('#ff6b8b', 0.75 * pulse);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-s * 0.82, -s * 0.78);
      ctx.quadraticCurveTo(0, -s * 1.28, s * 0.82, -s * 0.78);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '800 9px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`W${unlockW}`, 0, -s * 0.95);
    }

    ctx.restore();
  }

  // ==================== BASTION CITADEL CORE ====================

  drawBastionCore(ctx, x, y, pal, t) {
    const s = this.hexSize * 0.66;
    const hpRatio = clamp(this.engine.coreHp / this.engine.maxCoreHp, 0, 1);
    const hitFlash = this.engine.coreHitFlash > 0.05;
    const coreCol = hitFlash ? '#ff4d6d' : (hpRatio > 0.5 ? '#38e8ff' : hpRatio > 0.25 ? '#fbbf24' : '#ff4d6d');
    const bob = Math.sin(t * 2.8) * 3.5;

    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(0,0,0,0.52)';
    ctx.beginPath();
    ctx.ellipse(0, 6, s * 1.05, s * 0.62, 0, 0, Math.PI * 2);
    ctx.fill();

    const basePts = hexCorners(0, 2, s * 0.95);
    ctx.fillStyle = '#273252';
    this.tracePoly(ctx, basePts);
    ctx.fill();
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#1b233d';
    ctx.fillRect(-s * 0.58, -s * 0.42, s * 1.16, s * 0.52);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-s * 0.58, -s * 0.42, s * 1.16, s * 0.52);

    const corners = [
      [-s * 0.58, -s * 0.48],
      [s * 0.58, -s * 0.48],
      [-s * 0.52, -s * 0.12],
      [s * 0.52, -s * 0.12],
    ];
    for (const [tx, ty] of corners) {
      ctx.fillStyle = '#334155';
      ctx.fillRect(tx - 4.5, ty - 8, 9, 13);
      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.moveTo(tx, ty - 14);
      ctx.lineTo(tx - 5.5, ty - 8);
      ctx.lineTo(tx + 5.5, ty - 8);
      ctx.closePath();
      ctx.fill();
    }

    const cg = ctx.createRadialGradient(0, -s * 0.95 + bob, 2, 0, -s * 0.95 + bob, s * 1.05);
    cg.addColorStop(0, hexToRgba('#ffffff', 0.95));
    cg.addColorStop(0.35, hexToRgba(coreCol, 0.72));
    cg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.arc(0, -s * 0.95 + bob, s * 1.05, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = shade(coreCol, 35);
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.65 + bob);
    ctx.lineTo(-s * 0.34, -s * 0.95 + bob);
    ctx.lineTo(0, -s * 0.38 + bob);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = coreCol;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.65 + bob);
    ctx.lineTo(s * 0.34, -s * 0.95 + bob);
    ctx.lineTo(0, -s * 0.38 + bob);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -s * 1.65 + bob);
    ctx.lineTo(-s * 0.34, -s * 0.95 + bob);
    ctx.lineTo(0, -s * 0.38 + bob);
    ctx.lineTo(s * 0.34, -s * 0.95 + bob);
    ctx.closePath();
    ctx.stroke();

    const hpText = `${this.engine.coreHp}/${this.engine.maxCoreHp}`;
    ctx.fillStyle = 'rgba(8, 13, 24, 0.88)';
    ctx.strokeStyle = coreCol;
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, -26, s * 0.26, 52, 17, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(hpText, 0, s * 0.26 + 9);

    ctx.restore();
  }

  // ==================== 2.5D ARCHITECTURAL TOWERS ====================

  drawTower(ctx, tower, x, y, t, alpha = 1) {
    const def = TOWER_TYPES[tower.type];
    const s = this.hexSize * 0.56;
    const popScale = 1 + (tower.spawnAnim || 0) * 0.22 + (tower.mergeAnim || 0) * 0.28;
    const tierScale = (1 + Math.min(5, tower.level - 1) * 0.055) * popScale;
    const recoil = tower.recoil > 0 ? Math.sin(tower.recoil * Math.PI) * 5.5 : 0;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);

    // 1) Contact shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
    ctx.beginPath();
    ctx.ellipse(2, 6, s * 0.92 * tierScale, s * 0.52 * tierScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2) Tier 3+ elemental ground aura
    if (tower.level >= 3) {
      const aura = ctx.createRadialGradient(0, 1, 2, 0, 1, s * 1.15);
      aura.addColorStop(0, hexToRgba(def.color, 0.34));
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(0, 1, s * 1.15, s * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3) Armored 3D pedestal
    const pedW = s * 0.84 * tierScale;
    const pedH = s * 0.46 * tierScale;
    const pedElev = s * 0.26;

    const sideG = ctx.createLinearGradient(-pedW, 0, pedW, 0);
    sideG.addColorStop(0, '#3b4a63');
    sideG.addColorStop(0.5, '#1e293b');
    sideG.addColorStop(1, '#0f172a');
    ctx.fillStyle = sideG;
    ctx.beginPath();
    ctx.ellipse(0, 3, pedW, pedH, 0, 0, Math.PI);
    ctx.lineTo(-pedW, -pedElev);
    ctx.ellipse(0, -pedElev, pedW, pedH, 0, Math.PI, 0, true);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.62)';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    const topG = ctx.createLinearGradient(-pedW, -pedElev - pedH, pedW, -pedElev + pedH);
    topG.addColorStop(0, '#526480');
    topG.addColorStop(1, '#1e293b');
    ctx.fillStyle = topG;
    ctx.beginPath();
    ctx.ellipse(0, -pedElev, pedW, pedH, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = tower.level >= 4 ? '#fde68a' : def.color;
    ctx.lineWidth = tower.level >= 4 ? 2.2 : 1.7;
    ctx.stroke();

    // 4) Specific sculptural turret
    ctx.save();
    ctx.translate(0, -pedElev - 3);
    const sc = tierScale;

    if (tower.type === 'sentinel') {
      ctx.save();
      ctx.rotate(tower.angle || 0);
      const rx = -recoil;

      for (const by of [-4.2 * sc, 4.2 * sc]) {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(rx + 2, by - 2.3 * sc, s * 0.94 * sc, 4.6 * sc);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(rx + 3, by - 1.5 * sc, s * 0.82 * sc, 2.2 * sc);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(rx + s * 0.78 * sc, by - 2.1 * sc, 4.5 * sc, 4.2 * sc);
      }

      const hullG = ctx.createLinearGradient(-s * 0.45, -s * 0.4, s * 0.45, s * 0.4);
      hullG.addColorStop(0, '#64748b');
      hullG.addColorStop(1, '#1e293b');
      ctx.fillStyle = hullG;
      ctx.strokeStyle = '#f5b942';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(rx - s * 0.48 * sc, -s * 0.3 * sc);
      ctx.lineTo(rx + s * 0.25 * sc, -s * 0.4 * sc);
      ctx.lineTo(rx + s * 0.5 * sc, 0);
      ctx.lineTo(rx + s * 0.25 * sc, s * 0.4 * sc);
      ctx.lineTo(rx - s * 0.48 * sc, s * 0.3 * sc);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.arc(rx - 1, 0, 4.2 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (tower.type === 'pyre') {
      const ang = tower.angle || 0;
      const aimX = Math.cos(ang) * 3.5;
      const aimY = Math.sin(ang) * 2.2;
      const tilt = Math.cos(ang) * 0.28;

      ctx.fillStyle = '#3b1d20';
      ctx.strokeStyle = '#ff6a3d';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.56 * sc, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.save();
      ctx.translate(aimX, aimY + recoil * 0.65);
      ctx.rotate(tilt);
      const barG = ctx.createLinearGradient(-s * 0.36, 0, s * 0.36, 0);
      barG.addColorStop(0, '#5e343a');
      barG.addColorStop(0.5, '#2b1518');
      barG.addColorStop(1, '#12080a');
      ctx.fillStyle = barG;
      ctx.strokeStyle = '#ff9a5c';
      ctx.lineWidth = 1.7;
      this.roundRect(ctx, -s * 0.34 * sc, -s * 1.05 * sc, s * 0.68 * sc, s * 1.0 * sc, 5);
      ctx.fill();
      ctx.stroke();

      const glowG = ctx.createRadialGradient(0, -s * 0.96 * sc, 1, 0, -s * 0.96 * sc, s * 0.34 * sc);
      glowG.addColorStop(0, '#fff7cc');
      glowG.addColorStop(0.5, '#ff7a29');
      glowG.addColorStop(1, '#991b1b');
      ctx.fillStyle = glowG;
      ctx.beginPath();
      ctx.ellipse(0, -s * 0.96 * sc, s * 0.26 * sc, s * 0.14 * sc, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (tower.type === 'glacier') {
      const bob = Math.sin(t * 3.4 + (tower.id || 0)) * 2.6;

      const hg = ctx.createRadialGradient(0, -s * 0.65 + bob, 2, 0, -s * 0.65 + bob, s * 0.95);
      hg.addColorStop(0, 'rgba(186, 248, 255, 0.55)');
      hg.addColorStop(1, 'rgba(56, 217, 255, 0)');
      ctx.fillStyle = hg;
      ctx.beginPath();
      ctx.arc(0, -s * 0.65 + bob, s * 0.95, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#bef8ff';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.48 * sc + bob);
      ctx.lineTo(-s * 0.42 * sc, -s * 0.38 * sc + bob);
      ctx.lineTo(0, s * 0.06 * sc + bob);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#0891b2';
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.48 * sc + bob);
      ctx.lineTo(s * 0.42 * sc, -s * 0.38 * sc + bob);
      ctx.lineTo(0, s * 0.06 * sc + bob);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(0, -s * 1.48 * sc + bob);
      ctx.lineTo(-s * 0.42 * sc, -s * 0.38 * sc + bob);
      ctx.lineTo(0, s * 0.06 * sc + bob);
      ctx.lineTo(s * 0.42 * sc, -s * 0.38 * sc + bob);
      ctx.closePath();
      ctx.stroke();

      for (let i = 0; i < 2; i++) {
        const a = t * 2.6 + i * Math.PI + (tower.id || 0);
        const ox = Math.cos(a) * s * 0.72 * sc;
        const oy = -s * 0.55 + Math.sin(a) * s * 0.26 * sc;
        ctx.fillStyle = '#e0faff';
        ctx.beginPath();
        ctx.moveTo(ox, oy - 5);
        ctx.lineTo(ox + 3.2, oy);
        ctx.lineTo(ox, oy + 5);
        ctx.lineTo(ox - 3.2, oy);
        ctx.closePath();
        ctx.fill();
      }
    } else if (tower.type === 'volt') {
      ctx.fillStyle = '#334155';
      ctx.fillRect(-3.5 * sc, -s * 1.12 * sc, 7 * sc, s * 1.12 * sc);

      for (let k = 0; k < 3; k++) {
        const cy = -s * (0.24 + k * 0.28) * sc;
        const cw = s * (0.52 - k * 0.09) * sc;
        ctx.fillStyle = k % 2 === 0 ? '#7c3aed' : '#9333ea';
        ctx.strokeStyle = '#e9d5ff';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.ellipse(0, cy, cw, cw * 0.38, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      const oy = -s * 1.24 * sc;
      const pulse = 1 + 0.14 * Math.sin(t * 10 + (tower.id || 0));
      const og = ctx.createRadialGradient(0, oy, 1, 0, oy, s * 0.55 * sc * pulse);
      og.addColorStop(0, '#ffffff');
      og.addColorStop(0.42, '#c084fc');
      og.addColorStop(1, 'rgba(176, 108, 255, 0)');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.arc(0, oy, s * 0.55 * sc * pulse, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f5f3ff';
      ctx.beginPath();
      ctx.arc(0, oy, 5.2 * sc, 0, Math.PI * 2);
      ctx.fill();
    } else if (tower.type === 'prism') {
      const bob = Math.sin(t * 3 + (tower.id || 0)) * 2.2;
      ctx.strokeStyle = '#a7f3d0';
      ctx.lineWidth = 2.6 * sc;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-s * 0.42 * sc, 0);
      ctx.quadraticCurveTo(-s * 0.72 * sc, -s * 0.58 * sc, -s * 0.36 * sc, -s * 1.02 * sc);
      ctx.moveTo(s * 0.42 * sc, 0);
      ctx.quadraticCurveTo(s * 0.72 * sc, -s * 0.58 * sc, s * 0.36 * sc, -s * 1.02 * sc);
      ctx.stroke();

      const gy = -s * 0.85 * sc + bob;
      const gg = ctx.createRadialGradient(0, gy, 1, 0, gy, s * 0.72 * sc);
      gg.addColorStop(0, '#ffffff');
      gg.addColorStop(0.4, 'rgba(52, 245, 168, 0.72)');
      gg.addColorStop(1, 'rgba(52, 245, 168, 0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(0, gy, s * 0.72 * sc, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#34f5a8';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(0, gy - s * 0.48 * sc);
      ctx.lineTo(s * 0.32 * sc, gy);
      ctx.lineTo(0, gy + s * 0.48 * sc);
      ctx.lineTo(-s * 0.32 * sc, gy);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    this.drawTowerLevelBadge(ctx, tower, def.color);
    ctx.restore();
  }

  drawTowerLevelBadge(ctx, tower, color) {
    const by = 11;
    if (tower.level <= 5) {
      const count = tower.level;
      const spacing = 6.2;
      const startX = -((count - 1) * spacing) / 2;
      const bw = Math.max(18, count * spacing + 10);

      ctx.fillStyle = 'rgba(7, 11, 20, 0.86)';
      ctx.strokeStyle = 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 1;
      this.roundRect(ctx, -bw / 2, by - 5.5, bw, 11, 5.5);
      ctx.fill();
      ctx.stroke();

      for (let i = 0; i < count; i++) {
        ctx.fillStyle = tower.level >= 4 ? '#fde68a' : color;
        ctx.beginPath();
        ctx.arc(startX + i * spacing, by, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = 'rgba(24, 16, 4, 0.92)';
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 1.5;
      this.roundRect(ctx, -16, by - 7.5, 32, 15, 7.5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde68a';
      ctx.font = '800 10px Inter, system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`★${tower.level}`, 0, by + 0.5);
    }
  }

  // ==================== CRISP SILHOUETTE ENEMIES ====================

  drawEnemy(ctx, e, x, y, t) {
    const def = e.def || ENEMY_TYPES[e.type];
    const isBoss = !!def.isBoss;
    const baseR = (def.radius || 0.25) * this.hexSize * (isBoss ? 1.25 : 1.15);
    const r = clamp(baseR, 8, 34);
    const bob = Math.sin(t * (isBoss ? 4.2 : 8.2) + e.id * 1.7) * (isBoss ? 2.4 : 1.8);
    const hitFlash = e.hitFlash > 0.08;
    const bodyCol = hitFlash ? '#ffffff' : def.color;
    const darkCol = hitFlash ? '#e2e8f0' : shade(def.color, -58);

    ctx.save();
    ctx.translate(x, y);

    // Contact ground shadow
    ctx.fillStyle = 'rgba(0, 0, 0, 0.56)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.42, r * 0.95, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();

    // Boss menacing aura
    if (isBoss) {
      const ba = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 1.85);
      ba.addColorStop(0, hexToRgba(def.color, 0.48));
      ba.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ba;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.85, r * 1.08, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.save();
    ctx.translate(0, -r * 0.42 + bob);

    if (e.type === 'scout') {
      ctx.save();
      ctx.rotate(e.angle || 0);
      ctx.fillStyle = bodyCol;
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(r * 1.25, 0);
      ctx.lineTo(-r * 0.85, -r * 0.78);
      ctx.lineTo(-r * 0.35, 0);
      ctx.lineTo(-r * 0.85, r * 0.78);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fffbeb';
      ctx.beginPath();
      ctx.arc(r * 0.25, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else if (e.type === 'armored') {
      ctx.fillStyle = darkCol;
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 2.4;
      this.roundRect(ctx, -r * 0.95, -r * 0.85, r * 1.9, r * 1.7, 5);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = bodyCol;
      this.roundRect(ctx, -r * 0.68, -r * 0.62, r * 1.36, r * 1.05, 4);
      ctx.fill();

      ctx.fillStyle = '#ff4d6d';
      ctx.fillRect(-r * 0.42, -r * 0.22, r * 0.84, r * 0.26);
    } else if (e.type === 'swarm') {
      const flap = Math.sin(t * 28 + e.id) * r * 0.35;
      ctx.fillStyle = 'rgba(255, 220, 240, 0.55)';
      ctx.beginPath();
      ctx.ellipse(-r * 0.55, -r * 0.35 + flap, r * 0.58, r * 0.26, -0.45, 0, Math.PI * 2);
      ctx.ellipse(r * 0.55, -r * 0.35 - flap, r * 0.58, r * 0.26, 0.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = bodyCol;
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (e.type === 'healer') {
      ctx.fillStyle = darkCol;
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 0.9, r * 0.75);
      ctx.lineTo(-r * 0.9, r * 0.75);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ecfdf5';
      ctx.fillRect(-r * 0.16, -r * 0.38, r * 0.32, r * 0.86);
      ctx.fillRect(-r * 0.42, -r * 0.1, r * 0.84, r * 0.32);
    } else if (e.type === 'shielded') {
      ctx.fillStyle = darkCol;
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.lineTo(r * 0.52, 0);
      ctx.lineTo(0, r * 0.62);
      ctx.lineTo(-r * 0.52, 0);
      ctx.closePath();
      ctx.fill();
    } else if (isBoss) {
      ctx.fillStyle = darkCol;
      ctx.strokeStyle = '#05070e';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
        const rad = i % 2 === 0 ? r * 1.12 : r * 0.92;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = bodyCol;
      ctx.beginPath();
      ctx.arc(0, -r * 0.05, r * 0.68, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-r * 0.58, -r * 0.62);
      ctx.lineTo(-r * 0.72, -r * 1.25);
      ctx.lineTo(-r * 0.18, -r * 0.84);
      ctx.lineTo(0, -r * 1.38);
      ctx.lineTo(r * 0.18, -r * 0.84);
      ctx.lineTo(r * 0.72, -r * 1.25);
      ctx.lineTo(r * 0.58, -r * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.arc(-r * 0.28, -r * 0.1, r * 0.16, 0, Math.PI * 2);
      ctx.arc(r * 0.28, -r * 0.1, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = bodyCol;
      ctx.strokeStyle = '#070b14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.86, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.55);
      ctx.lineTo(-r * 0.78, -r * 1.08);
      ctx.lineTo(-r * 0.15, -r * 0.75);
      ctx.moveTo(r * 0.45, -r * 0.55);
      ctx.lineTo(r * 0.78, -r * 1.08);
      ctx.lineTo(r * 0.15, -r * 0.75);
      ctx.fill();

      ctx.fillStyle = '#fff5d6';
      ctx.beginPath();
      ctx.arc(-r * 0.25, -r * 0.08, r * 0.15, 0, Math.PI * 2);
      ctx.arc(r * 0.25, -r * 0.08, r * 0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Crisp translucent energy shield bubble
    if (e.shield > 0) {
      ctx.strokeStyle = 'rgba(103, 232, 249, 0.92)';
      ctx.fillStyle = 'rgba(56, 217, 255, 0.14)';
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    if (e.slowTimer > 0) {
      ctx.strokeStyle = '#67e8f9';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.08, t * 2, t * 2 + Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (e.burnTimer > 0) {
      ctx.fillStyle = '#ff9436';
      ctx.beginPath();
      ctx.arc(Math.sin(t * 14 + e.id) * r * 0.4, -r * 0.95, 3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    const bw = isBoss ? Math.max(48, r * 2.4) : Math.max(24, r * 2.0);
    const bh = isBoss ? 6 : 4;
    const by = -r * 1.65 - (isBoss ? 10 : 4);
    const hpR = clamp(e.hp / e.maxHp, 0, 1);

    ctx.fillStyle = 'rgba(5, 8, 16, 0.85)';
    ctx.fillRect(-bw / 2 - 1, by - 1, bw + 2, bh + 2);
    ctx.fillStyle = hpR > 0.5 ? '#22c55e' : hpR > 0.25 ? '#f59e0b' : '#ef4444';
    ctx.fillRect(-bw / 2, by, bw * hpR, bh);

    if (e.maxShield > 0 && e.shield > 0) {
      const shR = clamp(e.shield / e.maxShield, 0, 1);
      ctx.fillStyle = '#38d9ff';
      ctx.fillRect(-bw / 2, by - 3, bw * shR, 2);
    }

    ctx.restore();
  }

  // ==================== PROJECTILES, BEAMS, LIGHTNINGS, RINGS, MUZZLES ====================

  drawRings(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const rg of this.engine.rings) {
      const p = this.worldToScreen(rg.wx, rg.wy);
      const a = clamp(rg.timer / rg.maxTimer, 0, 1);
      const rad = (rg.r0 + (rg.r1 - rg.r0) * (1 - a)) * this.hexSize;
      ctx.strokeStyle = hexToRgba(rg.color, a * 0.9);
      ctx.lineWidth = 3 * a + 0.8;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y - 2, rad, rad * ISO_Y_SCALE, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawBeams(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const b of this.engine.beams) {
      const alpha = clamp(b.timer / b.maxTimer, 0, 1);
      const a = this.worldToScreen(b.x1, b.y1);
      const c = this.worldToScreen(b.x2, b.y2);

      ctx.strokeStyle = hexToRgba(b.color, alpha * 0.45);
      ctx.lineWidth = (b.width || 4) * 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.95);
      ctx.lineWidth = Math.max(2.2, (b.width || 4) * 0.65);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();

      const fg = ctx.createRadialGradient(c.x, c.y, 1, c.x, c.y, 15);
      fg.addColorStop(0, `rgba(255,255,255,${alpha})`);
      fg.addColorStop(0.5, hexToRgba(b.color, alpha * 0.72));
      fg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(c.x, c.y, 15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawLightnings(ctx, t) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this.engine.lightnings) {
      if (!l.points || l.points.length < 2) continue;
      const alpha = clamp(l.timer / l.maxTimer, 0, 1);
      const pts = [];
      for (let i = 0; i < l.points.length - 1; i++) {
        const a = this.worldToScreen(l.points[i].x, l.points[i].y);
        const c = this.worldToScreen(l.points[i + 1].x, l.points[i + 1].y);
        if (i === 0) pts.push(a);
        const segs = 4;
        for (let k = 1; k < segs; k++) {
          const f = k / segs;
          const jit = (hash2(i * 19 + k * 7, Math.floor(t * 45)) - 0.5) * 16;
          pts.push({
            x: a.x + (c.x - a.x) * f + jit,
            y: a.y + (c.y - a.y) * f + jit * 0.6,
          });
        }
        pts.push(c);
      }

      ctx.strokeStyle = hexToRgba(l.color, alpha * 0.68);
      ctx.lineWidth = 6.5;
      ctx.lineJoin = 'round';
      this.tracePolyline(ctx, pts);
      ctx.stroke();

      ctx.strokeStyle = hexToRgba('#ffffff', alpha * 0.96);
      ctx.lineWidth = 2;
      this.tracePolyline(ctx, pts);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawProjectiles(ctx) {
    ctx.save();
    for (const p of this.engine.projectiles) {
      const pos = this.worldToScreen(p.wx, p.wy);
      const frac = p.initDist > 0 ? clamp(p.traveled / p.initDist, 0, 1) : 0;
      const zWorld = p.arcH ? Math.sin(frac * Math.PI) * p.arcH : 0;
      const lift = zWorld * this.hexSize;

      if (lift > 2) {
        ctx.fillStyle = 'rgba(0,0,0,0.38)';
        ctx.beginPath();
        ctx.ellipse(pos.x, pos.y + 4, 5.2, 2.8, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      if (p.trail && p.trail.length > 1) {
        for (let i = 0; i < p.trail.length - 1; i++) {
          const t0 = this.worldToScreen(p.trail[i].x, p.trail[i].y);
          const t1 = this.worldToScreen(p.trail[i + 1].x, p.trail[i + 1].y);
          const z0 = (p.trail[i].z || 0) * this.hexSize;
          const z1 = (p.trail[i + 1].z || 0) * this.hexSize;
          const tf = (i + 1) / p.trail.length;
          ctx.strokeStyle = hexToRgba(p.color, tf * 0.75);
          ctx.lineWidth = (p.type === 'pyre' ? 5.6 : 3.2) * tf;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(t0.x, t0.y - z0);
          ctx.lineTo(t1.x, t1.y - z1);
          ctx.stroke();
        }
      }

      const py = pos.y - lift;
      const rad = p.type === 'pyre' ? 6.2 : 4.2;
      const g = ctx.createRadialGradient(pos.x, py, 0.5, pos.x, py, rad * 2.5);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.35, p.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(pos.x, py, rad * 2.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pos.x, py, rad * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawMuzzleFlashes(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.engine.muzzles) {
      const p = this.worldToScreen(m.wx, m.wy);
      const a = clamp(m.timer / m.maxTimer, 0, 1);
      const r = (m.size || 0.25) * this.hexSize * (1.2 + (1 - a) * 0.7);
      const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
      g.addColorStop(0, `rgba(255,255,255,${a})`);
      g.addColorStop(0.45, hexToRgba(m.color, a * 0.85));
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  drawParticles(ctx) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const pt of this.engine.particles) {
      const p = this.worldToScreen(pt.wx, pt.wy);
      const a = clamp(pt.timer / pt.maxTimer, 0, 1);
      const sz = (pt.size || 3) * (0.45 + 0.65 * a);
      ctx.fillStyle = hexToRgba(pt.color, a * 0.92);
      ctx.beginPath();
      ctx.arc(p.x, p.y - 6, sz, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // ==================== DRAG GHOST & FLOATERS ====================

  drawDragGhost(ctx, t) {
    const drag = this.engine.dragState;
    if (!drag || !drag.moved) return;

    const p = this.worldToScreen(drag.wx, drag.wy);
    let ghostTower = null;
    if (drag.source === 'tower') {
      ghostTower = this.engine.getTowerById(drag.towerId);
      if (!ghostTower) return;
      // Highlight matching merge targets
      for (const other of this.engine.towers) {
        if (this.engine.canMerge(ghostTower, other)) {
          const op = this.worldToScreen(other.wx, other.wy);
          const pulse = 0.65 + 0.35 * Math.sin(t * 10);
          const pts = hexCorners(op.x, op.y, this.hexSize * 0.96);
          ctx.save();
          ctx.fillStyle = hexToRgba('#34f5a8', 0.26 * pulse);
          ctx.strokeStyle = '#34f5a8';
          ctx.lineWidth = 3;
          this.tracePoly(ctx, pts);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }
    } else {
      ghostTower = { id: 0, type: drag.towerType, level: 1, angle: 0, recoil: 0, spawnAnim: 0, mergeAnim: 0 };
    }

    const def = TOWER_TYPES[ghostTower.type];
    this.drawTower(ctx, ghostTower, p.x, p.y - 10, t, 0.88);
    ctx.save();
    ctx.strokeStyle = def.color;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.arc(p.x, p.y - 10, this.hexSize * 0.56, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  drawFloaters(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const ft of this.engine.floaters) {
      const p = this.worldToScreen(ft.wx, ft.wy);
      const a = clamp(ft.timer / ft.maxTimer, 0, 1);
      ctx.globalAlpha = Math.min(1, a * 1.4);
      const px = Math.round(13 * (ft.scale || 1));
      ctx.font = `900 ${px}px Inter, system-ui, sans-serif`;
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = 'rgba(6, 10, 18, 0.92)';
      ctx.strokeText(ft.text, p.x, p.y - 14);
      ctx.fillStyle = ft.color || '#ffffff';
      ctx.fillText(ft.text, p.x, p.y - 14);
    }
    ctx.restore();
  }

  drawOnboardingCallout(ctx, t) {
    const step = this.engine.onboardingStep;
    if (step >= 3 || this.engine.wave > 2) return;

    let msg = '';
    let target = null;
    if (step === 0) {
      msg = 'Click a glowing hex to place your first Sentinel Tower';
      target = [...this.engine.layout.tiles.values()].find(
        (tl) => tl.type === 'build' && tl.unlocked && !this.engine.getTowerAt(tl.q, tl.r)
      );
    } else if (step === 1) {
      msg = 'Build a 2nd Sentinel & drag them together to MERGE into Level 2!';
    } else if (step === 2) {
      msg = 'Nice! Hit Start Wave (Space) to defend the Citadel';
    }
    if (!msg) return;

    if (target) {
      const p = this.worldToScreen(target.wx, target.wy);
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      const pts = hexCorners(p.x, p.y, this.hexSize * (0.92 + pulse * 0.06));
      ctx.save();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 3;
      this.tracePoly(ctx, pts);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    const y = this.height < 520 ? 52 : 66;
    ctx.font = '700 12.5px Inter, system-ui, sans-serif';
    const tw = ctx.measureText(msg).width + 32;
    ctx.fillStyle = 'rgba(10, 18, 34, 0.92)';
    ctx.strokeStyle = 'rgba(251, 191, 36, 0.72)';
    ctx.lineWidth = 1.5;
    this.roundRect(ctx, this.width / 2 - tw / 2, y, tw, 30, 15);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#fef3c7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(msg, this.width / 2, y + 15.5);
    ctx.restore();
  }

  // ==================== FOREGROUND ATMOSPHERE, BOSS & ANNOUNCEMENT ====================

  drawAtmosphericForeground(ctx, pal, t) {
    const w = this.width;
    const h = this.height;

    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      const mx = (((m.x + t * m.vx) % 1) + 1) % 1 * w;
      const my = (((m.y - t * m.vy) % 1) + 1) % 1 * h;
      const a = 0.16 + 0.28 * (0.5 + 0.5 * Math.sin(t * 2.8 + m.phase));
      ctx.fillStyle = hexToRgba(pal.veinColor, a);
      ctx.beginPath();
      ctx.arc(mx, my, m.size, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    const vig = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.36, w / 2, h / 2, Math.max(w, h) * 0.74);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(2, 5, 12, 0.46)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, w, h);
  }

  drawBossBanner(ctx) {
    const boss = this.engine.enemies.find((e) => e.def && e.def.isBoss && !e.dead);
    if (!boss) return;

    const w = Math.min(340, this.width - 180);
    const x = (this.width - w) / 2;
    const y = this.height < 520 ? 40 : 48;
    const ratio = clamp(boss.hp / boss.maxHp, 0, 1);

    ctx.save();
    ctx.fillStyle = 'rgba(14, 10, 20, 0.90)';
    ctx.strokeStyle = 'rgba(255, 77, 109, 0.85)';
    ctx.lineWidth = 1.4;
    this.roundRect(ctx, x, y, w, 28, 9);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#ffe4e6';
    ctx.font = '800 10.5px Inter, system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`BOSS • ${boss.def.name}`, x + 11, y + 11);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#fda4af';
    ctx.fillText(`${fmtNum(boss.hp)} / ${fmtNum(boss.maxHp)}`, x + w - 11, y + 11);

    const bx = x + 11;
    const by = y + 17;
    const bw = w - 22;
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    this.roundRect(ctx, bx, by, bw, 6.5, 3.5);
    ctx.fill();

    const bg = ctx.createLinearGradient(bx, by, bx + bw, by);
    bg.addColorStop(0, '#ff4d6d');
    bg.addColorStop(1, '#fb923c');
    ctx.fillStyle = bg;
    this.roundRect(ctx, bx, by, Math.max(4, bw * ratio), 6.5, 3.5);
    ctx.fill();

    ctx.restore();
  }

  drawAnnouncement(ctx) {
    const ann = this.engine.announcement;
    if (!ann || ann.timer <= 0) return;
    const fadeIn = clamp((ann.maxTimer - ann.timer) / 0.25, 0, 1);
    const fadeOut = clamp(ann.timer / 0.45, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);

    ctx.save();
    ctx.globalAlpha = alpha;
    const cy = this.height * 0.24;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '900 24px Inter, system-ui, sans-serif';
    ctx.lineWidth = 5;
    ctx.strokeStyle = 'rgba(5, 8, 16, 0.9)';
    ctx.strokeText(ann.title, this.width / 2, cy);
    ctx.fillStyle = ann.color || '#ffffff';
    ctx.fillText(ann.title, this.width / 2, cy);

    if (ann.subtitle) {
      ctx.font = '700 13px Inter, system-ui, sans-serif';
      ctx.lineWidth = 3.5;
      ctx.strokeText(ann.subtitle, this.width / 2, cy + 24);
      ctx.fillStyle = '#e2e8f0';
      ctx.fillText(ann.subtitle, this.width / 2, cy + 24);
    }
    ctx.restore();
  }

  // ==================== GEOMETRY HELPERS ====================

  tracePoly(ctx, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
    ctx.closePath();
  }

  tracePolyline(ctx, pts) {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i].x, pts[i].y);
      else ctx.lineTo(pts[i].x, pts[i].y);
    }
  }

  roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }
}
