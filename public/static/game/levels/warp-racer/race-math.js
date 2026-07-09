// ============================================
// WARP RACER - Pure race math (node-testable, no DOM)
// Loaded as <script type="module">; also imported by tests/race-math.test.mjs
// ============================================

const RaceMath = {
    CONSTANTS: {
        // ponytail: all numbers below are playtest knobs, tuned for target
        // equilibria (20WPM≈45 m/s, 40WPM≈85 m/s), not physics
        MAX_SPEED: 100,          // m/s
        MIN_SPEED: 8,            // ship never fully stops (kid-friendly)
        LETTER_THRUST: 6,        // m/s per correct letter
        WORD_BONUS: 20,          // m/s burst on word completion
        PENALTY: 5,              // m/s lost on asteroid hit
        DECAY_RATE: 0.35,        // fraction of speed lost per second
        RIVAL_MIN_SPEED: 15,
        RIVAL_BAND_DIST: 150,    // meters over which rubber-band saturates
        RIVAL_BAND_STRENGTH: 0.25,
        RIVAL_EVEN_FACTOR: 0.95, // rival slightly slower when even → winnable
        // per-difficulty leg distances: a beginner (~8-20 WPM) still gets a
        // ~2 minute race, not a 4 minute slog
        LEG_DISTANCES: {
            beginner: [500, 600, 700],
            easy: [800, 950, 1100],
            medium: [1100, 1350, 1600],
            hard: [1200, 1500, 1800]
        },
        THRUST_LOCK: 0.35,       // seconds of no thrust gain after a typo
        ASTEROID_ARRIVAL: 9,     // seconds from spawn to impact if word unfinished
        ASTEROID_INTERVAL: [10, 16] // seconds between spawns ([8,14] above beginner)
    },

    legDistances(difficulty) {
        return this.CONSTANTS.LEG_DISTANCES[difficulty] || this.CONSTANTS.LEG_DISTANCES.beginner;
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
