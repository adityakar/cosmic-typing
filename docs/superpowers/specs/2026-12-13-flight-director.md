# Flight director

Prioritize the M5 while retaining a working lower tier. Measure actual scenes. Use Three's WebGPU renderer with TSL, screen-space effects only where supported and useful, and a WebGL2 path. Planar reflection should keep the player's plane visible during low passes even near the screen edge. Keep path tracing optional for offline studies, outside interactive racing. Preserve input latency and pause semantics.

Choose one to five laps, default two. After the countdown, type a launch word to roll down a marked runway. Lift off, race, fly past the finish and type a landing word to bring the aircraft down gently. Lock finishing order at the line. Don't make slow pilots circle forever on a missed prompt. Maintain the word during a stall.

Use a short 1.8-second camera cut for an earned unblocked spin affecting the player or an opponent. Max two per race, with spacing, a switch and reduced motion support. Ease back to the chase camera. Protect lift, continue accepting normal letters and slow the whole simulation and timers equally. No cuts at launch, landing or while paused.

For the arcade Star Rocket, animate a hatch opening, a brief falling phase, ignition, curved chase and hit. Orient the stylized prop along its visual path. Rich trails, thrust light, flames, layered expanding smoke and sparks for power-ups and flares, a round shield with an impact pulse, and synchronized game audio. No changes to the release workflow, and no multiplayer in this pass.

## Playtest decisions
Keep the existing boost and shield styling while changing audio. Each wheel puffs smoke at contact. Spinouts produce a local engine flash, amber sparks and a dark smoke trail. Near the sea, wind ripples and individual wakes distort the reflected aircraft. Show the launch word while counting down from seven (Rookie or Practice), five (Racer) or four (Ace). The two AI pilots start on green with separate reaction times. A late player must finish typing before taking off. Show land on final approach and keep flying. If the word is still incomplete, allow a brief rolling grace period before automatic landing. Score and order are saved before touchdown. The optional cut holds lift and integrates one third of a normal step on every simulation tick, retaining real elapsed time for WPM.
