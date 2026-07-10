// ============================================
// WARP RACER - WebGL2 deep-space starfield background
// Faithful port of react-bits "Galaxy" (4-layer parallax starfield,
// https://github.com/DavidHDev/react-bits, MIT + Commons Clause; used
// as part of this game, not redistributed as a component), adapted to
// raw WebGL2 and driven by ship speed: stars zoom toward the viewer
// faster the faster you fly — depth, not flat streaks.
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
        this.starPos = 0;      // accumulated star travel (drives layer depth)
        this.lastTime = 0;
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
        out vec2 vUv;
        void main() {
            vec2 pos = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2) * 2.0 - 1.0;
            vUv = pos * 0.5 + 0.5;
            gl_Position = vec4(pos, 0.0, 1.0);
        }`;

        // react-bits Galaxy fragment shader, ported to GLSL ES 3.0.
        // Mouse interaction removed; look parameters baked as constants.
        const fsSource = `#version 300 es
        precision highp float;
        uniform float uTime;
        uniform vec2 uRes;
        uniform float uStarSpeed;
        in vec2 vUv;
        out vec4 outColor;

        #define NUM_LAYER 4.0
        #define STAR_COLOR_CUTOFF 0.2
        #define MAT45 mat2(0.7071, -0.7071, 0.7071, 0.7071)
        #define PERIOD 3.0
        #define DENSITY 1.15
        #define HUE_SHIFT 140.0
        #define SATURATION 0.7
        #define GLOW 0.4
        #define TWINKLE 0.35
        #define SPEED 0.6
        #define ROT_SPEED 0.02
        #define FOCAL vec2(0.5, 0.55)

        float Hash21(vec2 p) {
            p = fract(p * vec2(123.34, 456.21));
            p += dot(p, p + 45.32);
            return fract(p.x * p.y);
        }
        float tri(float x) { return abs(fract(x) * 2.0 - 1.0); }
        float tris(float x) {
            float t = fract(x);
            return 1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0));
        }
        float trisn(float x) {
            float t = fract(x);
            return 2.0 * (1.0 - smoothstep(0.0, 1.0, abs(2.0 * t - 1.0))) - 1.0;
        }
        vec3 hsv2rgb(vec3 c) {
            vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
            vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
            return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
        }

        float Star(vec2 uv, float flare) {
            float d = length(uv);
            float m = (0.05 * GLOW) / d;
            float rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
            m += rays * flare * GLOW;
            uv *= MAT45;
            rays = smoothstep(0.0, 1.0, 1.0 - abs(uv.x * uv.y * 1000.0));
            m += rays * 0.3 * flare * GLOW;
            m *= smoothstep(1.0, 0.2, d);
            return m;
        }

        vec3 StarLayer(vec2 uv) {
            vec3 col = vec3(0.0);
            vec2 gv = fract(uv) - 0.5;
            vec2 id = floor(uv);
            for (int y = -1; y <= 1; y++) {
                for (int x = -1; x <= 1; x++) {
                    vec2 offset = vec2(float(x), float(y));
                    vec2 si = id + offset;
                    float seed = Hash21(si);
                    float size = fract(seed * 345.32);
                    float glossLocal = tri(uStarSpeed / (PERIOD * seed + 1.0));
                    float flareSize = smoothstep(0.9, 1.0, size) * glossLocal;

                    float red = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 1.0)) + STAR_COLOR_CUTOFF;
                    float blu = smoothstep(STAR_COLOR_CUTOFF, 1.0, Hash21(si + 3.0)) + STAR_COLOR_CUTOFF;
                    float grn = min(red, blu) * seed;
                    vec3 base = vec3(red, grn, blu);
                    float hue = atan(base.g - base.r, base.b - base.r) / 6.28318 + 0.5;
                    hue = fract(hue + HUE_SHIFT / 360.0);
                    float sat = length(base - vec3(dot(base, vec3(0.299, 0.587, 0.114)))) * SATURATION;
                    float val = max(max(base.r, base.g), base.b);
                    base = hsv2rgb(vec3(hue, sat, val));

                    vec2 pad = vec2(
                        tris(seed * 34.0 + uTime * SPEED / 10.0),
                        tris(seed * 38.0 + uTime * SPEED / 30.0)
                    ) - 0.5;

                    float star = Star(gv - offset - pad, flareSize);
                    float twinkle = trisn(uTime * SPEED + seed * 6.2831) * 0.5 + 1.0;
                    twinkle = mix(1.0, twinkle, TWINKLE);
                    star *= twinkle;
                    col += star * size * base;
                }
            }
            return col;
        }

        void main() {
            vec2 focalPx = FOCAL * uRes;
            vec2 uv = (vUv * uRes - focalPx) / uRes.y;

            float autoRotAngle = uTime * ROT_SPEED;
            mat2 autoRot = mat2(cos(autoRotAngle), -sin(autoRotAngle), sin(autoRotAngle), cos(autoRotAngle));
            uv = autoRot * uv;

            vec3 col = vec3(0.0);
            for (float i = 0.0; i < 1.0; i += 1.0 / NUM_LAYER) {
                float depth = fract(i + uStarSpeed);
                float scale = mix(20.0 * DENSITY, 0.5 * DENSITY, depth);
                float fade = depth * smoothstep(1.0, 0.9, depth);
                col += StarLayer(uv * scale + i * 453.32) * fade;
            }

            // deep-space base tint so it's never pure black
            col += vec3(0.012, 0.008, 0.03);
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
        gl.bindVertexArray(gl.createVertexArray());
        gl.useProgram(prog);
        this.uTime = gl.getUniformLocation(prog, 'uTime');
        this.uRes = gl.getUniformLocation(prog, 'uRes');
        this.uStarSpeed = gl.getUniformLocation(prog, 'uStarSpeed');
        gl.viewport(0, 0, this.canvas.width, this.canvas.height);
        this.ok = true;
    }

    // n is 0..1 normally; nitro may push slightly above (clamped)
    setSpeed(n) {
        this.targetSpeed = Math.max(0, Math.min(1.3, n));
    }

    render(time) {
        if (!this.ok) return;
        const gl = this.gl;
        const dt = Math.min((time - this.lastTime) / 1000, 0.1);
        this.lastTime = time;
        this.speed += (this.targetSpeed - this.speed) * 0.05; // ease
        // stars fly toward the viewer; rate scales with ship speed
        this.starPos += dt * (0.01 + this.speed * 0.16);
        gl.uniform1f(this.uTime, time / 1000);
        gl.uniform1f(this.uStarSpeed, this.starPos);
        gl.uniform2f(this.uRes, this.canvas.width, this.canvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    destroy() {
        window.removeEventListener('resize', this.onResize);
        this.canvas.remove();
    }
}

window.WarpShaderLayer = WarpShaderLayer;
