// Hex Bastion — High-craft 2.5D Isometric Canvas2D Renderer
// Crisp at devicePixelRatio 1..2, responsive across 821x462..1920x1080 & mobile 800x450

import { TOWER_TYPES } from './config.js';
import { ISO_Y_SCALE } from './hex.js';

export class GameRenderer {
  constructor(canvas, engine) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.engine = engine;

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;

    // Camera transform: world units -> screen pixels
    this.scale = 52;
    this.cx = 640;
    this.cy = 360;

    // Ambient floating dust motes (screen space normalized)
    this.motes = Array.from({ length: 34 }, () => ({
      x: Math.random(),
      y: Math.random(),
      r: 0.9 + Math.random() * 1.9,
      vy: 0.008 + Math.random() * 0.015,
      a: 0.14 + Math.random() * 0.32,
      ph: Math.random() * Math.PI * 2,
    }));
  }

  resize(cssWidth, cssHeight) {
    this.width = Math.max(320, cssWidth);
    this.height = Math.max(240, cssHeight);
    // Cap DPR at 2 for Chromebook / iOS performance
    this.dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.canvas.style.width = `${this.width}px`;
    this.canvas.style.height = `${this.height}px`;

    // Fit 37-hex board cleanly between top HUD and bottom dock
    const topPad = this.height < 520 ? 54 : 74;
    const botPad = this.height < 520 ? 78 : 100;
    const availW = this.width - 36;
    const availH = Math.max(180, this.height - topPad - botPad);

    const scaleX = availW / 13.0;
    const scaleY = availH / 10.9;
    this.scale = Math.max(24, Math.min(scaleX, scaleY));
    this.cx = this.width * 0.5;
    this.cy = topPad + availH * 0.52;
  }

  worldToScreen(wx, wy) {
    return {
      x: this.cx + wx * this.scale,
      y: this.cy + wy * this.scale,
    };
  }

  screenToWorld(sx, sy) {
    return {
      wx: (sx - this.cx) / this.scale,
      wy: (sy - this.cy) / this.scale,
    };
  }

  render() {
    const ctx = this.ctx;
    const eng = this.engine;
    const theme = eng.mapDef.theme;

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // 1. Background gradient + subtle radial glow
    const bgGrad = ctx.createLinearGradient(0, 0, 0, this.height);
    bgGrad.addColorStop(0, theme.bgTop);
    bgGrad.addColorStop(1, theme.bgBot);
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    const radGrad = ctx.createRadialGradient(this.cx, this.cy, this.scale * 0.5, this.cx, this.cy, this.scale * 7.8);
    radGrad.addColorStop(0, this._hexAlpha(theme.accent, 0.14));
    radGrad.addColorStop(0.55, this._hexAlpha(theme.pathGlow, 0.04));
    radGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, this.width, this.height);

    // Ambient motes & subtle arcane background hex lattice
    this._drawBgLattice(ctx, theme.accent);
    this._drawMotes(ctx, theme.accent);

    // Screen shake offset
    let sxOff = 0, syOff = 0;
    if (eng.shake > 0.1) {
      sxOff = (Math.random() - 0.5) * eng.shake;
      syOff = (Math.random() - 0.5) * eng.shake;
    }

    ctx.save();
    ctx.translate(sxOff, syOff);

    // 2. Sort hexes back-to-front by wy for true 2.5D tile stacking
    const sortedTiles = [...eng.layout.tiles.values()].sort((a, b) => a.wy - b.wy);

    // Subtle board shadow underneath
    ctx.save();
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(this.cx, this.cy + this.scale * 0.55, this.scale * 6.3, this.scale * 4.75, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    for (const tile of sortedTiles) {
      this._drawHexTile(ctx, tile, theme);
    }

    // 3. Animated glowing path energy chevrons (shows enemy route clearly at a glance!)
    this._drawPathGuides(ctx, theme);

    // 4. Selected or hovered tower range circle
    this._drawRangeIndicators(ctx);

    // 5. Core Citadel crystal
    this._drawCitadelCore(ctx, theme);

    // 6. Towers (sorted back-to-front)
    const draggingTowerId = eng.dragState && eng.dragState.source === 'tower' && eng.dragState.moved ? eng.dragState.towerId : null;
    const sortedTowers = [...eng.towers].sort((a, b) => a.wy - b.wy);
    for (const tower of sortedTowers) {
      if (tower.id === draggingTowerId) continue;
      this._drawTower(ctx, tower, false);
    }

    // 7. Enemies (sorted back-to-front)
    const sortedEnemies = [...eng.enemies].sort((a, b) => a.wy - b.wy);
    for (const enemy of sortedEnemies) {
      this._drawEnemy(ctx, enemy);
    }

    // 8. Beams, Lightning, Projectiles, Shockwave Rings, Particles
    this._drawBeams(ctx);
    this._drawLightnings(ctx);
    this._drawProjectiles(ctx);
    this._drawRings(ctx);
    this._drawParticles(ctx);

    // 9. Dragging ghost tower + merge preview line
    if (eng.dragState && eng.dragState.moved) {
      this._drawDragGhost(ctx);
    }

    // 10. Floating damage & gold texts
    this._drawFloaters(ctx);

    // 11. Subtle interactive onboarding cue directly on the board
    if (eng.onboardingStep < 3 && eng.state === 'playing') {
      this._drawOnboardingCue(ctx);
    }

    ctx.restore(); // end shake

    // 12. Wave / Relic banner announcement + Boss HP bar if a boss is alive
    this._drawBossBar(ctx);
    if (eng.announcement) {
      this._drawAnnouncement(ctx, eng.announcement);
    }

    ctx.restore();
  }

  _drawBgLattice(ctx, accent) {
    ctx.save();
    ctx.strokeStyle = this._hexAlpha(accent, 0.045);
    ctx.lineWidth = 1;
    const step = Math.max(54, this.scale * 1.45);
    const dx = step * Math.sqrt(3);
    const dy = step * 1.5 * ISO_Y_SCALE;
    for (let row = -1; row * dy < this.height + step; row++) {
      const offX = (row % 2 === 0) ? 0 : dx * 0.5;
      for (let col = -1; col * dx < this.width + step; col++) {
        const x = col * dx + offX;
        const y = row * dy;
        const distC = Math.hypot(x - this.cx, y - this.cy);
        if (distC < this.scale * 5.2) continue;
        const pts = this._hexVerts(x, y, step * 0.88);
        this._tracePoly(ctx, pts);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  _drawBossBar(ctx) {
    const boss = this.engine.enemies.find((e) => !e.dead && e.def.isBoss);
    if (!boss) return;
    const bw = Math.min(400, this.width - 140);
    const bh = 18;
    const bx = this.width * 0.5 - bw * 0.5;
    const by = this.height < 520 ? 48 : 58;
    const hpPct = Math.max(0, boss.hp / boss.maxHp);
    const shPct = boss.maxShield > 0 ? Math.max(0, boss.shield / boss.maxShield) : 0;

    ctx.save();
    ctx.fillStyle = 'rgba(10, 14, 24, 0.9)';
    ctx.strokeStyle = '#ff4d6d';
    ctx.lineWidth = 1.6;
    this._roundRect(ctx, bx - 4, by - 4, bw + 8, bh + 8, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#2b121c';
    this._roundRect(ctx, bx, by, bw, bh, 5);
    ctx.fill();

    const g = ctx.createLinearGradient(bx, 0, bx + bw, 0);
    g.addColorStop(0, '#ff385c');
    g.addColorStop(1, '#ff8a3d');
    ctx.fillStyle = g;
    this._roundRect(ctx, bx, by, bw * hpPct, bh, 5);
    ctx.fill();

    if (shPct > 0) {
      ctx.fillStyle = 'rgba(56, 217, 255, 0.85)';
      this._roundRect(ctx, bx, by, bw * shPct, 4, 2);
      ctx.fill();
    }

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`☠ ${boss.def.name.toUpperCase()} — ${Math.ceil(boss.hp + boss.shield).toLocaleString('en-US')} HP`, this.width * 0.5, by + bh * 0.52);
    ctx.restore();
  }

  _drawMotes(ctx, accent) {
    const t = performance.now() * 0.001;
    ctx.fillStyle = accent;
    for (const m of this.motes) {
      const y = (m.y - t * m.vy) % 1;
      const py = (y < 0 ? y + 1 : y) * this.height;
      const px = (m.x + Math.sin(t * 0.6 + m.ph) * 0.012) * this.width;
      ctx.globalAlpha = m.a * (0.65 + 0.35 * Math.sin(t * 1.8 + m.ph));
      ctx.beginPath();
      ctx.arc(px, py, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _hexVerts(cx, cy, rad) {
    const pts = [];
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI / 180) * (60 * i - 30);
      pts.push({
        x: cx + Math.cos(a) * rad,
        y: cy + Math.sin(a) * rad * ISO_Y_SCALE,
      });
    }
    return pts;
  }

  _tracePoly(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  _drawHexTile(ctx, tile, theme) {
    const eng = this.engine;
    const p = this.worldToScreen(tile.wx, tile.wy);
    const r = this.scale * 0.945;
    const isPath = tile.type === 'path' || tile.type === 'portal';
    const isCore = tile.type === 'core';
    const depth = isPath ? this.scale * 0.14 : (tile.unlocked ? this.scale * 0.28 : this.scale * 0.18);
    const yOff = isPath ? this.scale * 0.12 : 0;

    const topPts = this._hexVerts(p.x, p.y + yOff, r);

    // Side bevel wall (bottom 3 edges of pointy-top hex: vertices 0 -> 1 -> 2 -> 3)
    let sideCol = tile.unlocked ? theme.tileSide : theme.lockedSide;
    let topCol = tile.unlocked ? theme.tileTop : theme.lockedTop;
    let strokeCol = tile.unlocked ? theme.tileStroke : 'rgba(255,255,255,0.08)';

    if (isPath) {
      sideCol = theme.pathSide;
      topCol = theme.pathTop;
      strokeCol = this._hexAlpha(theme.pathGlow, 0.25);
    } else if (isCore) {
      sideCol = '#193552';
      topCol = '#22476b';
      strokeCol = theme.accent;
    }

    // Extruded bottom face
    ctx.fillStyle = sideCol;
    ctx.beginPath();
    ctx.moveTo(topPts[0].x, topPts[0].y);
    ctx.lineTo(topPts[1].x, topPts[1].y);
    ctx.lineTo(topPts[2].x, topPts[2].y);
    ctx.lineTo(topPts[3].x, topPts[3].y);
    ctx.lineTo(topPts[3].x, topPts[3].y + depth);
    ctx.lineTo(topPts[2].x, topPts[2].y + depth);
    ctx.lineTo(topPts[1].x, topPts[1].y + depth);
    ctx.lineTo(topPts[0].x, topPts[0].y + depth);
    ctx.closePath();
    ctx.fill();

    // Top face with subtle directional sheen
    this._tracePoly(ctx, topPts);
    const grad = ctx.createLinearGradient(p.x, p.y + yOff - r * ISO_Y_SCALE, p.x, p.y + yOff + r * ISO_Y_SCALE);
    grad.addColorStop(0, topCol);
    grad.addColorStop(1, sideCol);
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = isCore ? 2.2 : 1.25;
    ctx.stroke();

    // Inner recessed highlight on unlocked buildable hexes
    if (tile.type === 'build' && tile.unlocked) {
      const inner = this._hexVerts(p.x, p.y + yOff, r * 0.80);
      this._tracePoly(ctx, inner);
      ctx.strokeStyle = 'rgba(255,255,255,0.06)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Rune tile bonus emblem
    if (tile.bonus && tile.type === 'build') {
      const bonusMeta = {
        damage: { col: '#ff6b6b', label: '+28% DMG', sym: '⚔' },
        speed:  { col: '#ffd166', label: '+25% SPD', sym: '⚡' },
        range:  { col: '#38d9ff', label: '+24% RNG', sym: '◎' },
        gold:   { col: '#34f5a8', label: '+GOLD',    sym: '◈' },
      }[tile.bonus];

      const inner = this._hexVerts(p.x, p.y + yOff, r * 0.78);
      this._tracePoly(ctx, inner);
      ctx.fillStyle = this._hexAlpha(bonusMeta.col, tile.unlocked ? 0.16 : 0.07);
      ctx.fill();
      ctx.strokeStyle = this._hexAlpha(bonusMeta.col, tile.unlocked ? 0.62 : 0.25);
      ctx.lineWidth = 1.4;
      ctx.stroke();

      if (!eng.getTowerAt(tile.q, tile.r) && tile.unlocked) {
        ctx.fillStyle = bonusMeta.col;
        ctx.font = `700 ${Math.max(10, Math.round(this.scale * 0.34))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(bonusMeta.sym, p.x, p.y + yOff - this.scale * 0.08);
        ctx.font = `700 ${Math.max(8, Math.round(this.scale * 0.17))}px system-ui, sans-serif`;
        ctx.fillStyle = this._hexAlpha(bonusMeta.col, 0.9);
        ctx.fillText(bonusMeta.label, p.x, p.y + yOff + this.scale * 0.24);
      }
    }

    // Locked ring-3 hex icon & unlock price
    if (tile.type === 'build' && !tile.unlocked) {
      const cost = eng.getHexUnlockCost(tile);
      const canAfford = eng.gold >= cost;
      const isHover = eng.hoverTile && eng.hoverTile.key === tile.key;
      if (isHover) {
        this._tracePoly(ctx, topPts);
        ctx.fillStyle = canAfford ? 'rgba(52,245,168,0.18)' : 'rgba(255,107,107,0.12)';
        ctx.fill();
        ctx.strokeStyle = canAfford ? '#34f5a8' : '#ff6b6b';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.fillStyle = canAfford ? 'rgba(255,214,102,0.85)' : 'rgba(255,255,255,0.28)';
      ctx.font = `700 ${Math.max(9, Math.round(this.scale * 0.22))}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`+${cost}g`, p.x, p.y + yOff + 1);
    }

    // Portal vortex
    if (tile.type === 'portal') {
      const active = Math.max(1, eng.wave) >= (tile.unlockWave || 1) || (eng.wave === 0 && (tile.unlockWave || 1) === 1);
      const t = performance.now() * 0.003;
      const portalCol = active ? '#ff4d6d' : '#64748b';
      ctx.save();
      ctx.translate(p.x, p.y + yOff);
      ctx.scale(1, ISO_Y_SCALE);
      const pg = ctx.createRadialGradient(0, 0, 2, 0, 0, r * 0.72);
      pg.addColorStop(0, active ? '#fff0f3' : '#94a3b8');
      pg.addColorStop(0.45, portalCol);
      pg.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = pg;
      ctx.beginPath();
      ctx.arc(0, 0, r * (0.62 + 0.08 * Math.sin(t * 2)), 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,255,255,0.2)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.56, t, t + Math.PI * 1.45);
      ctx.stroke();
      ctx.restore();

      if (!active) {
        ctx.fillStyle = 'rgba(226,232,240,0.75)';
        ctx.font = `700 ${Math.max(8, Math.round(this.scale * 0.19))}px system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`W${tile.unlockWave}`, p.x, p.y + yOff);
      }
    }

    // Hover & Drag merge highlight
    if (tile.type === 'build' && tile.unlocked) {
      const hovered = eng.hoverTile && eng.hoverTile.key === tile.key;
      const existing = eng.getTowerAt(tile.q, tile.r);
      let highlightCol = null;

      if (eng.dragState && eng.dragState.moved) {
        const dragTower = eng.dragState.source === 'tower' ? eng.getTowerById(eng.dragState.towerId) : null;
        if (dragTower && existing && eng.canMerge(dragTower, existing)) {
          highlightCol = '#ffe066'; // BRIGHT MERGE TARGET!
        } else if (eng.dragState.source === 'shop' && existing && existing.type === eng.dragState.towerType && existing.level === 1) {
          highlightCol = '#ffe066';
        } else if (hovered) {
          highlightCol = '#34f5a8';
        }
      } else if (hovered && !existing && eng.selectedTool) {
        const canBuy = eng.gold >= eng.getTowerCost(eng.selectedTool);
        highlightCol = canBuy ? TOWER_TYPES[eng.selectedTool].color : '#ff6b6b';
      } else if (hovered && existing && eng.selectedTool && existing.type === eng.selectedTool && existing.level === 1 && eng.gold >= eng.getTowerCost(eng.selectedTool)) {
        highlightCol = '#ffe066';
      }

      if (highlightCol) {
        this._tracePoly(ctx, topPts);
        ctx.fillStyle = this._hexAlpha(highlightCol, hovered ? 0.25 : 0.14);
        ctx.fill();
        ctx.strokeStyle = highlightCol;
        ctx.lineWidth = hovered ? 2.6 : 1.8;
        ctx.stroke();
      }
    }
  }

  _drawPathGuides(ctx, theme) {
    const eng = this.engine;
    const t = performance.now() * 0.0014;
    for (const path of eng.layout.paths) {
      const isActive = Math.max(1, eng.wave) >= path.unlockWave || (eng.wave === 0 && path.unlockWave === 1);
      ctx.save();
      ctx.strokeStyle = isActive ? this._hexAlpha(theme.pathGlow, 0.44) : 'rgba(148,163,184,0.14)';
      ctx.lineWidth = Math.max(2.5, this.scale * 0.08);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.setLineDash([this.scale * 0.2, this.scale * 0.24]);
      ctx.lineDashOffset = isActive ? -t * this.scale * 0.9 : 0;

      ctx.beginPath();
      path.worldPoints.forEach((pt, i) => {
        const sp = this.worldToScreen(pt.x, pt.y);
        const sy = sp.y + this.scale * 0.11;
        if (i === 0) ctx.moveTo(sp.x, sy);
        else ctx.lineTo(sp.x, sy);
      });
      ctx.stroke();

      // Animated directional chevron pulse traveling from portal to Core
      if (isActive && path.worldPoints.length > 2) {
        ctx.setLineDash([]);
        const totalSeg = path.worldPoints.length - 1;
        for (let k = 0; k < 3; k++) {
          const pos = ((t * 0.45 + k / 3) % 1) * totalSeg;
          const idx = Math.min(totalSeg - 1, Math.floor(pos));
          const frac = pos - idx;
          const a = this.worldToScreen(path.worldPoints[idx].x, path.worldPoints[idx].y);
          const b = this.worldToScreen(path.worldPoints[idx + 1].x, path.worldPoints[idx + 1].y);
          const cx = a.x + (b.x - a.x) * frac;
          const cy = a.y + (b.y - a.y) * frac + this.scale * 0.11;
          const ang = Math.atan2(b.y - a.y, b.x - a.x);
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(ang);
          ctx.strokeStyle = this._hexAlpha(theme.pathGlow, 0.85);
          ctx.lineWidth = 2.2;
          const sz = Math.max(4, this.scale * 0.12);
          ctx.beginPath();
          ctx.moveTo(-sz, -sz * 0.75);
          ctx.lineTo(sz * 0.4, 0);
          ctx.lineTo(-sz, sz * 0.75);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    }
  }

  _drawRangeIndicators(ctx) {
    const eng = this.engine;
    let focusPos = null;
    let range = 0;
    let color = '#ffffff';

    if (eng.dragState && eng.dragState.moved) {
      if (eng.dragState.source === 'tower') {
        const t = eng.getTowerById(eng.dragState.towerId);
        if (t) {
          const stats = eng.getComputedStats(t);
          focusPos = { wx: eng.dragState.wx, wy: eng.dragState.wy };
          range = stats.range;
          color = TOWER_TYPES[t.type].color;
        }
      } else if (eng.dragState.source === 'shop') {
        const def = TOWER_TYPES[eng.dragState.towerType];
        focusPos = { wx: eng.dragState.wx, wy: eng.dragState.wy };
        range = def.range * eng.mods.rangeMult;
        color = def.color;
      }
    } else if (eng.selectedTowerId) {
      const t = eng.getTowerById(eng.selectedTowerId);
      if (t) {
        const stats = eng.getComputedStats(t);
        focusPos = { wx: t.wx, wy: t.wy };
        range = stats.range;
        color = TOWER_TYPES[t.type].color;
      }
    } else if (eng.hoverTile && eng.hoverTile.type === 'build' && eng.hoverTile.unlocked && eng.selectedTool) {
      const def = TOWER_TYPES[eng.selectedTool];
      focusPos = { wx: eng.hoverTile.wx, wy: eng.hoverTile.wy };
      range = def.range * eng.mods.rangeMult * (eng.hoverTile.bonus === 'range' ? 1.24 : 1);
      color = def.color;
    }

    if (!focusPos || range <= 0) return;
    const sp = this.worldToScreen(focusPos.wx, focusPos.wy);
    const rx = range * this.scale;
    const ry = range * this.scale; // circular world-space distance check matches Euclidean dist in game.js

    ctx.save();
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, rx, 0, Math.PI * 2);
    ctx.fillStyle = this._hexAlpha(color, 0.08);
    ctx.fill();
    ctx.strokeStyle = this._hexAlpha(color, 0.52);
    ctx.lineWidth = 1.6;
    ctx.setLineDash([6, 5]);
    ctx.stroke();
    ctx.restore();
  }

  _drawCitadelCore(ctx, theme) {
    const eng = this.engine;
    const p = this.worldToScreen(0, 0);
    const s = this.scale;
    const bob = Math.sin(eng.corePulse) * s * 0.06;
    const hit = eng.coreHitFlash;
    const hpRatio = Math.max(0, eng.coreHp / eng.maxCoreHp);
    const crystalCol = hit > 0.1 ? '#ff385c' : (hpRatio > 0.35 ? theme.accent : '#ff6b35');

    ctx.save();
    ctx.translate(p.x, p.y);

    // Pedestal ring
    ctx.fillStyle = '#0e1d30';
    ctx.strokeStyle = crystalCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.14, s * 0.56, s * 0.38, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing aura
    const aura = ctx.createRadialGradient(0, -s * 0.25 + bob, 2, 0, -s * 0.25 + bob, s * 0.95);
    aura.addColorStop(0, this._hexAlpha(crystalCol, 0.55));
    aura.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = aura;
    ctx.beginPath();
    ctx.arc(0, -s * 0.25 + bob, s * 0.95, 0, Math.PI * 2);
    ctx.fill();

    // Floating faceted crystal spire
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.88 + bob);
    ctx.lineTo(s * 0.34, -s * 0.28 + bob);
    ctx.lineTo(0, s * 0.12 + bob);
    ctx.lineTo(-s * 0.34, -s * 0.28 + bob);
    ctx.closePath();
    ctx.fillStyle = crystalCol;
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Bright facet highlight
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.88 + bob);
    ctx.lineTo(s * 0.34, -s * 0.28 + bob);
    ctx.lineTo(0, -s * 0.18 + bob);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.34)';
    ctx.fill();

    // HP pill directly below core
    const barW = s * 0.96;
    const barH = Math.max(6, s * 0.15);
    ctx.fillStyle = 'rgba(7,12,20,0.85)';
    this._roundRect(ctx, -barW / 2, s * 0.34, barW, barH, 3);
    ctx.fill();
    ctx.fillStyle = hpRatio > 0.35 ? '#34f5a8' : '#ff4d6d';
    this._roundRect(ctx, -barW / 2 + 1, s * 0.34 + 1, Math.max(0, (barW - 2) * hpRatio), barH - 2, 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.max(9, Math.round(s * 0.21))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`♥ ${eng.coreHp}`, 0, s * 0.34 + barH + s * 0.16);

    ctx.restore();
  }

  _drawTower(ctx, tower, isGhost = false, overrideX = null, overrideY = null) {
    const eng = this.engine;
    const def = TOWER_TYPES[tower.type];
    const p = overrideX !== null ? { x: overrideX, y: overrideY } : this.worldToScreen(tower.wx, tower.wy);
    const s = this.scale;
    const isSelected = !isGhost && eng.selectedTowerId === tower.id;

    // Elastic pop-in & merge pulse
    const pop = tower.spawnAnim > 0 ? 1 + Math.sin(tower.spawnAnim * Math.PI) * 0.28 : 1;
    const mergeScale = tower.mergeAnim > 0 ? 1 + Math.sin(tower.mergeAnim * Math.PI) * 0.36 : 1;
    const scaleAnim = pop * mergeScale;

    ctx.save();
    ctx.translate(p.x, p.y);
    if (isGhost) ctx.globalAlpha = 0.85;
    ctx.scale(scaleAnim, scaleAnim);

    // Selection ring
    if (isSelected) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(0, s * 0.08, s * 0.62, s * 0.45, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // High-level golden aura (Lv 3+)
    if (tower.level >= 3) {
      const auraR = s * (0.62 + Math.min(0.28, (tower.level - 2) * 0.06));
      const ag = ctx.createRadialGradient(0, 0, s * 0.15, 0, 0, auraR);
      ag.addColorStop(0, this._hexAlpha(def.color, 0.38));
      ag.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, auraR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Turret stone base
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.ellipse(0, s * 0.12, s * 0.48, s * 0.34, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = def.dark;
    ctx.strokeStyle = def.color;
    ctx.lineWidth = tower.level >= 3 ? 2.4 : 1.7;
    ctx.beginPath();
    ctx.ellipse(0, s * 0.02, s * 0.44, s * 0.31, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Distinct silhouette per tower class
    const recoilOffset = tower.recoil * s * 0.09;
    const rx = Math.cos(tower.angle) * recoilOffset;
    const ry = Math.sin(tower.angle) * recoilOffset;

    ctx.save();
    ctx.translate(-rx, -s * 0.1 - ry);

    if (tower.type === 'sentinel') {
      // Twin-barrel crossbow/turret
      ctx.rotate(tower.angle);
      ctx.fillStyle = def.color;
      this._roundRect(ctx, -s * 0.2, -s * 0.18, s * 0.44, s * 0.36, 4);
      ctx.fill();
      ctx.fillStyle = def.accent;
      ctx.fillRect(s * 0.14, -s * 0.12, s * 0.30, s * 0.08);
      ctx.fillRect(s * 0.14, s * 0.04, s * 0.30, s * 0.08);
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (tower.type === 'pyre') {
      // Heavy mortar cauldron + ember glow
      ctx.fillStyle = '#291518';
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = def.color;
      ctx.beginPath();
      ctx.arc(0, -s * 0.02, s * 0.19, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fff1b8';
      ctx.beginPath();
      ctx.arc(0, -s * 0.04, s * 0.09, 0, Math.PI * 2);
      ctx.fill();
    } else if (tower.type === 'glacier') {
      // Rotating ice crystal spire
      const spin = performance.now() * 0.0014;
      ctx.rotate(spin);
      ctx.fillStyle = def.color;
      ctx.strokeStyle = def.accent;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        const rad = i % 2 === 0 ? s * 0.36 : s * 0.2;
        const x = Math.cos(a) * rad;
        const y = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (tower.type === 'volt') {
      // Tesla coil rings + sparking orb
      ctx.strokeStyle = def.color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -s * 0.12, s * 0.19, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = def.accent;
      ctx.beginPath();
      ctx.arc(0, -s * 0.24, s * 0.13, 0, Math.PI * 2);
      ctx.fill();
    } else if (tower.type === 'prism') {
      // Sleek diamond sniper prism pointing at target
      ctx.rotate(tower.angle);
      ctx.fillStyle = def.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s * 0.44, 0);
      ctx.lineTo(-s * 0.08, -s * 0.22);
      ctx.lineTo(-s * 0.26, 0);
      ctx.lineTo(-s * 0.08, s * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(s * 0.06, 0, s * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Level badge pill (clear Roman/numeric tier so merge pairs jump out instantly!)
    const badgeCol = tower.level >= 5 ? '#ff4d6d' : (tower.level >= 3 ? '#ffd166' : '#ffffff');
    ctx.fillStyle = 'rgba(8,14,26,0.92)';
    ctx.strokeStyle = badgeCol;
    ctx.lineWidth = 1.5;
    const bw = s * 0.42;
    const bh = Math.max(13, s * 0.28);
    this._roundRect(ctx, -bw / 2, s * 0.18, bw, bh, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = badgeCol;
    ctx.font = `800 ${Math.max(9, Math.round(s * 0.21))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`L${tower.level}`, 0, s * 0.18 + bh * 0.52);

    // Synergy dot indicator if buffed by adjacent different towers
    if (!isGhost && tower.synergyCount > 0) {
      ctx.fillStyle = '#34f5a8';
      ctx.font = `700 ${Math.max(8, Math.round(s * 0.16))}px system-ui, sans-serif`;
      ctx.fillText(`✦${tower.synergyCount}`, s * 0.36, -s * 0.34);
    }

    ctx.restore();
  }

  _drawEnemy(ctx, e) {
    const p = this.worldToScreen(e.wx, e.wy);
    const s = this.scale;
    const r = e.def.radius * s;
    const bob = Math.sin(e.wobble) * s * 0.04;

    ctx.save();
    ctx.translate(p.x, p.y + s * 0.08 + bob);

    // Drop shadow
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(0, r * 0.72 - bob, r * 0.95, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Body color (flash white on hit, icy tint when slowed)
    const fill = e.hitFlash > 0.35 ? '#ffffff' : (e.slowTimer > 0 ? '#7de8ff' : e.def.color);
    ctx.fillStyle = fill;
    ctx.strokeStyle = e.def.stroke;
    ctx.lineWidth = e.def.isBoss ? 2.6 : 1.6;

    if (e.def.shape === 'diamond') {
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.15);
      ctx.lineTo(r * 1.05, 0);
      ctx.lineTo(0, r * 1.05);
      ctx.lineTo(-r * 1.05, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    } else if (e.def.shape === 'hex' || e.def.shape === 'boss') {
      const sides = e.def.isBoss ? 8 : 6;
      ctx.beginPath();
      for (let i = 0; i < sides; i++) {
        const a = (Math.PI * 2 * i) / sides - Math.PI / 2;
        const rad = e.def.isBoss && i % 2 === 0 ? r * 1.15 : r;
        if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
        else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (e.def.isBoss) {
        ctx.fillStyle = '#ffd166';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (e.def.shape === 'cross') {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-r * 0.18, -r * 0.56, r * 0.36, r * 1.12);
      ctx.fillRect(-r * 0.56, -r * 0.18, r * 1.12, r * 0.36);
    } else {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Shield bubble
    if (e.shield > 0) {
      ctx.strokeStyle = '#60c3ff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Burn ember dot
    if (e.burnTimer > 0) {
      ctx.fillStyle = '#ff922b';
      ctx.beginPath();
      ctx.arc(r * 0.5, -r * 0.5, Math.max(2.5, s * 0.06), 0, Math.PI * 2);
      ctx.fill();
    }

    // HP & Shield bar
    const bw = Math.max(22, r * 2.4);
    const bh = e.def.isBoss ? 6 : 4;
    const by = -r - (e.def.isBoss ? 14 : 10);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(-bw / 2, by, bw, bh);
    const hpPct = Math.max(0, e.hp / e.maxHp);
    ctx.fillStyle = e.def.isBoss ? '#ff385c' : (hpPct > 0.5 ? '#4ade80' : (hpPct > 0.25 ? '#facc15' : '#f87171'));
    ctx.fillRect(-bw / 2, by, bw * hpPct, bh);

    if (e.maxShield > 0 && e.shield > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-bw / 2, by - 3, bw * Math.max(0, e.shield / e.maxShield), 2.5);
    }

    ctx.restore();
  }

  _drawBeams(ctx) {
    for (const b of this.engine.beams) {
      const a = this.worldToScreen(b.x1, b.y1);
      const c = this.worldToScreen(b.x2, b.y2);
      const alpha = Math.max(0, b.timer / b.maxTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = b.color;
      ctx.lineWidth = b.width * 2.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y - this.scale * 0.1);
      ctx.lineTo(c.x, c.y);
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = b.width * 0.7;
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawLightnings(ctx) {
    for (const l of this.engine.lightnings) {
      const alpha = Math.max(0, l.timer / l.maxTimer);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      const drawJagged = (col, width) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = 0; i < l.points.length - 1; i++) {
          const p1 = this.worldToScreen(l.points[i].x, l.points[i].y);
          const p2 = this.worldToScreen(l.points[i + 1].x, l.points[i + 1].y);
          if (i === 0) ctx.moveTo(p1.x, p1.y);
          const mx = (p1.x + p2.x) * 0.5 + (Math.random() - 0.5) * 14;
          const my = (p1.y + p2.y) * 0.5 + (Math.random() - 0.5) * 14;
          ctx.lineTo(mx, my);
          ctx.lineTo(p2.x, p2.y);
        }
        ctx.stroke();
      };

      drawJagged(l.color, 4.5);
      drawJagged('#ffffff', 1.8);
      ctx.restore();
    }
  }

  _drawProjectiles(ctx) {
    for (const p of this.engine.projectiles) {
      const sp = this.worldToScreen(p.wx, p.wy);
      const rad = Math.max(3, p.radius * this.scale);
      ctx.save();
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, rad, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.accent;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, rad * 0.45, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  _drawRings(ctx) {
    for (const r of this.engine.rings) {
      const t = 1 - r.timer / r.maxTimer;
      const rad = (r.r0 + (r.r1 - r.r0) * t) * this.scale;
      const sp = this.worldToScreen(r.wx, r.wy);
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.8;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(1.5, 4 * (1 - t));
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, rad, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  _drawParticles(ctx) {
    for (const pt of this.engine.particles) {
      const sp = this.worldToScreen(pt.wx, pt.wy);
      const a = Math.max(0, pt.timer / pt.maxTimer);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, pt.size * (0.4 + 0.6 * a), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  _drawDragGhost(ctx) {
    const d = this.engine.dragState;
    const sp = this.worldToScreen(d.wx, d.wy);
    let ghostTower = null;
    if (d.source === 'tower') {
      ghostTower = this.engine.getTowerById(d.towerId);
    } else {
      ghostTower = { type: d.towerType, level: 1, angle: 0, recoil: 0, spawnAnim: 0, mergeAnim: 0, synergyCount: 0 };
    }
    if (!ghostTower) return;
    this._drawTower(ctx, ghostTower, true, sp.x, sp.y - 10);
  }

  _drawFloaters(ctx) {
    for (const f of this.engine.floaters) {
      const sp = this.worldToScreen(f.wx, f.wy);
      const alpha = Math.min(1, (f.timer / f.maxTimer) * 1.6);
      const size = Math.max(11, Math.round(this.scale * 0.24 * f.scale));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `800 ${size}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(6,10,18,0.88)';
      ctx.strokeText(f.text, sp.x, sp.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sp.x, sp.y);
      ctx.restore();
    }
  }

  _drawOnboardingCue(ctx) {
    const eng = this.engine;
    const t = performance.now() * 0.005;
    let msg = '';
    let targetWorld = null;

    if (eng.onboardingStep === 0) {
      msg = 'Click any glowing hex to place your first Sentinel!';
      const best = [...eng.layout.tiles.values()].find((x) => x.type === 'build' && x.unlocked && x.bonus === 'damage')
        || [...eng.layout.tiles.values()].find((x) => x.type === 'build' && x.unlocked);
      if (best) targetWorld = { x: best.wx, y: best.wy };
    } else if (eng.onboardingStep === 1) {
      const pair = eng.hasAnyMergePair();
      if (pair) {
        msg = 'Drag one tower onto its matching twin to MERGE to Lv.2!';
        // Draw animated arrow between the two matching towers!
        const a = this.worldToScreen(pair[0].wx, pair[0].wy);
        const b = this.worldToScreen(pair[1].wx, pair[1].wy);
        ctx.save();
        ctx.strokeStyle = '#ffe066';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -t * 16;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.restore();
      } else {
        msg = 'Place a 2nd Sentinel (or click the same tower) to MERGE!';
        if (eng.towers[0]) targetWorld = { x: eng.towers[0].wx, y: eng.towers[0].wy };
      }
    } else if (eng.onboardingStep === 2) {
      msg = 'Awesome merge! Press START WAVE (Space) to defend the Citadel!';
    }

    if (targetWorld) {
      const sp = this.worldToScreen(targetWorld.x, targetWorld.y);
      const pulse = 0.65 + 0.25 * Math.sin(t * 2);
      ctx.save();
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, this.scale * pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (msg) {
      const y = this.height < 520 ? 48 : 56;
      ctx.save();
      ctx.font = `700 ${this.height < 520 ? 11 : 13}px system-ui, sans-serif`;
      const tw = ctx.measureText(msg).width;
      const pw = tw + 26;
      const ph = 28;
      ctx.fillStyle = 'rgba(13, 22, 38, 0.94)';
      ctx.strokeStyle = '#ffe066';
      ctx.lineWidth = 1.6;
      this._roundRect(ctx, this.width / 2 - pw / 2, y, pw, ph, 14);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff5cc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, this.width / 2, y + ph / 2 + 1);
      ctx.restore();
    }
  }

  _drawAnnouncement(ctx, ann) {
    const progress = 1 - ann.timer / ann.maxTimer;
    let alpha = 1;
    if (progress < 0.12) alpha = progress / 0.12;
    else if (progress > 0.78) alpha = (1 - progress) / 0.22;

    const y = this.height * 0.24;
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    const titleSize = Math.max(18, Math.min(30, Math.round(this.width * 0.025)));
    const subSize = Math.max(11, Math.min(15, Math.round(this.width * 0.013)));

    ctx.font = `900 ${titleSize}px system-ui, sans-serif`;
    const tw = Math.max(ctx.measureText(ann.title).width, 220);
    const bw = Math.min(this.width - 40, tw + 64);
    const bh = ann.subtitle ? titleSize + subSize + 28 : titleSize + 22;

    ctx.fillStyle = 'rgba(8, 14, 26, 0.88)';
    ctx.strokeStyle = ann.color;
    ctx.lineWidth = 2;
    this._roundRect(ctx, this.width / 2 - bw / 2, y - bh / 2, bw, bh, 12);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = ann.color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(ann.title, this.width / 2, ann.subtitle ? y - subSize * 0.55 : y);

    if (ann.subtitle) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 ${subSize}px system-ui, sans-serif`;
      ctx.fillText(ann.subtitle, this.width / 2, y + titleSize * 0.55);
    }
    ctx.restore();
  }

  _roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  _hexAlpha(hex, a) {
    const h = hex.replace('#', '');
    const bigint = parseInt(h, 16);
    const r = (bigint >> 16) & 255;
    const g = (bigint >> 8) & 255;
    const b = bigint & 255;
    return `rgba(${r},${g},${b},${a})`;
  }
}
