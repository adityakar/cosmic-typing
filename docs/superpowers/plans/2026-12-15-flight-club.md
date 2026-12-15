# Flight club milestones

1. Reproduce feedback, test race input, medal qualification, saved runs, rotation, audio and highlight selection before changing code.
2. Update race logic, Story routing, rewards, flight school, class suggestions. Exercise legacy and new saves.
3. Inspect original animation frames, prepare opening challenge shots, align both dubs, test timing, buffering and byte ranges.
4. Implement runway and waterfall rendering, landing variants and action replay. Inspect actual WebGPU and WebGL2 shots.
5. Implement shared ticket art, press feedback and settings. Verify narrow portrait, landscape, keyboard and reduced motion.
6. Review the diff, run the full test gate and build, confirm preview URLs, update draft PR 2. No deployment.

## Playtest checklist

- [x] 01. Resolve the desktop Space conflict. Check gaps, glides, ordinary words, Enter and repeated keys.
- [x] 02. Restore the full awards exchange and align each framing with Blaze's mouth.
- [x] 03. Give Blaze a face-to-face challenge before the final. Verify both orientations.
- [x] 04. Enlarge Thunderbolt without sinking the wheels or blocking Kit's camera.
- [x] 05. Align the rush of water and visible spray on both courses and in school.
- [x] 06. Check prompt rotation and improve ordinary word variety across flights.
- [x] 07. Give the runway asphalt grain, seams, rubber marks and light response.
- [x] 08. Replace the post-ceremony loop with Home and Replay Story.
- [x] 09. Prefer actual action highlights. Remove the fixed landing clip.
- [x] 10. Illustrate menus and cards, add press sounds and verify phone layouts.
- [x] 11. Add optional vibration on touch, including typing. Guard unsupported devices.
- [x] 12. Replace confetti, vary touchdown shots and preserve reduced motion.
- [x] 13. Invite new Story players to school and take graduates back to Story.
- [x] 14. Verify same-browser progression, resume and safe legacy save handling.
- [x] 15. Require first in all three Story qualifiers. Keep Quick Race open.
- [x] 16. Duck the music beneath the coach and restore it without restarting.
- [x] 17. Add selectable cosmetic rewards and optional class invitations.
- [x] 18. Blend the end of each chapter film into course-specific loading art. Keep Skip immediate and respect reduced motion.
- [x] 19. Separate the box contact sound from the item award. Verify real audio starts on Sunset Canyon and Aurora Peaks.

## Idea log

- Shipped in this pass. A gold medal board with direct retries, selectable wing trails and a champion's flight ticket. Play a warm engine-room click on button presses. Use curved spray droplets at the lens edges so the next word stays readable.
- Future possibilities, outside this pass. A personal-best ghost, a family time trial with local pilot profiles and a hangar photo mode.


## Implementation and evidence

- The end of a qualifier writes a best place on this browser. Old trophies survive even if old placements are short of the three-gold rule for a fresh challenge. Practice does not earn trail milestones. Race 3 earns Solar flare, race 6 earns Mint comet and race 12 earns Supernova. The next class is offered after a cup or three consecutive same-class Quick Race wins.
- The two new cockpit shots used Kling 4.5 Preview. Two 4-second drafts and their 1080p finalizations cost an estimated USD 1.968. We kept the Midnight stadium reveal, followed it with Blaze's challenge, and retimed the existing ceremony footage against the ElevenLabs lines. The two framings have different voice timings and a separate opening laugh only on the wide shot.
- Ordinary typing decks are shuffled without replacement. Story moves, launch, land, item vocabulary, first-flight coaching and purposeful spelling review remain deliberate repeats.
- The test suite covers early or repeated Space, class and trail selection, missed golds, active runs, music automation and late impact clips. Browser checks covered the Story invitation through graduation on touch, the championship and replay reset, action replay, class promotion and trail persistence, and the end-of-film overlap with loading. The real-time Quick Race check completed six laps.
- Previewed the runway, wet lens, touchdown cameras and fireworks with WebGPU and WebGL2. Input traces on simulated touch recorded 7 ms for typing and 14 ms for buttons. Physical vibration strength cannot be judged in emulation.
- One overloaded parallel test missed a dialogue timing threshold. Repeating the complete sequence in isolation passed all cues for both orientations. Keep long GPU tests and media recording serial on this Mac.

## Final checks

- 113 automated node checks passed. Both build targets passed. Six real-time Quick Race laps and an accelerated four-chapter championship completed. A focused browser test verified the final replay was a spinout, then accepted Racer and equipped an unlocked trail. Both choices persisted after reload.
- The isolated video run verified seven edits per orientation, 16 portrait voice cues and 17 landscape cues. The extra landscape cue covers Blaze's laugh.
- Takeoff sample on the Mac, 210 frames. WebGPU at 1360 × 800 measured 60.0 fps and 18.0 ms p95. Emulated WebGL2 at 880 × 292 measured 60.2 fps and 17.1 ms p95. This is not a phone hardware or whole-course benchmark.
- Claude reviewed the spec, plan and code. Gemini reviewed mobile performance. We reduced the asphalt atlas to a 512 × 512 repeating texture, precomputed drop and spark directions and shortened the replay history. A camera pass also removed foreground hoops inside the close replay orbit.


## Follow-up checks

- The original movies used different pauses in the middle of Blaze’s lines. We converted the performance of each framing into his established voice, aligned the words, and adjusted the audio against the actual mouth frames. The movie tests verify cue timing for the full challenge and ceremony in both orientations. Lip sync remains an artistic check.
- The old Sunset offer event never played the box effect. A fast Aurora choice could restart the same audio element. Both courses now emit one pickup event, play a predecoded contact chime, then use a different buffer for the item. A two-box test on each course recorded the expected four buffer starts. The cutoff test covers 928 boosted approach cases.
- Replaced the drawn overlay with one batch of lens droplets. The droplets sample the rendered scene only during crossings at higher quality. Low quality uses fewer highlights without the frame copy. The quality change and first render are prepared behind loading. The lens is excluded from the water mirror. The medium-cost alternative of always running a full-screen distortion pass was left out.
- On this Mac, Chrome Auto measured 60.0–60.3 fps across three repeats each on WebGPU and two phone-sized WebGL2 viewports. Worst frame on the first desktop pass fell from 427 ms in the cold shader prototype to 27 ms. These are development checks in an isolated browser, not Galaxy S23 Ultra results.
- Rendering references include [Codrops’ Rain & Water Effect Experiments](https://tympanus.net/codrops/2015/11/04/rain-water-effect-experiments/) and [Three.js shared viewport texture](https://threejs.org/docs/pages/ViewportSharedTextureNode.html).

Final gate on the combined build passed 117 node checks, Cloudflare Pages and static builds. Both local previews reached play without startup movie downloads. WebKit on the Mac completed the three desktop crossings with p95 frames of 11 ms. A separate Chrome check forced the Performance tier on a portrait viewport and measured 55.3 fps on the first pass and 60.4 fps on each repeat. The test places the racer immediately upstream of the curtain. These samples do not measure an entire lap or predict a specific phone's frame rate.
