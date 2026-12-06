# Hex Bastion — Portal Submission Pack (Zero-Touch Distribution)

Everything below is ready to copy-paste / upload directly into **CrazyGames**, **Poki**, **Playgama**, and **itch.io**.
No calls, no meetings, no ongoing manual servicing required.

---

## 1. Ready Files

| Asset | Path | Specs |
|---|---|---|
| **CrazyGames Build ZIP** | `H:\arena\hexbastion\dist\hex-bastion-v1.1.0-crazygames.zip` | ~40 KB (<20 MB limit), SDK v3 wired, relative paths only |
| **Standalone / itch.io / Playgama ZIP** | `H:\arena\hexbastion\dist\hex-bastion-v1.1.0-standalone.zip` | Same build without external CG SDK script |
| **Landscape Cover (16:9)** | `H:\arena\hexbastion\media\cover_landscape_1920x1080.png` | 1920×1080 PNG, game title only (CG compliant) |
| **Portrait Cover (2:3)** | `H:\arena\hexbastion\media\cover_portrait_800x1200.png` | 800×1200 PNG |
| **Square Cover (1:1)** | `H:\arena\hexbastion\media\cover_square_800x800.png` | 800×800 PNG |
| **Preview Video (15s)** | `H:\arena\hexbastion\media\preview_gameplay_15s.mp4` | 1280×720, 30 fps, H.264, 1.5 MB (all 3 realms + merges + 3 bosses) |
| **Screenshots (1920×1080)** | `H:\arena\hexbastion\media\gameplay_1_emerald.png` .. `gameplay_4_relics.png` | 4 crisp 1080p gameplay shots |
| **Live Playable URL** | `https://janik4321sdfa.github.io/hex-bastion/` | Instant play for Poki / Playgama review forms |

---

## 2. Copy-Paste Listing Metadata

- **Title:** `Hex Bastion`
- **Primary Category:** `Strategy` (Secondary: `Tower Defense`)
- **Tags:** `tower defense`, `merge`, `roguelike`, `hex`, `strategy`, `idle`, `endless`, `upgrades`
- **Short Description (≤150 chars):**
  > Build, drag, and merge glowing arcane towers on a living hex citadel. Draft roguelike relics, survive 20+ boss waves, and forge permanent upgrades.
- **Full Description:**
  > **Hex Bastion** is a fast-paced hex-grid merge tower defense game with roguelike relics and permanent meta-progression.
  >
  > Place five distinct arcane towers — **Sentinel, Pyre Mortar, Glacier Spire, Volt Coil, and Prism Beam** — across rune-empowered hex tiles, then drag identical towers together to merge them into unstoppable higher tiers. Unlock outer hexes mid-run to expand your fortress, adapt when a second enemy portal tears open on Wave 7, and draft game-changing relics every 2 waves.
  >
  > **Features:**
  > - **Instant Drag & Merge:** Combine identical towers (or press `G` to Quick-Merge) to scale firepower up to Tier 6.
  > - **Tactical Rune & Adjacency Synergies:** Position towers on `+DMG`, `+SPD`, `+RNG`, and `+GOLD` hexes and pair different tower classes for bonus power.
  > - **18 Roguelike Relics:** Shape every run with chain lightning, armor-piercing beams, execute thresholds, and death blasts.
  > - **3 Realms & 4 Unique Bosses:** Conquer Emerald Citadel, Caldera Spire, and Astral Rift — then push your limits in Endless Mode.
  > - **Permanent Meta Forge & Daily Rewards:** Spend earned Shards on permanent upgrades and keep your 7-day streak rolling.
- **Controls:**
  - **Left Click / Tap:** Select & place tower, click hex to unlock, click tower to inspect/upgrade
  - **Drag & Drop:** Merge identical towers or swap positions
  - **Space:** Start next wave
  - **1–5:** Select tower type
  - **G:** Quick-Merge first available pair
  - **Q:** Toggle 1× / 2× speed
  - **R:** Toggle Auto-Wave

---

## 3. Where to Submit (Priority Order — All Non-Exclusive)

1. **CrazyGames Developer Portal** (`https://developer.crazygames.com/`)
   - Upload `hex-bastion-v1.1.0-crazygames.zip`
   - Upload the 3 covers (`1920x1080`, `800x1200`, `800x800`) + `preview_gameplay_15s.mp4`
   - QA review takes ~1–2 business days → Basic Launch (7–21 days KPI test) → Full Launch (60% ad rev share, Tipalti monthly payout from €100).
   - **Pre-verified CG Checklist:**
     - [x] Relative paths only, build size ~40 KB (<20 MB)
     - [x] CrazyGames SDK v3: `gameplayStart`/`gameplayStop` (throttled >1s), `happytime`, `muteAudio` listener, `Data` cloud save
     - [x] Rewarded ads: equal-size/style skip button + soft-currency/free alternative + graceful `adsDisabled` handling
     - [x] No custom fullscreen button, no `Escape`/`Ctrl+W` hijack
     - [x] Tested at `821x462` (min desktop iframe), `1280x720`, `1920x1080`, and `800x450` (mobile), 0 console errors
2. **Playgama** (`https://playgama.com/developers`)
   - Distributes one HTML5 build across 20+ portals (Yandex Games, Playhop, MSN Games, etc.) via single payout.
   - Submit live URL `https://janik4321sdfa.github.io/hex-bastion/` or `hex-bastion-v1.1.0-standalone.zip`.
3. **Poki for Developers** (`https://developers.poki.com/`)
   - Submit live playable URL `https://janik4321sdfa.github.io/hex-bastion/` directly in their intake form.
4. **itch.io** (`https://itch.io/game/new`)
   - Upload `hex-bastion-v1.1.0-standalone.zip`, set Kind = HTML, "This file will be played in the browser", Viewport `1280x720`, Mobile friendly = Yes.

*(Note: Payout accounts like Tipalti / Stripe / PayPal require legal owner/guardian 18+ tax/KYC details when setting up payouts on CrazyGames/Playgama.)*
