/* Prototype 4 (rendered): the live site (Prototype 4 (live), homes/wareef-a28) with its 3D swapped for pictures and films
   made from it (2026-12-04, owner: "the goal for the rendered site is to be exactly like the live site but have it pre
   rendered"). The page, its buttons, texts and Arabic are the live site's; what the live site draws in 3D comes from:
     Orbit      orbit.mp4, one full turn of the live orbit (its centring slide included) at 60 frames a second. Under the
                picture each frame carries the floors' hit boxes in flat colours (which floor is under the pointer) and,
                for each floor, the light the live site's glow adds to it (the lit frame less the unlit one), so the
                floor pointed at lights exactly as on the live site: gold walls and slabs, bright glass, the gold band.
                The tip and its leader line stand where the live site puts them (orbit.json tips).
     Flights    flights\: the live camera's flight from the orbit into each floor's plan and back out, all from one
                angle, the street side (owner: "make it one angle to make the project as small as possible"). A click
                turns the orbit the short way to that angle, then the flight plays; the way out flies back to it and
                hands over to the orbit film on the frame it ends on, picking up speed as the live orbit does.
     Plans      plans\, each the last frame of its flight in, with the rooms' shapes and dots.
     Stops      the walkthrough (walkthrough.js): 360° pictures with a film for each move (first floor so far).
   Between a plan and a stop it is a plain fade (owner: "dont do flights in and out of rooms to floor plan keep those a
   fade in/out"). */
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const stage = $('stage');
  const view = $('view');
  const shapes = $('plan-shapes');
  const markersBox = $('markers');
  const veil = $('veil');
  const tip = $('tip');
  const leader = $('leader');
  const cursor = $('cursor');
  const SVG = 'http://www.w3.org/2000/svg';
  const fromFile = location.protocol === 'file:';
  const DOUBLE_CLICK = 450; // tour.js
  const ORBIT_HURRY = 0.6; // tour.js: the Orbit button's pace
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);

  const loadData = (name) => (fromFile && window.SITE_DATA ? Promise.resolve(window.SITE_DATA[name])
    : fetch(`${name}.json`, { cache: 'no-cache' }).then((r) => r.json()).catch(() => window.SITE_DATA && window.SITE_DATA[name]));
  let orbit = null;
  let plans = null;
  let photos = {};
  let tour = null;
  let flights = null;

  /* Modes as the live site's (tour.js setMode): building (the orbit), floor (a plan), show (a stop), moving (a flight). */
  let mode = 'building';
  let busy = false;
  const setMode = (next) => {
    mode = next;
    app.dataset.mode = next;
    $('floor-index').hidden = $('prompt').hidden = $('legal').hidden = true;
    $('start-walk').hidden = next !== 'building';
    $('unit').hidden = next !== 'floor';
    markersBox.hidden = next !== 'floor';
    if (next !== 'building') setHover(null);
    syncOrbitButton();
  };
  /* The Whole house view button hides at the orbit itself (tour.js goToOrbit). */
  const syncOrbitButton = () => $('to-orbit').setAttribute('aria-disabled', String(mode === 'building' && !busy));

  /* The live veil (tour.js fade), for the plain fades. */
  const fadeVeil = (from, to, ms) => veil.animate([{ opacity: from }, { opacity: to }], { duration: ms, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
  const fadeThrough = async (work) => {
    app.classList.add('flying');
    await fadeVeil(0, 1, 260);
    await work();
    await frame();
    await fadeVeil(1, 0, 320);
    veil.getAnimations().forEach((a) => a.cancel());
    app.classList.remove('flying');
  };

  /* ---------- Placing pictures on the stage ---------- */
  const stageBox = () => stage.getBoundingClientRect();
  /* The orbit fills the stage (never cropping more than about a third of its width); a plan fits inside it. */
  const coverPlace = (w, h) => {
    const box = stageBox();
    let scale = Math.max(box.width / w, box.height / h);
    if (w * scale * 0.64 > box.width) scale = box.width / (w * 0.64);
    return { x: (box.width - w * scale) / 2, y: (box.height - h * scale) / 2, w: w * scale, h: h * scale };
  };
  const containPlace = (w, h) => {
    const box = stageBox();
    /* Fitted inside, or filling the screen where that crops next to nothing (the plans' rooms reach 2% from their sides). */
    const scale = Math.min(Math.max(box.width / w, box.height / h), Math.min(box.width / w, box.height / h) * 1.03);
    return { x: (box.width - w * scale) / 2, y: (box.height - h * scale) / 2, w: w * scale, h: h * scale };
  };
  const orbitPlace = () => coverPlace(orbit.width, orbit.height);
  /* The plan sized as the live plan is: by the screen's height alone, its picture 1.089 times as tall as the screen and
     centred, the sides cropped on a narrower screen (measured side by side, 2026-12-04, at 1530 x 790 and 1146 x 790:
     the live plan's rooms sit where this puts them, within a few pixels). */
  const PLAN_ZOOM = 1.0894;
  const planPlace = () => {
    const box = stageBox();
    const scale = (box.height * PLAN_ZOOM) / plans.height;
    const w = plans.width * scale;
    const h = plans.height * scale;
    return { x: (box.width - w) / 2, y: (box.height - h) / 2, w, h };
  };
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t });

  /* The plan's own blurred ground fills the stage round the plan picture, as the live plan's ground reaches the screen's
     edges whatever its shape. */
  const planFill = Object.assign(document.createElement('div'), { className: 'plan-fill' });
  const setPlanFill = (f, opacity) => {
    if (f) planFill.style.backgroundImage = `url("${f.image}")`;
    planFill.style.opacity = String(opacity);
  };

  /* ---------- The orbit film ---------- */
  const video = $('orbit-video');
  const frameBox = $('orbit-frame');
  const placeVideo = () => {
    if (!orbit) return;
    const at = orbitPlace();
    Object.assign(frameBox.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
    Object.assign(video.style, { width: `${at.w}px`, height: `${(at.w * orbit.filmHeight) / orbit.width}px` });
  };
  const duration = () => video.duration || orbit.seconds;
  const wrapTime = (t) => ((t % duration()) + duration()) % duration();

  /* The orbit as drawn on the graphics card: each frame of the film is handed to it, the picture drawn with the lit
     floors' light added (the live glow, faded in and out as the live one is), and the floor under the pointer read
     from the hit boxes' colours. */
  const glCanvas = Object.assign(document.createElement('canvas'), { className: 'orbit-gl' });
  const glOptions = { premultipliedAlpha: false, alpha: true, antialias: false };
  const gl = glCanvas.getContext('webgl2', glOptions) || glCanvas.getContext('webgl', glOptions);
  let glOk = !!gl;
  /* WebGL 2 lets the floor under the pointer be read back without waiting on the graphics card (a 1-pixel buffer and a
     fence, read a frame or two later); waiting cost about 10 ms a time on this laptop. */
  const gl2 = typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext;
  const shaderOf = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const programOf = (fragment) => {
    const p = gl.createProgram();
    gl.attachShader(p, shaderOf(gl.VERTEX_SHADER, 'attribute vec2 a; uniform vec4 box; varying vec2 uv; void main() { uv = a; gl_Position = vec4(box.x + a.x * box.z, box.y - a.y * box.w, 0.0, 1.0); }'));
    gl.attachShader(p, shaderOf(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(p);
    return p;
  };
  let drawProgram = null;
  let pickProgram = null;
  let scrubProgram = null;
  let scrubTextures = [];
  let filmTexture = null;
  let pickTarget = null;
  let quad = null;
  const pickPixel = new Uint8Array(4);
  if (glOk) {
    /* The glow tiles hold how much brighter each point is with the floor lit, in grey; the live glow is gold
       (FLOOR_GLOW, #e6bd7c), so the grey is given back its colour at the same brightness. */
    drawProgram = programOf(`precision mediump float;
      uniform sampler2D film; uniform vec4 picRect; uniform vec4 g0; uniform vec4 g1; uniform vec4 g2; uniform vec3 glows; uniform vec3 gold; uniform vec2 overlay; varying vec2 uv;
      float lift(vec4 r) { return max(texture2D(film, r.xy + uv * r.zw).r - 0.025, 0.0) * 1.026; }
      void main() {
        vec3 base = texture2D(film, picRect.xy + uv * picRect.zw).rgb * (1.0 - overlay.x);
        float a = lift(g0) * glows.x + lift(g1) * glows.y + lift(g2) * glows.z;
        gl_FragColor = vec4(min(base + gold * a, 1.0), 1.0);
      }`);
    pickProgram = programOf(`precision mediump float;
      uniform sampler2D film; uniform vec4 maskRect; uniform vec2 at; varying vec2 uv;
      void main() {
        vec3 c = texture2D(film, maskRect.xy + clamp(at, 0.0, 1.0) * maskRect.zw).rgb;
        float m = max(c.r, max(c.g, c.b));
        float f = m < 0.43 ? -1.0 : (m == c.r ? 0.0 : (m == c.g ? 1.0 : 2.0));
        gl_FragColor = vec4(f == 0.0 ? 1.0 : 0.0, f == 1.0 ? 1.0 : 0.0, f == 2.0 ? 1.0 : 0.0, 1.0);
      }`);
    /* The turn by hand (scrub.js): the two frames of scrub.mp4 either side of the angle, mixed by how far between them it is. */
    scrubProgram = programOf(`precision mediump float;
      uniform sampler2D film; uniform sampler2D next; uniform float t; varying vec2 uv;
      void main() { gl_FragColor = vec4(mix(texture2D(film, uv).rgb, texture2D(next, uv).rgb, t), 1.0); }`);
    scrubTextures = [0, 1].map(() => {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      return texture;
    });
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    filmTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, filmTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    pickTarget = gl.createFramebuffer();
    const pickTexture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, pickTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pickTexture, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  const rectOf = (r) => [r.x / orbit.width, r.y / orbit.filmHeight, r.width / orbit.width, r.height / orbit.filmHeight];
  const run = (program, box, uniforms) => {
    gl.useProgram(program);
    const a = gl.getAttribLocation(program, 'a');
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, filmTexture);
    gl.uniform1i(gl.getUniformLocation(program, 'film'), 0);
    gl.uniform4f(gl.getUniformLocation(program, 'box'), ...box);
    Object.entries(uniforms).forEach(([name, value]) => {
      const where = gl.getUniformLocation(program, name);
      if (value.length === 4) gl.uniform4f(where, ...value);
      else if (value.length === 3) gl.uniform3f(where, ...value);
      else gl.uniform2f(where, ...value);
    });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  let filmLoaded = false;
  /* Hands the graphics card the floors' tiles (orbit-tiles.mp4: hit boxes and glows, every 2nd frame of the turn) for
     the frame at film time t, decoded straight from the file (scrub.js, window.Tiles), and asks for the next few the
     way the film is going. 2026-12-05: the orbit film carried these under its picture (1600 x 1800), and handing the
     graphics card the whole frame each time made the lit floor stutter; now only the tiles go, and only while needed.
     Opened from the folder the browser will not let a page read its own films; the orbit then plays as a plain film,
     with no lit floors (Start site.bat serves it). */
  let tileShown = -1;
  const tileOf = (t) => Math.round((wrapTime(t) * orbit.fps) / (orbit.tilesEvery || 2));
  const takeFrame = (t = filmTimeNow(), direction = 1) => {
    if (!glOk || !orbit || !Tiles.ok) return false;
    const want = Tiles.index(tileOf(t));
    for (let k = 0; k <= 3; k += 1) Tiles.want(want + k * direction);
    /* A tile two either side (a quarter of a degree) stands in while the exact one is on its way. */
    const index = Tiles.cache.has(want) ? want : Tiles.near(want, direction, 2);
    if (index < 0) return false;
    if (index === tileShown) return true;
    try {
      gl.bindTexture(gl.TEXTURE_2D, filmTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, Tiles.get(index));
    } catch (error) {
      glOk = false;
      glCanvas.hidden = true;
      return false;
    }
    tileShown = index;
    filmLoaded = true;
    return true;
  };
  /* The film itself is what shows on the orbit, played by the browser at its full 60 frames a second; the drawn canvas
     goes over it only while it has something the film has not: a floor lit, or scrub.mp4's frames (turned by hand, or
     the quick turn). Handing every frame to the graphics card costs up to 18 ms on this laptop, so it is done only then. */
  let glShown = true;
  const glNeeded = () => showingScrub || !!gliding || glows[0] > 0 || glows[1] > 0 || glows[2] > 0;
  const syncGl = () => {
    const want = glOk && glNeeded();
    if (want === glShown) return;
    glShown = want;
    glCanvas.style.visibility = want ? '' : 'hidden';
  };
  const sizeGl = () => {
    /* At the screen's own pixels, as the film under it is shown (at the page's size the turn by hand looked soft). */
    const box = stageBox();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    glCanvas.width = Math.round(box.width * ratio);
    glCanvas.height = Math.round(box.height * ratio);
  };
  const glows = [0, 0, 0];
  const glowTargets = [0, 0, 0];
  /* What the orbit shows: the film's frame, or (turned by hand, or in the quick turn before a flight) scrub.mp4's. */
  let showingScrub = false;
  const scrubLoaded = [-1, -1];
  let scrubPair = { a: -1, b: -1, t: 0 };
  const drawOrbitGl = () => {
    if (!glOk || (!filmLoaded && !showingScrub)) return;
    const box = stageBox();
    const at = orbitPlace();
    const place = [(at.x / box.width) * 2 - 1, 1 - (at.y / box.height) * 2, (at.w / box.width) * 2, (at.h / box.height) * 2];
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, glCanvas.width, glCanvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    if (showingScrub) {
      if (glCanvas.style.mixBlendMode !== 'normal') glCanvas.style.mixBlendMode = 'normal';
      gl.useProgram(scrubProgram);
      const a = gl.getAttribLocation(scrubProgram, 'a');
      gl.bindBuffer(gl.ARRAY_BUFFER, quad);
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      /* Neighbouring frames are one odd and one even, so each texture keeps its frame while the turn moves on by one, and
         only the new frame is handed over. */
      const pair = [scrubPair.a, scrubPair.b < 0 ? scrubPair.a : scrubPair.b];
      const slots = pair[0] === pair[1] ? [pair[0] % 2, pair[0] % 2] : [pair[0] % 2, pair[1] % 2];
      pair.forEach((index, k) => {
        const slot = slots[k];
        gl.activeTexture(gl.TEXTURE1 + slot);
        gl.bindTexture(gl.TEXTURE_2D, scrubTextures[slot]);
        if (scrubLoaded[slot] !== index) {
          const picture = Scrub.get(index);
          if (picture) { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, picture); scrubLoaded[slot] = index; }
        }
      });
      gl.uniform1i(gl.getUniformLocation(scrubProgram, 'film'), 1 + slots[0]);
      gl.uniform1i(gl.getUniformLocation(scrubProgram, 'next'), 1 + slots[1]);
      gl.uniform1f(gl.getUniformLocation(scrubProgram, 't'), scrubPair.b < 0 ? 0 : scrubPair.t);
      gl.uniform4f(gl.getUniformLocation(scrubProgram, 'box'), ...place);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      gl.activeTexture(gl.TEXTURE0);
      return;
    }
    /* A lit floor: only the gold is drawn, added onto the film playing underneath (plus-lighter), so the film keeps its
       own 60 frames a second and the gold follows it. */
    const tiles = orbit.glowInFilm.map(rectOf);
    if (glCanvas.style.mixBlendMode !== 'plus-lighter') glCanvas.style.mixBlendMode = 'plus-lighter';
    run(drawProgram, place, {
      picRect: [0, 0, 1, orbit.height / orbit.filmHeight], g0: tiles[0], g1: tiles[1], g2: tiles[2], glows: [...glows], gold: orbit.glowColour, overlay: [1, 0],
    });
  };
  /* The orbit at film time t from scrub.mp4: its frames either side, asked for if not ready (and a few more the way it is
     turning); while one is not ready yet, the nearest one that is. */
  const scrubStep = () => orbit.frames / Scrub.count;
  const showScrubAt = (t, direction = 1) => {
    if (!Scrub.ok) return false;
    const at = (wrapTime(t) * orbit.fps) / scrubStep();
    const i = Math.floor(at);
    for (let k = 0; k <= 4; k += 1) Scrub.want(i + (direction >= 0 ? k : 1 - k));
    const next = Scrub.index(i + 1);
    if (Scrub.cache.has(Scrub.index(i)) && Scrub.cache.has(next)) scrubPair = { a: Scrub.index(i), b: next, t: at - i };
    else {
      const near = Scrub.near(Math.round(at), direction >= 0 ? 1 : -1);
      if (near < 0) return showingScrub;
      scrubPair = { a: near, b: -1, t: 0 };
    }
    showingScrub = true;
    drawOrbitGl();
    syncGl();
    return true;
  };
  /* The floors' hit boxes for every other frame, kept as runs along each row (orbit-masks.bin, tools\make-masks.js), so
     the floor under the pointer is found at once, without asking the graphics card (each read back cost 5-10 ms and
     made pointing at the house stall). */
  let masks = null;
  const loadMasks = async () => {
    try {
      const words = new Uint16Array(await fetch(orbit.masks).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status)))));
      const [w, h, count, every] = words;
      const rows = new Uint32Array(count * h);
      let at = 4;
      for (let k = 0; k < count * h; k += 1) { rows[k] = at; at += 1 + words[at]; }
      masks = { words, w, h, count, every, rows };
    } catch (error) { masks = null; }
  };
  const maskAt = (u, v, t) => {
    const frame = ((Math.round((wrapTime(t) * orbit.fps) / masks.every) % masks.count) + masks.count) % masks.count;
    const x = Math.floor(u * masks.w);
    let at = masks.rows[frame * masks.h + Math.floor(v * masks.h)];
    const end = at + 1 + masks.words[at];
    for (at += 1; at < end; at += 1) if (x < masks.words[at] >> 2) { const floor = masks.words[at] & 3; return floor ? floor - 1 : null; }
    return null;
  };
  /* The floor under a point of the screen, in the frame on screen: the live site's hit boxes round each floor. */
  const floorAt = (clientX, clientY) => {
    if (masks && orbit && !showingScrub) {
      const box = stageBox();
      const at = orbitPlace();
      const u = (clientX - box.left - at.x) / at.w;
      const v = (clientY - box.top - at.y) / at.h;
      return u < 0 || v < 0 || u >= 1 || v >= 1 ? null : maskAt(u, v, filmTimeNow());
    }
    if (!orbit || !glOk || showingScrub || !takeFrame()) return null;
    const box = stageBox();
    const at = orbitPlace();
    const u = (clientX - box.left - at.x) / at.w;
    const v = (clientY - box.top - at.y) / at.h;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget);
    gl.viewport(0, 0, 1, 1);
    run(pickProgram, [-1, 1, 2, 2], { maskRect: rectOf(orbit.maskInFilm), at: [u, v] });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pickPixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return pickPixel[0] > 127 ? 0 : pickPixel[1] > 127 ? 1 : pickPixel[2] > 127 ? 2 : null;
  };
  /* The same, without waiting: asked now, answered (setHover) once the graphics card has it. */
  let pickBuffer = null;
  let pickWait = null;
  const pickLater = (clientX, clientY) => {
    if (masks || !gl2) { if (!showingScrub) setHover(floorAt(clientX, clientY)); return; }
    if (pickWait || !orbit || !glOk || showingScrub || !takeFrame()) return;
    const box = stageBox();
    const at = orbitPlace();
    const u = (clientX - box.left - at.x) / at.w;
    const v = (clientY - box.top - at.y) / at.h;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) { setHover(null); return; }
    if (!pickBuffer) {
      pickBuffer = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pickBuffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, 4, gl.STREAM_READ);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget);
    gl.viewport(0, 0, 1, 1);
    run(pickProgram, [-1, 1, 2, 2], { maskRect: rectOf(orbit.maskInFilm), at: [u, v] });
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pickBuffer);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    pickWait = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  };
  const pickAnswer = () => {
    if (!pickWait) return;
    if (gl.clientWaitSync(pickWait, 0, 0) === gl.TIMEOUT_EXPIRED) return;
    gl.deleteSync(pickWait);
    pickWait = null;
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, pickBuffer);
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pickPixel);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    if (mode === 'building' && pointer && !drag && !busy && !showingScrub) setHover(pickPixel[0] > 127 ? 0 : pickPixel[1] > 127 ? 1 : pickPixel[2] > 127 ? 2 : null);
  };

  /* ---------- The floor pointed at: its glow, its tip and the leader line (tour.js setHoverFloor) ---------- */
  let hoverLevel = null;
  const detailsOf = (level) => SITE.floors[level] || {};
  function setHover(level) {
    if (hoverLevel === level) return;
    hoverLevel = level;
    glowTargets.fill(0);
    tip.hidden = level === null;
    leader.toggleAttribute('hidden', level === null);
    if (level === null) return;
    glowTargets[level] = 1;
    const d = detailsOf(level);
    $('tip-number').textContent = d.number;
    $('tip-name').textContent = d.name;
    $('tip-meta').textContent = `${d.beds} bed · ${d.baths} bath · ${d.area} m²`;
    $('tip-status').textContent = d.status;
    placeTip();
    preloadFlight(level);
  }
  /* The tip sits up and to the right of a dot on the floor's front corner, a fine line out to the box's bottom corner. */
  const filmTimeNow = () => (video.seeking || showingScrub ? filmTime : video.currentTime);
  function placeTip() {
    if (hoverLevel === null || !orbit.tips || !orbit.tips.length) return;
    const n = orbit.tips.length;
    const sample = orbit.tips[Math.round((filmTimeNow() / duration()) * n) % n];
    const spot = sample && sample[hoverLevel];
    if (!spot) return;
    const at = orbitPlace();
    const box = stageBox();
    const anchorX = at.x + spot[0] * at.w;
    const anchorY = at.y + spot[1] * at.h;
    const tipWidth = tip.offsetWidth;
    const tipHeight = tip.offsetHeight;
    const tipX = clamp(anchorX + 64, 12, box.width - tipWidth - 12);
    const tipY = clamp(anchorY - 64 - tipHeight, 16, box.height - tipHeight - 16);
    tip.style.transform = `translate(${tipX}px, ${tipY}px)`;
    const cornerY = tipY + tipHeight;
    $('leader-line').setAttribute('points', `${anchorX},${anchorY} ${anchorX + (tipX - anchorX) * 0.55},${cornerY} ${tipX},${cornerY}`);
    $('leader-dot').setAttribute('cx', anchorX);
    $('leader-dot').setAttribute('cy', anchorY);
  }

  /* Every frame the film shows, playing, turned by hand or settling after a seek, is drawn and read. */
  let pointer = null;
  let drag = null;
  /* settle: after a turn by hand, the film is put on the angle it was left at, under scrub.mp4's picture, and takes
     over once that frame of it is up. */
  let settle = null;
  let settleAt = 0;
  let shownTime = -1;
  let frameNo = 0;
  const onFrame = (now, meta) => {
    if (mode === 'building' || gliding) {
      frameNo += 1;
      shownTime = meta.mediaTime;
      /* The frame asked for is up (it may come before the seek is reported done). */
      if (showingScrub && settle !== null && Math.abs(meta.mediaTime - settle) < 1.5 / orbit.fps) {
        showingScrub = false;
        settle = null;
      }
      if (!showingScrub) {
        /* The floor under a resting pointer is read again every fourth frame as the house turns under it. */
        /* The gold over a lit floor is moved on every other frame (the house turns a tenth of a degree a frame). */
        const need = glNeeded() && frameNo % 2 === 0;
        const picking = pointer && !drag && !busy && frameNo % 4 === 0;
        if (need || (picking && !masks)) takeFrame(meta.mediaTime);
        else if (pointer && Tiles.ok && frameNo % 2 === 0) Tiles.want(tileOf(meta.mediaTime) + 2);
        if (picking) pickLater(pointer.x, pointer.y);
        if (need) drawOrbitGl();
        placeTip();
      }
      syncGl();
    }
    video.requestVideoFrameCallback(onFrame);
  };

  /* ---------- The turn, as the live orbit feels (ORBIT: 55 s round, waits 4 s after a drag, picks up over 2 s; the drag
     through OrbitControls' damping) ---------- */
  const RESUME_MS = 4000;
  const EASE_SECONDS = 2;
  let filmTime = 0;
  let speed = 0;
  let pending = 0;
  let resumeAt = 0;
  let last = performance.now();
  let gliding = null;
  /* Read-only state for measuring (tools: the orbit sweep). */
  window.orbitState = () => ({ filmTime, pending, showingScrub, settle, speed, pair: { ...scrubPair }, current: video.currentTime, seeking: video.seeking, paused: video.paused });
  const seekFilm = (t) => {
    filmTime = wrapTime(t);
    if (!video.seeking && Math.abs(video.currentTime - filmTime) > 0.25 / orbit.fps) video.currentTime = filmTime;
  };
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (gl2) pickAnswer();
    if (orbit && gliding) {
      const t = Math.min(1, (now - gliding.start) / gliding.ms);
      if (!video.paused) video.pause();
      if (Scrub.ok) { filmTime = wrapTime(gliding.from + gliding.by * smoother(t)); showScrubAt(filmTime, Math.sign(gliding.by)); } else seekFilm(gliding.from + gliding.by * smoother(t));
      if (t >= 1) { const done = gliding.done; gliding = null; done(); }
    } else if (mode === 'building' && orbit && !busy) {
      const share = 1 - Math.pow(0.95, dt * 60);
      let step = pending * share;
      pending -= step;
      /* The coast's tail (under a fiftieth of a degree to go) is finished at once: it used to creep on unseen for
         seconds, so the film could not take back over before the turn picked up again, and froze for a moment then. */
      if (Math.abs(pending) < 0.003) { step += pending; pending = 0; }
      if (Scrub.ok && ((drag && drag.moved) || step)) {
        /* Turned by hand (and coasting to rest after): scrub.mp4, a few milliseconds a frame. */
        if (!showingScrub || !video.paused) { if (!video.paused) video.pause(); filmTime = video.currentTime; }
        settle = null;
        speed = 0;
        filmTime = wrapTime(filmTime + step);
        showScrubAt(filmTime, Math.sign(step) || 1);
      } else if (Scrub.ok && showingScrub) {
        /* At rest: the film is put on the same angle, under the picture, and takes over once it is there (onFrame). */
        speed = 0;
        if (settle === null) { settle = filmTime; settleAt = now; video.currentTime = filmTime; }
        /* Its frame up (reported by onFrame, now or before the seek was done), the film is shown; only if it never
           reports that frame (a second and a half) is it shown anyway. */
        else if (!video.seeking && (Math.abs(shownTime - settle) < 1.5 / orbit.fps || now - settleAt > 1500)) { showingScrub = false; settle = null; }
      } else if (Scrub.ok) {
        /* The film itself: still for 4 s after a drag, then picking up to full speed over 2 s, played slower and slower
           rather than stepped (no waiting on seeks). */
        speed = now < resumeAt ? 0 : Math.min(1, speed + dt / EASE_SECONDS);
        if (speed <= 0) {
          if (!video.paused) video.pause();
          filmTime = video.currentTime;
        } else {
          const rate = Math.max(0.0625, speed);
          if (Math.abs(video.playbackRate - rate) > 0.004 || (speed >= 1 && video.playbackRate !== 1)) video.playbackRate = speed >= 1 ? 1 : rate;
          if (video.paused) video.play().catch(() => {});
          filmTime = video.currentTime;
        }
      } else {
        speed = drag || now < resumeAt ? 0 : Math.min(1, speed + dt / EASE_SECONDS);
        if (speed >= 1 && !pending && !drag) {
          if (video.paused) video.play().catch(() => {});
          filmTime = video.currentTime;
        } else {
          if (!video.paused) { video.pause(); filmTime = video.currentTime; }
          seekFilm(filmTime + speed * dt + step);
        }
      }
    }
    if (orbit) {
      let moving = false;
      for (let i = 0; i < 3; i += 1) {
        if (glows[i] === glowTargets[i]) continue;
        glows[i] += (glowTargets[i] - glows[i]) * (1 - Math.pow(0.82, dt * 60));
        if (Math.abs(glows[i] - glowTargets[i]) < 0.01) glows[i] = glowTargets[i];
        moving = true;
      }
      if (moving && (mode === 'building' || gliding)) {
        if (!glShown && !showingScrub) takeFrame();
        drawOrbitGl();
      }
      syncGl();
    }
    if (flightRun) flightRun(now);
    requestAnimationFrame(loop);
  };

  view.addEventListener('pointerdown', (event) => {
    if (mode !== 'building' || busy) return;
    drag = { x: event.clientX, lastX: event.clientX, moved: false, id: event.pointerId };
    view.setPointerCapture(event.pointerId);
  });
  view.addEventListener('pointermove', (event) => {
    if (mode !== 'building' || !orbit) return;
    if (event.pointerType === 'mouse') pointer = { x: event.clientX, y: event.clientY };
    if (drag && event.pointerId === drag.id) {
      if (!drag.moved && Math.abs(event.clientX - drag.x) > 6) {
        drag.moved = true;
        app.classList.add('dragging');
        setHover(null);
      }
      if (drag.moved) {
        pending += ((event.clientX - drag.lastX) / stageBox().height) * duration();
        drag.lastX = event.clientX;
      }
      return;
    }
    if (pointer && !busy) pickLater(pointer.x, pointer.y);
  });
  const endDrag = (event) => {
    if (!drag) return;
    const press = drag;
    drag = null;
    app.classList.remove('dragging');
    if (!press.moved && event && event.type === 'pointerup') {
      const level = floorAt(event.clientX, event.clientY);
      if (level !== null) enterFloor(level);
      return;
    }
    resumeAt = performance.now() + RESUME_MS;
  };
  view.addEventListener('pointerup', endDrag);
  view.addEventListener('pointercancel', endDrag);
  view.addEventListener('pointerleave', () => { pointer = null; if (mode === 'building') setHover(null); });

  /* ---------- The flights between the orbit and a plan (flights\) ---------- */
  const flightBox = $('flight-frame');
  const flightVideo = $('flight-video');
  let flightRun = null;
  let entered = null; // the flight a plan was come into by: { level, k }
  const flightsOf = (level) => (flights && flights.levels && flights.levels[level]) || [];
  /* The flight in that starts nearest the orbit's angle now, and how far the film is from it (seconds, either way). */
  const nearestFlight = (level) => {
    const list = flightsOf(level);
    if (!list.length) return null;
    const now = filmTimeNow();
    const D = duration();
    let best = null;
    list.forEach((item) => {
      let by = (((item.startTime - now) % D) + D) % D;
      if (by > D / 2) by -= D;
      if (!best || Math.abs(by) < Math.abs(best.by)) best = { item, by };
    });
    return best;
  };
  /* A flight is ready once the whole of it can play through without waiting (they are 2 to 3 MB). */
  let flightLoading = null;
  const loadFlight = (src) => {
    const b = flightVideo.buffered;
    if (flightVideo.dataset.src === src && flightVideo.readyState >= 2 && (flightVideo.readyState >= 4 || (b.length && b.end(b.length - 1) >= flightVideo.duration - 0.05))) return Promise.resolve(true);
    if (flightLoading && flightLoading.src === src) return flightLoading.promise;
    flightVideo.dataset.src = src;
    const promise = new Promise((done) => {
      const ok = () => { off(); done(true); };
      const bad = () => { off(); done(false); };
      const off = () => { flightVideo.removeEventListener('canplaythrough', ok); flightVideo.removeEventListener('error', bad); if (flightLoading && flightLoading.src === src) flightLoading = null; };
      flightVideo.addEventListener('canplaythrough', ok);
      flightVideo.addEventListener('error', bad);
      flightVideo.src = src;
      flightVideo.load();
    });
    flightLoading = { src, promise };
    return promise;
  };
  function preloadFlight(level) {
    if (busy || mode !== 'building') return;
    const near = nearestFlight(level);
    if (near && flightVideo.dataset.src !== near.item.in) loadFlight(near.item.in);
  }
  /* Placed by a transform on the graphics card (no layout each frame). */
  const placeFlight = (at) => {
    const w = flights.width || 1600;
    const h = flights.height || 900;
    Object.assign(flightVideo.style, { left: '0px', top: '0px', width: `${w}px`, height: `${h}px`, transformOrigin: '0 0', transform: `translate(${at.x}px, ${at.y}px) scale(${at.w / w}, ${at.h / h})` });
  };
  /* Plays a flight: its picture slides from where the orbit sits on the screen to where the plan does (or back), as the
     camera flies, placed for each frame as that frame goes up (so the slide and the picture never drift apart). It is
     shown only from its first frame on, and onFirst runs then, so the hand-over never shows a gap or a black frame. */
  let flightToken = 0;
  const playFlight = (src, { moveFrames = 1, toPlan, rate = 1, onFirst, from: fromAt, to: toAt, fill = true }) => new Promise(async (done) => {
    const token = (flightToken += 1);
    const loaded = await loadFlight(src);
    if (!loaded || token !== flightToken) { done(false); return; }
    if (flightVideo.currentTime !== 0) {
      flightVideo.currentTime = 0;
      await new Promise((ok) => flightVideo.addEventListener('seeked', ok, { once: true }));
    }
    flightVideo.playbackRate = rate;
    const fps = flights.fps || 60;
    const from = fromAt || (toPlan ? orbitPlace() : planPlace());
    const to = toAt || (toPlan ? planPlace() : orbitPlace());
    placeFlight(from);
    flightBox.style.opacity = '0';
    flightBox.hidden = false;
    let first = true;
    const onVideoFrame = (now, meta) => {
      if (token !== flightToken) return;
      const t = smoother(clamp((meta.mediaTime * fps) / moveFrames, 0, 1));
      placeFlight(mix(from, to, t));
      if (fill) setPlanFill(null, toPlan ? clamp((t - 0.6) / 0.4, 0, 1) : clamp(1 - t / 0.4, 0, 1));
      if (first) { first = false; flightBox.style.opacity = '1'; if (onFirst) onFirst(); }
      flightVideo.requestVideoFrameCallback(onVideoFrame);
    };
    flightVideo.requestVideoFrameCallback(onVideoFrame);
    flightVideo.onended = () => { flightVideo.onended = null; done(token === flightToken); };
    flightVideo.play().catch(() => done(false));
  });
  const hideFlight = () => { flightToken += 1; flightBox.hidden = true; flightBox.style.opacity = ''; flightVideo.pause(); flightVideo.onended = null; };

  /* Round the orbit, the short way, to the one angle every floor's flight starts from (2026-12-04, owner: "make the
     transition to the floor a two movment thing", "make it one angle"): eased in and out, and never faster than the
     owner's limit (smootherstep peaks at 1.875 times its average: 28° a second on average is 52° a second at most). */
  /* The quick first turn (2026-12-04, owner: "the first of the two movements should be fast"): about half a second
     whatever the distance (0.45 s for a few degrees, 0.7 s for half the way round), eased in and out, drawn from
     scrub.mp4 with its frames made ready first, and straight on into the flight. */
  const glideMs = (by) => 450 + 250 * Math.min(1, Math.abs(by / duration()) * 2);
  const glideFrames = (from, by) => {
    if (!Scrub.ok) return [];
    const ms = glideMs(by);
    const list = [];
    for (let k = 0; k <= Math.ceil(ms / 16.67); k += 1) {
      list.push(Math.round((wrapTime(from + by * smoother(Math.min(1, (k * 16.67) / ms))) * orbit.fps) / scrubStep()));
    }
    return [...new Set(list.map((i) => Scrub.index(i)))];
  };
  const glideTo = (by) => new Promise((done) => {
    const degrees = Math.abs(by / duration()) * 360;
    if (degrees < 0.05) { done(); return; }
    gliding = { from: filmTime, by, start: performance.now(), ms: glideMs(by), done };
  });
  const settled = () => new Promise((done) => {
    const check = () => (video.seeking || video.readyState < 2 ? requestAnimationFrame(check) : done());
    check();
  });

  /* ---------- Into a floor's plan from the orbit (tour.js enterFloor) ---------- */
  async function enterFloor(level) {
    if (busy || mode !== 'building') return;
    const f = plans.floors.find((item) => item.level === level);
    if (!f) return;
    busy = true;
    syncOrbitButton();
    setHover(null);
    drag = null;
    pending = 0;
    /* Held where it is while the turn's frames and the flight are made ready (a fraction of a second). */
    filmTime = filmTimeNow();
    video.pause();
    if (!showingScrub) filmTime = video.currentTime;
    const near = nearestFlight(level);
    /* The turn's first frames are made ready before it starts; the rest are decoded during it, well ahead of it. */
    const turnFrames = near ? glideFrames(filmTime, near.by) : [];
    await Promise.all([planImage(f), near && loadFlight(near.item.in), turnFrames.length && Scrub.prepare(turnFrames.slice(0, 10), 200)]);
    if (turnFrames.length > 10) Scrub.prepare(turnFrames.slice(10), 1500);
    if (near) {
      await glideTo(near.by);
      if (!Scrub.ok) await settled();
      setPlanFill(f, 0);
      const ok = await playFlight(near.item.in, {
        moveFrames: near.item.inFrames,
        toPlan: true,
        onFirst: () => setMode('moving'),
      });
      if (ok) {
        entered = { level, k: near.item };
        openPlan(f);
        await frame();
        hideFlight();
        busy = false;
        syncOrbitButton();
        readyWayOut(near.item);
        return;
      }
      hideFlight();
    }
    /* No film for this angle (yet): the live veil instead. */
    entered = null;
    await fadeThrough(async () => { video.pause(); openPlan(f); });
    busy = false;
    syncOrbitButton();
  }

  /* While a plan is open, the way back out is made ready: its flight loaded and on its first frame, and the hidden orbit
     film on the frame that flight ends on, so leaving starts at once with nothing to wait for. */
  const readyWayOut = (item) => {
    if (!item || !item.out) return;
    video.pause();
    video.currentTime = wrapTime(item.endTime);
    loadFlight(item.out);
  };

  /* ---------- Out of a plan to the orbit (tour.js exitFloor): the flight back from the angle it came in by, else from the
     street side, as the live site's arc returns there when it has no angle to go back to ---------- */
  async function exitFloor(rate = 1) {
    if (busy || mode !== 'floor') return;
    busy = true;
    const level = planFloor.level;
    const list = flightsOf(level);
    const item = entered && entered.level === level ? entered.k : list.find((x) => x.start === 0) || list[0];
    closeRoomCard();
    if (item && item.out) {
      /* The orbit waits, hidden, on the frame the flight ends on (put there when the plan opened). */
      video.pause();
      filmTime = wrapTime(item.endTime);
      if (Math.abs(video.currentTime - filmTime) > 0.5 / orbit.fps) video.currentTime = filmTime;
      const ok = await playFlight(item.out, {
        moveFrames: Math.max(1, item.outFrames - 60),
        toPlan: false,
        rate,
        onFirst: () => { setMode('moving'); clearPlan(); },
      });
      if (ok) {
        await settled();
        planFloor = null;
        entered = null;
        showingScrub = false;
        settle = null;
        setMode('building');
        takeFrame();
        drawOrbitGl();
        await frame();
        hideFlight();
        setPlanFill(null, 0);
        /* On at the pace the flight's last frames turn at, picking up as the live orbit does (startOrbit). */
        speed = clamp((item.endSpeed || 0) / (item.fullSpeed || 1), 0, 1);
        resumeAt = 0;
        busy = false;
        syncOrbitButton();
        return;
      }
      hideFlight();
    }
    busy = false;
    await fadeThrough(async () => { clearPlan(); planFloor = null; entered = null; showingScrub = false; settle = null; setPlanFill(null, 0); setMode('building'); takeFrame(); drawOrbitGl(); speed = 0; resumeAt = 0; });
  }

  /* ---------- The opening (walk.js startOpening): the drop from the sky to the street, a hold, the lift into the orbit,
     filmed whole (flights\opening.mp4), with the live site's Skip to the house. It hands over to the orbit film on the
     frame it ends on, at full speed; skipped, the orbit starts from the lift's end, still, and picks up. ---------- */
  async function playOpening(onFirst) {
    const o = flights && flights.opening;
    if (!o || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    busy = true;
    syncOrbitButton();
    video.pause();
    filmTime = wrapTime(o.endTime);
    video.currentTime = filmTime;
    const skip = $('flight-skip');
    let skipped = false;
    const whole = orbitPlace();
    const played = playFlight(o.file, { from: whole, to: whole, fill: false, onFirst: () => { onFirst(); skip.textContent = 'Skip to the house'; skip.hidden = false; } });
    const skipping = new Promise((done) => { skip.onclick = () => { skipped = true; done(true); }; });
    const ok = await Promise.race([played, skipping]);
    skip.hidden = true;
    skip.onclick = null;
    if (!ok && !skipped) { hideFlight(); busy = false; syncOrbitButton(); return false; }
    if (skipped) {
      filmTime = wrapTime(o.endTime - 1);
      video.currentTime = filmTime;
      speed = 0;
    } else speed = clamp((o.endSpeed || 0) / (o.fullSpeed || 1), 0, 1);
    await settled();
    takeFrame();
    drawOrbitGl();
    await frame();
    hideFlight();
    resumeAt = 0;
    busy = false;
    syncOrbitButton();
    return true;
  }

  /* ---------- The plans ---------- */
  const pen = view.getContext('2d');
  const planImages = new Map();
  let planFloor = null;
  let planRooms = [];
  const planImage = (f) => {
    if (!planImages.has(f.level)) {
      const img = new Image();
      img.src = f.image;
      planImages.set(f.level, new Promise((done) => { img.onload = () => done(img); img.onerror = () => done(img); }));
    }
    return planImages.get(f.level);
  };
  const sizeView = () => {
    const box = stageBox();
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    view.width = Math.round(box.width * ratio);
    view.height = Math.round(box.height * ratio);
  };
  const clearPlan = () => {
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, view.width, view.height);
    shapes.replaceChildren();
    markersBox.replaceChildren();
    planRooms = [];
  };
  const drawPlan = async () => {
    if (mode !== 'floor' || !planFloor) return;
    const img = await planImage(planFloor);
    const at = planPlace();
    const ratio = view.width / stageBox().width;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, view.width, view.height);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.drawImage(img, at.x, at.y, at.w, at.h);
    placePlan();
  };
  const toStage = ([u, v]) => {
    const at = planPlace();
    return [at.x + u * at.w, at.y + v * at.h];
  };
  const placePlan = () => {
    planRooms.forEach(({ room, shape, marker }) => {
      shape.setAttribute('points', room.outline.map((p) => toStage(p).map((n) => n.toFixed(1)).join(',')).join(' '));
      const [x, y] = toStage(room.button);
      marker.style.transform = `translate(${x - 6}px, ${y - 8}px)`;
    });
    placeRoomCard();
  };
  const tourStopOn = (level) => {
    if (!tour) return null;
    const f = plans.floors.find((item) => item.level === level);
    const onFloor = Object.keys(tour.rooms).filter((key) => f.rooms.some((r) => r.stop === key));
    if (!onFloor.length) return null;
    return onFloor.includes(tour.start) ? tour.start : onFloor[0];
  };
  /* The room pointed at: its shape lights and its dot shows its name (tour.js setHoverRoom, paintRooms). */
  let hoverRoom = null;
  let pickedRoom = null;
  const paintRooms = () => planRooms.forEach((entry) => {
    entry.shape.classList.toggle('hot', entry === hoverRoom);
    entry.shape.classList.toggle('picked', entry === pickedRoom);
    entry.marker.classList.toggle('active', entry === hoverRoom);
  });
  const setHoverRoom = (entry) => { hoverRoom = entry; paintRooms(); };
  let pickTimer = null;
  const pick = (entry) => {
    const same = pickTimer && pickTimer.entry === entry;
    if (pickTimer) clearTimeout(pickTimer.id);
    pickTimer = null;
    closeRoomCard();
    if (same) { goInto(entry); return; }
    pickTimer = { entry, id: setTimeout(() => { pickTimer = null; openRoomCard(entry); }, DOUBLE_CLICK) };
  };
  const spacesOf = (level) => [...(SITE.floors[level].rooms || []), ...(SITE.floors[level].spaces || [])];
  const buildPlan = (f) => {
    shapes.replaceChildren();
    markersBox.replaceChildren();
    hoverRoom = null;
    pickedRoom = null;
    const spaces = spacesOf(f.level);
    /* The live plan has no dot or shape for the guard's rooms or the parking court (checked side by side, 2026-12-04). */
    const NOT_ON_LIVE_PLAN = ['Guard Room', 'Guard Bath', 'Parking Court'];
    planRooms = f.rooms.filter((room) => !NOT_ON_LIVE_PLAN.includes(room.name)).map((room) => {
      const shape = document.createElementNS(SVG, 'polygon');
      const space = spaces.find((s) => s.name === room.name) || {};
      const walkable = !!(room.stop && tour && tour.rooms[room.stop]);
      /* As the live plan: a stop's dot, or a picture dot for a room with no stop. */
      const marker = Object.assign(document.createElement('button'), { type: 'button', className: `marker${room.stop ? '' : ' photo'}` });
      marker.dataset.room = room.index;
      marker.append(document.createElement('i'), Object.assign(document.createElement('span'), { textContent: room.name }));
      marker.setAttribute('aria-label', `${room.name}: click for details, double click ${room.stop ? 'to go in' : 'for pictures'}`);
      const entry = { room, space, shape, marker, walkable };
      [shape, marker].forEach((el) => {
        el.addEventListener('pointerenter', () => setHoverRoom(entry));
        el.addEventListener('pointerleave', () => { if (hoverRoom === entry) setHoverRoom(null); });
        el.addEventListener('click', (event) => { event.stopPropagation(); pick(entry); });
      });
      shapes.append(shape);
      markersBox.append(marker);
      return entry;
    });
    placePlan();
  };
  /* The panel on the right (tour.js fillUnit). */
  const fillUnit = (f) => {
    $('plan-start').hidden = !tourStopOn(f.level);
    $('walk-floor').hidden = true;
    $('unit-floors').replaceChildren(...plans.floors.map((item) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: detailsOf(item.level).name.replace(' Floor', '') });
      button.setAttribute('aria-pressed', String(item.level === f.level));
      button.addEventListener('click', () => switchFloor(item.level));
      return button;
    }));
    const d = detailsOf(f.level);
    $('unit-tag').textContent = `Floor ${d.number} · ${d.status}`;
    $('unit-name').textContent = d.name;
    $('unit-stats').replaceChildren(...[[d.beds, 'Beds'], [d.baths, 'Baths'], [d.area, 'm²']].map(([value, label]) => {
      const row = document.createElement('div');
      row.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
      return row;
    }));
    $('unit-price').replaceChildren('Price', Object.assign(document.createElement('b'), { textContent: d.price }));
    $('unit-text').textContent = d.text || '';
    $('unit-rooms').replaceChildren(...(d.rooms || []).map((space) => {
      const item = document.createElement('li');
      const button = Object.assign(document.createElement('button'), { type: 'button' });
      button.append(Object.assign(document.createElement('span'), { textContent: space.name }), Object.assign(document.createElement('span'), { textContent: '→' }));
      const entry = () => planRooms.find((r) => r.room.name === space.name);
      button.addEventListener('click', () => { const e = entry(); if (e) pick(e); });
      button.addEventListener('pointerenter', () => setHoverRoom(entry() || null));
      button.addEventListener('pointerleave', () => setHoverRoom(null));
      item.append(button);
      return item;
    }));
  };
  function openPlan(f) {
    leaveTour();
    closeStill();
    closeRoomCard();
    planFloor = f;
    setMode('floor');
    setPlanFill(f, 1);
    buildPlan(f);
    fillUnit(f);
    drawPlan();
  }
  /* Another floor's plan from the panel's floor buttons. */
  async function switchFloor(level) {
    if (busy || mode !== 'floor' || planFloor.level === level) return;
    const f = plans.floors.find((item) => item.level === level);
    busy = true;
    await planImage(f);
    entered = null;
    await fadeThrough(async () => openPlan(f));
    busy = false;
    readyWayOut(flightsOf(level).find((x) => x.start === 0) || flightsOf(level)[0]);
  }
  /* Down from a stop to its floor's plan: a plain fade. */
  async function planFromStop(level) {
    const f = plans.floors.find((item) => item.level === level);
    if (!f) return;
    busy = true;
    await planImage(f);
    entered = null;
    await fadeThrough(async () => openPlan(f));
    busy = false;
    readyWayOut(flightsOf(level).find((x) => x.start === 0) || flightsOf(level)[0]);
  }
  /* Walk through this floor (walk.js startGuide): the stop picked on the plan, else the upper hall on the first floor and
     the living room on the others. */
  $('plan-start').addEventListener('click', () => {
    if (!planFloor) return;
    const picked = pickedRoom && pickedRoom.walkable ? pickedRoom.room.stop : null;
    enterTour(picked || (planFloor.level === 1 ? 'upperhall' : 'living'));
  });
  $('back-building').addEventListener('click', () => exitFloor());

  /* ---------- The room card, floating over its room (tour.js openRoomCard, placeRoomCard) ---------- */
  const card = { el: $('room-card'), target: null };
  const ROOM_CARD = { grow: 1.4, minWidth: 420, maxWidth: 0.6, maxHeight: 0.7, edge: 16, top: 76, bottom: 76 };
  function openRoomCard(entry) {
    if (mode !== 'floor' || busy) return;
    const { room, space, walkable } = entry;
    card.target = entry;
    $('room-card-tag').textContent = detailsOf(planFloor.level).name;
    $('room-card-name').textContent = room.name;
    let size = '';
    if (space.rect && !space.noSize) {
      const w = space.rect[2] - space.rect[0];
      const d = space.rect[3] - space.rect[1];
      size = `About ${w.toFixed(1)} × ${d.toFixed(1)} m · ${Math.round(w * d)} m²`;
    }
    $('room-card-size').textContent = size;
    $('room-card-note').textContent = space.note || '';
    $('room-card-finish').replaceChildren(...[['Floor', space.floor], ['Walls', space.walls]].filter(([, v]) => typeof v === 'string').flatMap(([label, value]) => [
      Object.assign(document.createElement('dt'), { textContent: label }),
      Object.assign(document.createElement('dd'), { textContent: value }),
    ]));
    $('room-card-go').textContent = walkable ? 'Go inside' : 'See pictures';
    card.el.hidden = false;
    pickedRoom = entry;
    paintRooms();
    placeRoomCard();
  }
  function placeRoomCard() {
    if (card.el.hidden || !card.target) return;
    const points = card.target.room.outline.map(toStage);
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const left = Math.min(...xs);
    const right = Math.max(...xs);
    const top = Math.min(...ys);
    const bottom = Math.max(...ys);
    const W = window.innerWidth;
    const H = window.innerHeight;
    const width = Math.round(Math.min(Math.max((right - left) * ROOM_CARD.grow, ROOM_CARD.minWidth), W * ROOM_CARD.maxWidth, W - 2 * ROOM_CARD.edge));
    const minHeight = Math.round(Math.min((bottom - top) * ROOM_CARD.grow, H * ROOM_CARD.maxHeight));
    const el = card.el;
    el.style.width = `${width}px`;
    el.style.minHeight = `${minHeight}px`;
    const height = el.offsetHeight;
    const cx = (left + right) / 2;
    const cy = (top + bottom) / 2;
    el.style.left = `${Math.round(Math.min(Math.max(cx - width / 2, ROOM_CARD.edge), W - width - ROOM_CARD.edge))}px`;
    el.style.top = `${Math.round(Math.min(Math.max(cy - height / 2, ROOM_CARD.top), Math.max(ROOM_CARD.top, H - height - ROOM_CARD.bottom)))}px`;
  }
  function closeRoomCard() {
    if (card.el.hidden) return;
    card.el.hidden = true;
    card.target = null;
    pickedRoom = null;
    paintRooms();
  }
  card.el.addEventListener('click', (event) => { if (!event.target.closest('button')) closeRoomCard(); });
  $('room-card-go').addEventListener('click', () => { const t = card.target; closeRoomCard(); if (t) goInto(t); });
  /* In: the room's stop, or its pictures where its stop is not made yet. */
  function goInto(entry) {
    if (entry.walkable) enterTour(entry.room.stop);
    else showPictures(entry.room);
  }

  /* ---------- Pictures: a stop's strip (bottom right) and the picture opened full screen ---------- */
  const strip = $('tour-views');
  const stillBox = $('tour-still');
  let stripList = [];
  let showing = -1;
  let inspecting = false;
  const fillStrip = (list) => {
    stripList = list;
    strip.replaceChildren(...list.map((item, i) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', title: 'See this view' });
      button.append(Object.assign(document.createElement('img'), { src: item.file, alt: '' }));
      button.addEventListener('click', () => (showing === i ? closeStill() : openStill(i)));
      button.addEventListener('pointerdown', (event) => event.stopPropagation());
      return button;
    }));
    strip.hidden = list.length < 1;
  };
  function openStill(i) {
    const item = stripList[i];
    if (!item) return;
    $('tour-still-image').src = item.file;
    $('tour-still-title').textContent = item.title || '';
    $('tour-still-title').hidden = !item.title;
    stillBox.hidden = false;
    showing = i;
    strip.querySelectorAll('button').forEach((b, k) => b.classList.toggle('is-on', k === i));
  }
  function closeStill() {
    stillBox.hidden = true;
    showing = -1;
    strip.querySelectorAll('button').forEach((b) => b.classList.remove('is-on'));
    if (inspecting) {
      inspecting = false;
      strip.hidden = true;
      app.classList.remove('inspecting');
    }
  }
  /* Escape closes the still first (money-tour.js). The left and right arrow keys step through the pictures, going round at
     either end; with none open, right opens the first and left the last (money-tour.js, 2026-12-04, owner: "the arrows
     should move me through the images not the panorama"). */
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !stillBox.hidden) { event.stopImmediatePropagation(); closeStill(); return; }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    if (event.altKey || event.ctrlKey || event.metaKey || (event.target.closest && event.target.closest('input, textarea, select, dialog'))) return;
    if (!stripList.length || (stillBox.hidden && strip.hidden)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const by = event.key === 'ArrowRight' ? 1 : -1;
    const from = stillBox.hidden || showing < 0 ? (by > 0 ? -1 : 0) : showing;
    openStill((from + by + stripList.length) % stripList.length);
  }, true);
  $('tour-still-back').addEventListener('click', closeStill);
  $('tour-still-image').addEventListener('click', closeStill);
  function showPictures(room) {
    const list = (photos[`${planFloor.level}|${room.name}`] || []).map((file) => ({ file, title: `${detailsOf(planFloor.level).name} · ${room.name}` }));
    if (!list.length) return;
    inspecting = true;
    app.classList.add('inspecting');
    fillStrip(list);
    openStill(0);
  }

  /* ---------- The walkthrough ---------- */
  const W = window.Walkthrough;
  const levelOfStop = (key) => { const f = plans.floors.find((item) => item.rooms.some((r) => r.stop === key)); return f ? f.level : null; };
  async function enterTour(key) {
    if (busy) return;
    busy = true;
    syncOrbitButton();
    const fromOrbit = mode === 'building';
    await fadeThrough(async () => {
      video.pause();
      setHover(null);
      closeRoomCard();
      closeStill();
      clearPlan();
      setPlanFill(null, 0);
      planFloor = null;
      setMode('show');
      if (fromOrbit) entered = null;
      await W.enter(key);
    });
    busy = false;
    syncOrbitButton();
  }
  function leaveTour() {
    if (mode !== 'show') return;
    W.leave();
    points.hide();
    strip.hidden = true;
    closeStill();
  }
  window.addEventListener('walk-stop', (event) => {
    const stop = tour && tour.rooms[event.detail];
    fillStrip((stop && stop.pictures) || []);
    points.show((stop && stop.points) || []);
  });
  W.onDraw = (moving) => points.place(moving);
  /* Leave the tour (in the street): back to the house view, with the live veil. */
  W.onLeave = async () => {
    if (busy || mode !== 'show') return;
    busy = true;
    await fadeThrough(async () => {
      leaveTour();
      showingScrub = false;
      settle = null;
      setMode('building');
      takeFrame();
      drawOrbitGl();
      speed = 0;
      resumeAt = 0;
    });
    busy = false;
    syncOrbitButton();
  };

  /* The stop's detail dots (tour-points.js). */
  const points = (() => {
    const layer = $('hud-points');
    const svg = $('hud-line');
    const line = $('hud-polyline');
    const box = $('hud-box');
    let dots = [];
    let open = null;
    let closing = 0;
    let reveal = 0;
    const LINE_MS = 180;
    const shut = () => {
      open = null;
      clearTimeout(reveal);
      box.hidden = true;
      box.classList.remove('is-in');
      svg.classList.remove('on');
      line.style.transition = 'none';
      line.style.strokeDasharray = '';
      line.style.strokeDashoffset = '';
      dots.forEach((dot) => dot.el.classList.remove('is-open'));
    };
    const place = (moving = false) => {
      if (layer.hidden) return;
      /* No dot near or over a button (tour-points.js, 2026-11-19, owner: "don't add a dot near or over a button"): the
         ways' labels, the bottom row, the picture strip and the walkthrough button, 28 px round each, and the doorways. */
      const stageRect = stageBox();
      const CLEAR = 28;
      const near = [...document.querySelectorAll('.tour-door:not([hidden]), .tour-doors-bottom > *, .tour-views:not([hidden]), .start-walk:not([hidden])')]
        .map((el) => el.getBoundingClientRect())
        .filter((r) => r.width > 0)
        .map((r) => ({ left: r.left - stageRect.left - CLEAR, right: r.right - stageRect.left + CLEAR, top: r.top - stageRect.top - CLEAR, bottom: r.bottom - stageRect.top + CLEAR }));
      const onButton = (x, y) => near.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom) || !!W.wayAt(x, y);
      dots.forEach((dot) => {
        const at = !moving && W.toScreen({ yaw: dot.point.yaw, pitch: dot.point.pitch });
        const shown = !!at && Math.abs(at.x) < 0.94 && Math.abs(at.y) < 0.9 && !onButton(at.left, at.top);
        dot.el.hidden = !shown;
        if (shown) { dot.x = at.left; dot.y = at.top; dot.el.style.transform = `translate(${dot.x}px, ${dot.y}px)`; }
        if (!shown && open === dot) shut();
      });
      if (!open) return;
      const rect = stageBox();
      const width = box.offsetWidth;
      const height = box.offsetHeight;
      const reach = 64;
      const right = open.x + reach + width < rect.width - 16;
      const up = open.y - reach - height > 64;
      const cornerX = right ? open.x + reach : open.x - reach;
      const cornerY = up ? open.y - reach : open.y + reach;
      box.style.transform = `translate(${right ? cornerX : cornerX - width}px, ${up ? cornerY - height : cornerY}px)`;
      box.classList.toggle('at-bottom-right', up && !right);
      box.classList.toggle('at-top-left', !up && right);
      box.classList.toggle('at-top-right', !up && !right);
      const elbowX = open.x + (cornerX - open.x) * 0.55;
      line.setAttribute('points', `${open.x},${open.y} ${elbowX},${cornerY} ${cornerX},${cornerY}`);
      svg.classList.add('on');
    };
    const openDot = (dot) => {
      clearTimeout(closing);
      if (open === dot) return;
      shut();
      open = dot;
      dot.el.classList.add('is-open');
      svg.classList.toggle('is-room', dot.point.room);
      box.classList.toggle('is-room', dot.point.room);
      $('hud-title').textContent = dot.point.title;
      $('hud-text').textContent = dot.point.text;
      box.hidden = false;
      place();
      const length = line.getTotalLength();
      line.style.transition = 'none';
      line.style.strokeDasharray = `${length}`;
      line.style.strokeDashoffset = `${length}`;
      line.getBoundingClientRect();
      line.style.transition = `stroke-dashoffset ${LINE_MS}ms cubic-bezier(0.3, 0.7, 0.3, 1)`;
      line.style.strokeDashoffset = '0';
      reveal = setTimeout(() => {
        if (open !== dot) return;
        line.style.transition = 'none';
        line.style.strokeDasharray = '';
        line.style.strokeDashoffset = '';
        box.classList.add('is-in');
      }, LINE_MS - 30);
    };
    const leave = () => { clearTimeout(closing); closing = setTimeout(shut, 450); };
    box.addEventListener('pointerenter', () => clearTimeout(closing));
    box.addEventListener('pointerleave', leave);
    return {
      show(list) {
        shut();
        dots.forEach((dot) => dot.el.remove());
        dots = list.map((point) => {
          const el = Object.assign(document.createElement('button'), { type: 'button', className: `hud-dot${point.room ? ' is-room' : ''}` });
          el.setAttribute('aria-label', point.title);
          const dot = { el, point, x: 0, y: 0 };
          el.addEventListener('pointerenter', () => openDot(dot));
          el.addEventListener('pointerleave', leave);
          el.addEventListener('focus', () => openDot(dot));
          el.addEventListener('blur', leave);
          el.addEventListener('click', () => (open === dot ? shut() : openDot(dot)));
          el.addEventListener('pointerdown', (event) => event.stopPropagation());
          layer.append(el);
          return dot;
        });
        layer.hidden = !dots.length;
        place();
      },
      hide() { shut(); layer.hidden = true; },
      place,
    };
  })();

  /* ---------- The Orbit button and Whole house view (tour.js goToOrbit): from a stop, its plan first (a fade), a brief
     hold, then the flight out; from a plan, the flight out at the button's quicker pace ---------- */
  async function goToOrbit() {
    if (busy || mode === 'building') return;
    if (mode === 'show') {
      const level = levelOfStop(W.room);
      if (level === null || W.busy) return;
      await planFromStop(level);
      await wait(250);
    }
    if (mode === 'floor') await exitFloor(1 / ORBIT_HURRY);
  }
  $('to-orbit').addEventListener('click', goToOrbit);
  $('nav-orbit').addEventListener('click', goToOrbit);
  $('start-walk').addEventListener('click', () => { if (tour) enterTour(tour.start); });

  /* ---------- Wheel and keys (tour.js step; owner: wheel up steps in, down steps out, everywhere) ---------- */
  const step = (direction) => {
    if (busy) return;
    if (mode === 'building') {
      if (direction > 0) enterFloor(hoverLevel ?? 0);
    } else if (mode === 'floor') {
      if (direction < 0) { exitFloor(); return; }
      const entry = hoverRoom || pickedRoom || planRooms.find((r) => r.walkable) || planRooms[0];
      if (!entry) return;
      if (pickTimer) { clearTimeout(pickTimer.id); pickTimer = null; }
      closeRoomCard();
      goInto(entry);
    } else if (mode === 'show' && direction < 0 && !W.busy) {
      const level = levelOfStop(W.room);
      if (level !== null) planFromStop(level);
    }
  };
  let wheelTotal = 0;
  let wheelUntil = 0;
  window.addEventListener('wheel', (event) => {
    if (event.target.closest && event.target.closest('.room-panel, .minimap')) return;
    const scroller = event.target.closest && event.target.closest('.unit, dialog');
    if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) return;
    if (!stillBox.hidden) return;
    const now = performance.now();
    if (busy || now < wheelUntil) { wheelTotal = 0; return; }
    wheelTotal += event.deltaY;
    if (Math.abs(wheelTotal) < 36) return;
    const direction = wheelTotal < 0 ? 1 : -1;
    wheelTotal = 0;
    wheelUntil = now + 950;
    step(direction);
  }, { passive: true });
  window.addEventListener('keydown', (event) => {
    if (event.target.closest && event.target.closest('input, textarea, select, dialog')) return;
    if (event.key === 'Escape') {
      if (!stillBox.hidden) closeStill();
      else if (!card.el.hidden) closeRoomCard();
      else if (!$('answers-panel').hidden) closeAnswers();
      else step(-1);
      return;
    }
    if (mode === 'show') return;
    if (event.key === 'ArrowDown' || event.key === 'PageDown') step(1);
    if (event.key === 'ArrowUp' || event.key === 'PageUp') step(-1);
  });
  window.addEventListener('resize', () => {
    sizeView();
    sizeGl();
    placeVideo();
    if (mode === 'building') { drawOrbitGl(); placeTip(); } else drawPlan();
  });

  /* The live site's ring cursor: it grows over a floor, a room or a button. */
  if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
    window.addEventListener('pointermove', (event) => {
      cursor.hidden = false;
      cursor.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
      cursor.classList.toggle('hot', hoverLevel !== null || hoverRoom !== null || !!(event.target.closest && event.target.closest('button')) || !!document.querySelector('#tour:not([hidden]) .tour-way.is-hot'));
    });
  }

  /* ---------- Questions (answers.js) ---------- */
  const answersPanel = $('answers-panel');
  function closeAnswers() {
    answersPanel.hidden = true;
    $('nav-answers').setAttribute('aria-expanded', 'false');
    app.classList.remove('guide-open');
  }
  function openAnswers() {
    answersPanel.hidden = false;
    answersPanel.scrollTop = 0;
    $('nav-answers').setAttribute('aria-expanded', 'true');
    app.classList.add('guide-open');
  }
  $('answers-list').replaceChildren(...ANSWERS.map(({ topic, items }, index) => {
    const answered = items.filter((item) => item.a).length;
    const block = Object.assign(document.createElement('details'), { className: 'answer-topic', open: index === 0 });
    const summary = document.createElement('summary');
    summary.append(Object.assign(document.createElement('b'), { textContent: topic }), Object.assign(document.createElement('small'), { textContent: `${answered} of ${items.length} answered` }));
    const list = document.createElement('dl');
    items.forEach(({ q, a }) => {
      const answer = Object.assign(document.createElement('dd'), { textContent: a || 'Not confirmed yet. Ask the office.' });
      answer.classList.toggle('unanswered', !a);
      list.append(Object.assign(document.createElement('dt'), { textContent: q }), answer);
    });
    block.append(summary, list);
    return block;
  }));
  $('nav-answers').addEventListener('click', () => (answersPanel.hidden ? openAnswers() : closeAnswers()));
  $('answers-close').addEventListener('click', closeAnswers);

  /* ---------- Book a visit (visit.js): reported as received only once this site's server has saved it ---------- */
  const visitForm = $('visit-form');
  const visitResult = $('visit-result');
  const visitCopy = $('visit-copy');
  const VISITS_SAVED = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  const bookVisit = () => $('visit').showModal();
  if (!VISITS_SAVED) ['open-tour', 'answers-ask'].forEach((id) => { $(id).hidden = true; });
  $('open-tour').addEventListener('click', bookVisit);
  $('answers-ask').addEventListener('click', bookVisit);
  $('visit-close').addEventListener('click', () => $('visit').close());
  $('visit').addEventListener('close', () => { visitForm.hidden = false; visitResult.hidden = true; });
  visitForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const visit = { name: visitForm.elements.name.value.trim(), phone: visitForm.elements.phone.value.trim(), homes: [SITE.name], at: new Date().toISOString() };
    const send = $('visit-send');
    send.disabled = true;
    send.textContent = 'Sending…';
    let saved = false;
    try {
      const response = await fetch('/api/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(visit) });
      saved = response.ok;
    } catch { saved = false; }
    send.disabled = false;
    send.textContent = 'Request my visit';
    $('visit-message').textContent = saved ? 'We have your request. The office will call you to confirm your visit.' : 'Your request was not sent. Copy your details and send them to the office.';
    $('visit-summary').textContent = `Name: ${visit.name}\nPhone: ${visit.phone}`;
    visitCopy.hidden = saved;
    visitCopy.textContent = 'Copy my details';
    visitForm.hidden = true;
    visitResult.hidden = false;
    visitResult.focus();
    if (saved) visitForm.reset();
  });
  visitCopy.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('visit-summary').textContent); visitCopy.textContent = 'Copied'; }
    catch { getSelection().selectAllChildren($('visit-summary')); }
  });

  /* ---------- Start ---------- */
  (async () => {
    try {
      [orbit, plans, photos, tour, flights] = await Promise.all([loadData('orbit'), loadData('plans'), loadData('photos'), W.ready, loadData('flights')]);
      photos = photos || {};
      frameBox.after(glCanvas);
      glCanvas.after(planFill);
      setPlanFill(null, 0);
      sizeView();
      sizeGl();
      placeVideo();
      const fill = $('load-fill');
      video.src = orbit.video;
      video.addEventListener('progress', () => { if (video.buffered.length && video.duration) fill.style.transform = `scaleX(${Math.min(1, video.buffered.end(video.buffered.length - 1) / video.duration)})`; });
      await new Promise((done) => {
        if (video.readyState >= 3) done();
        else { video.addEventListener('canplay', done, { once: true }); video.addEventListener('error', done, { once: true }); }
      });
      setMode('building');
      filmTime = video.currentTime;
      speed = 0;
      resumeAt = 0;
      video.requestVideoFrameCallback(onFrame);
      requestAnimationFrame(loop);
      /* The loading screen stays up until the opening's first frame is. */
      const hideLoading = () => { $('loading').hidden = true; };
      if (!(await playOpening(hideLoading))) hideLoading();
      /* The film for turning by hand is fetched once the opening is over, so the opening plays with nothing else loading. */
      if (!fromFile) {
        /* The floors' tiles first (the lit floor), then the turn by hand; each drawing is done once out of sight, so
           the first lit floor or drag does not wait on the graphics card setting it up. */
        if (orbit.masks) await loadMasks();
        if (orbit.tilesVideo && (await Tiles.load(orbit.tilesVideo))) {
          await Tiles.prepare([tileOf(video.currentTime)], 1000);
          if (takeFrame(video.currentTime) && glOk) {
            gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget);
            gl.viewport(0, 0, 1, 1);
            run(drawProgram, [-1, 1, 2, 2], { picRect: [0, 0, 1, 1], g0: [0, 0, 1, 1], g1: [0, 0, 1, 1], g2: [0, 0, 1, 1], glows: [0, 0, 0], gold: orbit.glowColour, overlay: [1, 0] });
            run(pickProgram, [-1, 1, 2, 2], { maskRect: rectOf(orbit.maskInFilm), at: [0.5, 0.5] });
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pickPixel);
            gl.bindFramebuffer(gl.FRAMEBUFFER, null);
          }
        }
        await Scrub.load('scrub.mp4');
        if (glOk && Scrub.ok && (await Scrub.prepare([0, 1], 1000))) {
          [0, 1].forEach((slot) => {
            gl.activeTexture(gl.TEXTURE1 + slot);
            gl.bindTexture(gl.TEXTURE_2D, scrubTextures[slot]);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, Scrub.get(slot));
            scrubLoaded[slot] = slot;
          });
          gl.activeTexture(gl.TEXTURE0);
          scrubPair = { a: 0, b: 1, t: 0.5 };
          if (!glShown && mode === 'building' && !busy) {
            showingScrub = true;
            drawOrbitGl();
            showingScrub = false;
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
          }
          scrubPair = { a: -1, b: -1, t: 0 };
        }
        /* The floors' flights fetched once into the browser's cache, so each starts without waiting on the network. */
        Object.values(flights.levels || {}).flat().forEach((item) => [item.in, item.out].forEach((src) => fetch(src).catch(() => {})));
      }
      plans.floors.forEach(planImage);
    } catch (error) {
      $('loading').querySelector('p').textContent = `Could not start: ${error.message}`;
    }
  })();
})();
