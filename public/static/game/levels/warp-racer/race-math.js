// ============================================
// WARP RACER - Pure race math (node-testable, no DOM)
// Loaded as <script type="module">; also imported by tests/race-math.test.mjs
// ============================================

const RaceMath = {
    CONSTANTS: {
        // ponytail: all numbers below are playtest knobs, tuned for target
        // equilibria (20WPM≈45 m/s, 40WPM≈85 m/s), not physics
        MAX_SPEED: 100,          // m/s
        MIN_SPEED: 42,           // cruise speed — both racers always FLY, never crawl
        LETTER_THRUST: 6,        // m/s per correct letter
        WORD_BONUS: 20,          // m/s burst on word completion
        IMPACT_SPEED: 16,        // speed crashes here on asteroid impact
        STUN_TIME: 2.0,          // seconds limping back to cruise after impact
        WRONG_RIVAL_BOOST: 8,    // meters Zorp surges per wrong letter
        IMPACT_RIVAL_BOOST: 25,  // meters Zorp surges when an asteroid hits you
        DECAY_RATE: 0.35,        // fraction of speed lost per second
        RIVAL_MIN_SPEED: 48,     // above cruise: idle typing = falling behind
        RIVAL_BAND_DIST: 150,    // meters over which rubber-band saturates
        RIVAL_CATCHUP_STRENGTH: 0.14, // gentle when chasing YOU — a good lead holds
        RIVAL_EASEOFF_STRENGTH: 0.22, // generous when YOU are chasing — stays catchable
        RIVAL_MAX_SPEED: 88,     // fast accurate typing (90+) genuinely outruns Zorp
        RIVAL_EVEN_FACTOR: 0.965, // Zorp runs just under your pace when even
        // per-difficulty leg distances: a beginner (~8-20 WPM) still gets a
        // ~2 minute race, not a 4 minute slog
        // cruise is ~42 m/s now, so distances are up to keep races ~1-2 min
        LEG_DISTANCES: {
            beginner: [800, 950, 1100],
            easy: [1100, 1300, 1500],
            medium: [1400, 1700, 2000],
            hard: [1600, 2000, 2400]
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
        // asymmetric rubber-band: Zorp chases you gently (a lead you earned
        // holds), but eases off generously when you fall behind
        const strength = band > 0 ? C.RIVAL_CATCHUP_STRENGTH : C.RIVAL_EASEOFF_STRENGTH;
        const speed = playerAvgSpeed * (C.RIVAL_EVEN_FACTOR + band * strength);
        return Math.min(C.RIVAL_MAX_SPEED, Math.max(C.RIVAL_MIN_SPEED, speed));
    },

    starsFor(won, accuracy) {
        if (!won) return 1;
        return accuracy >= 0.9 ? 3 : 2;
    }
};

if (typeof window !== 'undefined') window.RaceMath = RaceMath;
export { RaceMath };
