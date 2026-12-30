// Анимированный фон: сияние + ленты тонких линий + искры. Чистый WebGL1, без зависимостей.
// Бюджет: сияние считается в текстуре GLOW_SIZE px и растягивается; геометрия статична, движение целиком в шейдерах
// (на кадр: 4 draw call, 0 загрузок буферов); FPS_LIMIT кадров/с; размер холста не больше MAX_PIXELS.
// Скрытая вкладка: rAF не вызывается. prefers-reduced-motion: один неподвижный кадр.
// Нет WebGL, программный рендер, потеря контекста или стабильно медленные кадры: холст скрыт или замирает, под ним CSS-градиент body.
(() => {
  const FPS_LIMIT = 30;
  const MAX_DPR = 1.5;
  const MAX_PIXELS = 2.1e6;
  const GLOW_SIZE = 160;
  const SEGMENTS = 72;
  const RIBBONS = [26, 16]; // число линий в каждой ленте
  const SPARKS = 56;
  const START_TIME = 40; // с; стартовая фаза, она же неподвижный кадр
  const SLOW_FRAME = 70; // мс между кадрами; SLOW_LIMIT таких подряд останавливают анимацию
  const SLOW_LIMIT = 45;

  const canvas = document.getElementById("bg");
  const gl = canvas.getContext("webgl", {
    alpha: false, antialias: false, depth: false, stencil: false,
    powerPreference: "low-power", failIfMajorPerformanceCaveat: true,
  });
  if (!gl) return;

  const FRAG_HEAD = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

  const QUAD_VS = `
attribute vec4 a;
varying vec2 uv;
void main() { uv = a.xy * .5 + .5; gl_Position = vec4(a.xy, 0., 1.); }`;

  // Цвет хранится умноженным на 3: так 8 бит текстуры хватает на тёмный градиент без полос.
  const GLOW_FS = FRAG_HEAD + `
varying vec2 uv;
uniform float time, aspect;
void main() {
  vec2 p = (uv - .5) * vec2(aspect, 1.) * 1.7;
  float t = time * .09;
  p += .34 * sin(p.yx * 1.9 + vec2(t, -t * 1.3));
  p += .20 * sin(p.yx * 3.1 + vec2(-t * 1.7, t * 1.1) + 1.7);
  float a = .5 + .5 * sin(p.x * 1.6 + p.y * 1.1 + t);
  float b = .5 + .5 * sin(p.y * 2.1 - p.x * .9 - t * 1.4 + 2.);
  float c = .5 + .5 * sin((p.x + p.y) * 1.3 + t * .8 + 4.);
  vec3 col = vec3(.036, .052, .108);
  col += vec3(.012, .125, .175) * a * a * b;
  col += vec3(.115, .060, .200) * b * b * c;
  col += vec3(.110, .022, .085) * c * c * (1. - a) * .7;
  gl_FragColor = vec4(col * 3., 1.);
}`;

  const BLIT_FS = FRAG_HEAD + `
varying vec2 uv;
uniform sampler2D glow;
void main() {
  float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
  vec2 q = uv - .5;
  gl_FragColor = vec4(texture2D(glow, uv).rgb / 3. * (1. - .7 * dot(q, q)) + (n - .5) / 255., 1.);
}`;

  // a = (позиция вдоль линии 0..1, номер линии 0..1, сторона -1/1, лента 0/1)
  const LINE_VS = `
attribute vec4 a;
uniform float time, aspect, px;
uniform vec2 size;
varying float side, light;
varying vec3 tint;
vec2 path(float u) {
  float x = u * 2.3 - 1.15, s = a.y, g = a.w, t = time * (1. - .25 * g);
  float k = x * clamp(aspect, .55, 1.9) * .62 + g * 2.6;
  float y = .34 * sin(k * 1.7 + t * .13 + s * .9)
          + .15 * sin(k * 3.3 - t * .10 + s * 2.2)
          + (s - .5) * (.34 + .42 * sin(k * 1.2 + t * .08 + g));
  return vec2(x, y + mix(.24, -.30, g) + x * mix(.22, -.26, g));
}
void main() {
  vec2 p = path(a.x), d = (path(a.x + .004) - p) * size;
  vec2 n = normalize(vec2(-d.y, d.x));
  side = a.z;
  float run = fract(a.x * .8 - time * .035 - a.y * .55 - a.w * .4);
  float pulse = smoothstep(.86, .985, run) * smoothstep(1., .985, run);
  light = (.10 + .13 * sin(a.y * 3.1416) + .42 * pulse) * (.55 + .45 * sin(a.x * 5. + a.y * 4. - time * .2));
  tint = mix(mix(vec3(.30, .80, 1.), vec3(.62, .52, 1.), a.y), mix(vec3(.72, .48, 1.), vec3(1., .50, .74), a.y), a.w);
  gl_Position = vec4(p + n * a.z * 1.3 * px * 2. / size, 0., 1.);
}`;

  const LINE_FS = FRAG_HEAD + `
varying float side, light;
varying vec3 tint;
void main() { gl_FragColor = vec4(tint, light * (1. - side * side)); }`;

  // a = четыре случайных числа 0..1
  const SPARK_VS = `
attribute vec4 a;
uniform float time, px;
varying float light;
void main() {
  float y = fract(a.y + time * (.003 + .006 * a.z));
  float x = a.x + .02 * sin(time * .2 + a.w * 6.28);
  light = (.12 + .38 * pow(.5 + .5 * sin(time * (.4 + a.z) + a.w * 6.28), 3.)) * smoothstep(0., .1, y) * smoothstep(1., .9, y);
  gl_Position = vec4(x * 2. - 1., y * 2. - 1., 0., 1.);
  gl_PointSize = (2.5 + 3.5 * a.w * a.w) * px;
}`;

  const SPARK_FS = FRAG_HEAD + `
varying float light;
void main() {
  vec2 q = gl_PointCoord * 2. - 1.;
  float f = max(0., 1. - dot(q, q));
  gl_FragColor = vec4(.72, .88, 1., light * f * f);
}`;

  function program(vs, fs) {
    const id = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      gl.attachShader(id, shader);
    }
    gl.bindAttribLocation(id, 0, "a");
    gl.linkProgram(id);
    if (!gl.getProgramParameter(id, gl.LINK_STATUS)) {
      if (gl.isContextLost()) return null;
      throw new Error("Фон: " + (gl.getProgramInfoLog(id) || "шейдер не собран"));
    }
    const u = {};
    for (const name of ["time", "aspect", "px", "size"]) u[name] = gl.getUniformLocation(id, name);
    return { id, u };
  }

  function buffer(data) {
    const id = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, id);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return { id, count: data.length / 4 };
  }

  // Все линии в одной triangle strip; соседние соединены вырожденными треугольниками.
  function lineVertices() {
    const out = [];
    RIBBONS.forEach((lines, g) => {
      for (let i = 0; i < lines; i++) {
        const s = i / (lines - 1);
        out.push(0, s, -1, g);
        for (let j = 0; j <= SEGMENTS; j++) out.push(j / SEGMENTS, s, -1, g, j / SEGMENTS, s, 1, g);
        out.push(1, s, 1, g);
      }
    });
    return out;
  }

  let res = null;
  let px = 1;
  let time = START_TIME;
  let last = 0;
  let slow = 0;
  let raf = 0;
  let frozen = false;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  function init() {
    const glow = program(QUAD_VS, GLOW_FS);
    const blit = program(QUAD_VS, BLIT_FS);
    const line = program(LINE_VS, LINE_FS);
    const spark = program(SPARK_VS, SPARK_FS);
    if (!glow || !blit || !line || !spark) return false;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, GLOW_SIZE, GLOW_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [key, value] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.enableVertexAttribArray(0);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    res = {
      glow, blit, line, spark, fbo,
      quad: buffer([-1, -1, 0, 0, 3, -1, 0, 0, -1, 3, 0, 0]),
      lines: buffer(lineVertices()),
      sparks: buffer(Array.from({ length: SPARKS * 4 }, Math.random)),
    };
    return true;
  }

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    px = Math.min(devicePixelRatio || 1, MAX_DPR, Math.sqrt(MAX_PIXELS / (w * h)));
    const cw = Math.max(1, Math.round(w * px));
    const ch = Math.max(1, Math.round(h * px));
    if (canvas.width === cw && canvas.height === ch) return;
    canvas.width = cw;
    canvas.height = ch;
    draw();
  }

  function pass(prog, geometry, mode) {
    const { id, u } = prog;
    gl.useProgram(id);
    gl.uniform1f(u.time, time);
    gl.uniform1f(u.aspect, canvas.width / canvas.height);
    gl.uniform1f(u.px, px);
    gl.uniform2f(u.size, canvas.width, canvas.height);
    gl.bindBuffer(gl.ARRAY_BUFFER, geometry.id);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.drawArrays(mode, 0, geometry.count);
  }

  function draw() {
    if (!res) return;
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, res.fbo);
    gl.viewport(0, 0, GLOW_SIZE, GLOW_SIZE);
    pass(res.glow, res.quad, gl.TRIANGLES);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    pass(res.blit, res.quad, gl.TRIANGLES);
    gl.enable(gl.BLEND);
    pass(res.line, res.lines, gl.TRIANGLE_STRIP);
    pass(res.spark, res.sparks, gl.POINTS);
  }

  function frame(now) {
    raf = requestAnimationFrame(frame);
    const dt = now - last;
    if (dt < 1000 / FPS_LIMIT - 3) return;
    last = now;
    // Паузы длиннее секунды — это скрытая вкладка, а не слабое устройство.
    slow = dt > SLOW_FRAME && dt < 1000 ? slow + 1 : 0;
    if (slow >= SLOW_LIMIT) {
      frozen = true;
      update();
      return;
    }
    time += Math.min(dt, 100) / 1000;
    draw();
  }

  function update() {
    cancelAnimationFrame(raf);
    raf = 0;
    if (!res) return;
    if (reduced.matches || frozen) {
      draw();
      return;
    }
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  function start() {
    if (!init()) return;
    resize();
    update();
    canvas.classList.add("ready");
  }

  canvas.addEventListener("webglcontextlost", (event) => {
    event.preventDefault();
    res = null;
    update();
    canvas.classList.remove("ready");
  });
  canvas.addEventListener("webglcontextrestored", start);
  reduced.addEventListener("change", update);
  new ResizeObserver(resize).observe(canvas);
  start();
})();
