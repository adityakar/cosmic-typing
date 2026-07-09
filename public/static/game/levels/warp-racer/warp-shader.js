// ============================================
// WARP RACER - WebGL2 fullscreen warp tunnel background
// Procedural (no textures): star-streak tunnel + nebula.
// Sits at z-index 1 directly above #background-canvas (which the
// level hides while this layer is ok).
// ============================================

class WarpShaderLayer {
    constructor(container) {
        this.canvas = document.createElement('canvas');
        this.canvas.id = 'warp-canvas';
        this.canvas.style.cssText =
            'position:absolute;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:1;';
        const bg = document.getElementById('background-canvas');
        bg.insertAdjacentElement('afterend', this.canvas);

        this.speed = 0;
        this.targetSpeed = 0;
        this.ok = false;

        const gl = this.canvas.getContext('webgl2', { antialias: false, alpha: false });
        if (!gl) { return; }
        this.gl = gl;

        this.canvas.addEventListener('webglcontextlost', (e) => {
            e.preventDefault();
            this.ok = false;
        });
        this.canvas.addEventListener('webglcontextrestored', () => this.initGL());

        // ponytail: half-res render + CSS upscale is the main perf lever
        this.onResize = () => {
            this.canvas.width = Math.max(2, Math.floor(container.clientWidth / 2));
            this.canvas.height = Math.max(2, Math.floor(container.clientHeight / 2));
            if (this.gl) this.gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        };
        this.onResize();
        window.addEventListener('resize', this.onResize);

        this.initGL();
    }

    initGL() {
        const gl = this.gl;

        const vsSource = `#version 300 es
        void main() {
            // fullscreen triangle, no buffers needed
            vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
            gl_Position = vec4(pos, 0.0, 1.0);
        }`;

        const fsSource = `#version 300 es
        precision highp float;
        uniform float uTime;
        uniform float uSpeed;   // 0..1 (may briefly exceed 1 for nitro)
        uniform vec2  uRes;
        out vec4 outColor;

        float hash(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
        }

        float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            f = f * f * (3.0 - 2.0 * f);
            float a = hash(i), b = hash(i + vec2(1, 0));
            float c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
            return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
        }

        float fbm(vec2 p) {
            float v = 0.0, amp = 0.5;
            for (int i = 0; i < 3; i++) {
                v += amp * noise(p);
                p = p * 2.03 + 17.7;
                amp *= 0.5;
            }
            return v;
        }

        void main() {
            vec2 uv = gl_FragCoord.xy / uRes;
            // vanishing point upper-middle (ship sits lower-center)
            vec2 c = vec2(0.5, 0.65);
            vec2 d = uv - c;
            d.x *= uRes.x / uRes.y;
            float r = length(d);
            float ang = atan(d.y, d.x);

            // ---- nebula base ----
            vec2 np = d * 2.5;
            np += vec2(uTime * 0.015, uTime * 0.006); // slow drift
            float neb = fbm(np + fbm(np * 1.7) * 0.6);
            vec3 deep = vec3(0.055, 0.04, 0.16);      // deep indigo
            vec3 glowA = vec3(0.10, 0.45, 0.60);      // cyan
            vec3 glowB = vec3(0.50, 0.12, 0.55);      // magenta
            vec3 nebCol = mix(glowA, glowB, noise(np * 0.7 + 3.1));
            float nebAmt = smoothstep(0.45, 0.95, neb) * (0.30 + uSpeed * 0.45);
            vec3 col = deep * (0.55 + neb * 0.5) + nebCol * nebAmt;

            // ---- star streaks (3 depth layers) ----
            float streak = 0.0;
            vec3 streakCol = vec3(0.0);
            for (int i = 0; i < 3; i++) {
                float fi = float(i);
                float n = 36.0 + fi * 28.0;                    // angular cells
                float cellF = ang / 6.28318 * n;
                float cell = floor(cellF);
                float h = hash(vec2(cell, fi * 7.13));
                float h2 = hash(vec2(cell * 1.7, fi + 4.2));
                // radial position travels outward from the center over time
                float v = 0.06 + uSpeed * (0.55 + h * 0.5) * (0.5 + fi * 0.28);
                float p = fract(h2 + uTime * v);
                // streak trail: bright head at p, tail toward center
                float len = 0.015 + uSpeed * 0.22 * (0.4 + h * 0.6);
                float behind = p - r;
                // soft head, soft tail — no chopped rectangles
                float along = smoothstep(-0.008, 0.006, behind) * smoothstep(len, len * 0.15, behind);
                // fade in/out around the fract() wrap so streaks never pop
                float lifecycle = smoothstep(0.0, 0.15, p) * smoothstep(1.0, 0.8, p);
                // angular thinness
                float aw = abs(fract(cellF) - 0.5);
                float thin = smoothstep(0.22, 0.02, aw);
                float star = along * lifecycle * thin * smoothstep(0.02, 0.2, r);
                // subtle per-star tint
                vec3 tint = mix(vec3(0.9, 0.95, 1.0), mix(glowA, glowB, h), 0.35);
                streakCol += tint * star * (0.35 + fi * 0.3);
                streak += star;
            }
            col += streakCol * (0.35 + uSpeed * 1.4);

            // ---- warp core glow at the vanishing point ----
            float core = smoothstep(0.26, 0.0, r) * uSpeed;
            col += vec3(0.45, 0.75, 1.0) * core * core * 0.85;
            col += vec3(1.0) * smoothstep(0.06, 0.0, r) * uSpeed * 0.7; // hot center

            // gentle vignette so the 2D HUD pops
            col *= 1.0 - smoothstep(0.55, 1.25, r) * 0.55;

            outColor = vec4(col, 1.0);
        }`;

        const compile = (type, src) => {
            const s = gl.createShader(type);
            gl.shaderSource(s, src);
            gl.compileShader(s);
            if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
                console.error('WarpShader compile error:', gl.getShaderInfoLog(s));
                return null;
            }
            return s;
        };

        const vs = compile(gl.VERTEX_SHADER, vsSource);
        const fs = compile(gl.FRAGMENT_SHADER, fsSource);
        if (!vs || !fs) return;

        const prog = gl.createProgram();
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
            console.error('WarpShader link error:', gl.getProgramInfoLog(prog));
            return;
        }
        // an empty VAO is still required to draw in WebGL2
        gl.bindVertexArray(gl.createVertexArray());
        gl.useProgram(prog);
        this.uTime = gl.getUniformLocation(prog, 'uTime');
        this.uSpeed = gl.getUniformLocation(prog, 'uSpeed');
        this.uRes = gl.getUniformLocation(prog, 'uRes');
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        this.ok = true;
    }

    // n is 0..1 normally; nitro may push slightly above (clamped at 1.3)
    setSpeed(n) {
        this.targetSpeed = Math.max(0, Math.min(1.3, n));
    }

    render(time) {
        if (!this.ok) return;
        const gl = this.gl;
        this.speed += (this.targetSpeed - this.speed) * 0.05; // ease
        gl.uniform1f(this.uTime, time / 1000);
        gl.uniform1f(this.uSpeed, this.speed);
        gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    destroy() {
        window.removeEventListener('resize', this.onResize);
        this.canvas.remove();
    }
}

window.WarpShaderLayer = WarpShaderLayer;
