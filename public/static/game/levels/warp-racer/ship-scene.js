// ============================================
// WARP RACER - 3D ship layer (three.js via CDN import map, lazy-loaded)
// Rear-chase view of the player ship + the rival, composited between
// the warp shader canvas and the 2D game canvas.
// Falls back to pre-rendered sprite atlases if WebGL/loading fails or
// the FPS watchdog trips (persisted, so weak machines skip 3D forever).
// ============================================

class ShipScene {
    // Never rejects: resolves with .mode === '3d' or .mode === 'sprite'.
    static async create(container, game) {
        const scene = new ShipScene(container, game);
        if (game.player.getSetting('warpRacerSpriteMode')) {
            await scene.initSprites();
            return scene;
        }
        try {
            await scene.init3D();
        } catch (err) {
            console.warn('ShipScene: 3D unavailable, using sprites.', err);
            scene.teardown3D();
            await scene.initSprites();
        }
        return scene;
    }

    constructor(container, game) {
        this.container = container;
        this.game = game;
        this.mode = 'sprite';
        this.fps = 60;
        this._fpsElapsed = 0;
        this._fpsChecked = false;
        this.sprites = null;
    }

    async init3D() {
        const THREE = await import('three');
        const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
        const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
        const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
        this.THREE = THREE;

        const renderer = new THREE.WebGLRenderer({
            alpha: true, antialias: false, powerPreference: 'high-performance'
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
        renderer.setSize(this.container.clientWidth, this.container.clientHeight);
        renderer.domElement.id = 'ship-canvas';
        renderer.domElement.style.cssText =
            'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1;';
        // Sit above the warp canvas (or the starfield if the shader failed)
        const anchor = document.getElementById('warp-canvas')
            || document.getElementById('background-canvas');
        anchor.insertAdjacentElement('afterend', renderer.domElement);
        this.renderer = renderer;

        const scene = new THREE.Scene();
        // environment map so metallic hulls don't render black
        const pmrem = new THREE.PMREMGenerator(renderer);
        scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();
        scene.add(new THREE.AmbientLight(0xaabbff, 0.9));
        const sun = new THREE.DirectionalLight(0xffffff, 2.2);
        sun.position.set(4, 8, 6);
        scene.add(sun);
        this.scene = scene;

        this.camera = new THREE.PerspectiveCamera(
            50, this.container.clientWidth / this.container.clientHeight, 0.1, 100);
        this.camera.position.set(0, 2.4, 5.2);
        this.camera.lookAt(0, 0.9, -6); // gentler down-tilt: horizon nearer center, track fills the floor

        const draco = new DRACOLoader();
        draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
        const loader = new GLTFLoader();
        loader.setDRACOLoader(draco);
        const load = (url) => new Promise((res, rej) => loader.load(url, res, undefined, rej));

        const [playerGltf, rivalGltf] = await Promise.all([
            load('/static/game/models/player-ship.glb'),
            load('/static/game/models/rival-ship.glb')
        ]);

        // per-model yaw (empirical): both models' noses are along -X
        this.player = this.prepareShip(playerGltf.scene, 3.0, -Math.PI / 2); // nose → -Z
        this.rival = this.prepareShip(rivalGltf.scene, 2.6, -Math.PI / 2);
        this.player.position.set(0, 0, 0);
        this.scene.add(this.player, this.rival);

        // engine glow sprites at the tail (toward camera, +Z)
        this.playerGlow = this.makeGlow(0x66ccff, 2.2);
        this.playerGlow.position.set(0, 0, 1.55);
        this.player.add(this.playerGlow);
        this.jet = this.makeJet();
        this.jet.position.set(0, 0, 1.6); // trails backward (+Z) from the tail
        this.player.add(this.jet);
        this.boostFlare = 0;
        this.rivalGlow = this.makeGlow(0xff8855, 0.9);
        this.rivalGlow.position.set(0, 0.1, 1.3);
        this.rival.add(this.rivalGlow);

        this.onResize = () => {
            renderer.setSize(this.container.clientWidth, this.container.clientHeight);
            this.camera.aspect = this.container.clientWidth / this.container.clientHeight;
            this.camera.updateProjectionMatrix();
        };
        window.addEventListener('resize', this.onResize);

        // race world: hyperspeed track, asteroids, explosions
        this.world = new RaceWorld(THREE, scene);
        this.swerveX = 0;       // current lateral dodge offset
        this.swerveTarget = 0;
        this.swerveTimer = 0;

        this.mode = '3d';
    }

    // Rotating player-ship viewer for the level-intro screen.
    // Self-contained mini renderer; browser cache makes the GLB reload cheap.
    static introSpinner(host) {
        const spinner = {
            destroyed: false,
            destroy() {
                this.destroyed = true;
                if (this.raf) cancelAnimationFrame(this.raf);
                if (this.renderer) {
                    this.renderer.dispose();
                    this.renderer.domElement.remove();
                }
            }
        };
        (async () => {
            try {
                const THREE = await import('three');
                const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
                const { DRACOLoader } = await import('three/addons/loaders/DRACOLoader.js');
                const { RoomEnvironment } = await import('three/addons/environments/RoomEnvironment.js');
                if (spinner.destroyed) return;
                const size = 190;
                const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
                renderer.setSize(size, size);
                renderer.domElement.style.cssText = 'display:block;margin:0 auto;';
                const scene = new THREE.Scene();
                const pmrem = new THREE.PMREMGenerator(renderer);
                scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
                pmrem.dispose();
                scene.add(new THREE.AmbientLight(0xaabbff, 0.9));
                const sun = new THREE.DirectionalLight(0xffffff, 2.2);
                sun.position.set(4, 8, 6);
                scene.add(sun);
                const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 50);
                camera.position.set(0, 1.6, 4.6);
                camera.lookAt(0, 0, 0);
                const draco = new DRACOLoader();
                draco.setDecoderPath('https://www.gstatic.com/draco/versioned/decoders/1.5.7/');
                const loader = new GLTFLoader();
                loader.setDRACOLoader(draco);
                loader.load('/static/game/models/player-ship.glb', (gltf) => {
                    if (spinner.destroyed) { renderer.dispose(); return; }
                    const obj = gltf.scene;
                    const box = new THREE.Box3().setFromObject(obj);
                    const scale = 3.4 / box.getSize(new THREE.Vector3()).length();
                    const center = box.getCenter(new THREE.Vector3());
                    obj.position.copy(center).multiplyScalar(-scale);
                    obj.scale.setScalar(scale);
                    const group = new THREE.Group();
                    group.add(obj);
                    scene.add(group);
                    host.textContent = '';
                    host.appendChild(renderer.domElement);
                    spinner.renderer = renderer;
                    const loop = () => {
                        if (spinner.destroyed) return;
                        group.rotation.y += 0.012;
                        renderer.render(scene, camera);
                        spinner.raf = requestAnimationFrame(loop);
                    };
                    loop();
                }, undefined, () => { /* keep the emoji on load failure */ });
            } catch (e) { /* keep the emoji */ }
        })();
        return spinner;
    }

    // dodge sideways for ~0.7s (dir: -1 left, +1 right)
    swerve(dir) {
        if (this.mode !== '3d') return;
        this.swerveTarget = dir * 1.9;
        this.swerveTimer = 0.7;
    }

    // project a world position to 2D-canvas pixel coordinates
    worldToScreen(worldPos) {
        if (this.mode !== '3d' || !worldPos) return null;
        const v = worldPos.clone().project(this.camera);
        if (v.z > 1) return null; // behind camera
        return {
            x: (v.x * 0.5 + 0.5) * this.container.clientWidth,
            y: (-v.y * 0.5 + 0.5) * this.container.clientHeight
        };
    }

    // normalize a loaded ship: centered, scaled to `length` world units,
    // yawed so the nose points away from the chase camera (-Z)
    prepareShip(obj, length, yaw) {
        const THREE = this.THREE;
        const box = new THREE.Box3().setFromObject(obj);
        const size = box.getSize(new THREE.Vector3());
        const scale = length / Math.max(size.x, size.y, size.z);
        const center = box.getCenter(new THREE.Vector3());
        obj.position.copy(center).multiplyScalar(-scale);
        obj.scale.setScalar(scale);
        const group = new THREE.Group();
        const inner = new THREE.Group();
        inner.rotation.y = yaw;
        inner.add(obj);
        group.add(inner);
        return group;
    }

    // word completed → thruster flare (jet stretches + brightens, decays fast)
    boost() {
        this.boostFlare = 1;
    }

    // elongated plasma jet: two crossed planes with a hot-core gradient
    makeJet() {
        const THREE = this.THREE;
        const c = document.createElement('canvas');
        c.width = 64; c.height = 256;
        const g = c.getContext('2d');
        const grad = g.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, 'rgba(255,255,255,0.95)');
        grad.addColorStop(0.15, 'rgba(160,230,255,0.85)');
        grad.addColorStop(0.5, 'rgba(70,150,255,0.45)');
        grad.addColorStop(1, 'rgba(40,80,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 256);
        // taper the sides
        const side = g.createLinearGradient(0, 0, 64, 0);
        side.addColorStop(0, 'rgba(0,0,0,1)');
        side.addColorStop(0.25, 'rgba(0,0,0,0)');
        side.addColorStop(0.75, 'rgba(0,0,0,0)');
        side.addColorStop(1, 'rgba(0,0,0,1)');
        g.globalCompositeOperation = 'destination-out';
        g.fillStyle = side;
        g.fillRect(0, 0, 64, 256);
        const tex = new THREE.CanvasTexture(c);
        const mat = new THREE.MeshBasicMaterial({
            map: tex, blending: THREE.AdditiveBlending, transparent: true,
            depthWrite: false, side: THREE.DoubleSide
        });
        const geo = new THREE.PlaneGeometry(0.9, 3.4);
        const group = new THREE.Group();
        for (const rot of [0, Math.PI / 2]) {
            const plane = new THREE.Mesh(geo, mat);
            plane.rotation.x = -Math.PI / 2; // lie along Z
            plane.rotation.y = rot;
            plane.position.z = 1.7;          // extend backward from the nozzle
            group.add(plane);
        }
        return group;
    }

    makeGlow(color, size) {
        const THREE = this.THREE;
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.35, '#ffffff');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        const tex = new THREE.CanvasTexture(c);
        const mat = new THREE.SpriteMaterial({
            map: tex, color, blending: THREE.AdditiveBlending,
            transparent: true, depthWrite: false
        });
        const sprite = new THREE.Sprite(mat);
        sprite.scale.setScalar(size);
        return sprite;
    }

    // ---------- sprite fallback ----------

    async initSprites() {
        const loadImg = (src) => new Promise((res) => {
            const img = new Image();
            img.onload = () => res(img);
            img.onerror = () => res(null); // missing atlas → ships just not drawn
            img.src = src;
        });
        const [player, rival] = await Promise.all([
            loadImg('/static/game/models/player-ship-atlas.webp'),
            loadImg('/static/game/models/rival-ship-atlas.webp')
        ]);
        this.sprites = { player, rival, frames: 9, cols: 3 };
        this.mode = 'sprite';
    }

    forceSpriteMode() {
        if (this.mode !== '3d') return;
        this.mode = 'sprite'; // switch BEFORE the async atlas load — update()
                              // must never touch the disposed renderer
        this.teardown3D();
        this.game.player.setSetting('warpRacerSpriteMode', true);
        this.initSprites();
    }

    // ---------- per-frame ----------

    update(dt, state, gapMeters) {
        if (this.mode !== '3d') return;
        const THREE = this.THREE;

        this.world.update(dt, state.speedNorm);

        // camera FOV widens with speed — the classic speed-feel lever
        const targetFov = 50 + state.speedNorm * 16 + (state.nitro ? 8 : 0);
        if (Math.abs(this.camera.fov - targetFov) > 0.05) {
            this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 4);
            this.camera.updateProjectionMatrix();
        }

        // ride the winding track: look toward the curve a little ahead and
        // roll gently into it — this is what makes it FEEL like flying
        const d = this.world.distortionAt(0.1);
        this.camera.lookAt(d.x * 0.55, 0.9 + d.y * 0.5, -6);
        this.camera.rotation.z += -d.x * 0.012; // subtle banking roll

        // swerve dodge decays back to center
        if (this.swerveTimer > 0) {
            this.swerveTimer -= dt;
            if (this.swerveTimer <= 0) this.swerveTarget = 0;
        }
        this.swerveX += (this.swerveTarget - this.swerveX) * Math.min(1, dt * 6);

        // player banking + swerve lean + speed shake + gentle bob
        const t = performance.now() / 1000;
        const lean = -state.banking * 0.4 - this.swerveX * 0.45;
        this.player.rotation.z += (lean - this.player.rotation.z) * Math.min(1, dt * 8);
        this.player.position.y = Math.sin(t * 1.7) * 0.08
            + (Math.random() - 0.5) * 0.05 * state.speedNorm;
        this.player.position.x = this.swerveX + (Math.random() - 0.5) * 0.04 * state.speedNorm;
        this.player.rotation.x = -0.06 * state.speedNorm; // nose-down lean at speed

        const boost = state.nitro ? 1.8 : 1;
        this.boostFlare *= Math.exp(-dt * 3.5);
        this.playerGlow.material.opacity = 0.25 + state.speedNorm * 0.45 + this.boostFlare * 0.3;
        this.playerGlow.scale.setScalar((0.7 + state.speedNorm * 1.1) * boost * (1 + this.boostFlare * 0.5));
        // jet: always breathing with speed, flaring hard on word boosts
        const jetLen = (0.35 + state.speedNorm * 0.55 + this.boostFlare * 1.5) * boost;
        const flick = 1 + Math.sin(t * 31) * 0.07 + Math.sin(t * 47) * 0.05;
        this.jet.scale.set(0.7 + this.boostFlare * 0.7, 1, jetLen * flick);
        this.jet.children.forEach(pl => {
            pl.material.opacity = 0.35 + state.speedNorm * 0.3 + this.boostFlare * 0.35;
        });

        // rival rides the track in the left lane: ahead → deep toward the
        // vanishing point; behind → drifts CONTINUOUSLY past the camera and
        // out of frame (never a visibility pop)
        const rivalAheadBy = Math.max(-150, Math.min(700, -gapMeters));
        const zTarget = Math.min(-2.2 - rivalAheadBy * 0.13, 8.5); // far ahead LOOKS far (deep, tiny)
        const rz = THREE.MathUtils.lerp(this.rival.position.z, zTarget, Math.min(1, dt * 3));
        const weave = Math.sin(t * 0.7) * 0.5;
        // asteroid avoidance: Zorp swerves around rocks instead of clipping them
        let dodgeTarget = 0;
        const rock = this.world.asteroid;
        if (rock) {
            const dz = Math.abs(rz - rock.position.z);
            if (dz < 16) {
                const away = rock.position.x > -2.1 + weave ? -1 : 1;
                dodgeTarget = away * 2.4 * (1 - dz / 16);
            }
        }
        this.rivalDodge = this.rivalDodge || 0;
        this.rivalDodge += (dodgeTarget - this.rivalDodge) * Math.min(1, dt * 5);
        this.rival.position.set(-2.1 + weave + this.rivalDodge, -0.5 + Math.sin(t * 1.3) * 0.15, rz);
        this.rival.rotation.z = Math.cos(t * 0.7) * 0.12 - this.rivalDodge * 0.3; // bank into the dodge
        this.rivalGlow.material.opacity = 0.35;

        this.renderer.render(this.scene, this.camera);
        this.watchdog(dt);
    }

    watchdog(dt) {
        if (this._fpsChecked) return;
        this.fps = this.fps * 0.95 + (1 / Math.max(dt, 1e-3)) * 0.05;
        this._fpsElapsed += dt;
        if (this._fpsElapsed >= 5) {
            this._fpsChecked = true;
            if (this.fps < 45) {
                console.warn(`ShipScene: ${Math.round(this.fps)}fps — switching to sprite mode permanently.`);
                this.forceSpriteMode();
            }
        }
    }

    // sprite mode: called from the level's 2D draw()
    drawSprites(ctx, state, gapMeters) {
        if (!this.sprites) return;
        const { player, rival, frames, cols } = this.sprites;
        const W = ctx.canvas.width, H = ctx.canvas.height;

        const drawShip = (img, frame, x, y, w) => {
            if (!img) return;
            const fw = img.width / cols, fh = img.height / cols;
            const sx = (frame % cols) * fw, sy = Math.floor(frame / cols) * fh;
            const h = w * (fh / fw);
            ctx.drawImage(img, sx, sy, fw, fh, x - w / 2, y - h / 2, w, h);
        };

        // player: frame by banking (-1..1 → 0..frames-1)
        const pf = Math.round((state.banking * 0.5 + 0.5) * (frames - 1));
        const bob = Math.sin(performance.now() / 600) * 6;
        drawShip(player, pf, W * 0.5, H * 0.72 + bob, W * 0.2);

        // rival: far ahead → small and high; behind → large and low (off-edge)
        const rivalAheadBy = Math.max(-60, Math.min(260, -gapMeters));
        const t = (rivalAheadBy + 60) / 320; // 0 behind … 1 far ahead
        const y = Utils.lerp(H * 0.98, H * 0.30, t);
        const w = Utils.lerp(W * 0.17, W * 0.05, t);
        drawShip(rival, 4, W * 0.32, y, w);
    }

    // ---------- teardown ----------

    teardown3D() {
        if (this.onResize) window.removeEventListener('resize', this.onResize);
        if (this.world) { this.world.destroy(); this.world = null; }
        if (this.renderer) {
            this.renderer.dispose();
            this.renderer.domElement.remove();
            this.renderer = null;
        }
    }

    destroy() {
        this.teardown3D();
        this.sprites = null;
    }
}

window.ShipScene = ShipScene;
