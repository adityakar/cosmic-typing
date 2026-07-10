// ============================================
// WARP RACER - 3D race world (track, asteroids, explosions)
// Lives inside ShipScene's three.js scene.
//
// Light-trail track adapted from react-bits "Hyperspeed"
// (https://github.com/DavidHDev/react-bits, MIT + Commons Clause;
// used as part of this game, not redistributed as a component),
// itself based on the Codrops "Infinite Lights" tutorial.
// ============================================

class RaceWorld {
    // THREE is the module ShipScene already imported; scene is its scene.
    constructor(THREE, scene) {
        this.THREE = THREE;
        this.scene = scene;
        this.trackTime = 0;
        this.asteroid = null;   // active asteroid mesh group
        this.initTrack();
        this.initAsteroidProto();
        this.initExplosions();
    }

    // ---------- hyperspeed light-trail track ----------

    initTrack() {
        const THREE = this.THREE;
        const LENGTH = 400, ROAD_WIDTH = 16, PAIRS = 84, LANES = 6;

        const curve = new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1));
        const tube = new THREE.TubeGeometry(curve, 20, 1, 6, false);
        const instanced = new THREE.InstancedBufferGeometry().copy(tube);
        instanced.instanceCount = PAIRS * 2;

        const laneWidth = ROAD_WIDTH / LANES;
        const aOffset = [], aMetrics = [], aColor = [];
        const palette = [
            new THREE.Color(0x33ccff), new THREE.Color(0xaa66ff),
            new THREE.Color(0xff66cc), new THREE.Color(0xffffff)
        ];
        for (let i = 0; i < PAIRS; i++) {
            const radius = 0.07 + Math.random() * 0.11;
            const length = LENGTH * (0.08 + Math.random() * 0.22);
            const speed = 18 + Math.random() * 30;
            const lane = i % LANES;
            let laneX = lane * laneWidth - ROAD_WIDTH / 2 + laneWidth / 2;
            laneX += (Math.random() - 0.5) * laneWidth * 0.5;
            const carWidth = 0.35 * laneWidth;
            const offsetY = -2.8 + Math.random() * 0.8; // track floor below the ships
            const offsetZ = -Math.random() * LENGTH;
            const color = palette[Math.floor(Math.random() * palette.length)];
            for (const side of [-1, 1]) {
                aOffset.push(laneX + side * carWidth / 2, offsetY, offsetZ);
                aMetrics.push(radius, length, speed);
                aColor.push(color.r, color.g, color.b);
            }
        }
        instanced.setAttribute('aOffset', new THREE.InstancedBufferAttribute(new Float32Array(aOffset), 3));
        instanced.setAttribute('aMetrics', new THREE.InstancedBufferAttribute(new Float32Array(aMetrics), 3));
        instanced.setAttribute('aColor', new THREE.InstancedBufferAttribute(new Float32Array(aColor), 3));

        this.trackUniforms = {
            uTime: { value: 0 },
            uTravelLength: { value: LENGTH },
            uIntensity: { value: 0.4 }
        };
        const material = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            uniforms: this.trackUniforms,
            vertexShader: `
                attribute vec3 aOffset;
                attribute vec3 aMetrics;
                attribute vec3 aColor;
                uniform float uTravelLength;
                uniform float uTime;
                varying vec2 vUv;
                varying vec3 vColor;
                varying float vProgress;
                // Animated winding track (Hyperspeed-style). The CAMERA rides
                // this same curve (JS mirror: RaceWorld.distortionAt), which
                // turns "the world sways" into "I'm flying the track".
                vec3 getDistortion(float progress) {
                    float t = uTime * 0.5;
                    float x = 14.0 * sin(progress * 4.0 + t * 0.8) * sin(progress * 1.7 + t * 0.3);
                    float y = 7.5 * cos(progress * 3.0 + t * 0.5) * sin(progress * 1.3 + t * 0.2);
                    float x0 = 14.0 * sin(0.08 + t * 0.8) * sin(0.034 + t * 0.3);
                    float y0 = 7.5 * cos(0.06 + t * 0.5) * sin(0.026 + t * 0.2);
                    return vec3(x - x0, y - y0, 0.0); // re-zeroed near the camera
                }
                void main() {
                    vec3 transformed = position.xyz;
                    transformed.xy *= aMetrics.r;
                    transformed.z *= aMetrics.g;
                    transformed.z += aMetrics.g - mod(abs(aOffset.z) - uTime * aMetrics.b, uTravelLength);
                    transformed.xy += aOffset.xy;
                    float progress = abs(transformed.z / uTravelLength);
                    vProgress = progress;
                    transformed.xyz += getDistortion(progress);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
                    vUv = uv;
                    vColor = aColor;
                }`,
            fragmentShader: `
                varying vec2 vUv;
                varying vec3 vColor;
                varying float vProgress;
                uniform float uIntensity;
                void main() {
                    float alpha = smoothstep(0.0, 0.25, vUv.x) * smoothstep(1.0, 0.6, vUv.x);
                    alpha *= smoothstep(1.0, 0.7, vProgress); // fade into the distance
                    alpha *= smoothstep(0.004, 0.055, vProgress); // and right at the camera, so the ship stays readable
                    gl_FragColor = vec4(vColor * (0.9 + uIntensity), alpha * (0.5 + uIntensity * 0.5));
                    if (gl_FragColor.a < 0.001) discard;
                }`
        });
        const mesh = new THREE.Mesh(instanced, material);
        mesh.frustumCulled = false;
        this.scene.add(mesh);
        this.trackMesh = mesh;

        // --- side light-sticks: energy gates whipping past (Hyperspeed's
        // LightsSticks — the strongest "how fast am I going" cue) ---
        const STICKS = 26;
        const stickGeo = new THREE.PlaneGeometry(0.16, 2.2);
        const stickInst = new THREE.InstancedBufferGeometry().copy(stickGeo);
        stickInst.instanceCount = STICKS * 2;
        const sOffset = [], sSide = [];
        for (let i = 0; i < STICKS; i++) {
            for (const side of [-1, 1]) {
                sOffset.push(Math.random() * LENGTH);
                sSide.push(side);
            }
        }
        stickInst.setAttribute('aOffsetZ', new THREE.InstancedBufferAttribute(new Float32Array(sOffset), 1));
        stickInst.setAttribute('aSide', new THREE.InstancedBufferAttribute(new Float32Array(sSide), 1));
        const stickMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: this.trackUniforms,
            vertexShader: `
                attribute float aOffsetZ;
                attribute float aSide;
                uniform float uTime;
                uniform float uTravelLength;
                varying vec2 vUv;
                varying float vProgress;
                vec3 getDistortion(float progress) {
                    float t = uTime * 0.5;
                    float x = 14.0 * sin(progress * 4.0 + t * 0.8) * sin(progress * 1.7 + t * 0.3);
                    float y = 7.5 * cos(progress * 3.0 + t * 0.5) * sin(progress * 1.3 + t * 0.2);
                    float x0 = 14.0 * sin(0.08 + t * 0.8) * sin(0.034 + t * 0.3);
                    float y0 = 7.5 * cos(0.06 + t * 0.5) * sin(0.026 + t * 0.2);
                    return vec3(x - x0, y - y0, 0.0);
                }
                void main() {
                    vec3 p = position;
                    float z = -mod(aOffsetZ - uTime * 26.0, uTravelLength);
                    vProgress = -z / uTravelLength;
                    p.x += aSide * 9.0;
                    p.y += -1.4;
                    p.z += z + uTravelLength * 0.06;
                    p.xyz += getDistortion(vProgress);
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                    vUv = uv;
                }`,
            fragmentShader: `
                varying vec2 vUv;
                varying float vProgress;
                uniform float uIntensity;
                void main() {
                    float core = smoothstep(0.5, 0.12, abs(vUv.x - 0.5));
                    float capfade = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
                    float distfade = smoothstep(1.0, 0.72, vProgress);
                    vec3 col = mix(vec3(0.2, 0.9, 1.0), vec3(0.7, 0.4, 1.0), vUv.y);
                    float a = core * capfade * distfade * (0.25 + uIntensity * 0.75);
                    gl_FragColor = vec4(col, a);
                    if (gl_FragColor.a < 0.002) discard;
                }`
        });
        const sticks = new THREE.Mesh(stickInst, stickMat);
        sticks.frustumCulled = false;
        this.scene.add(sticks);
        this.sticksMesh = sticks;
    }


    // ---------- finish gate ----------

    initFinishGate() {
        const THREE = this.THREE;
        const group = new THREE.Group();
        // checkered banner
        const c = document.createElement('canvas');
        c.width = 128; c.height = 32;
        const g = c.getContext('2d');
        for (let y = 0; y < 4; y++) for (let x = 0; x < 16; x++) {
            g.fillStyle = (x + y) % 2 ? '#ffffff' : '#111111';
            g.fillRect(x * 8, y * 8, 8, 8);
        }
        const bannerTex = new THREE.CanvasTexture(c);
        const banner = new THREE.Mesh(
            new THREE.PlaneGeometry(13, 1.6),
            new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide })
        );
        banner.position.y = 4.2;
        group.add(banner);
        // glowing pylons
        const pylonMat = new THREE.MeshBasicMaterial({
            color: 0x33ffcc, blending: THREE.AdditiveBlending,
            transparent: true, opacity: 0.85, depthWrite: false
        });
        for (const side of [-1, 1]) {
            const pylon = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 9, 8), pylonMat);
            pylon.position.set(side * 7, 0, 0);
            group.add(pylon);
        }
        group.visible = false;
        this.scene.add(group);
        this.finishGate = group;
    }

    // remaining meters to the line; gate becomes visible inside ~250m
    setFinishRemaining(remaining) {
        if (!this.finishGate) this.initFinishGate();
        const gate = this.finishGate;
        if (remaining > 250 || remaining <= -30) { gate.visible = false; return; }
        gate.visible = true;
        // map remaining meters onto track depth; crosses the camera at 0
        const z = -Math.max(remaining, -30) * 0.38;
        const d = this.distortionAt(Math.min(-z / 400, 1));
        gate.position.set(d.x, d.y - 1.2, z + 2.5);
        const pulse = 0.7 + Math.sin(this.trackTime * 6) * 0.3;
        gate.children.forEach((ch, i) => { if (i > 0) ch.material.opacity = 0.5 + pulse * 0.4; });
    }

    // JS mirror of the track shader's getDistortion — sampled by the camera
    distortionAt(progress) {
        const t = this.trackTime * 0.5;
        const x = 14.0 * Math.sin(progress * 4.0 + t * 0.8) * Math.sin(progress * 1.7 + t * 0.3);
        const y = 7.5 * Math.cos(progress * 3.0 + t * 0.5) * Math.sin(progress * 1.3 + t * 0.2);
        const x0 = 14.0 * Math.sin(0.08 + t * 0.8) * Math.sin(0.034 + t * 0.3);
        const y0 = 7.5 * Math.cos(0.06 + t * 0.5) * Math.sin(0.026 + t * 0.2);
        return { x: x - x0, y: y - y0 };
    }

    // speedNorm 0..1 drives both flow speed and brightness
    update(dt, speedNorm) {
        this.trackTime += dt * (0.3 + speedNorm * 5.5);
        this.trackUniforms.uTime.value = this.trackTime;
        this.trackUniforms.uIntensity.value = 0.2 + speedNorm * 0.6;
        if (this.asteroid) {
            this.asteroid.rotation.x += dt * 0.6;
            this.asteroid.rotation.y += dt * 0.9;
        }
        this.updateExplosions(dt);
    }

    // ---------- procedural asteroids ----------

    initAsteroidProto() {
        const THREE = this.THREE;
        // rock texture: noisy gray-brown canvas
        const c = document.createElement('canvas');
        c.width = c.height = 128;
        const g = c.getContext('2d');
        g.fillStyle = '#7a6a58';
        g.fillRect(0, 0, 128, 128);
        for (let i = 0; i < 2200; i++) {
            const v = 70 + Math.random() * 90;
            g.fillStyle = `rgba(${v},${v * 0.9},${v * 0.75},${0.2 + Math.random() * 0.4})`;
            const s = 1 + Math.random() * 4;
            g.fillRect(Math.random() * 128, Math.random() * 128, s, s);
        }
        const tex = new THREE.CanvasTexture(c);
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        this.rockMaterial = new THREE.MeshStandardMaterial({
            map: tex, roughness: 0.95, metalness: 0.05,
            color: 0xbbaa99, flatShading: true
        });
    }

    makeAsteroidGeometry(seed) {
        const THREE = this.THREE;
        const geo = new THREE.IcosahedronGeometry(1, 2);
        const pos = geo.attributes.position;
        const v = new THREE.Vector3();
        // deterministic-ish lumpy displacement
        const rand = (i) => {
            const x = Math.sin(seed * 91.7 + i * 47.1) * 43758.5453;
            return x - Math.floor(x);
        };
        // displace unique vertices consistently: hash by rounded position
        const seen = new Map();
        for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            const key = `${v.x.toFixed(3)},${v.y.toFixed(3)},${v.z.toFixed(3)}`;
            let k = seen.get(key);
            if (k === undefined) {
                k = 0.75 + rand(seen.size) * 0.5;
                seen.set(key, k);
            }
            v.multiplyScalar(k);
            pos.setXYZ(i, v.x, v.y, v.z);
        }
        geo.computeVertexNormals();
        return geo;
    }

    spawnAsteroid() {
        const THREE = this.THREE;
        this.removeAsteroid();
        const mesh = new THREE.Mesh(this.makeAsteroidGeometry(Math.random() * 100), this.rockMaterial);
        const group = new THREE.Group();
        group.add(mesh);
        group.userData.lateral = (Math.random() < 0.5 ? -1 : 1) * (0.6 + Math.random() * 1.2);
        this.scene.add(group);
        this.asteroid = group;
        this.setAsteroidProgress(0);
        return group;
    }

    // t: 0 (spawned, far ahead) → 1 (at the ship). Head-on approach.
    setAsteroidProgress(t) {
        if (!this.asteroid) return;
        const z = -95 + t * 93.5;            // → z ≈ -1.5: meets the ship, never swallows the camera
        const x = this.asteroid.userData.lateral * (1 - t * 0.7);
        const y = 0.3 - t * 0.2;
        // ponytail: scale capped at ~1.6 — ship-sized at impact, not planet-sized
        const s = 0.5 + t * 1.1;
        this.asteroid.position.set(x, y, z);
        this.asteroid.scale.setScalar(s);
    }

    asteroidWorldPos() {
        return this.asteroid ? this.asteroid.position.clone() : null;
    }

    removeAsteroid() {
        if (!this.asteroid) return;
        const mesh = this.asteroid.children[0];
        this.scene.remove(this.asteroid);
        if (mesh) mesh.geometry.dispose();
        this.asteroid = null;
    }

    // ---------- pooled chunk explosions ----------

    initExplosions() {
        const THREE = this.THREE;
        const MAX = 48;
        const chunkGeo = this.makeAsteroidGeometry(7.7);
        this.chunks = new THREE.InstancedMesh(chunkGeo, this.rockMaterial, MAX);
        this.chunks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.chunks.frustumCulled = false;
        const zero = new THREE.Matrix4().makeScale(0, 0, 0);
        for (let i = 0; i < MAX; i++) this.chunks.setMatrixAt(i, zero);
        this.scene.add(this.chunks);
        this.activeChunks = [];
        this.freeChunks = Array.from({ length: MAX }, (_, i) => i);

        // additive flash sprite (pooled, one is enough at typing cadence)
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const g = c.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
        grad.addColorStop(0, 'rgba(255,255,255,1)');
        grad.addColorStop(0.3, 'rgba(255,220,150,0.9)');
        grad.addColorStop(1, 'rgba(255,150,50,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        this.flash = new THREE.Sprite(new THREE.SpriteMaterial({
            map: new THREE.CanvasTexture(c),
            blending: THREE.AdditiveBlending, transparent: true,
            depthWrite: false, opacity: 0
        }));
        this.scene.add(this.flash);
        this.flashAge = 99;
    }

    explodeAt(worldPos, baseScale) {
        const THREE = this.THREE;
        const n = 11;
        for (let i = 0; i < n; i++) {
            if (!this.freeChunks.length) break;
            const slot = this.freeChunks.pop();
            const dir = new THREE.Vector3(
                Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.35
            ).normalize();
            this.activeChunks.push({
                slot, age: 0,
                life: 0.5 + Math.random() * 0.3,
                pos: worldPos.clone(),
                vel: dir.multiplyScalar(6 + Math.random() * 8),
                spin: new THREE.Vector3(Math.random(), Math.random(), Math.random()).multiplyScalar(9),
                scale: baseScale * (0.14 + Math.random() * 0.2)
            });
        }
        this.flash.position.copy(worldPos);
        this.flash.scale.setScalar(baseScale * 3);
        this.flashAge = 0;
    }

    updateExplosions(dt) {
        const THREE = this.THREE;
        const m = new THREE.Matrix4(), q = new THREE.Quaternion(),
            p = new THREE.Vector3(), s = new THREE.Vector3(),
            e = new THREE.Euler();
        let dirty = false;
        for (let i = this.activeChunks.length - 1; i >= 0; i--) {
            const ch = this.activeChunks[i];
            ch.age += dt;
            const t = ch.age, tt = ch.age / ch.life;
            dirty = true;
            if (tt >= 1) {
                m.makeScale(0, 0, 0);
                this.chunks.setMatrixAt(ch.slot, m);
                this.freeChunks.push(ch.slot);
                this.activeChunks.splice(i, 1);
                continue;
            }
            p.copy(ch.pos).addScaledVector(ch.vel, t);
            p.z += 14 * t * t; // debris streams back past the camera — sells speed
            e.set(ch.spin.x * t, ch.spin.y * t, ch.spin.z * t);
            q.setFromEuler(e);
            s.setScalar(ch.scale * (1 - tt));
            m.compose(p, q, s);
            this.chunks.setMatrixAt(ch.slot, m);
        }
        if (dirty) this.chunks.instanceMatrix.needsUpdate = true;

        this.flashAge += dt;
        this.flash.material.opacity = Math.max(0, 1 - this.flashAge / 0.18);
    }

    destroy() {
        if (this.finishGate) {
            this.scene.remove(this.finishGate);
            this.finishGate.children.forEach(ch => { ch.geometry.dispose(); ch.material.dispose(); });
        }
        this.trackMesh.geometry.dispose();
        this.trackMesh.material.dispose();
        this.sticksMesh.geometry.dispose();
        this.sticksMesh.material.dispose();
        this.removeAsteroid();
        this.chunks.geometry.dispose();
        this.rockMaterial.map.dispose();
        this.rockMaterial.dispose();
    }
}

window.RaceWorld = RaceWorld;
