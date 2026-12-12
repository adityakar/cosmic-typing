# Cosmic Typing · Sky Sprint

Fly a tiny plane by typing the words in the rings. Press Enter to start, use the arrow keys to choose a course and Escape to pause. On touch screens, tap the letters on the flight deck. The gear opens instructions, sound, motion and keyboard settings. The plane icon opens your hangar.

| Flight | Goal | Reward |
| --- | --- | --- |
| Breezy Isles | Learn the controls with short words. | Lagoon Blue |
| Sunset Canyon | Race Pip or Kit at a pace based on your recent typing. | Pip and the Blue Bolt, Sunbeam paint |
| Aurora Peaks | Type a program to steer toward the star and lead an air show. | Luna and the Moon Glider, Nebula Violet paint |

A slip keeps your progress. At a fork, the first letter selects a ring. Take the left ring to protect your streak from one mistake or the right ring for double points on the next three words. Three clean words light up rainbow trails. Every five rings earn a star. Finish even if your rival gets there first.

The speed calculation uses five correct letters per word and excludes pauses. Accuracy counts every attempted letter, including mistakes protected by a shield. Records, unlocks and preferences stay in this browser. The game sends no keystrokes to a server.

Use the four corners button for full screen where supported. On iPhone, use Safari’s Share menu, Add to Home Screen and Open as Web App. System indicators can remain visible.

## Development

Use Node 22 or later. Run the browser check in a fresh Playwright session because it completes the courses and saves local scores in that session.

```sh
npm ci
npm test
npm run dev
# In another terminal use the URL Vite printed
playwright-cli -s=sky-test open http://localhost:5173/
playwright-cli -s=sky-test run-code --filename=tests/sky.playwright.js
playwright-cli -s=sky-test close
npm run build
npm run build:aws
```

Hono serves Sky Sprint at `/` and the original game at `/classic`. The static build also provides `/classic/index.html`. Vite bundles the flight client separately. The Three.js WebGL2 scene loads after Play. A lightweight flight view keeps the same rules if the GPU or a model is unavailable. All new assets are local. See [credits](public/static/sky/credits.txt). No API keys are needed at runtime.

## Cosmic Typing Classic

### Asteroid Defense 🌍
Type letters to shoot falling asteroids before they hit Earth. Complete waves to earn stars.

**Power-ups:**
- 🚀 Mega Missile (5 combo) - AoE blast
- ⚡ Hyper Laser (10 combo) - Instant hit shots  
- 💥 Orbital Strike (15 combo) - Screen clear

### Cosmic Runner 🏃
Type letters to destroy obstacles while running through space. Defeat elite bosses by typing full words.

**Power-ups:**
- ⚡ Rapid Fire (5 combo) - Faster projectiles
- 💥 Explosive (8 combo) - AoE damage
- 🔥 Spread Shot (12 combo) - Multi-target

### Warp Racer 🏎️
Race an alien rival through a warp tunnel — typing words fires your thrusters, so your words-per-minute literally becomes your speed. Blast incoming asteroids by typing their words. Rendered with a WebGL2 warp-tunnel shader and real 3D ships (three.js), with an automatic sprite fallback for low-end machines.

**Power-ups:**
- ⚡ Nitro Surge (5 combo) - Instant speed burst
- 🛡 Star Shield (8 combo) - Deflects the next asteroid
- 🌀 Hyperdrive (12 combo) - 3 seconds of max-speed auto-warp

## Deployment

### Cloudflare Pages (Recommended)

```bash
export CLOUDFLARE_API_TOKEN=your_token
npx wrangler pages deploy dist --project-name your_project_name
```

### AWS S3 + CloudFront

```bash
npm run build:aws
aws s3 sync dist-aws/ s3://YOUR_BUCKET --delete
```

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## Credits

- Warp Racer ship models: free 3D models ("Space Fighter Ship" and "Fighter 232"), compressed for web delivery. <!-- TODO: add source links + license/attribution -->
- Warp Racer sound effects generated with ElevenLabs.

## License

MIT © [Aditya Kar](https://github.com/adityakar)

---

**Made with ❤️ for young space cadets learning to type!**
