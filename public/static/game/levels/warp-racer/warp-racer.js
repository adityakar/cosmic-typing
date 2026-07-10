// ============================================
// WARP RACER - Level 3 (id: 'space-race')
// Typing words = thrust. Race a rubber-banded alien rival
// through the warp tunnel. The player always finishes; the
// rival decides the stars, never a fail state.
// ============================================

class WarpRacerLevel {
    constructor(game) {
        this.game = game;
        this.id = 'space-race';
        this.name = 'Warp Racer';
        this.icon = '🚀';
        this.description = 'Beat Zorp the alien racer to the finish line! Type words to fire your thrusters!';

        this.canvas = game.gameCanvas;
        this.state = 'ready'; // ready | racing | finished

        // Kick off the 3D ship layer load now — the level intro (tips +
        // countdown, ~8s) runs before start(), covering the CDN/model load.
        this.destroyed = false;
        this.ships = null;
        if (typeof ShipScene !== 'undefined') {
            ShipScene.create(document.getElementById('game-container'), game).then((s) => {
                if (this.destroyed) { s.destroy(); return; }
                this.ships = s;
            });
        }
    }

    start() {
        // GameUI.showLevelIntro already ran tips + 5s countdown + "GO!"
        // before calling start() — go straight to racing.
        const container = document.getElementById('game-container');
        this.bgCanvas = document.getElementById('background-canvas');
        this.bgCanvas.style.display = 'none'; // warp shader replaces starfield
        this.warp = new WarpShaderLayer(container);
        if (!this.warp.ok) this.bgCanvas.style.display = ''; // starfield fallback

        const difficulty = this.game.player.getDifficulty();
        this.legs = RaceMath.legDistances(difficulty);
        this.totalDist = this.legs.reduce((a, b) => a + b, 0);
        this.legIndex = 0;

        this.player = { dist: 0, speed: 0, avgSpeed: 30 };
        this.rival = { dist: 0, speed: 0, finished: false, finishTime: 0 };

        this.score = 0;
        this.combo = 0;
        this.maxCombo = 0;
        this.correct = 0;
        this.wrong = 0;
        this.raceTime = 0;          // accumulated dt → pause-safe timers
        this.thrustLockUntil = 0;   // raceTime seconds
        this.banking = 0;           // -1..1, fed to ship layer

        this.currentWord = '';
        this.wordIndex = 0;
        this.asteroid = null;
        this.nextAsteroidAt = this.asteroidDelay() * 1.5; // extra grace at start

        this.notifications = [];    // {text, color, life, maxLife, big}
        // power-ups: earned once per race at combo 5/8/12, SPACE fires
        this.powerUps = { nitro: false, shield: false, hyper: false }; // ready
        this.earned = { nitro: false, shield: false, hyper: false };   // once per race
        this.shieldActive = false;
        this.nitroUntil = 0;
        this.hyperUntil = 0;
        this.photoFinish = false;
        this.timeScale = 1;

        this.state = 'racing';
        AudioManager.startEngineLoop();
        this.notify('GO!', '#7fff7f', 1.2, true);
        this.nextWord();
    }

    // ---------- words ----------

    nextWord() {
        const difficulty = this.game.player.getDifficulty();
        let word = WordDictionary.getRandomWord(difficulty);
        // avoid immediate repeats
        if (word === this.currentWord) word = WordDictionary.getRandomWord(difficulty);
        this.currentWord = word;
        this.wordIndex = 0;
    }

    asteroidDelay() {
        const [lo, hi] = this.game.player.getDifficulty() === 'beginner'
            ? RaceMath.CONSTANTS.ASTEROID_INTERVAL
            : [8, 14];
        return Utils.random(lo, hi);
    }

    spawnAsteroid() {
        const words = WordDictionary.getThemedWords('space', 'beginner'); // short words
        this.asteroid = {
            word: Utils.randomChoice(words),
            index: 0,
            spawnTime: this.raceTime,
            lockAt: this.raceTime + 1.3,   // telegraph: reticle converges first,
            locked: false,                  // input only switches once locked
            arrivalAt: this.raceTime + RaceMath.CONSTANTS.ASTEROID_ARRIVAL,
            wobble: Math.random() * 10
        };
        if (this.ships && this.ships.mode === '3d') {
            this.ships.world.spawnAsteroid();
        }
        this.notify('⚠ INCOMING ASTEROID!', '#ffb347', 1.4, true);
        AudioManager.playWarning();
    }

    // ---------- input ----------

    handleKeyPress(key) {
        if (this.state !== 'racing') return;
        if (key === ' ' || key === 'Shift') { this.firePowerUp(); return; }

        // A LOCKED asteroid takes priority; during the telegraph phase input
        // still goes to the main word, and main-word progress is always
        // preserved — no jarring mid-word swap.
        const onAsteroid = !!(this.asteroid && this.asteroid.locked);
        const word = onAsteroid ? this.asteroid.word : this.currentWord;
        const idx = onAsteroid ? this.asteroid.index : this.wordIndex;
        const expected = word[idx];
        const correct = key.toUpperCase() === expected;
        this.game.player.recordLetterPerformance(expected, correct);

        if (!correct) {
            this.wrong++;
            this.combo = 0;
            this.thrustLockUntil = this.raceTime + RaceMath.CONSTANTS.THRUST_LOCK;
            // every typo boosts ZORP — the rivalry is the pressure, not a timer
            this.rival.dist += RaceMath.CONSTANTS.WRONG_RIVAL_BOOST;
            if (this.raceTime - (this.lastSurgeNotice || 0) > 2.5) {
                this.lastSurgeNotice = this.raceTime;
                this.notify('🛸 Zorp surges ahead!', '#ff9a7f', 0.9, false);
            }
            AudioManager.playWrong();
            return;
        }

        this.correct++;
        if (this.raceTime >= this.thrustLockUntil) {
            this.player.speed = RaceMath.applyThrust(this.player.speed, 'letter');
        }
        this.banking = Utils.clamp(this.banking + (Math.random() < 0.5 ? -0.25 : 0.25), -1, 1);
        AudioManager.playCorrect();

        if (onAsteroid) {
            this.asteroid.index++;
            if (this.asteroid.index >= this.asteroid.word.length) this.destroyAsteroid();
        } else {
            this.wordIndex++;
            if (this.wordIndex >= this.currentWord.length) this.completeWord();
        }
    }

    completeWord() {
        this.player.speed = RaceMath.applyThrust(this.player.speed, 'word');
        this.combo++;
        this.maxCombo = Math.max(this.maxCombo, this.combo);
        const multiplier = 1 + Math.floor(this.combo / 5) * 0.5;
        const points = Math.round(this.currentWord.length * 10 * multiplier);
        this.score += points;

        const { x, y } = this.shipPos();
        this.game.showScorePopup(x, y - 60, points);
        if (this.ships && this.ships.mode === '3d') {
            this.ships.boost(); // thruster flare, not 2D bubbles
        } else {
            this.game.particles.explosion(x, y + 20, { count: 14, color: '#66ccff' });
        }
        AudioManager.playRocketBoost();

        if (this.combo === 10) this.game.checkAchievement('combo_10');
        if (this.combo === 25) this.game.checkAchievement('combo_25');
        if (this.combo === 50) this.game.checkAchievement('combo_50');
        this.updatePowerUps();
        this.nextWord();
    }

    destroyAsteroid() {
        const pos = this.asteroidPos();
        this.score += 50;
        this.game.showScorePopup(pos.x, pos.y, 50);
        if (this.ships && this.ships.mode === '3d' && this.ships.world.asteroid) {
            // 3D shatter + the ship swerves through the debris
            const world = this.ships.world;
            const wp = world.asteroidWorldPos();
            world.explodeAt(wp, world.asteroid.scale.x);
            this.ships.swerve(wp.x >= 0 ? -1 : 1); // dodge away from the rock
            world.removeAsteroid();
        } else {
            this.game.particles.explosion(pos.x, pos.y, { count: 24, color: '#ffb347' });
        }
        this.game.screenShake.start(5, 150);
        AudioManager.playExplosion();
        this.asteroid = null;
        this.nextAsteroidAt = this.raceTime + this.asteroidDelay();
    }

    updatePowerUps() {
        const unlock = (key, combo, label) => {
            if (this.combo >= combo && !this.earned[key]) {
                this.earned[key] = true;
                this.powerUps[key] = true;
                this.notify(`${label} READY — press SPACE!`, '#ffdd44', 2.2, true);
                AudioManager.playPowerUp();
            }
        };
        unlock('nitro', 5, '⚡ NITRO SURGE');
        unlock('shield', 8, '🛡 STAR SHIELD');
        unlock('hyper', 12, '🌀 HYPERDRIVE');
    }

    firePowerUp() {
        const flashy = this.game.player.getSetting('particleEffects') !== false;
        const { x, y } = this.shipPos();
        if (this.powerUps.hyper) {
            this.powerUps.hyper = false;
            this.hyperUntil = this.raceTime + 3;
            this.player.speed = RaceMath.CONSTANTS.MAX_SPEED;
            if (this.asteroid) this.destroyAsteroid();
            if (flashy) this.game.flashScreen('#ffffff');
            this.game.screenShake.start(12, 400);
            this.game.particles.explosion(x, y, { count: 40, color: '#aaddff' });
            this.notify('🌀 HYPERDRIVE!', '#aaddff', 2.0, true);
            AudioManager.playHyperLaser();
        } else if (this.powerUps.shield) {
            this.powerUps.shield = false;
            this.shieldActive = true;
            this.notify('🛡 SHIELD UP!', '#7fdfff', 1.6, true);
            AudioManager.playShieldActivate();
        } else if (this.powerUps.nitro) {
            this.powerUps.nitro = false;
            this.nitroUntil = this.raceTime + 2;
            this.player.speed = Math.min(RaceMath.CONSTANTS.MAX_SPEED, this.player.speed + 35);
            this.game.screenShake.start(8, 300);
            this.game.particles.explosion(x, y + 30, { count: 25, color: '#ffdd44' });
            this.notify('⚡ NITRO SURGE!', '#ffdd44', 1.6, true);
            AudioManager.playWarpNitro();
        }
    }

    // ---------- update ----------

    update(dt, time) {
        if (this.state !== 'racing') {
            this.warp && this.warp.render(time);
            return;
        }

        const C = RaceMath.CONSTANTS;

        // photo finish: brief slow-mo when it's neck-and-neck near the line
        if (!this.photoFinish
            && !this.rival.finished
            && this.totalDist - this.player.dist < 120
            && Math.abs(this.player.dist - this.rival.dist) < 30) {
            this.photoFinish = true;
            this.photoTimer = 1.5;
            this.timeScale = 0.4;
            this.notify('📸 PHOTO FINISH!', '#ffffff', 2.0, true);
            if (this.game.player.getSetting('particleEffects') !== false) {
                this.game.flashScreen('#ffffff');
            }
        }
        if (this.photoFinish && this.photoTimer > 0) {
            this.photoTimer -= dt; // real time
            if (this.photoTimer <= 0) this.timeScale = 1;
        }
        dt *= this.timeScale;
        this.raceTime += dt;

        // player physics
        const hyperActive = this.raceTime < this.hyperUntil;
        const stunned = this.raceTime < (this.stunUntil || 0);
        if (hyperActive) this.player.speed = C.MAX_SPEED;
        const noDecay = this.raceTime < this.nitroUntil || hyperActive;
        if (stunned) {
            // limp back toward cruise (typing still helps via letter thrust)
            this.player.speed += dt * ((C.MIN_SPEED - C.IMPACT_SPEED) / C.STUN_TIME);
        } else if (!noDecay) {
            this.player.speed = RaceMath.decay(this.player.speed, dt);
        }
        this.player.avgSpeed = this.player.avgSpeed * 0.995 + this.player.speed * 0.005;
        this.player.dist += this.player.speed * dt;
        this.banking *= Math.pow(0.25, dt); // ease banking back to level

        // rival: rubber-bands until he finishes, then ZOOMS off into the
        // distance (race-logic dist stays at the line; the zoom is visual)
        if (!this.rival.finished) {
            this.rival.speed = RaceMath.rivalSpeed(this.player.dist, this.rival.dist, this.player.avgSpeed);
            this.rival.dist = Math.min(this.totalDist, this.rival.dist + this.rival.speed * dt);
            if (this.rival.dist >= this.totalDist) {
                this.rival.finished = true;
                this.rivalFinishedAt = this.raceTime;
                this.rivalZoom = 0;
                this.notify('🛸 Zorp crossed the finish line!', '#ff7f7f', 2.2, true);
                AudioManager.playAlarm();
            }
        } else {
            this.rivalZoom += dt * 110; // visually rockets away past the gate
            // the race is OVER when Zorp wins — a 2s beat to watch him zoom, then results
            if (this.raceTime >= this.rivalFinishedAt + 2.0) { this.finishRace(); return; }
        }

        // overtake moments — make winning/losing legible
        const nowAhead = this.player.dist >= this.rival.dist;
        if (this.wasAhead === undefined) this.wasAhead = nowAhead;
        if (nowAhead !== this.wasAhead && this.raceTime > 3) {
            this.wasAhead = nowAhead;
            if (nowAhead) {
                this.notify('🚀 YOU TOOK THE LEAD!', '#5aff8a', 1.8, true);
                AudioManager.playStarCollect();
            } else {
                this.notify('🛸 Zorp zoomed past you!', '#ff9a7f', 1.8, true);
                AudioManager.playAlarm();
            }
        }

        // warp visuals track speed (if the GL context dies mid-race,
        // fall back to the plain starfield instead of a black screen)
        if (this.warp) {
            if (!this.warp.ok && this.bgCanvas.style.display === 'none') {
                this.bgCanvas.style.display = '';
            }
            const overdrive = (this.raceTime < this.nitroUntil || hyperActive) ? 0.3 : 0;
            // in 3D mode the track owns the motion feel — keep the background calmer
            const bgScale = (this.ships && this.ships.mode === '3d') ? 0.55 : 1.0;
            this.warp.setSpeed((this.player.speed / C.MAX_SPEED) * bgScale + overdrive);
            this.warp.render(time);
        }
        AudioManager.setEngineIntensity(this.player.speed / C.MAX_SPEED);
        if (this.ships) {
            const visualGap = (this.player.dist - this.rival.dist) - (this.rivalZoom || 0);
            this.ships.update(dt, this.shipState(), visualGap);
            if (this.ships.mode === '3d') {
                this.ships.world.setFinishRemaining(this.totalDist - this.player.dist);
            }
        }

        // leg progression
        const legEnd = this.legs.slice(0, this.legIndex + 1).reduce((a, b) => a + b, 0);
        if (this.legIndex < this.legs.length - 1 && this.player.dist >= legEnd) {
            this.legIndex++;
            this.notify(`LEG ${this.legIndex} COMPLETE!`, '#7fdfff', 2.0, true);
            AudioManager.playStarCollect();
        }

        // asteroid lifecycle (never in the final 15% of the race, nor in hyperdrive)
        if (!this.asteroid && this.raceTime >= this.nextAsteroidAt
            && this.player.dist < this.totalDist * 0.85 && !hyperActive) {
            this.spawnAsteroid();
        }
        if (this.asteroid) {
            // drive the 3D asteroid along its head-on approach
            const a = this.asteroid;
            const t = Utils.clamp((this.raceTime - a.spawnTime) / (a.arrivalAt - a.spawnTime), 0, 1);
            if (this.ships && this.ships.mode === '3d' && this.ships.world.asteroid) {
                this.ships.world.setAsteroidProgress(t);
            }
            // target lock engages after the telegraph
            if (!a.locked && this.raceTime >= a.lockAt) {
                a.locked = true;
                this.notify('🎯 TARGET LOCKED — TYPE IT!', '#ff5555', 1.5, false);
                AudioManager.playTypeLock();
            }
        }
        if (this.asteroid && this.shieldActive) {
            // shield eats the asteroid the moment it threatens
            this.shieldActive = false;
            this.notify('🛡 Shield deflected it!', '#7fdfff', 1.5, false);
            AudioManager.playShieldDeflect();
            this.destroyAsteroid();
        }
        if (this.asteroid && this.raceTime >= this.asteroid.arrivalAt) {
            // impact: speed penalty + a PROPER explosion on the hull —
            // dramatic, but still no health loss (kid-friendly)
            // STUN: speed crashes and limps back over STUN_TIME
            this.player.speed = RaceMath.CONSTANTS.IMPACT_SPEED;
            this.stunUntil = this.raceTime + RaceMath.CONSTANTS.STUN_TIME;
            this.rival.dist += RaceMath.CONSTANTS.IMPACT_RIVAL_BOOST;
            const pos = this.asteroidPos();
            if (this.ships && this.ships.mode === '3d' && this.ships.world.asteroid) {
                const world = this.ships.world;
                world.explodeAt(world.asteroidWorldPos(), world.asteroid.scale.x * 1.4);
                this.ships.swerve(Math.random() < 0.5 ? -1 : 1); // knocked sideways
                world.removeAsteroid();
            }
            this.game.particles.explosion(pos.x, pos.y, { count: 22, color: '#ff8844' });
            this.game.flashScreen('#ff8844');
            this.game.screenShake.start(14, 450);
            AudioManager.playExplosion();        // the real explosion WAVs
            AudioManager.playMetallicImpact();   // layered hull clunk
            this.notify('💥 IMPACT! Keep typing!', '#ffb347', 1.6, true);
            this.asteroid = null;
            this.nextAsteroidAt = this.raceTime + this.asteroidDelay();
        }

        // finish: only the PLAYER crossing ends the race
        if (this.player.dist >= this.totalDist) this.finishRace();

        this.updateNotifications(dt);
    }

    finishRace() {
        this.state = 'finished';
        AudioManager.stopEngineLoop();
        const won = !this.rival.finished;
        const accuracy = this.correct / Math.max(1, this.correct + this.wrong);
        const minutes = this.raceTime / 60;
        const wpm = Math.round((this.correct / 5) / Math.max(minutes, 0.1));
        const stars = RaceMath.starsFor(won, accuracy);

        if (won) {
            AudioManager.playLevelComplete();
            this.game.particles.confetti(0, 0, this.canvas.width, { count: 150 });
        } else {
            AudioManager.playStarCollect(); // finishing still sounds positive
        }
        this.game.screenShake.start(10, 300);

        this.game.player.updateSkill(accuracy, wpm, this.correct + this.wrong, true);
        this.game.player.recordGameCompletion(this.id, this.score, stars, this.raceTime, true);

        setTimeout(() => {
            this.game.showResultScreen({
                victory: won,
                title: won ? '🏆 YOU WON THE RACE!' : '🏁 RACE COMPLETE!',
                subtitle: won ? null : '🛸 Zorp beat you to the line — rematch?',
                stars,
                score: this.score,
                accuracy: Math.round(accuracy * 100),
                maxCombo: this.maxCombo,
                wpm,
                timeElapsed: this.raceTime
            });
        }, won ? 2000 : 1200);
    }

    // ---------- drawing (2D layer: HUD, asteroid, banners) ----------

    shipPos() {
        return { x: this.canvas.width * 0.5, y: this.canvas.height * 0.72 };
    }

    shipState() {
        return {
            speedNorm: this.player.speed / RaceMath.CONSTANTS.MAX_SPEED,
            banking: this.banking,
            nitro: this.raceTime < this.nitroUntil || this.raceTime < this.hyperUntil
        };
    }

    asteroidPos() {
        const a = this.asteroid;
        const t = Utils.clamp(
            (this.raceTime - a.spawnTime) / (a.arrivalAt - a.spawnTime), 0, 1);
        // 3D mode: project the real asteroid into screen space
        if (this.ships && this.ships.mode === '3d' && this.ships.world.asteroid) {
            const p = this.ships.worldToScreen(this.ships.world.asteroidWorldPos());
            if (p) return { x: p.x, y: p.y, r: Utils.lerp(16, 78, t * t) };
        }
        // sprite/fallback: 2D drift from upper area toward the ship
        const ship = this.shipPos();
        const startX = this.canvas.width * 0.7;
        const startY = this.canvas.height * 0.22;
        return {
            x: Utils.lerp(startX, ship.x + 40, Utils.easeInOutQuad(t))
                + Math.sin(this.raceTime * 2 + a.wobble) * 12,
            y: Utils.lerp(startY, ship.y - 20, Utils.easeInOutQuad(t)),
            r: Utils.lerp(26, 46, t)
        };
    }

    draw(ctx) {
        if (this.state === 'ready') return;
        const W = this.canvas.width, H = this.canvas.height;

        // In sprite fallback mode the ships are drawn on this 2D canvas
        if (this.ships && this.ships.mode === 'sprite') {
            this.ships.drawSprites(ctx, this.shipState(), this.player.dist - this.rival.dist);
        }

        this.drawAsteroid(ctx);
        this.drawShield(ctx);
        this.drawWordPanel(ctx, W, H);
        this.drawProgressBar(ctx, W);
        this.drawTopHUD(ctx, W);
        this.drawPowerUps(ctx, H);
        this.drawNotifications(ctx, W, H);
    }

    drawShield(ctx) {
        if (!this.shieldActive) return;
        const { x, y } = this.shipPos();
        const pulse = 1 + Math.sin(this.raceTime * 5) * 0.06;
        ctx.save();
        ctx.strokeStyle = 'rgba(127,223,255,0.8)';
        ctx.lineWidth = 3;
        ctx.shadowColor = '#7fdfff';
        ctx.shadowBlur = 16;
        ctx.beginPath();
        ctx.arc(x, y, 95 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    drawPowerUps(ctx, H) {
        const ready = [
            this.powerUps.nitro && '⚡',
            this.powerUps.shield && '🛡',
            this.powerUps.hyper && '🌀'
        ].filter(Boolean);
        if (!ready.length) return;
        ctx.save();
        ctx.textAlign = 'left';
        ready.forEach((icon, i) => {
            const y = H - 40 - i * 52;
            ctx.fillStyle = 'rgba(10,15,40,0.8)';
            ctx.strokeStyle = '#ffdd44';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(18, y - 32, 44, 44, 10);
            ctx.fill();
            ctx.stroke();
            ctx.font = '26px sans-serif';
            ctx.fillText(icon, 26, y);
        });
        ctx.font = '600 11px Exo 2, sans-serif';
        ctx.fillStyle = '#ffdd44';
        ctx.fillText('SPACE', 20, H - 14);
        ctx.restore();
    }

    drawWordPanel(ctx, W, H) {
        // The panel only switches once the asteroid LOCK engages; its word
        // also lives at the reticle, so this doubles as a big-type mirror.
        const onAsteroid = !!(this.asteroid && this.asteroid.locked);
        const word = onAsteroid ? this.asteroid.word : this.currentWord;
        const idx = onAsteroid ? this.asteroid.index : this.wordIndex;
        const dimmedMain = onAsteroid;

        const letterW = 52;
        const panelW = Math.max(word.length * letterW + 80, 300);
        const panelH = 104;
        const px = W / 2 - panelW / 2;
        const py = H - panelH - 92; // clearly above the screen bottom

        ctx.save();
        // panel
        ctx.fillStyle = onAsteroid ? 'rgba(60,35,5,0.82)' : 'rgba(10,15,40,0.82)';
        ctx.strokeStyle = onAsteroid ? '#ffb347' : '#4477ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(px, py, panelW, panelH, 14);
        ctx.fill();
        ctx.stroke();

        // label
        ctx.font = '600 13px Exo 2, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillStyle = onAsteroid ? '#ffb347' : '#88aaff';
        ctx.fillText(onAsteroid ? '⚠ DESTROY THE ASTEROID!' : 'TYPE TO THRUST', W / 2, py + 20);

        // letters
        ctx.font = '800 48px Orbitron, monospace';
        const startX = W / 2 - ((word.length - 1) * letterW) / 2;
        for (let i = 0; i < word.length; i++) {
            const x = startX + i * letterW;
            if (i < idx) {
                ctx.fillStyle = '#5aff8a';
            } else if (i === idx) {
                // highlight box behind the current letter
                ctx.fillStyle = 'rgba(255,255,255,0.16)';
                ctx.beginPath();
                ctx.roundRect(x - letterW / 2 + 4, py + 34, letterW - 8, 58, 6);
                ctx.fill();
                ctx.fillStyle = '#ffffff';
            } else {
                ctx.fillStyle = 'rgba(255,255,255,0.45)';
            }
            ctx.fillText(word[i], x, py + 82);
        }

        // dimmed main word reminder while an asteroid is active
        if (dimmedMain && this.currentWord) {
            ctx.font = '600 16px Orbitron, monospace';
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            const done = this.currentWord.slice(0, this.wordIndex);
            const rest = this.currentWord.slice(this.wordIndex);
            ctx.fillText(`next: ${done.toLowerCase()}${rest}`, W / 2, py - 10);
        }
        ctx.restore();
    }

    drawProgressBar(ctx, W) {
        const barW = Math.min(W * 0.6, 640);
        const bx = W / 2 - barW / 2;
        const by = 64;

        ctx.save();
        // track with leg ticks
        ctx.strokeStyle = 'rgba(255,255,255,0.25)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(bx, by);
        ctx.lineTo(bx + barW, by);
        ctx.stroke();
        let acc = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        for (const leg of this.legs.slice(0, -1)) {
            acc += leg;
            const tx = bx + (acc / this.totalDist) * barW;
            ctx.fillRect(tx - 1, by - 7, 2, 14);
        }
        // finish flag
        ctx.font = '16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🏁', bx + barW + 14, by + 6);

        // racers
        const px = bx + (this.player.dist / this.totalDist) * barW;
        const rx = bx + (this.rival.dist / this.totalDist) * barW;
        ctx.fillText('🛸', rx, by - 10);
        ctx.fillText('🚀', px, by + 18);

        // gap label
        const gap = Math.round(this.player.dist - this.rival.dist);
        ctx.font = '600 13px Exo 2, sans-serif';
        ctx.fillStyle = gap >= 0 ? '#5aff8a' : '#ff9a7f';
        ctx.fillText(gap >= 0 ? `${gap}m ahead` : `${-gap}m behind`, W / 2, by + 40);
        ctx.restore();
    }

    drawTopHUD(ctx, W) {
        ctx.save();
        ctx.font = '700 18px Orbitron, monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`⭐ ${Utils.formatNumber(this.score)}`, 20, 34);

        if (this.combo >= 2) {
            ctx.fillStyle = this.combo >= 10 ? '#ffdd44' : '#7fdfff';
            ctx.fillText(`🔥 x${this.combo}`, 20, 62);
        }

        // speed bar (right side)
        const sw = 140, sx = W - sw - 24, sy = 26;
        const norm = this.player.speed / RaceMath.CONSTANTS.MAX_SPEED;
        ctx.fillStyle = 'rgba(255,255,255,0.15)';
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw, 12, 6);
        ctx.fill();
        const grad = ctx.createLinearGradient(sx, 0, sx + sw, 0);
        grad.addColorStop(0, '#44aaff');
        grad.addColorStop(1, '#aa66ff');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(sx, sy, sw * Utils.clamp(norm, 0.02, 1), 12, 6);
        ctx.fill();
        ctx.font = '600 12px Exo 2, sans-serif';
        ctx.textAlign = 'right';
        ctx.fillStyle = '#bbccff';
        ctx.fillText(`SPEED ${Math.round(this.player.speed)}`, sx + sw, sy + 28);
        ctx.restore();
    }

    drawAsteroid(ctx) {
        if (!this.asteroid) return;
        const { x, y, r } = this.asteroidPos();
        const a = this.asteroid;
        const is3d = this.ships && this.ships.mode === '3d' && this.ships.world.asteroid;

        ctx.save();
        if (!is3d) {
            // sprite/fallback mode still draws the 2D rock
            ctx.fillStyle = '#6b5d52';
            ctx.strokeStyle = '#3d332c';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.beginPath();
            ctx.arc(x - r * 0.3, y - r * 0.2, r * 0.22, 0, Math.PI * 2);
            ctx.arc(x + r * 0.35, y + r * 0.25, r * 0.16, 0, Math.PI * 2);
            ctx.fill();
        }

        // --- futuristic targeting reticle ---
        const locked = a.locked;
        const tele = Utils.clamp((this.raceTime - a.spawnTime) / (a.lockAt - a.spawnTime), 0, 1);
        // brackets converge from 2.6x radius down to snug during the telegraph
        const rr = (r + 14) * (locked ? 1 : 2.6 - 1.6 * Utils.easeOutQuad(tele));
        const spin = locked ? this.raceTime * 1.2 : this.raceTime * 4;
        const pulse = locked ? 0.75 + Math.sin(this.raceTime * 10) * 0.25 : 0.9;
        ctx.strokeStyle = locked
            ? `rgba(255,70,70,${pulse})`
            : `rgba(255,179,71,${0.4 + tele * 0.5})`;
        ctx.lineWidth = 3;
        ctx.shadowColor = locked ? '#ff4646' : '#ffb347';
        ctx.shadowBlur = 12;
        for (let i = 0; i < 3; i++) {
            const start = spin + (i * Math.PI * 2) / 3;
            ctx.beginPath();
            ctx.arc(x, y, rr, start, start + Math.PI * 0.42);
            ctx.stroke();
        }
        if (locked) {
            // corner ticks
            ctx.beginPath();
            for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
                ctx.moveTo(x + dx * rr * 0.72, y + dy * rr * 0.72);
                ctx.lineTo(x + dx * (rr * 0.72 - 9), y + dy * (rr * 0.72 - 9));
            }
            ctx.stroke();
        }
        ctx.shadowBlur = 0;

        // word label under the reticle — only once locked (telegraph phase
        // keeps the player's attention on their current word)
        if (locked) {
            ctx.font = '800 24px Orbitron, monospace';
            ctx.textAlign = 'center';
            const done = a.word.slice(0, a.index);
            const rest = a.word.slice(a.index);
            const total = ctx.measureText(a.word).width;
            const ly = y + rr + 34;
            ctx.fillStyle = 'rgba(40,10,10,0.85)';
            ctx.strokeStyle = `rgba(255,70,70,${pulse})`;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.roundRect(x - total / 2 - 12, ly - 24, total + 24, 34, 8);
            ctx.fill();
            ctx.stroke();
            ctx.textAlign = 'left';
            ctx.fillStyle = '#5aff8a';
            ctx.fillText(done, x - total / 2, ly);
            ctx.fillStyle = '#ffffff';
            ctx.fillText(rest, x - total / 2 + ctx.measureText(done).width, ly);
        }
        ctx.restore();
    }

    // ---------- notifications ----------

    notify(text, color, life, big) {
        this.notifications.push({ text, color, life, maxLife: life, big });
    }

    updateNotifications(dt) {
        this.notifications.forEach(n => { n.life -= dt; });
        this.notifications = this.notifications.filter(n => n.life > 0);
    }

    drawNotifications(ctx, W, H) {
        ctx.save();
        ctx.textAlign = 'center';
        let y = H * 0.3;
        for (const n of this.notifications) {
            const alpha = Math.min(1, n.life / 0.4);
            const pop = 1 + Math.max(0, (n.life / n.maxLife) - 0.85) * 3;
            ctx.font = `800 ${Math.round((n.big ? 42 : 20) * pop)}px Orbitron, monospace`;
            ctx.globalAlpha = alpha;
            ctx.fillStyle = n.color;
            ctx.shadowColor = n.color;
            ctx.shadowBlur = 18;
            ctx.fillText(n.text, W / 2, y);
            y += n.big ? 56 : 30;
        }
        ctx.restore();
    }

    // ---------- lifecycle ----------

    getHUD() { return { skipGlobalHUD: true }; }

    pause() {
        // raceTime timers freeze automatically (update not called)
        AudioManager.setEngineIntensity(0);
    }
    resume() { }

    cleanup() {
        this.destroyed = true;
        AudioManager.stopEngineLoop();
        if (this.warp) this.warp.destroy();
        if (this.ships) this.ships.destroy();
        if (this.bgCanvas) this.bgCanvas.style.display = '';
    }
}

window.WarpRacerLevel = WarpRacerLevel;
