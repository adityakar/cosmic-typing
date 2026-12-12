# Sky Sprint

Build a keyboard-first flight adventure for an eight-year-old who knows his way around a computer. Typing is the flight control. Give him a reason to look up after a word and a reason to play again tomorrow.

The home screen at / pairs a fox pilot and a red plane with three illustrated route buttons. Play immediately or use arrows to change course. Keep the previous game at /classic. Offer sound, instructions and reduced motion. Store only local preferences and route records.

Each flight takes a minute or two. Chase a trail of golden hoops between floating islands. Each letter moves the plane, a finished word sends it through a hoop. Every third of the course earns a star and an aerobatic celebration. A miss leaves the word intact and highlights the right key. No lives, timeouts or lost progress. Reward consecutive clean words. Vary words on replay. Breeze past short everyday words, explore longer ones at sunset, then try coding vocabulary inspired by Scratch under the aurora. All routes are open.

Track correct letters per five per minute from first attempt, excluding pauses, and accuracy from letter attempts. Pause on focus loss. Show results with a personal best, replay, next flight and home. Work without audio, local storage or WebGL. Keep all media local and never transmit typing.

## Flight rules after review

- Breezy Isles, Sunset Canyon and Aurora Peaks have 15 gates each. Every five gates earns a flight star. Best WPM and best accuracy are independent per course. Three clean words light the trails. Each letter plays a rising note. A miss gives a gentle audio cue and a persistent key hint.
- Aurora Peaks executes blocks. Type if, then, left, else, right to bank towards a star whose position decides the branch. Repeat a spin twice, clone wingmen and orbit forever (until the flight ends). Run the conditional again with the opposite input. Show the active command and branch so the pilot can follow the program.
- Ignore held key repeats, shortcuts, composition and nonletters. Escape pauses, Enter resumes. Pause on blur and after 30 seconds without typing. Support touch via a QWERTY deck. Follow OS reduced motion by default. The fallback must play immediately and stay usable on connection or WebGL failure.
- Use Three.js WebGL2 with scripted flight. A physics simulation would add no control here. Keep the first view under 1 MB transferred plus lazy flight assets. Use original artwork, Tripo HD 3.5 meshes and ElevenLabs audio created for this project. Bundle fonts and runtime locally for the new game. No runtime service keys.

## Playtest revisions

- At gates 4, 8 and 12 in the first two courses, two words steer to different power-ups. Left protects the next slip and right doubles points for three words. Correct letters per minute remain independent of points.
- In Sunset Canyon a robot named Pip races at 90% of the most recent canyon speed, using the island result or an 11 WPM opening pace for a first race. Losing still earns stars.
- Aurora uses a fixed program and varies the first star position. Each block clears a gate, including both branch bodies. Only the chosen bank executes. The wingmen run their own forever loop in parallel.
- Completing a route unlocks a paint job. Narration, effects and music are adjustable. Idle pause excludes the idle window.
- The hangar lets players switch Kit's paint, or fly as Pip and Luna after finishing their courses. Kit races when Pip is selected. Full screen requires a gesture. Provide home screen guidance on iPhone and keep the flight usable if the browser refuses.
