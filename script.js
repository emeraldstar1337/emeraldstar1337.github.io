(() => {
  'use strict';

  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)');

  const vrubelCanvas = document.getElementById('vrubel-canvas');
  const motesCanvas = document.getElementById('motes-canvas');
  const lacrimaCanvas = document.getElementById('lacrima-canvas');
  const artifactCard = document.getElementById('artifact-card');
  const artifactStage = document.getElementById('artifact-stage');
  const artifactLoading = document.getElementById('artifact-loading');

  const snakeTrigger = document.getElementById('snake-trigger');
  const snakePopover = document.getElementById('snake-popover');
  const banan = document.getElementById('john-banan');

  /* ==========================================================================
   * 1. Deep Infinite Weathered Vrubel Oil-Painting Backdrop (WebGL)
   * ========================================================================== */
  class VrubelBackdrop {
    constructor(canvas, imageSrc) {
      this.canvas = canvas;
      this.gl = null;
      this.program = null;
      this.texture = null;
      this.loaded = false;
      this.texAspect = 16 / 9;
      this.uniforms = {};
      this.width = 1;
      this.height = 1;
      this.time = 0;
      this.lastTime = 0;
      this.rafId = 0;
      this.pointer = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 };
      this.pulse = { x: 0.5, y: 0.5, age: 10.0 };

      if (!this.initGL()) return;
      this.resize();
      window.addEventListener('resize', () => this.resize(), { passive: true });
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        this.pointer.tx = e.clientX / Math.max(window.innerWidth, 1);
        this.pointer.ty = 1 - e.clientY / Math.max(window.innerHeight, 1);
      }, { passive: true });
      this.loadTexture(imageSrc);
    }

    initGL() {
      const gl = this.canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance'
      });
      if (!gl) return false;
      this.gl = gl;

      const vsSrc = `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
          vUv = aPos * 0.5 + 0.5;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;

      const fsSrc = `
        precision highp float;
        varying vec2 vUv;
        uniform sampler2D uTex;
        uniform vec2 uRes;
        uniform float uTexAspect;
        uniform float uTime;
        uniform vec2 uMouse;
        uniform vec2 uPulsePos;
        uniform float uPulseAge;

        vec2 coverUV(vec2 uv) {
          float viewAspect = uRes.x / max(uRes.y, 1.0);
          vec2 c = uv - 0.5;
          if (viewAspect > uTexAspect) {
            c.y *= uTexAspect / viewAspect;
          } else {
            c.x *= viewAspect / uTexAspect;
          }
          return c * 0.94 + 0.5;
        }

        float hash(vec2 p) {
          p = fract(p * vec2(123.34, 456.21));
          p += dot(p, p + 45.32);
          return fract(p.x * p.y);
        }

        float noise(vec2 p) {
          vec2 i = floor(p);
          vec2 f = fract(p);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
            mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
            f.y
          );
        }

        float fbm(vec2 p) {
          float v = 0.0;
          float a = 0.5;
          mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
          for (int i = 0; i < 4; i++) {
            v += a * noise(p);
            p = m * p * 2.03;
            a *= 0.5;
          }
          return v;
        }

        void main() {
          vec2 aspect = vec2(uRes.x / max(uRes.y, 1.0), 1.0);
          vec2 mouseDelta = uMouse - 0.5;
          vec2 baseUv = coverUV(vec2(vUv.x, 1.0 - vUv.y));

          vec2 drift = vec2(sin(uTime * 0.09) * 0.004, cos(uTime * 0.07) * 0.003);
          vec2 parallax = vec2(mouseDelta.x * 0.018, -mouseDelta.y * 0.014);

          vec2 ripple = vec2(0.0);
          float pulseGlow = 0.0;
          if (uPulseAge < 2.2) {
            vec2 dp = (vUv - uPulsePos) * aspect;
            float dist = length(dp);
            float wave = exp(-abs(dist - uPulseAge * 0.62) * 14.0) * exp(-uPulseAge * 1.85);
            ripple = (dp / max(dist, 0.001)) * wave * 0.0065;
            pulseGlow = wave;
          }

          vec2 sampleUv = clamp(baseUv + parallax + drift + ripple, 0.002, 0.998);
          vec3 paint = texture2D(uTex, sampleUv).rgb;

          vec2 mistUv = (vUv - 0.5) * aspect * 2.2 + vec2(uTime * 0.014, -uTime * 0.004) - parallax * 1.4;
          float m1 = fbm(mistUv);
          float m2 = fbm(mistUv * 1.75 - vec2(uTime * 0.02, -uTime * 0.006) + m1 * 0.6);
          float mist = smoothstep(0.28, 0.86, m2);
          float horizonBand = exp(-pow((vUv.y - 0.58) * 2.3, 2.0));

          float cursorProx = exp(-length((vUv - uMouse) * aspect) * 2.2);

          vec3 col = paint * (0.62 + 0.24 * cursorProx + 0.14 * pulseGlow);
          vec3 mistColor = vec3(0.22, 0.31, 0.27);
          col = mix(col, col + mistColor * 0.22, mist * (0.45 + 0.45 * horizonBand));

          float grain = (hash(gl_FragCoord.xy + fract(uTime) * 31.0) - 0.5) * 0.022;
          col += grain;

          gl_FragColor = vec4(max(col, 0.0), 1.0);
        }
      `;

      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return gl.getShaderParameter(sh, gl.COMPILE_STATUS) ? sh : null;
      };
      const vs = compile(gl.VERTEX_SHADER, vsSrc);
      const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
      if (!vs || !fs) return false;

      const prog = gl.createProgram();
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;

      this.program = prog;
      gl.useProgram(prog);

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const pos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(pos);
      gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);

      this.uniforms = {
        uTex: gl.getUniformLocation(prog, 'uTex'),
        uRes: gl.getUniformLocation(prog, 'uRes'),
        uTexAspect: gl.getUniformLocation(prog, 'uTexAspect'),
        uTime: gl.getUniformLocation(prog, 'uTime'),
        uMouse: gl.getUniformLocation(prog, 'uMouse'),
        uPulsePos: gl.getUniformLocation(prog, 'uPulsePos'),
        uPulseAge: gl.getUniformLocation(prog, 'uPulseAge')
      };
      return true;
    }

    loadTexture(src) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        const gl = this.gl;
        if (!gl) return;
        const tex = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, img);
        this.texture = tex;
        this.texAspect = img.naturalWidth / Math.max(img.naturalHeight, 1);
        this.loaded = true;
        this.render(0);
        this.syncLoop();
      };
      img.src = src;
    }

    resize() {
      if (!this.gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      this.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      this.height = Math.max(1, Math.floor(window.innerHeight * dpr));
      this.canvas.width = this.width;
      this.canvas.height = this.height;
      this.gl.viewport(0, 0, this.width, this.height);
      if (this.loaded) this.render(0);
    }

    triggerPulse(x, y) {
      this.pulse.x = x / Math.max(window.innerWidth, 1);
      this.pulse.y = 1 - y / Math.max(window.innerHeight, 1);
      this.pulse.age = 0;
    }

    get shouldRun() {
      return Boolean(this.gl) && this.loaded && !document.hidden && !reducedMotion.matches;
    }

    syncLoop() {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.lastTime = 0;
      if (!this.gl || !this.loaded) return;
      if (reducedMotion.matches) { this.render(0); return; }
      if (this.shouldRun) this.rafId = requestAnimationFrame((t) => this.tick(t));
    }

    tick(now) {
      this.rafId = 0;
      if (!this.shouldRun) return;
      const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.05) : 0.016;
      this.lastTime = now;
      this.render(dt);
      this.rafId = requestAnimationFrame((t) => this.tick(t));
    }

    render(dt) {
      if (!this.gl || !this.loaded) return;
      this.time += dt;
      this.pulse.age = Math.min(10.0, this.pulse.age + dt);
      const follow = Math.min(1, dt * 3.8 + (dt === 0 ? 1 : 0));
      this.pointer.x += (this.pointer.tx - this.pointer.x) * follow;
      this.pointer.y += (this.pointer.ty - this.pointer.y) * follow;

      const gl = this.gl;
      gl.useProgram(this.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.uniform1i(this.uniforms.uTex, 0);
      gl.uniform2f(this.uniforms.uRes, this.width, this.height);
      gl.uniform1f(this.uniforms.uTexAspect, this.texAspect);
      gl.uniform1f(this.uniforms.uTime, this.time);
      gl.uniform2f(this.uniforms.uMouse, this.pointer.x, this.pointer.y);
      gl.uniform2f(this.uniforms.uPulsePos, this.pulse.x, this.pulse.y);
      gl.uniform1f(this.uniforms.uPulseAge, this.pulse.age);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  /* ==========================================================================
   * 2. Sparse Weathered Ash & Mist Motes
   * ========================================================================== */
  class AtmosphericMotes {
    constructor(canvas, onTap) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.onTap = onTap;
      this.particles = [];
      this.pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
      this.width = 0;
      this.height = 0;
      this.dpr = 1;
      this.time = 0;
      this.lastTime = 0;
      this.rafId = 0;
      this.palette = [
        [166, 215, 188],
        [198, 224, 210],
        [124, 152, 138],
        [158, 145, 168]
      ];

      this.resize();
      window.addEventListener('resize', () => this.resize(), { passive: true });
      window.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        this.pointer.vx = this.pointer.active ? Math.max(-40, Math.min(40, e.clientX - this.pointer.x)) : 0;
        this.pointer.vy = this.pointer.active ? Math.max(-40, Math.min(40, e.clientY - this.pointer.y)) : 0;
        this.pointer.x = e.clientX;
        this.pointer.y = e.clientY;
        this.pointer.active = true;
      }, { passive: true });
      window.addEventListener('pointerleave', () => { this.pointer.active = false; }, { passive: true });
      window.addEventListener('pointerdown', (e) => {
        if (reducedMotion.matches) return;
        if (e.target.closest('#artifact-stage')) return;
        this.scatter(e.clientX, e.clientY, e.pointerType === 'mouse' ? 0.85 : 1.1);
        if (this.onTap) this.onTap(e.clientX, e.clientY);
      }, { passive: true });
      this.syncLoop();
    }

    resize() {
      this.dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.width = window.innerWidth;
      this.height = window.innerHeight;
      this.canvas.width = Math.max(1, Math.floor(this.width * this.dpr));
      this.canvas.height = Math.max(1, Math.floor(this.height * this.dpr));
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

      const count = Math.max(32, Math.min(76, Math.round((this.width * this.height) / 18500)));
      while (this.particles.length < count) {
        const depth = 0.25 + Math.random() * 0.75;
        const x = Math.random() * this.width;
        const y = Math.random() * this.height;
        this.particles.push({
          x, y, homeX: x, homeY: y, vx: 0, vy: 0,
          driftX: (-1.8 + Math.random() * 3.6) * depth,
          driftY: (1.5 + Math.random() * 4.5) * depth,
          phase: Math.random() * Math.PI * 2,
          freq: 0.3 + Math.random() * 0.5,
          amp: 3 + Math.random() * 7,
          size: 0.7 + depth * 0.95,
          depth,
          alpha: 0.12 + depth * 0.22,
          col: this.palette[Math.floor(Math.random() * this.palette.length)]
        });
      }
      this.particles.length = count;
    }

    scatter(x, y, power) {
      const r = 180 * power;
      for (const p of this.particles) {
        const dx = p.x - x;
        const dy = p.y - y;
        const d = Math.hypot(dx, dy);
        if (d < r && d > 0.1) {
          const k = 1 - d / r;
          const imp = 340 * k * k * power;
          p.vx += (dx / d) * imp;
          p.vy += (dy / d) * imp;
        }
      }
    }

    get shouldRun() {
      return !document.hidden && !reducedMotion.matches;
    }

    syncLoop() {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.lastTime = 0;
      if (reducedMotion.matches) {
        this.ctx.clearRect(0, 0, this.width, this.height);
        return;
      }
      if (this.shouldRun) this.rafId = requestAnimationFrame((t) => this.tick(t));
    }

    tick(now) {
      this.rafId = 0;
      if (!this.shouldRun) return;
      const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.05) : 0.016;
      this.lastTime = now;
      this.time += dt;

      const ctx = this.ctx;
      ctx.clearRect(0, 0, this.width, this.height);
      const ptr = this.pointer;
      ptr.vx *= 0.85;
      ptr.vy *= 0.85;
      const repelR = 145;

      for (const p of this.particles) {
        p.homeX += p.driftX * dt;
        p.homeY += p.driftY * dt;
        if (p.homeX > this.width + 16) { p.homeX -= this.width + 32; p.x -= this.width + 32; }
        if (p.homeX < -16) { p.homeX += this.width + 32; p.x += this.width + 32; }
        if (p.homeY > this.height + 16) { p.homeY -= this.height + 32; p.y -= this.height + 32; }

        const tx = p.homeX + Math.cos(this.time * p.freq + p.phase) * p.amp;
        const ty = p.homeY + Math.sin(this.time * p.freq * 0.8 + p.phase) * p.amp;
        p.vx += (tx - p.x) * 3.0 * dt;
        p.vy += (ty - p.y) * 3.0 * dt;

        if (ptr.active) {
          const dx = p.x - ptr.x;
          const dy = p.y - ptr.y;
          const d2 = dx * dx + dy * dy;
          if (d2 < repelR * repelR && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const f = 1 - d / repelR;
            const push = f * f * 1550 * (0.5 + p.depth * 0.6);
            p.vx += (dx / d) * push * dt + ptr.vx * f * 0.9;
            p.vy += (dy / d) * push * dt + ptr.vy * f * 0.9;
          }
        }

        const damp = Math.exp(-4.6 * dt);
        p.vx *= damp;
        p.vy *= damp;
        p.x += p.vx * dt;
        p.y += p.vy * dt;

        const [r, g, b] = p.col;
        const wake = Math.min(1, Math.hypot(p.vx, p.vy) / 210);
        ctx.fillStyle = `rgba(${r}, ${g}, ${b}, ${(p.alpha + wake * 0.42).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      this.rafId = requestAnimationFrame((t) => this.tick(t));
    }
  }

  /* ==========================================================================
   * 3. Lacrima V Interactive Relic (Transparent Cutout over Frosted Vrubel Card!)
   *    - Pure transparent WebGL alpha cutout (ZERO black box around the star!)
   *    - Preserves 100% of deep dark emerald glass pockets inside the star body
   *    - Taut ±24° magnetic resistance + crisp return + calm 4.4s living breath
   * ========================================================================== */
  class LacrimaRelic {
    constructor(canvas, stageEl, cardEl, loadEl) {
      this.canvas = canvas;
      this.stage = stageEl;
      this.card = cardEl;
      this.loadEl = loadEl;
      this.GRID = 5;
      this.ANGLES = 25;
      this.ready = false;
      this.angle = 0;
      this.targetAngle = 0;
      this.dragging = false;
      this.dragStartX = 0;
      this.elapsed = 0;
      this.lastTime = 0;
      this.rafId = 0;

      if (!this.initGL()) return;
      this.resize();
      new ResizeObserver(() => this.resize()).observe(this.stage);
      this.bindDrag();
      this.loadAtlases();
    }

    initGL() {
      const gl = this.canvas.getContext('webgl', {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: 'high-performance'
      });
      if (!gl) return false;
      this.gl = gl;

      const vsSrc = `
        attribute vec2 aPos;
        varying vec2 vUv;
        void main() {
          vUv = aPos * 0.5 + 0.5;
          vUv.y = 1.0 - vUv.y;
          gl_Position = vec4(aPos, 0.0, 1.0);
        }
      `;

      const fsSrc = `
        precision highp float;
        uniform sampler2D uRest;
        uniform sampler2D uPeak;
        uniform float uFrame;
        uniform float uBreath;
        varying vec2 vUv;
        const float GRID = 5.0;

        vec2 atlasUv(vec2 uv, float idx) {
          float col = mod(idx, GRID);
          float row = floor(idx / GRID);
          vec2 safeUv = clamp(uv, vec2(0.0015), vec2(0.9985));
          return (vec2(col, row) + safeUv) / GRID;
        }

        void main() {
          vec2 p = vUv - vec2(0.5);
          float r2 = dot(p * vec2(1.4, 1.0), p * vec2(1.4, 1.0));
          float swellEnv = 0.25 + 0.75 * exp(-4.8 * r2);
          vec2 breathUv = vec2(0.5) + p / (1.0 + uBreath * 0.024 * swellEnv);

          vec2 cUv = atlasUv(breathUv, uFrame);
          vec4 restSample = texture2D(uRest, cUv);
          vec3 restCol = restSample.rgb;
          float glassMask = restSample.a;
          vec3 peakCol = texture2D(uPeak, cUv).rgb;
          vec3 col = mix(restCol, peakCol, uBreath);

          // Pixel-perfect baked bottle-green glass silhouette:
          // - Inside glass body: rich semi-translucent dark emerald glass (~91% backdrop absorption)
          // - Outside glass body (glassMask == 0): pure additive glow rays, ZERO dark smudging!
          float alpha = glassMask * 0.91;
          gl_FragColor = vec4(col, alpha);
        }
      `;

      const compile = (type, src) => {
        const sh = gl.createShader(type);
        gl.shaderSource(sh, src);
        gl.compileShader(sh);
        return sh;
      };
      const prog = gl.createProgram();
      gl.attachShader(prog, compile(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(prog);
      gl.useProgram(prog);
      this.prog = prog;

      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const aPos = gl.getAttribLocation(prog, 'aPos');
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      this.loc = {
        uRest: gl.getUniformLocation(prog, 'uRest'),
        uPeak: gl.getUniformLocation(prog, 'uPeak'),
        uFrame: gl.getUniformLocation(prog, 'uFrame'),
        uBreath: gl.getUniformLocation(prog, 'uBreath')
      };
      return true;
    }

    resize() {
      if (!this.gl) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = this.canvas.getBoundingClientRect();
      const s = Math.max(220, Math.round(Math.min(rect.width || 340, rect.height || 340) * dpr));
      this.canvas.width = s;
      this.canvas.height = s;
      this.gl.viewport(0, 0, s, s);
      if (this.ready) this.draw(0);
    }

    loadAtlases() {
      const loadTex = (unit, url, fmt) => new Promise((resolve, reject) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => {
          const gl = this.gl;
          const tex = gl.createTexture();
          gl.activeTexture(gl.TEXTURE0 + unit);
          gl.bindTexture(gl.TEXTURE_2D, tex);
          gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
          gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
          gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, img);
          resolve(tex);
        };
        img.onerror = reject;
        img.src = url;
      });

      Promise.all([
        loadTex(0, 'assets/lacrima-rest.webp', this.gl.RGBA),
        loadTex(1, 'assets/lacrima-peak.webp', this.gl.RGB)
      ]).then(() => {
        this.gl.useProgram(this.prog);
        this.gl.uniform1i(this.loc.uRest, 0);
        this.gl.uniform1i(this.loc.uPeak, 1);
        this.ready = true;
        if (this.loadEl) this.loadEl.classList.add('hidden');
        this.draw(0);
        this.syncLoop();
      }).catch(() => {
        if (this.loadEl) this.loadEl.classList.add('hidden');
      });
    }

    bindDrag() {
      this.stage.addEventListener('pointerdown', (e) => {
        if (!this.ready) return;
        this.dragging = true;
        this.dragStartX = e.clientX;
        this.targetAngle = this.angle;
        try { this.stage.setPointerCapture(e.pointerId); } catch (_) {}
      });

      this.stage.addEventListener('pointermove', (e) => {
        if (!this.dragging) return;
        const dx = e.clientX - this.dragStartX;
        this.dragStartX = e.clientX;
        const span = Math.max(200, this.stage.clientWidth * 0.9);
        this.targetAngle = Math.max(-1.0, Math.min(1.0, this.targetAngle - (dx / span) * 1.65));
      });

      const end = (e) => {
        if (!this.dragging) return;
        this.dragging = false;
        this.targetAngle = this.angle;
        try { this.stage.releasePointerCapture(e.pointerId); } catch (_) {}
      };
      this.stage.addEventListener('pointerup', end);
      this.stage.addEventListener('pointercancel', end);
    }

    calmBreath(tSec) {
      const u = (tSec % 4.4) / 4.4;
      if (u < 0.44) return 0.5 - 0.5 * Math.cos(Math.PI * (u / 0.44));
      return 0.5 + 0.5 * Math.cos(Math.PI * ((u - 0.44) / 0.56));
    }

    get shouldRun() {
      return Boolean(this.gl) && this.ready && !document.hidden;
    }

    syncLoop() {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
      this.lastTime = 0;
      if (!this.ready) return;
      if (this.shouldRun) this.rafId = requestAnimationFrame((t) => this.tick(t));
    }

    tick(now) {
      this.rafId = 0;
      if (!this.shouldRun) return;
      const dt = this.lastTime ? Math.min((now - this.lastTime) / 1000, 0.05) : 0.016;
      this.lastTime = now;
      this.draw(dt);
      this.rafId = requestAnimationFrame((t) => this.tick(t));
    }

    draw(dt) {
      if (!this.gl || !this.ready) return;
      if (!reducedMotion.matches) this.elapsed += dt;

      if (this.dragging) {
        const follow = 1 - Math.exp(-18.0 * dt);
        this.angle += (this.targetAngle - this.angle) * follow;
        this.angle = Math.max(-1.0, Math.min(1.0, this.angle));
      }

      const b = reducedMotion.matches ? 0.35 : this.calmBreath(this.elapsed);

      const fPos = ((this.angle + 1.0) * 0.5) * (this.ANGLES - 1);
      const fIdx = Math.max(0, Math.min(this.ANGLES - 1, Math.round(fPos)));

      const gl = this.gl;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(this.prog);
      gl.uniform1f(this.loc.uFrame, fIdx);
      gl.uniform1f(this.loc.uBreath, b);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
  }

  const vrubel = new VrubelBackdrop(vrubelCanvas, 'assets/vrubel-abyss.webp');
  const motes = new AtmosphericMotes(motesCanvas, (x, y) => vrubel.triggerPulse(x, y));
  const lacrima = new LacrimaRelic(lacrimaCanvas, artifactStage, artifactCard, artifactLoading);

  /* ==========================================================================
   * 4. Curated Interactive Micro-FX (motion-primitives, cult-ui, animate-ui, uiverse)
   * ========================================================================== */
  const allCards = Array.from(document.querySelectorAll('.card'));
  const tiltCards = Array.from(document.querySelectorAll('.tilt-card'));

  if (finePointer.matches && !reducedMotion.matches) {
    // 4a. Proximity Border Glow across entire bento grid
    window.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const mx = e.clientX;
      const my = e.clientY;
      for (const card of allCards) {
        const r = card.getBoundingClientRect();
        const lx = mx - r.left;
        const ly = my - r.top;
        const dx = Math.max(r.left - mx, 0, mx - r.right);
        const dy = Math.max(r.top - my, 0, my - r.bottom);
        const dist = Math.hypot(dx, dy);
        const prox = Math.max(0, 1 - dist / 240);
        card.style.setProperty('--gx', `${lx.toFixed(1)}px`);
        card.style.setProperty('--gy', `${ly.toFixed(1)}px`);
        card.style.setProperty('--prox', prox.toFixed(3));
      }
    }, { passive: true });

    // 4b. Restrained 3D Tilt + Brushed Glass Sheen + Magnetic Icon
    for (const card of tiltCards) {
      const mag = card.querySelector('.magnetic-target');
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = card.getBoundingClientRect();
        const lx = e.clientX - r.left;
        const ly = e.clientY - r.top;
        const nx = (lx / r.width) * 2 - 1;
        const ny = (ly / r.height) * 2 - 1;

        card.style.setProperty('--mx', `${lx.toFixed(1)}px`);
        card.style.setProperty('--my', `${ly.toFixed(1)}px`);
        card.style.setProperty('--rx', `${(-ny * 2.2).toFixed(2)}deg`);
        card.style.setProperty('--ry', `${(nx * 2.4).toFixed(2)}deg`);

        if (mag) {
          mag.style.transform = `translate3d(${(nx * 3.5).toFixed(1)}px, ${(ny * 3.5).toFixed(1)}px, 0)`;
        }
      }, { passive: true });

      card.addEventListener('pointerleave', () => {
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        if (mag) mag.style.transform = '';
      }, { passive: true });
    }

    // Also update glass sheen on the translucent artifact card
    if (artifactCard) {
      artifactCard.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'mouse') return;
        const r = artifactCard.getBoundingClientRect();
        artifactCard.style.setProperty('--mx', `${(e.clientX - r.left).toFixed(1)}px`);
        artifactCard.style.setProperty('--my', `${(e.clientY - r.top).toFixed(1)}px`);
      }, { passive: true });
    }
  }

  /* ==========================================================================
   * 5. Full-String Kinetic Text Scramble (motion-primitives style!)
   *    - Phase 1: ALL characters scramble together briefly so the ENTIRE string
   *      visibly shifts (never just the tail!)
   *    - Phase 2: Smooth left-to-right settle wave back into the exact text
   *    - Locks text width during scramble to prevent chip jitter
   * ========================================================================== */
  const SCRAMBLE_LOWER = 'abcdefghjkmnpqrstuvwxyz0123456789';
  const SCRAMBLE_UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ0123456789';

  function runFullScramble(el, targetText, durationMs = 460) {
    if (reducedMotion.matches) return;
    const textNode = el.querySelector('.scramble-text') || el;
    cancelAnimationFrame(el._scrambleRaf);

    // Preserve width during scramble so pills/chips never wobble
    const prevMinW = textNode.style.minWidth;
    const measuredW = textNode.getBoundingClientRect().width;
    if (measuredW > 0) textNode.style.minWidth = `${Math.ceil(measuredW)}px`;

    const len = targetText.length;
    const holdRatio = 0.26; // First 26% of duration: EVERY character scrambles simultaneously!
    const startTime = performance.now();
    let lastSwap = 0;

    const step = (now) => {
      const progress = Math.min(1, (now - startTime) / durationMs);
      if (progress >= 1) {
        textNode.textContent = targetText;
        textNode.style.minWidth = prevMinW;
        return;
      }

      // Throttle character swaps to ~30fps for crisp, legible kinetic ticks
      if (now - lastSwap >= 30 || lastSwap === 0) {
        lastSwap = now;
        const resolveProgress = progress < holdRatio
          ? 0
          : (progress - holdRatio) / (1 - holdRatio);
        const lockedCount = Math.floor(resolveProgress * len);

        let out = '';
        for (let i = 0; i < len; i++) {
          const ch = targetText[i];
          if (ch === ' ' || ch === '.' || ch === "'") {
            out += ch;
          } else if (i < lockedCount) {
            out += ch;
          } else {
            const pool = (ch >= 'A' && ch <= 'Z') ? SCRAMBLE_UPPER : SCRAMBLE_LOWER;
            out += pool[Math.floor(Math.random() * pool.length)];
          }
        }
        textNode.textContent = out;
      }
      el._scrambleRaf = requestAnimationFrame(step);
    };

    el._scrambleRaf = requestAnimationFrame(step);
  }

  document.querySelectorAll('[data-scramble]').forEach((el) => {
    const original = el.getAttribute('data-scramble');
    const isCard = el.classList.contains('card');
    const dur = isCard ? 360 : 500;
    el.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'mouse') runFullScramble(el, original, dur);
    }, { passive: true });
    if (el.hasAttribute('data-scramble-intro') && !reducedMotion.matches) {
      setTimeout(() => runFullScramble(el, original, 680), 260);
    }
  });

  /* ==========================================================================
   * 6. Preserved Easter Eggs: Gadsden Flag + Jonh Banan 773 (16s idle)
   * ========================================================================== */
  let snakeTimeout = 0;
  function hideFlag() {
    clearTimeout(snakeTimeout);
    snakePopover.classList.remove('visible');
    snakePopover.setAttribute('aria-hidden', 'true');
    snakeTrigger.setAttribute('aria-expanded', 'false');
  }

  snakeTrigger.addEventListener('click', () => {
    if (banan.classList.contains('active')) {
      banan.classList.remove('active');
      banan.tabIndex = -1;
      banan.setAttribute('aria-hidden', 'true');
    }
    snakePopover.classList.add('visible');
    snakePopover.setAttribute('aria-hidden', 'false');
    snakeTrigger.setAttribute('aria-expanded', 'true');
    clearTimeout(snakeTimeout);
    snakeTimeout = setTimeout(hideFlag, 1800);
  });
  snakePopover.addEventListener('click', hideFlag);

  let idleTimeout = 0;
  let dismissTimeout = 0;
  function resetIdle() {
    clearTimeout(idleTimeout);
    if (document.hidden || banan.classList.contains('active')) return;
    idleTimeout = setTimeout(() => {
      if (document.hidden) return;
      banan.classList.add('active');
      banan.tabIndex = 0;
      banan.setAttribute('aria-hidden', 'false');
    }, 16000);
  }
  for (const ev of ['pointermove', 'pointerdown', 'keydown', 'scroll']) {
    document.addEventListener(ev, resetIdle, { passive: true });
  }
  banan.addEventListener('click', () => {
    banan.classList.remove('active');
    banan.tabIndex = -1;
    banan.setAttribute('aria-hidden', 'true');
    clearTimeout(dismissTimeout);
    dismissTimeout = setTimeout(resetIdle, 600);
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && snakePopover.classList.contains('visible')) {
      hideFlag();
    }
  });

  document.addEventListener('visibilitychange', () => {
    vrubel.syncLoop();
    motes.syncLoop();
    lacrima.syncLoop();
    resetIdle();
  });

  reducedMotion.addEventListener('change', () => {
    vrubel.syncLoop();
    motes.syncLoop();
    lacrima.syncLoop();
  });

  window.addEventListener('pageshow', () => {
    vrubel.syncLoop();
    motes.syncLoop();
    lacrima.syncLoop();
    resetIdle();
  });

  resetIdle();
})();
