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

test('idle player always falls behind: rival pace floor beats cruise', () => {
    // player idling at cruise, rival far ahead — rival must NOT slow below cruise
    assert.ok(RaceMath.rivalSpeed(500, 900, C.MIN_SPEED) > C.MIN_SPEED);
    assert.equal(C.RIVAL_MIN_SPEED > C.MIN_SPEED, true);
});

test('impact stun crashes speed well below cruise', () => {
    assert.ok(C.IMPACT_SPEED < C.MIN_SPEED * 0.5);
    assert.ok(C.STUN_TIME > 1);
});

test('decay idles down to cruise speed (MIN_SPEED), never below', () => {
    let v = 100;
    for (let i = 0; i < 600; i++) v = RaceMath.decay(v, 1 / 60);
    assert.ok(v >= C.MIN_SPEED && v < C.MIN_SPEED + 6, `idled to ${v}`);
});

test('a steady ~20WPM beginner reaches a mid-range equilibrium', () => {
    // 20 WPM ≈ 1.7 letters/sec + 0.33 word-completions/sec, deterministic cadence
    let v = 0;
    let letterAcc = 0, wordAcc = 0;
    for (let t = 0; t < 60; t += 1 / 60) {
        v = RaceMath.decay(v, 1 / 60);
        letterAcc += 1.7 / 60;
        wordAcc += 0.33 / 60;
        if (letterAcc >= 1) { letterAcc -= 1; v = RaceMath.applyThrust(v, 'letter'); }
        if (wordAcc >= 1) { wordAcc -= 1; v = RaceMath.applyThrust(v, 'word'); }
    }
    assert.ok(v > C.MIN_SPEED && v < 80, `equilibrium ${v} out of range`);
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

test('fast accurate typing outruns Zorp: rival speed is capped', () => {
    assert.ok(RaceMath.rivalSpeed(500, 500, 96) <= C.RIVAL_MAX_SPEED);
    assert.ok(C.RIVAL_MAX_SPEED < C.MAX_SPEED);
});

test('rubber-band is asymmetric: chasing you is gentler than easing off', () => {
    assert.ok(C.RIVAL_CATCHUP_STRENGTH < C.RIVAL_EASEOFF_STRENGTH);
});

test('stars: finish=1, win=2, win+90% accuracy=3', () => {
    assert.equal(RaceMath.starsFor(false, 0.99), 1);
    assert.equal(RaceMath.starsFor(true, 0.80), 2);
    assert.equal(RaceMath.starsFor(true, 0.90), 3);
});

test('leg distances scale with difficulty, beginner race is short', () => {
    assert.deepEqual(RaceMath.legDistances('beginner'), [800, 950, 1100]);
    const sum = (a) => a.reduce((x, y) => x + y, 0);
    assert.ok(sum(RaceMath.legDistances('hard')) > sum(RaceMath.legDistances('beginner')));
    assert.deepEqual(RaceMath.legDistances('unknown-difficulty'), RaceMath.legDistances('beginner'));
});
