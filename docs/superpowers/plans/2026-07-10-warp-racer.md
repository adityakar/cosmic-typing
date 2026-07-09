# Warp Racer (Level 3) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship Level 3 "Warp Racer" — typing words = thrust in a race against a rubber-banded alien rival, rendered with a WebGL2 warp-tunnel shader + three.js 3D ships + the existing 2D canvas/DOM stack.

**Architecture:** Four stacked layers (WebGL2 shader canvas → three.js ship canvas → existing 2D `game-canvas` → existing DOM overlay). Pure race math lives in `race-math.js` (node-testable). The level class `WarpRacerLevel` follows the existing level interface (`start/update/draw/handleKeyPress/getHUD/pause/resume`) and plugs into `main.js` under the existing `'space-race'` id (no profile migration).

**Tech Stack:** Vanilla JS classic scripts (existing pattern), three.js ~0.185 loaded lazily via dynamic `import()` + import map (CDN, no bundler), raw WebGL2 fragment shader, gltf-transform CLI for asset compression, ElevenLabs SFX API, playwright-cli for visual verification, `node --test` for math tests.

## Global Constraints

- No bundler for game code: files under `public/static/game/` are plain scripts exporting via `window.X` (guard with `typeof window !== 'undefined'` where node-tested).
- Level id stays `'space-race'` (profile/unlock chain already uses it). Display name "Warp Racer".
- Cloudflare Pages: no file > 25 MiB; target player GLB ≤ 5 MB, rival GLB ≤ 2 MB.
- Never commit the originals in `~/Downloads`, and never write the ElevenLabs API key into any file (pass inline from the session only).
- No new npm runtime dependencies. three.js comes from CDN at runtime, lazily, only when Level 3 starts.
- No hard fail states: wrong letters fizzle thrust, asteroids slow you down, the race always finishes.
- Kid-friendly copy: short, encouraging, no death/violence language ("Overtaken!" not "You died").
- Match existing code style: classes on `window`, `AudioManager`/`Utils`/`WordDictionary` reuse, `// ponytail:` comments for deliberate ceilings.

---

### Task 1: Compress and commit the two ship models

**Files:**
- Create: `public/static/game/models/player-ship.glb`
- Create: `public/static/game/models/rival-ship.glb`

**Interfaces:**
- Produces: the two GLB paths above, loaded by Task 5's `ShipScene` via `GLTFLoader` + `DRACOLoader`. Both Draco-compressed with WebP textures (needs `EXT_texture_webp` — fine, three.js GLTFLoader handles it natively).

- [ ] **Step 1: Compress player ship (aggressive pass, proven 2.55 MB)**

```bash
mkdir -p public/static/game/models
npx --yes @gltf-transform/cli optimize \
  "/Users/adityakar/Downloads/space fighter ship.glb" \
  public/static/game/models/player-ship.glb \
  --texture-size 1024 --texture-compress webp \
  --compress draco --simplify-ratio 0.2 --simplify-error 0.001
ls -la public/static/game/models/
```
Expected: player-ship.glb ≤ 5 MB (1024px textures; if > 5 MB, retry with `--texture-size 512` → 2.55 MB proven).

- [ ] **Step 2: Compress rival ship**

```bash
npx --yes @gltf-transform/cli optimize \
  "/Users/adityakar/Downloads/Fighter 232.glb" \
  public/static/game/models/rival-ship.glb \
  --texture-size 1024 --texture-compress webp \
  --compress draco --simplify-ratio 0.3 --simplify-error 0.001
```
Expected: rival-ship.glb ≤ 2 MB (source is only 13.9 MB).

- [ ] **Step 3: Visual sanity check both models**

Write `scratchpad/glb-check.html` (NOT in repo): minimal three.js import-map page loading each GLB with DRACOLoader (`https://www.gstatic.com/draco/versioned/decoders/1.5.7/`), auto-rotating, on dark background. Serve scratchpad with `python3 -m http.server`, screenshot each ship with playwright-cli, and LOOK at the screenshots: hull decals readable? Silhouette intact after decimation? If mushy → redo with `--simplify-ratio 0.4`.

- [ ] **Step 4: Commit**

```bash
git add public/static/game/models && git commit -m "Add compressed ship models for Warp Racer (126MB+14MB sources → <7MB total)"
```

---

### Task 2: Race math (pure, node-tested)

**Files:**
- Create: `public/static/game/levels/warp-racer/race-math.js`
- Test: `tests/race-math.test.mjs`

**Interfaces:**
- Produces (all pure, no DOM):
  - `RaceMath.CONSTANTS` — tuning object (below)
  - `RaceMath.applyThrust(speed, kind)` → new speed; kind ∈ `'letter' | 'word' | 'penalty'`
  - `RaceMath.decay(speed, dt)` → new speed
  - `RaceMath.rivalSpeed(playerDist, rivalDist, playerAvgSpeed)` → rival m/s
  - `RaceMath.starsFor(won, accuracy)` → 1|2|3
  - Consumed by Task 4's `WarpRacerLevel` and this task's tests.

- [ ] **Step 1: Write the failing test**

`tests/race-math.test.mjs`:
```js
import { test } from 'node:test';
import assert from 'node:assert';
import { RaceMath } from '../public/static/game/levels/warp-racer/race-math.js';

const C = RaceMath.CONSTANTS;

test('letter thrust adds speed, capped at MAX_SPEED', () => {
    assert.ok(RaceMath.applyThrust(50, 'letter') > 50);
    assert.equal(RaceMath.applyThrust(C.MAX_SPEED, 'letter'), C.MAX_SPEED);
});

test('word completion adds a bigger burst than a letter', () => {
    const letter = RaceMath.applyThrust(50, 'letter') - 50;
    const word = RaceMath.applyThrust(50, 'word') - 50;
    assert.ok(word > letter);
});

test('penalty reduces speed but never below MIN_SPEED', () => {
    assert.ok(RaceMath.applyThrust(50, 'penalty') < 50);
    assert.equal(RaceMath.applyThrust(C.MIN_SPEED, 'penalty'), C.MIN_SPEED);
});

test('decay is exponential and idles down to MIN_SPEED, never below', () => {
    let v = 80;
    for (let i = 0; i < 600; i++) v = RaceMath.decay(v, 1 / 60);
    assert.ok(v >= C.MIN_SPEED && v < 25);
});

test('a steady ~20WPM beginner reaches a mid-range equilibrium', () => {
    // 20 WPM ≈ 1.7 letters/sec + 0.33 word-completions/sec
    let v = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
        v = RaceMath.decay(v, 1 / 60);
        if (Math.random() < 1.7 / 60) v = RaceMath.applyThrust(v, 'letter');
        if (Math.random() < 0.33 / 60) v = RaceMath.applyThrust(v, 'word');
    }
    assert.ok(v > 25 && v < 75, `equilibrium ${v} out of range`);
});

test('rival rubber-bands: speeds up when behind player, eases when ahead', () => {
    const avg = 60;
    const whenPlayerAhead = RaceMath.rivalSpeed(1000, 800, avg);
    const whenPlayerBehind = RaceMath.rivalSpeed(800, 1000, avg);
    assert.ok(whenPlayerAhead > avg);           // rival catches up
    assert.ok(whenPlayerBehind < avg * 0.85);   // rival lets you catch up
    assert.ok(whenPlayerBehind >= C.RIVAL_MIN_SPEED);
});

test('rival is beatable when even: slightly slower than player average', () => {
    assert.ok(RaceMath.rivalSpeed(500, 500, 60) < 60);
});

test('stars: finish=1, win=2, win+90% accuracy=3', () => {
    assert.equal(RaceMath.starsFor(false, 0.99), 1);
    assert.equal(RaceMath.starsFor(true, 0.80), 2);
    assert.equal(RaceMath.starsFor(true, 0.90), 3);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `node --test tests/`
Expected: FAIL — cannot find module race-math.js

- [ ] **Step 3: Implement race-math.js**

```js
// ============================================
// WARP RACER - Pure race math (node-testable, no DOM)
// ============================================

const RaceMath = {
    CONSTANTS: {
        // ponytail: all numbers below are playtest knobs, tuned for target
        // equilibria (20WPM≈45 m/s, 40WPM≈85 m/s), not physics
        MAX_SPEED: 100,          // m/s
        MIN_SPEED: 8,            // ship never fully stops (kid-friendly)
        LETTER_THRUST: 6,        // m/s per correct letter
        WORD_BONUS: 20,          // m/s burst on word completion
        PENALTY: 5,              // m/s lost on asteroid hit / typo fizzle
        DECAY_RATE: 0.35,        // fraction of speed lost per second
        RIVAL_MIN_SPEED: 15,
        RIVAL_BAND_DIST: 150,    // meters over which rubber-band saturates
        RIVAL_BAND_STRENGTH: 0.25,
        RIVAL_EVEN_FACTOR: 0.95, // rival slightly slower when even → winnable
        LEG_DISTANCES: [1200, 1500, 1800], // meters per leg
        THRUST_LOCK: 0.35        // seconds of no thrust after a typo
    },

    applyThrust(speed, kind) {
        const C = this.CONSTANTS;
        if (kind === 'letter') return Math.min(C.MAX_SPEED, speed + C.LETTER_THRUST);
        if (kind === 'word') return Math.min(C.MAX_SPEED, speed + C.WORD_BONUS);
        if (kind === 'penalty') return Math.max(C.MIN_SPEED, speed - C.PENALTY);
        return speed;
    },

    decay(speed, dt) {
        const C = this.CONSTANTS;
        return Math.max(C.MIN_SPEED, speed - speed * C.DECAY_RATE * dt);
    },

    // gap > 0 → player ahead → rival speeds up (stays threatening);
    // gap < 0 → player behind → rival eases off (stays catchable)
    rivalSpeed(playerDist, rivalDist, playerAvgSpeed) {
        const C = this.CONSTANTS;
        const gap = playerDist - rivalDist;
        const band = Math.max(-1, Math.min(1, gap / C.RIVAL_BAND_DIST));
        return Math.max(C.RIVAL_MIN_SPEED,
            playerAvgSpeed * (C.RIVAL_EVEN_FACTOR + band * C.RIVAL_BAND_STRENGTH));
    },

    starsFor(won, accuracy) {
        if (!won) return 1;
        return accuracy >= 0.9 ? 3 : 2;
    }
};

if (typeof window !== 'undefined') window.RaceMath = RaceMath;
export { RaceMath };
```
Note: `export` in a classic script tag is a syntax error, so this file is loaded with `<script type="module">`-compatible syntax — load it via `<script src=... type="module">`? No: keep it simple, load it as a classic script and make the export node-compatible instead:

```js
if (typeof window !== 'undefined') window.RaceMath = RaceMath;
if (typeof module !== 'undefined') module.exports = { RaceMath };
```
and in the test use `createRequire`:
```js
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { RaceMath } = require('../public/static/game/levels/warp-racer/race-math.js');
```
(`module` is undefined in browser classic scripts, so the guard is safe.)

- [ ] **Step 4: Run tests, verify pass**

Run: `node --test tests/`
Expected: all 8 pass. If the equilibrium test lands outside 25–75, tune LETTER_THRUST/DECAY_RATE until it passes — the test encodes the design target.

- [ ] **Step 5: Commit**

```bash
git add tests/race-math.test.mjs public/static/game/levels/warp-racer/race-math.js
git commit -m "Add Warp Racer race math with node tests"
```

---

### Task 3: Warp shader background layer

**Files:**
- Create: `public/static/game/levels/warp-racer/warp-shader.js`

**Interfaces:**
- Produces: `window.WarpShaderLayer`:
  - `new WarpShaderLayer(container)` — creates its own `<canvas id="warp-canvas">` as the FIRST child of `#game-container` (below both existing canvases), at half device resolution, CSS-stretched to 100%.
  - `.setSpeed(normalized)` — 0..1, eases internally toward the target
  - `.render(time)` — draws one frame (called from level's update loop)
  - `.destroy()` — removes canvas, frees GL context
  - `.ok` — false if WebGL2 unavailable or context lost (level then skips it; the plain starfield remains underneath as fallback)
- Consumes: nothing from other tasks.

- [ ] **Step 1: Implement the layer**

Structure (complete the GLSL to taste while iterating on screenshots — this is the intended visual-iteration surface):

```js
// ============================================
// WARP RACER - WebGL2 fullscreen warp tunnel background
// ============================================

class WarpShaderLayer {
    constructor(container) {
        this.canvas = document.createElement('canvas');
        this.canvas.id = 'warp-canvas';
        this.canvas.style.cssText =
            'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;';
        container.insertBefore(this.canvas, container.firstChild);
        // ponytail: half-res render + CSS upscale is the main perf lever
        this.canvas.width = Math.floor(container.clientWidth / 2);
        this.canvas.height = Math.floor(container.clientHeight / 2);

        this.speed = 0; this.targetSpeed = 0; this.ok = false;
        const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false });
        if (!gl) return;
        this.gl = gl;
        this.canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.ok = false; });
        this.canvas.addEventListener('webglcontextrestored', () => this.initGL());
        this.initGL();
    }

    initGL() { /* compile VS (fullscreen triangle) + FS below, look up
                  uniforms uTime/uSpeed/uRes, this.ok = true */ }

    setSpeed(n) { this.targetSpeed = Math.max(0, Math.min(1, n)); }

    render(time) {
        if (!this.ok) return;
        this.speed += (this.targetSpeed - this.speed) * 0.05; // ease
        /* set uniforms, drawArrays(TRIANGLES, 0, 3) */
    }

    destroy() { this.canvas.remove(); }
}
window.WarpShaderLayer = WarpShaderLayer;
```

Fragment shader requirements (single fullscreen pass, GLSL ES 3.0):
- Radial star-streak warp tunnel: rays from a vanishing point ~35% from top (ship sits lower-center), streak length ∝ `uSpeed`.
- Procedural nebula: 3-octave value noise, two hue stops (deep indigo `#1a1040` → cyan/magenta highlights), brightness ∝ `uSpeed * 0.5 + 0.3`.
- At `uSpeed ≈ 0`: gentle drifting starfield (idle, pre-race). At `uSpeed ≈ 1`: full hyperspace streaks + subtle chromatic offset near edges.
- Must not depend on textures (fully procedural).

- [ ] **Step 2: Wire a temporary preview and iterate visually**

Temporarily instantiate the layer from the browser console (or a 5-line snippet in `main.js` behind `location.hash === '#warptest'`, removed before final commit): start dev server (`npm run dev`), open with playwright-cli, set speeds 0 / 0.5 / 1.0 via console, screenshot each. Iterate on the GLSL until: idle looks calm and pretty, full speed looks fast and dramatic, no banding/flicker. THEN remove the `#warptest` hook.

- [ ] **Step 3: Verify perf**

In the playwright session, run 5s at speed 1.0 and log `requestAnimationFrame` deltas from console: median frame < 8ms on this dev machine (leaves budget for game + ships).

- [ ] **Step 4: Commit**

```bash
git add public/static/game/levels/warp-racer/warp-shader.js
git commit -m "Add WebGL2 warp tunnel shader background for Warp Racer"
```

---

### Task 4: WarpRacerLevel — playable core on the existing 2D stack

**Files:**
- Create: `public/static/game/levels/warp-racer/warp-racer.js`
- Modify: `src/index.tsx` (script tags)
- Modify: `public/static/game/main.js:149-159` (startLevel switch)
- Modify: `public/static/game/ui.js:402-409` (level card)

**Interfaces:**
- Consumes: `RaceMath` (Task 2), `WarpShaderLayer` (Task 3), existing `WordDictionary`, `Utils`, `AudioManager`, `ParticleEmitter` (via `this.game.particles`), `PlayerProfile`.
- Produces: `window.WarpRacerLevel` implementing the level interface used by `main.js`: `name/icon/description` fields, `start()`, `update(dt, time)`, `draw(ctx)`, `handleKeyPress(key)`, `getHUD()` (returns `{skipGlobalHUD: true}` — level draws its own HUD like Cosmic Runner), `pause()`, `resume()`.
- Produces for Task 5: `this.playerState = { speedNorm, banking, worldOffset }` — read by ShipScene each frame; `this.rivalGap` (meters, signed).

- [ ] **Step 1: Implement the level class.** Key structure (follow AsteroidDefenseLevel's shape — state machine, combo, results):

```js
class WarpRacerLevel {
    constructor(game) {
        this.game = game;
        this.name = 'Warp Racer';
        this.icon = '🏎️';
        this.description = 'Race an alien rival through the warp tunnel! Type words to fire your thrusters!';
        // state: 'ready' | 'countdown' | 'racing' | 'legComplete' | 'finished'
    }

    start() {
        this.warp = new WarpShaderLayer(document.getElementById('game-container'));
        const C = RaceMath.CONSTANTS;
        this.legs = C.LEG_DISTANCES; this.legIndex = 0;
        this.player = { dist: 0, speed: 0, avgSpeed: 30 };
        this.rival  = { dist: 0, speed: 0 };
        this.combo = 0; this.maxCombo = 0;
        this.correct = 0; this.wrong = 0;
        this.thrustLockUntil = 0;
        this.currentWord = ''; this.wordIndex = 0;
        this.asteroid = null; // { word, index, dist } one at a time
        this.startCountdown(); // 3-2-1-GO banner, then state='racing'
        this.nextWord();
    }

    nextWord() {
        this.currentWord = WordDictionary.getRandomWord(this.game.player.getDifficulty());
        this.wordIndex = 0;
    }

    handleKeyPress(key) {
        if (this.state !== 'racing') return;
        if (key === ' ') return this.firePowerUp();          // Task 6
        const target = this.asteroid || null;                 // asteroid takes priority
        const word = target ? target.word : this.currentWord;
        const idx  = target ? target.index : this.wordIndex;
        const expected = word[idx];
        const correct = key.toUpperCase() === expected;
        this.game.player.recordLetterPerformance(expected, correct);
        if (!correct) {
            this.wrong++; this.combo = 0;
            this.thrustLockUntil = performance.now() + RaceMath.CONSTANTS.THRUST_LOCK * 1000;
            AudioManager.playWrong(); // reuse existing miss sound
            return;
        }
        this.correct++;
        if (performance.now() > this.thrustLockUntil)
            this.player.speed = RaceMath.applyThrust(this.player.speed, 'letter');
        // advance word/asteroid; on completion: 'word' thrust burst, combo++,
        // particles burst at ship position, score += word.length * 10 * multiplier,
        // asteroid → explosion + bonus, then nextWord()/clear asteroid
    }

    update(dt, time) {
        if (this.state !== 'racing') { this.warp && this.warp.render(time); return; }
        const C = RaceMath.CONSTANTS;
        this.player.speed = RaceMath.decay(this.player.speed, dt);
        this.player.avgSpeed = this.player.avgSpeed * 0.995 + this.player.speed * 0.005;
        this.player.dist += this.player.speed * dt;
        this.rival.speed = RaceMath.rivalSpeed(this.player.dist, this.rival.dist, this.player.avgSpeed);
        this.rival.dist += this.rival.speed * dt;
        this.warp && this.warp.setSpeed(this.player.speed / C.MAX_SPEED);
        this.warp && this.warp.render(time);
        // spawn asteroid every 8-14s (none in final 15% of a leg),
        // word from WordDictionary.getThemedWords('space','beginner') (3-letter)
        // leg/finish checks → legComplete banner or finishRace()
    }

    finishRace() {
        const total = this.legs.reduce((a, b) => a + b, 0);
        const won = this.player.dist >= total && this.player.dist >= this.rival.dist;
        const accuracy = this.correct / Math.max(1, this.correct + this.wrong);
        const stars = RaceMath.starsFor(won, accuracy);
        // score, updateSkill, recordGameCompletion('space-race', ...),
        // game.showResultScreen({...}) — mirror cosmic-runner's results shape
    }

    draw(ctx) {
        // 2D layer only: word HUD panel (big centered letters, typed part
        // highlighted green — reuse Cosmic Runner's word-render approach),
        // race progress bar (both ships as dots on a track line, gap label),
        // asteroid sprite + its word label, speed lines at high speed,
        // leg banners / countdown / photo-finish flash
    }

    getHUD() { return { skipGlobalHUD: true }; }
    pause() { this.pausedAt = performance.now(); }
    resume() { /* shift timers by pause duration, matching existing levels */ }
    cleanup() { this.warp && this.warp.destroy(); }
}
window.WarpRacerLevel = WarpRacerLevel;
```
`quitToMenu`/`restartLevel` in `main.js` don't call `cleanup()` on levels today — add `if (this.currentLevel?.cleanup) this.currentLevel.cleanup();` to both `quitToMenu()` and `restartLevel()` in `main.js` so the extra canvases don't leak.

- [ ] **Step 2: Wire into the app.** In `src/index.tsx` add before ui.js:
```html
<script src="/static/game/levels/warp-racer/race-math.js"></script>
<script src="/static/game/levels/warp-racer/warp-shader.js"></script>
<script src="/static/game/levels/warp-racer/warp-racer.js"></script>
```
In `main.js` `startLevel` switch add:
```js
case 'space-race':
    this.currentLevel = new WarpRacerLevel(this);
    break;
```
In `ui.js` levels array, update the space-race entry: name `'Warp Racer'`, description `'Race an alien rival at warp speed! Type words to fire your thrusters and win!'`, remove `comingSoon: true` (keep `difficulty: 3`).

- [ ] **Step 3: Playtest via playwright.** `npm run dev`; drive with playwright-cli: create profile (or pre-seed localStorage `cosmicTyper_profile` with an unlocked space-race), start Warp Racer, inject keystrokes for the displayed word (read it from a `window.game.currentLevel.currentWord` evaluate), simulate ~25 WPM for 60s. Screenshot: countdown, mid-race, asteroid encounter, photo-finish, results. Verify: race completes, stars match performance, no console errors, pause/ESC works mid-race.

- [ ] **Step 4: Run existing math tests still green** (`node --test tests/`), **then commit**:
```bash
git add -A public/static/game src/index.tsx
git commit -m "Add playable Warp Racer level (Level 3) core loop"
```

---

### Task 5: three.js ship layer with sprite fallback

**Files:**
- Create: `public/static/game/levels/warp-racer/ship-scene.js`
- Create: `public/static/game/models/player-ship-atlas.webp` + `rival-ship-atlas.webp` (generated offline)
- Modify: `src/index.tsx` (import map + script tag)
- Modify: `public/static/game/levels/warp-racer/warp-racer.js` (instantiate + feed state)

**Interfaces:**
- Consumes: models from Task 1; `level.playerState = {speedNorm, banking, worldOffset}` and `level.rivalGap` from Task 4.
- Produces: `window.ShipScene`:
  - `ShipScene.create(container)` → Promise<shipScene> — lazily `await import('three')` etc.; creates `<canvas id="ship-canvas">` inserted ABOVE `#warp-canvas`, BELOW `#background-canvas`... (order check: insert immediately after warp-canvas). Resolves with `.mode = '3d'`; on any load/GL failure resolves with `.mode = 'sprite'` (never rejects).
  - `.update(dt, playerState, rivalGap)` — positions/banks both ships, renders. In sprite mode this is a no-op and `.drawSprites(ctx, playerState, rivalGap)` is called by the level inside its 2D `draw()` instead.
  - `.fps` — rolling average, read by the watchdog.
  - `.forceSpriteMode()` — tears down GL, switches to atlas.
  - `.destroy()`.

- [ ] **Step 1: Import map in `src/index.tsx`** (in `<head>`):
```html
<script type="importmap">
{ "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.185.1/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.185.1/examples/jsm/"
} }
</script>
```
`ship-scene.js` stays a classic script; inside `create()` it does
`const THREE = await import('three')` (import maps resolve dynamic imports from classic scripts). three.js downloads only when Level 3 actually starts.

- [ ] **Step 2: Implement the 3D scene.**
  - `WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'high-performance' })`, `setPixelRatio(Math.min(devicePixelRatio, 1.5))`.
  - Camera: rear-chase 3/4 view — player ship lower-center facing away, slight top-down angle.
  - Player ship: GLTFLoader + DRACOLoader (`setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/')`), scaled to ~28% of viewport height. Banking: `rotation.z` eased toward `playerState.banking`; subtle bob (sin) at low speed, vibration at high speed.
  - Rival ship: rendered ahead/behind on the opposite lane offset, screen position derived from `rivalGap` clamped to ±40% viewport — off-gap it slides off-screen (an arrow indicator on the 2D HUD takes over, Task 4's progress bar already shows the gap).
  - Engine glow: additive-blended sprite planes at the nozzles, scale/opacity ∝ speedNorm (cheaper than bloom pass; try this FIRST). Only add `UnrealBloomPass` if the sprite glow underwhelms on screenshots — bloom is the single biggest perf risk.
  - Lighting: one directional + one ambient. No shadows.
- [ ] **Step 3: Generate sprite atlases offline.** Extend `scratchpad/glb-check.html`: render each ship at the chase-view angle at 9 banking rotations (-20°…+20°), 512×512 transparent canvas each, `canvas.toBlob` download; pack the 9 frames into a 3×3 atlas with ImageMagick (`magick montage -tile 3x3 -geometry +0+0 -background none frames*.png atlas.png`, then `magick atlas.png -quality 85 player-ship-atlas.webp`). Repeat for rival. Expected ≤ 300 KB each.
- [ ] **Step 4: Sprite mode + watchdog.** In sprite mode the level calls `shipScene.drawSprites(ctx, ...)` which `drawImage`s the correct banking frame at the same screen positions. Watchdog inside ShipScene: after 5s in 3d mode, if rolling fps < 45 → `forceSpriteMode()`, persist via `game.player.setSetting('warpRacerSpriteMode', true)`; on next `create()`, honor the setting and skip 3D entirely.
- [ ] **Step 5: Wire into level.** `start()`: `ShipScene.create(...).then(s => this.ships = s)` (race starts without waiting; ships pop in when ready — countdown covers the load). `update()`: `this.ships?.update(...)`. `draw()`: sprite-mode branch. `cleanup()`: `this.ships?.destroy()`.
- [ ] **Step 6: Playwright verification.** Same drive as Task 4 Step 3, now screenshot: ships visible in chase view over the warp tunnel, banking during thrust bursts, rival slides ahead/behind with the gap. Then force `forceSpriteMode()` via console, screenshot again — game still fully playable and good-looking. Check fps log ≥ 55 on dev machine in 3d mode.
- [ ] **Step 7: Commit** — `git add -A && git commit -m "Add 3D ship layer with sprite fallback for Warp Racer"`.

---

### Task 6: Power-ups, spectacle polish, and photo-finish

**Files:**
- Modify: `public/static/game/levels/warp-racer/warp-racer.js`, `constants` in `race-math.js` if new knobs needed

**Interfaces:**
- Consumes: existing combo/power-up UX conventions from AsteroidDefenseLevel (`powerUps` object, SPACE to fire, HUD indicators, notification banners).

- [ ] **Step 1: Implement the three power-ups** (combo thresholds 5/8/12, one charge each per race, SPACE fires the highest ready one — mirroring Asteroid Defense's pattern):
  - **Nitro Surge (5×)**: +35 speed instantly + 2s of no decay; warp shader briefly overdriven (`setSpeed(1.2)` internally clamped visual boost), 2D speed-streak particles, screen shake.
  - **Star Shield (8×)**: next asteroid auto-destroyed on contact (shield ring drawn around ship, pop effect).
  - **Hyperdrive (12×)**: 3s auto-warp at MAX_SPEED, asteroids vaporized, white-out flash in/out.
- [ ] **Step 2: Spectacle pass** — countdown "3·2·1·GO!" with scale-in animation (existing `AnimationManager` easings), leg-complete banner with leg times, photo-finish: when |gap| < 30m near the final line, brief slow-mo (`dt * 0.4` for 1.5s) + camera-flash strobes + "PHOTO FINISH!" banner; results screen shows WPM, accuracy, best combo, and win/lose copy ("You won the Galaxy Cup!" / "So close! Rematch?").
- [ ] **Step 3: Playwright screenshot pass of each power-up + photo-finish; iterate until they look spectacular. Commit.**

---

### Task 7: Audio

**Files:**
- Create: `public/static/audio/warp_engine_loop.mp3`, `warp_nitro.mp3`, `warp_countdown.mp3`, `warp_finish_fanfare.mp3` (only those that clear the quality bar)
- Modify: `public/static/game/audio.js` (register new sounds following existing pattern), `warp-racer.js` (trigger them)

- [ ] **Step 1: Generate SFX with ElevenLabs** (key provided by user IN SESSION ONLY — pass inline, never write to any file):
```bash
cd /private/tmp/.../scratchpad && for spec in \
  'warp_engine_loop|Smooth sci-fi spaceship engine hum loop, steady, seamless loop, no melody|6' \
  'warp_nitro|Powerful sci-fi nitro boost whoosh, rising pitch, exciting, kid-friendly|2' \
  'warp_countdown|Three short rising electronic beeps then a triumphant GO blast, racing game countdown|3' \
  'warp_finish_fanfare|Short triumphant sci-fi victory fanfare, bright synths, celebratory, kid-friendly|4'; do
  IFS='|' read -r name prompt secs <<< "$spec"
  curl -s -X POST https://api.elevenlabs.io/v1/sound-generation \
    -H "xi-api-key: $ELEVEN_KEY" -H "Content-Type: application/json" \
    -d "{\"text\": \"$prompt\", \"duration_seconds\": $secs}" -o "$name.mp3"
done
```
Listen-check by file size sanity + playing in the browser during the playwright session. Anything weak → reuse existing WAVs (`rocket_boost.wav` for nitro, `mega_missile.wav` for hyperdrive) instead of shipping a bad asset.
- [ ] **Step 2: Wire into AudioManager** following the existing registered-sound pattern (inspect `audio.js` first; engine loop volume ∝ speedNorm, restarted on resume). Duck the existing background music during the race like other levels do (`fadeMusicVolume(0.1, 1000)` is already applied by `startLevel`).
- [ ] **Step 3: Verify in playwright (no console errors, sounds trigger), commit.**

---

### Task 8: Final verification + docs

- [ ] **Step 1:** Full `node --test tests/` green; full playwright run-through: fresh profile → assessment → play Asteroid Defense (regression: levels 1–2 untouched) → unlock chain → Warp Racer full race → results → achievements fire (`first_complete_space-race` needs adding to `ACHIEVEMENTS` in player.js — add `'first_complete_space-race': { name: 'Speed Demon', description: 'Complete Warp Racer', icon: '🏎️' }` and `'perfect_space-race': { name: 'Warp Champion', description: 'Get 3 stars on Warp Racer', icon: '🏆' }`).
- [ ] **Step 2:** `npm run build` succeeds; check `dist/` total size delta (< ~10 MB added).
- [ ] **Step 3:** Update README.md: add Warp Racer to features/game modes (three game modes now).
- [ ] **Step 4:** Final commit. Offer the user the playtest.

---

## Self-review notes

- Spec coverage: rendering layers (T3/T5), core loop + rival + hazards (T4), power-ups/photo-finish (T6), audio (T7), assets (T1), tests (T2 + playwright throughout), achievements/README (T8). Higgsfield explicitly reserved/unused — matches spec.
- Deliberate deviation from strict per-step TDD: only `race-math.js` is unit-testable; rendering/gameplay files are verified visually via playwright screenshots per task, which is the honest test for a canvas game.
- Type consistency checked: `RaceMath.applyThrust/decay/rivalSpeed/starsFor`, `WarpShaderLayer.setSpeed/render/destroy/ok`, `ShipScene.create/update/drawSprites/forceSpriteMode/destroy/fps/mode` used consistently across tasks.
