# Cosmic Typing · Sky Sprint

A 3D air race controlled by typing. Choose a course with the arrow keys, choose a class, and press Enter to fly. After the countdown, type the word on screen. No need to steer. Use Space or tap the item button to activate a power. Escape pauses. Touch screens have an on-screen keyboard.

## The race

- Each correct letter builds thrust. Keep typing to hold altitude. Five clean words trigger overdrive. Listen for a sputtering engine and type to pull up before you stall.
- If the plane falls, a balloon returns you to the last checkpoint. The other pilots keep racing. Correct letters still count during the rescue.
- Finish a glowing word before its timer expires to earn a pickup. At a fork, the first letter selects the word. Both words have the same deadline. If you miss it, finish typing to fly on.
- The first lap helps keep the pack together. The assistance fades on the second lap. Finish first, second or third to earn three, two or one stars.
- Practice removes opponents and stalls. Rookie, Racer and Ace increase the pace and shorten the grace period. The game adjusts each class within a limited range using the previous run on the course.

| Pickup | Effect |
| --- | --- |
| Boost | Accelerate for a short time |
| Shield | Block one hit |
| Star Rocket | Chase the next rival ahead and briefly spin them out |
| Flares | Divert an incoming Star Rocket |
| Gust | Spin the leading rival |
| Comet | Gain a longer boost and protection |
| Cyclone | Spin both rivals |
| Frost | Slow both rivals |

You carry one item at a time. Look for the gold **READY!** button. Press Space or tap the button when you want to use it. Trailing pilots see more attacks. Leaders see more shields and flares. If there’s nobody eligible to chase, the Star Rocket turns into a Boost. Practice offers speed items only.

Listen for the rocket warning. Use a shield, Comet or flares before the countdown ends. Once each lap, a player with no protection can earn an emergency dodge by typing three clean letters during the warning. You can keep typing during a spin.

## Courses and rewards

| Flight | Course | Finish reward |
| --- | --- | --- |
| Breezy Isles | Coastal bridges, floating windmills and short words | Lagoon Blue paint |
| Sunset Canyon | A winding river between red mesas and longer words | Pip, Blue Bolt and Sunbeam paint |
| Aurora Peaks | Fly an air show with typed branches, repeat and forever | Luna, Moon Glider and Nebula Violet paint |

Choose **Hangar** on the home screen to see your fleet. Drag to rotate the model and switch between aircraft and pilot. You can preview every pilot. Kit recovers faster after stalls, Pip gets longer boosts and Luna recovers faster from gusts.

The gear opens instructions, audio controls, graphics, reduced motion and keyboard options. Full screen depends on browser permission. On iPhone use Safari’s Share menu, Add to Home Screen and Open as Web App.

Scores and preferences are local to each browser. Speed uses five correct letters per word and excludes pauses. No typed data is sent to a server. Earlier cosmetic unlocks carry over. Race records start fresh.

## Development

Use Node 22 or later. All media and runtime dependencies are local. No service keys are needed.

```sh
npm ci
npm test
npm run dev
```

Run the browser check in a new Playwright CLI session, using the URL printed by Vite. The check drives two laps on each course in real time and takes several minutes.

```sh
playwright-cli -s=sky-test open http://localhost:5173/
playwright-cli -s=sky-test run-code --filename=tests/sky.playwright.js
playwright-cli -s=sky-test close
```

- `npm run build` creates the Cloudflare Pages build in `dist/`.
- `npm run build:aws` also creates the static build in `dist-aws/`.
- `src/sky/race.js` is the fixed-step simulation and `src/sky/instruments.js` handles the race HUD.
- `src/sky/world.js` follows a closed 3D course. Auto quality adjusts pixel density, shadow maps, cloud sampling and water reflections using frame timings. A lightweight view keeps the same simulation running on WebGL loss.
- See [credits and licenses](public/static/sky/credits.txt) for the artwork, models, sound and libraries.
