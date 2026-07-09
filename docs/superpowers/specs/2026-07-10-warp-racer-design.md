# Warp Racer (Level 3) — Design

**Date**: 2026-07-10 · **Status**: Approved by Aditya (concept + tech choices via Q&A)

## Summary

Level 3 of Cosmic Typing: a warp-speed race against an alien rival pilot. Typing
words fires the player's thrusters — words-per-minute literally becomes speed.
Visually it is the game's showpiece: a procedural WebGL2 warp-tunnel shader
background, a real 3D player ship (compressed GLB via three.js) with engine
bloom, and the existing 2D canvas/DOM layers for words, particles, and UI.

Fills the existing `'space-race'` placeholder slot (id kept — no profile
migration). Display name: **Warp Racer**, icon 🏎️ → 🚀-style racing theme.

## Player experience

- **Audience**: ~8-year-olds transitioning from letters to full words.
  Research: urgency must come from a rival/meter, not fail states; whole-word
  typing is the right unit; racing is a top fantasy for this age.
- **Core loop**: a word (from `WordDictionary`, sized to player difficulty)
  shows in a large HUD panel. Correct letter = small thrust tick; word complete
  = thrust burst + next word. Wrong letter = thruster fizzle for a beat (no
  health/death). Speed decays gently when idle.
- **Hazards**: asteroids drift into the lane labeled with a short word; type it
  to blast through (points + explosion) or take a speed penalty. No deaths.
- **Rival AI**: rubber-bands to the player's recent WPM — always visible,
  always catchable, never runs away.

## Race structure & scoring

- 3 legs (= waves), fixed distance each, visible progress bar, photo-finish
  moment, "leg complete" banner between legs (Asteroid Defense pattern).
- **Stars**: 1★ finish · 2★ beat rival overall · 3★ beat rival + ≥90%
  accuracy. Player always finishes; losing = fewer stars + rematch prompt.
- **Power-ups** (existing combo pattern, SPACE to fire):
  - 5× combo — **Nitro Surge**: speed burst + screen streaks
  - 8× combo — **Star Shield**: next asteroid can't slow you
  - 12× combo — **Hyperdrive**: short auto-warp, vaporizes lane
- Progress/achievements through existing `PlayerProfile.recordGameCompletion`
  with levelId `'space-race'`.

## Rendering: four stacked layers (bottom → top)

1. **Warp shader canvas** (new): raw WebGL2 fullscreen-quad fragment shader —
   procedural warp tunnel, nebula, star streaks. `speed` uniform driven by
   player velocity (idle drift → hyperspace). Rendered at ~half resolution,
   CSS-upscaled. No library. Context-loss handled.
2. **Ship canvas** (new): three.js (~0.185 via CDN import map, no bundler),
   `WebGLRenderer({alpha:true})`. Player GLB in rear-chase 3/4 view, banking
   with speed; rival GLB (Fighter 232). Bloom-only postprocessing. Both
   canvases `pointer-events: none`; `setPixelRatio` kept in sync with 2D layer.
3. **Existing game canvas (2D)**: word HUD, asteroid word labels, existing
   `ParticleEmitter`, race progress bar, popups.
4. **Existing DOM overlay**: intro/pause/results via existing `GameUI`.

**FPS watchdog**: sample first ~5s of gameplay; if sustained < ~45fps, tear
down the three.js layer and switch ships to pre-rendered sprite atlases
(offline renders of the same GLBs, <1 MB) drawn on the 2D canvas. Same
gameplay, guaranteed Chromebook-safe. Choice persisted in settings so the
check doesn't repeat every run.

## Assets

- **Player ship**: `Downloads/space fighter ship.glb` (126 MB) compressed with
  `@gltf-transform/cli optimize` (meshopt/draco + WebP textures) to ≤5 MB
  (2.55 MB proven in test run). Only the compressed copy enters the repo, at
  `public/static/game/models/`.
- **Rival ship**: `Downloads/Fighter 232.glb` (13.9 MB) — same pipeline, ≤2 MB.
- **SFX**: ElevenLabs (key via local env var only, never committed): engine hum
  loop, thrust burst, nitro, countdown beeps, finish fanfare. Reuse existing
  WAVs where they fit (rocket_boost, explosions, warning_alarm).
- **Higgsfield**: reserved (≤200 credits) — only if procedural shader visuals
  underwhelm (e.g. nebula texture) or for promo art. Not needed for v1.

## Files

```
public/static/game/levels/warp-racer/
  constants.js    # tuning: leg distances, decay, rubber-band strength, thrust
  warp-shader.js  # WebGL2 background layer
  ship-scene.js   # three.js layer + sprite fallback + FPS watchdog
  warp-racer.js   # WarpRacerLevel: start/update/draw/handleKeyPress/getHUD
public/static/game/models/   # compressed GLBs (+ sprite atlases if generated)
```

Small edits: `src/index.tsx` (import map + script tags), `main.js` (one
`case 'space-race'`), `ui.js` (un-placeholder the card, rename to Warp Racer).

## Testing

- playwright-cli: drive the level headed, inject synthetic keystrokes at target
  WPM, screenshot idle / mid-race / nitro / photo-finish, log FPS. Iterate on
  stills; Aditya does the human playtest.
- One small self-check for the pure logic (thrust/decay/rubber-band math).

## Explicitly out of scope (v1)

GSAP (existing `AnimationManager` suffices) · video-scrub (research: unviable
seek latency) · multiplayer/leaderboards · full-3D asteroid field · mobile.
