# Cosmic Typing 🚀

A fun, kid-friendly typing game with a space theme. Built for young beginner typists.

**[▶️ Play Now](https://typing.krishvik.com)**

[![Cosmic Typing Gameplay](public/static/images/og.jpeg)](https://typing.krishvik.com)

![License](https://img.shields.io/badge/license-MIT-blue)

## Features

- 🎮 **Three Game Modes**: Asteroid Defense, Cosmic Runner, and Warp Racer
- 📖 **Word-Based Typing**: Age-appropriate vocabulary, not random letters
- 🔥 **Combo System**: Power-ups unlock as combos build
- ⭐ **Star Ratings**: Angry Birds-style progression (1-3 stars per level)
- 🎯 **Adaptive Difficulty**: Tracks weak letters and adjusts accordingly
- ✨ **Visual Effects**: Particle explosions, screen shake, parallax backgrounds
- 🔊 **Audio Feedback**: Sound effects and background music

## Quick Start

```bash
# Install dependencies
npm install

# Run development server
npm run dev

# Build for production
npm run build

# Deploy to Cloudflare Pages
npm run deploy:prod
```

## Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Vanilla JS + HTML5 Canvas |
| Backend | [Hono](https://hono.dev/) |
| Audio | Web Audio API |
| Hosting | Cloudflare Pages |
| Storage | localStorage |

## Project Structure

```
├── src/
│   └── index.tsx           # Hono app entry point
├── public/static/
│   ├── style.css           # Styles
│   ├── audio/              # Sound effects & music
│   └── game/
│       ├── main.js         # Game controller
│       ├── audio.js        # Audio manager
│       ├── particles.js    # Particle system
│       ├── player.js       # Player profile & progress
│       ├── words.js        # Word dictionary
│       ├── ui.js           # UI components
│       └── levels/
│           ├── asteroid-defense.js
│           └── cosmic-runner/
└── package.json
```

## Game Modes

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
