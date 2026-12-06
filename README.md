# Hex Bastion

**Hex-grid Merge Tower Defense with Roguelike Relics & Permanent Meta-Progression.**

Play live: https://janik4321sdfa.github.io/hex-bastion/

## Core Loop
- **Place & Merge:** Drag identical towers together (or press `G` for Quick-Merge) to forge stronger tiers (Lv.1 -> Lv.6).
- **5 Distinct Towers:** Sentinel (fast single-target), Pyre Mortar (splash burn), Glacier Spire (slow aura), Volt Coil (chain lightning), Prism Beam (armor-piercing laser).
- **Tactical Hex Board:** 37-hex citadel with rune tiles (`+28% DMG`, `+25% SPD`, `+24% RNG`, `+GOLD`), unlockable outer hexes, neighbor adjacency synergies, and a dual-portal twist from Wave 7.
- **Roguelike Relics:** Draft 1 of 3 game-changing relics after every 2 waves (18 unique relics).
- **3 Realms + Endless Mode:** Emerald Citadel, Caldera Spire, Astral Rift — 20 handcrafted waves with 4 unique Bosses (Waves 5, 10, 15, 20) plus Endless scaling.
- **Meta Forge & Daily Rewards:** Spend earned Shards on 6 permanent upgrades across runs and claim 7-day login streak bonuses.

## Tech Highlights
- Zero external assets, zero dependencies — ~40 KB gzipped HTML5 Canvas2D + procedural Web Audio synthesizer.
- CrazyGames SDK v3 integrated (`gameplayStart/Stop`, `happytime`, `muteAudio`, `Data` cloud save, rewarded & midgame ads with graceful fallback when ads are disabled).
- Responsive across desktop (`821x462` to `1920x1080`) and mobile landscape/portrait (`800x450`).
