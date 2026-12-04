/* Prototype 4 (rendered): the live site's journey with no 3D (2026-12-01, owner: "move over all the functionality of the
   live site, like the photos, orbit mode and the floor plans").
     Orbit      72 pictures round the house (orbit\), turned by dragging and slowly on its own as the live orbit is;
                pointing at a floor lights it and shows its tip (the floor map captured with each picture); a click, or a
                scroll up, opens that floor's plan. The floor list on the left does the same.
     Plans      each floor's plan (plans\) with its rooms' shapes and dots: a click opens the room's card, a double
                click goes in; "Go inside" opens the walkthrough at that room's stop, or its pictures where it has none.
     Walkthrough  the 360° pictures and films (walkthrough.js), with each stop's pictures (the strip, bottom right) and
                its detail dots, as on the live site. Scroll up goes back to the floor's plan.
     Questions, Book a visit, Whole house view: as on the live site.
   Everything shown is made from the live site by tools\capture-extras.js and tools\capture-in-wareef.js. */
(() => {
  const $ = (id) => document.getElementById(id);
  const app = $('app');
  const stage = $('stage');
  const still = $('still');
  const glow = $('glow');
  const shapes = $('plan-shapes');
  const markersBox = $('markers');
  const veil = $('veil');
  const tip = $('tip');
  const SVG = 'http://www.w3.org/2000/svg';
  const fromFile = location.protocol === 'file:';
  const DOUBLE_CLICK = 450; // the live site's (tour.js)
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = () => new Promise((done) => requestAnimationFrame(done));

  /* Data: served, the .json files are read fresh; opened from the folder, site-data.js carries them. */
  const loadData = (name) => (fromFile && window.SITE_DATA ? Promise.resolve(window.SITE_DATA[name])
    : fetch(`${name}.json`, { cache: 'no-cache' }).then((r) => r.json()).catch(() => window.SITE_DATA && window.SITE_DATA[name]));
  let orbit = null;
  let plans = null;
  let photos = {};
  let tour = null;

  let mode = 'building';
  const setMode = (next) => {
    mode = next;
    app.dataset.mode = next;
    /* As the live site: the Whole house view button is hidden at the orbit itself. */
    $('to-orbit').setAttribute('aria-disabled', String(next === 'building'));
  };
  let busy = false;
  /* Between the orbit, a plan and the walkthrough (2026-12-04, owner: "make the rendered one as close to the live in terms
     of usability and feel"): the live site flies the camera there; with pictures only, the picture moves the same way
     instead. Going in, it pushes in toward the place picked (a floor, a room) while the live site's veil closes, and the
     new picture comes on still moving forward and settles; going out, it pulls back and the new picture settles from
     close in, around the place just left. The way names, dots, strip and minimap step aside meanwhile. No blur: on the
     owner's laptop a full-screen blur over the film would cost frames.
     dir: 'in' or 'out'; from and to: the point on the stage, in CSS pixels, each half zooms around (default: middle). */
  const FLY = { leave: 460, arrive: 640, push: 1.3, pull: 0.82 };
  const layers = () => [$('orbit-frame'), still, glow, document.querySelector('.glow-gl'), shapes, markersBox, $('tour')].filter(Boolean);
  const stageMiddle = () => { const b = stage.getBoundingClientRect(); return [b.width / 2, b.height / 2]; };
  const zoom = (scaleFrom, scaleTo, at, ms, easing) => Promise.all(layers().map((el) => {
    /* Each layer zooms round the same stage point, whatever its own box. */
    const ox = at[0] - el.offsetLeft;
    const oy = at[1] - el.offsetTop;
    el.style.transformOrigin = `${ox}px ${oy}px`;
    return el.animate([
      { transform: `scale(${scaleFrom})` },
      { transform: `scale(${scaleTo})` },
    ], { duration: ms, easing }).finished.catch(() => {});
  }));
  const fade = (from, to, ms, delay = 0) => veil.animate([{ opacity: from }, { opacity: to }], { duration: ms, delay, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dissolve = async (work, { dir = 'in', from = null, to = null } = {}) => {
    app.classList.add('flying');
    const there = from || stageMiddle();
    const back = to || stageMiddle();
    if (reduced) await fade(0, 1, 200);
    else await Promise.all([
      zoom(1, dir === 'in' ? FLY.push : FLY.pull, there, FLY.leave, 'cubic-bezier(0.5, 0, 0.9, 0.6)'),
      fade(0, 1, FLY.leave * 0.6, FLY.leave * 0.4),
    ]);
    await work();
    await frame();
    if (reduced) await fade(1, 0, 200);
    else await Promise.all([
      zoom(dir === 'in' ? 0.9 : 1.2, 1, back, FLY.arrive, 'cubic-bezier(0.15, 0.6, 0.3, 1)'),
      fade(1, 0, FLY.arrive * 0.55),
    ]);
    veil.getAnimations().forEach((a) => a.cancel());
    app.classList.remove('flying');
  };

  /* ---------- Pictures drawn to the stage: the orbit fills it (cropped like the live view), a plan fits inside it. ---------- */
  const pen = still.getContext('2d');
  const glowPen = glow.getContext('2d');
  let ratio = 1;
  const sizeCanvases = () => {
    const box = stage.getBoundingClientRect();
    ratio = Math.min(window.devicePixelRatio || 1, 2);
    [still, glow].forEach((c) => { c.width = Math.round(box.width * ratio); c.height = Math.round(box.height * ratio); });
  };
  /* Where a picture of size w x h lands on the stage, in CSS pixels. */
  const placeOf = (w, h, cover) => {
    const box = stage.getBoundingClientRect();
    const scale = cover ? Math.max(box.width / w, box.height / h) : Math.min(box.width / w, box.height / h);
    return { x: (box.width - w * scale) / 2, y: (box.height - h * scale) / 2, w: w * scale, h: h * scale };
  };

  /* ---------- The orbit as a film (2026-12-02, owner: "just make it a video that goes around the house automatically and
     play it; when I drag, play the video forward or in reverse"; "make it also work without the scrubs, even [when] the
     screen is responsive"; "don't stop the auto rotate until the mouse drags"; "fix the masks").
     orbit.mp4 is one full turn at 60 frames a second, looping, with no controls showing. Each frame carries its own floor
     mask under the picture (the bottom of the film, never shown): pointing at the house reads it as the film plays, so
     the floor under the pointer lights to its exact outline and shows its tip while the house keeps turning. Only a drag
     (mouse or finger) stops it: the film follows the hand forward or back, and plays on a moment after letting go. It
     fills any screen; on a narrow one it keeps the house whole rather than filling edge to edge. ---------- */
  const video = $('orbit-video');
  const frameBox = $('orbit-frame');
  let resumeAt = 0;
  let hoverLevel = null;
  let pointer = null;
  let drag = null;
  /* Where the picture part of the film sits on the stage: filling it, never cropping more than about a third of its width. */
  const orbitPlace = () => {
    const box = stage.getBoundingClientRect();
    let scale = Math.max(box.width / orbit.width, box.height / orbit.height);
    if (orbit.width * scale * 0.64 > box.width) scale = box.width / (orbit.width * 0.64);
    return { x: (box.width - orbit.width * scale) / 2, y: (box.height - orbit.height * scale) / 2, w: orbit.width * scale, h: orbit.height * scale };
  };
  const placeVideo = () => {
    if (!orbit) return;
    const at = orbitPlace();
    /* The frame box shows only the picture; the film inside it runs on below, out of sight, with the mask. */
    Object.assign(frameBox.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
    const fullHeight = (at.w * (orbit.height + orbit.maskInFilm.height)) / orbit.width;
    Object.assign(video.style, { width: `${at.w}px`, height: `${fullHeight}px` });
  };
  const duration = () => video.duration || orbit.seconds;
  const wrapTime = (t) => ((t % duration()) + duration()) % duration();

  /* The film's mask, read on the graphics card (60 fps with the pointer on the house; reading the whole mask back into
     the page every frame halved the frame rate). One WebGL canvas over the film: each new frame is handed to it, a
     one-pixel pass tells which floor is under the pointer, and the lit floor is drawn straight from the mask: a warm
     light over its exact shape and a gold edge round it, as the live site lights a way on. */
  const glowGl = Object.assign(document.createElement('canvas'), { className: 'glow-gl' });
  glow.after(glowGl);
  const gl = glowGl.getContext('webgl', { premultipliedAlpha: false, alpha: true, antialias: false });
  const shaderOf = (type, source) => { const s = gl.createShader(type); gl.shaderSource(s, source); gl.compileShader(s); return s; };
  const programOf = (fragment) => {
    const p = gl.createProgram();
    gl.attachShader(p, shaderOf(gl.VERTEX_SHADER, 'attribute vec2 a; uniform vec4 box; varying vec2 uv; void main() { uv = a; gl_Position = vec4(box.x + a.x * box.z, box.y - a.y * box.w, 0.0, 1.0); }'));
    gl.attachShader(p, shaderOf(gl.FRAGMENT_SHADER, fragment));
    gl.linkProgram(p);
    return p;
  };
  /* Which floor a point of the mask shows: 0 ground (red), 1 first (green), 2 roof annex (blue), -1 none. */
  const CLASSIFY = `precision mediump float;
    uniform sampler2D film; uniform vec4 maskRect; varying vec2 uv;
    float floorOf(vec2 p) {
      vec3 c = texture2D(film, maskRect.xy + clamp(p, 0.0, 1.0) * maskRect.zw).rgb;
      float m = max(c.r, max(c.g, c.b));
      if (m < 0.43) return -1.0;
      return m == c.r ? 0.0 : (m == c.g ? 1.0 : 2.0);
    }`;
  /* As the live site lights a floor (tour.js paintShell: its walls and slabs glow gold, FLOOR_GLOW): a warm gold glow over
     the floor's whole shape, no outline, each floor at its own strength so one fades out as the next fades in. The mask
     is sampled smoothly, so the glow's edge is soft like the live one's. */
  const glowProgram = programOf(`${CLASSIFY}
    uniform vec3 glows;
    float share(vec2 p, float level) {
      vec2 at = maskRect.xy + clamp(p, 0.0, 1.0) * maskRect.zw;
      vec3 c = texture2D(film, at).rgb;
      return level == 0.0 ? c.r : (level == 1.0 ? c.g : c.b);
    }
    void main() {
      float a = share(uv, 0.0) * glows.x + share(uv, 1.0) * glows.y + share(uv, 2.0) * glows.z;
      gl_FragColor = vec4(0.902, 0.741, 0.486, clamp(a, 0.0, 1.0) * 0.42);
    }`);
  const pickProgram = programOf(`${CLASSIFY}
    uniform vec2 at;
    void main() { float f = floorOf(at); gl_FragColor = vec4(f == 0.0 ? 1.0 : 0.0, f == 1.0 ? 1.0 : 0.0, f == 2.0 ? 1.0 : 0.0, 1.0); }`);
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
  const filmTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, filmTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const pickTarget = gl.createFramebuffer();
  const pickTexture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, pickTexture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, pickTexture, 0);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  const pickPixel = new Uint8Array(4);
  let filmLoaded = false;
  const run = (program, box, uniforms) => {
    gl.useProgram(program);
    const a = gl.getAttribLocation(program, 'a');
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, filmTexture);
    gl.uniform1i(gl.getUniformLocation(program, 'film'), 0);
    const total = orbit.height + orbit.maskInFilm.height;
    gl.uniform4f(gl.getUniformLocation(program, 'maskRect'), orbit.maskInFilm.x / orbit.width, orbit.maskInFilm.y / total, orbit.maskInFilm.width / orbit.width, orbit.maskInFilm.height / total);
    gl.uniform4f(gl.getUniformLocation(program, 'box'), ...box);
    Object.entries(uniforms).forEach(([name, value]) => {
      const where = gl.getUniformLocation(program, name);
      if (!Array.isArray(value)) gl.uniform1f(where, value);
      else if (value.length === 3) gl.uniform3f(where, ...value);
      else gl.uniform2f(where, ...value);
    });
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };
  /* Hands the frame on screen to the graphics card. */
  const takeFrame = () => {
    if (video.readyState < 2) return false;
    gl.bindTexture(gl.TEXTURE_2D, filmTexture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
    filmLoaded = true;
    return true;
  };
  /* The floor under a point of the stage, in the frame last handed over. */
  const floorAt = (clientX, clientY) => {
    if (!orbit || !filmLoaded) return null;
    const box = stage.getBoundingClientRect();
    const at = orbitPlace();
    const u = (clientX - box.left - at.x) / at.w;
    const v = (clientY - box.top - at.y) / at.h;
    if (u < 0 || v < 0 || u >= 1 || v >= 1) return null;
    gl.bindFramebuffer(gl.FRAMEBUFFER, pickTarget);
    gl.viewport(0, 0, 1, 1);
    run(pickProgram, [-1, 1, 2, 2], { at: [u, v] });
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pickPixel);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return pickPixel[0] > 127 ? 0 : pickPixel[1] > 127 ? 1 : pickPixel[2] > 127 ? 2 : null;
  };
  const clearGlow = () => {
    gl.viewport(0, 0, glowGl.width, glowGl.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  };
  /* Each floor's glow fades in and out as the live site's does (tour.js: floor.glow moves 0.18 of the way to its target
     every frame), so moving from one floor to the next cross-fades. */
  const glows = [0, 0, 0];
  const glowTargets = [0, 0, 0];
  const setHover = (level) => {
    hoverLevel = level;
    glowTargets.fill(0);
    if (level !== null && level >= 0 && level < 3) glowTargets[level] = 1;
  };
  const drawGlow = () => {
    clearGlow();
    if (mode !== 'building' || !filmLoaded || glows.every((g) => g === 0)) return;
    const box = stage.getBoundingClientRect();
    const at = orbitPlace();
    run(glowProgram, [(at.x / box.width) * 2 - 1, 1 - (at.y / box.height) * 2, (at.w / box.width) * 2, (at.h / box.height) * 2], { glows: [...glows] });
  };
  const sizeGlow = () => {
    const box = stage.getBoundingClientRect();
    glowGl.width = Math.round(box.width * ratio);
    glowGl.height = Math.round(box.height * ratio);
  };
  const readMask = () => takeFrame();
  const drawOrbit = () => { placeVideo(); sizeGlow(); };
  const showTip = (level, clientX, clientY) => {
    if (level === null) { tip.hidden = true; return; }
    const f = orbit.floors[level] || {};
    $('tip-number').textContent = f.number || '';
    $('tip-name').textContent = f.name || '';
    $('tip-meta').textContent = [f.beds && `${f.beds} beds`, f.baths && `${f.baths} baths`, f.area && `${f.area} m²`].filter(Boolean).join(' · ');
    $('tip-status').textContent = f.status || '';
    tip.hidden = false;
    const box = stage.getBoundingClientRect();
    tip.style.left = `${clientX - box.left}px`;
    tip.style.top = `${clientY - box.top}px`;
  };
  /* Every frame the film shows, playing, scrubbed or settling after a seek, is handed to the graphics card, so the mask
     read for the pointer is always the frame on screen (owner, 2026-12-03: it kept an old angle after a drag until the
     turn started again). */
  const onFrame = () => {
    if (mode === 'building') {
      takeFrame();
      if (pointer && !drag) {
        setHover(floorAt(pointer.x, pointer.y));
        showTip(hoverLevel, pointer.x, pointer.y);
      }
      drawGlow();
    }
    video.requestVideoFrameCallback(onFrame);
  };

  /* ---------- The turn, as the live orbit feels (2026-12-03, owner: "copy the feeling of the live site, like the ease
     into and out of the dragging and the animation of the highlight"):
     - a drag turns the house through the live site's damped controls (OrbitControls with damping, 0.05 of what is left
       each frame at 60 fps): it eases in behind the hand and coasts to a stop after letting go;
     - the slow turn stops while dragging, waits 4 s after it (ORBIT.resume), then picks up speed over 2 s (ORBIT.ease);
     - at full speed with nothing left to coast, the film simply plays; otherwise each screen frame sets its place. ---------- */
  const RESUME_MS = 4000;
  const EASE_SECONDS = 2;
  let filmTime = 0;
  let speed = 0; // film seconds per second of the slow turn, 0 to 1
  let pending = 0; // a drag's turn not yet made, in film seconds
  let last = performance.now();
  const play = () => { resumeAt = performance.now(); speed = 0; filmTime = video.currentTime; };
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (mode === 'building' && orbit) {
      speed = drag || now < resumeAt ? 0 : Math.min(1, speed + dt / EASE_SECONDS);
      const share = 1 - Math.pow(0.95, dt * 60);
      const step = pending * share;
      pending -= step;
      if (Math.abs(pending) < 1e-4) pending = 0;
      if (speed >= 1 && !pending && !drag) {
        if (video.paused) video.play().catch(() => {});
        filmTime = video.currentTime;
      } else {
        if (!video.paused) { video.pause(); filmTime = video.currentTime; }
        filmTime = wrapTime(filmTime + speed * dt + step);
        if (!video.seeking && Math.abs(video.currentTime - filmTime) > 0.25 / orbit.fps) video.currentTime = filmTime;
      }
      /* The glows fade toward their targets. */
      let moving = false;
      for (let i = 0; i < 3; i += 1) {
        if (glows[i] === glowTargets[i]) continue;
        glows[i] += (glowTargets[i] - glows[i]) * (1 - Math.pow(0.82, dt * 60));
        if (Math.abs(glows[i] - glowTargets[i]) < 0.01) glows[i] = glowTargets[i];
        moving = true;
      }
      if (moving) drawGlow();
    }
    requestAnimationFrame(loop);
  };

  /* Dragging (mouse or finger) turns the house; a press that does not move is a click on the floor under it. */
  still.addEventListener('pointerdown', (event) => {
    if (mode !== 'building') return;
    drag = { x: event.clientX, lastX: event.clientX, moved: false, id: event.pointerId };
    still.setPointerCapture(event.pointerId);
  });
  still.addEventListener('pointermove', (event) => {
    if (mode !== 'building' || !orbit) return;
    if (event.pointerType === 'mouse') pointer = { x: event.clientX, y: event.clientY };
    if (drag && event.pointerId === drag.id) {
      if (!drag.moved && Math.abs(event.clientX - drag.x) > 6) {
        drag.moved = true;
        app.classList.add('dragging');
        setHover(null);
        tip.hidden = true;
      }
      if (drag.moved) {
        /* As OrbitControls turns: a full turn for every screen-height of drag. Dragging right plays it forward, left back
           (the turn the owner chose, 2026-12-01). */
        const box = stage.getBoundingClientRect();
        pending += ((event.clientX - drag.lastX) / box.height) * duration();
        drag.lastX = event.clientX;
      }
      return;
    }
    /* Between the film's frames, the light follows the pointer at once. */
    if (pointer && filmLoaded) {
      setHover(floorAt(pointer.x, pointer.y));
      showTip(hoverLevel, pointer.x, pointer.y);
    }
  });
  const endDrag = (event) => {
    if (!drag) return;
    const press = drag;
    drag = null;
    app.classList.remove('dragging');
    if (!press.moved && event && event.type === 'pointerup') {
      /* A tap or click: the floor under it in the frame on screen opens; the turn carries on. */
      readMask();
      const level = floorAt(event.clientX, event.clientY);
      if (level !== null) enterPlan(level, [event.clientX - stage.getBoundingClientRect().left, event.clientY - stage.getBoundingClientRect().top]);
      return;
    }
    resumeAt = performance.now() + RESUME_MS;
  };
  still.addEventListener('pointerup', endDrag);
  still.addEventListener('pointercancel', endDrag);
  still.addEventListener('pointerleave', () => {
    pointer = null;
    if (mode === 'building') { setHover(null); tip.hidden = true; }
  });

  /* The floor list on the left (the live site's "Floor plans"). */
  const fillFloorIndex = () => {
    $('floor-index').replaceChildren(...plans.floors.map((f) => {
      const button = Object.assign(document.createElement('button'), { type: 'button' });
      button.append(Object.assign(document.createElement('b'), { textContent: f.number }), Object.assign(document.createElement('span'), { textContent: f.name }));
      button.addEventListener('click', () => enterPlan(f.level));
      button.addEventListener('pointerenter', () => setHover(f.level));
      button.addEventListener('pointerleave', () => setHover(null));
      return button;
    }));
  };

  /* ---------- The plans. ---------- */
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
  const tourStopOn = (level) => {
    if (!tour) return null;
    const keys = Object.keys(tour.rooms);
    const f = plans.floors.find((item) => item.level === level);
    const onFloor = keys.filter((key) => f.rooms.some((r) => r.stop === key));
    if (!onFloor.length) return null;
    return onFloor.includes(tour.start) ? tour.start : onFloor[0];
  };
  const drawPlan = async () => {
    if (mode !== 'floor' || !planFloor) return;
    const img = await planImage(planFloor);
    const at = placeOf(plans.width, plans.height, false);
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#0c1a17';
    pen.fillRect(0, 0, still.width, still.height);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    pen.drawImage(img, at.x, at.y, at.w, at.h);
    placePlan();
  };
  const toStage = ([u, v]) => {
    const at = placeOf(plans.width, plans.height, false);
    return [at.x + u * at.w, at.y + v * at.h];
  };
  const placePlan = () => {
    planRooms.forEach(({ room, shape, marker }) => {
      shape.setAttribute('points', room.outline.map((p) => toStage(p).map((n) => n.toFixed(1)).join(',')).join(' '));
      const [x, y] = toStage(room.button);
      marker.style.transform = `translate(${x - 6}px, ${y - 6}px)`;
    });
  };
  let hoverRoom = null;
  const hotRoom = (entry, on) => {
    if (on) hoverRoom = entry; else if (hoverRoom === entry) hoverRoom = null;
    entry.shape.classList.toggle('hot', on);
    entry.marker.classList.toggle('active', on);
  };
  let pickTimer = null;
  const pick = (entry) => {
    const same = pickTimer && pickTimer.entry === entry;
    if (pickTimer) clearTimeout(pickTimer.id);
    pickTimer = null;
    closeRoomCard();
    if (same) { goInto(entry); return; }
    pickTimer = { entry, id: setTimeout(() => { pickTimer = null; openRoomCard(entry); }, DOUBLE_CLICK) };
  };
  const buildPlan = (f) => {
    shapes.replaceChildren();
    markersBox.replaceChildren();
    hoverRoom = null;
    const spaces = [...(SITE.floors[f.level].rooms || []), ...(SITE.floors[f.level].spaces || [])];
    planRooms = f.rooms.map((room) => {
      const shape = document.createElementNS(SVG, 'polygon');
      const space = spaces.find((s) => s.name === room.name) || {};
      const walkable = room.stop && tour && tour.rooms[room.stop];
      const marker = Object.assign(document.createElement('button'), { type: 'button', className: `marker${walkable ? '' : ' photo'}` });
      marker.append(document.createElement('i'), Object.assign(document.createElement('span'), { textContent: room.name }));
      const entry = { room, space, shape, marker, walkable };
      [shape, marker].forEach((el) => {
        el.addEventListener('pointerenter', () => hotRoom(entry, true));
        el.addEventListener('pointerleave', () => hotRoom(entry, false));
        el.addEventListener('click', (event) => { event.stopPropagation(); pick(entry); });
      });
      shapes.append(shape);
      markersBox.append(marker);
      return entry;
    });
    placePlan();
  };
  const fillUnit = (f) => {
    $('unit-floors').replaceChildren(...plans.floors.map((item) => {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: item.name });
      button.setAttribute('aria-pressed', String(item.level === f.level));
      button.addEventListener('click', () => { if (item.level !== f.level) enterPlan(item.level); });
      return button;
    }));
    const start = tourStopOn(f.level);
    const go = $('plan-start');
    go.disabled = !start;
    go.textContent = start ? 'Walk through this floor' : 'Walkthrough of this floor coming soon';
  };
  async function enterPlan(level, at = null) {
    if (busy) return;
    busy = true;
    const f = plans.floors.find((item) => item.level === level);
    await planImage(f);
    /* From the orbit it pushes in toward the floor picked; up out of the walkthrough it pulls back, the plan settling
       round the room just left. */
    const leavingStop = mode === 'show' ? W.room : null;
    const stopRoom = leavingStop && f.rooms.find((r) => r.stop === leavingStop);
    const fly = leavingStop ? { dir: 'out', to: stopRoom ? toStage(stopRoom.button) : null } : { dir: 'in', from: at };
    await dissolve(async () => {
      video.pause();
      leaveTour();
      closeStill();
      closeRoomCard();
      tip.hidden = true;
      hoverLevel = null;
      drawGlow();
      planFloor = f;
      setMode('floor');
      buildPlan(f);
      fillUnit(f);
      $('unit').hidden = false;
      await drawPlan();
    }, fly);
    busy = false;
  }
  $('plan-start').addEventListener('click', () => { const start = planFloor && tourStopOn(planFloor.level); if (start) enterTour(start); });
  $('back-building').addEventListener('click', () => goOrbit());

  /* ---------- The room card (as the live site's): a click on a room; a double click goes straight in. ---------- */
  const card = { el: $('room-card'), target: null };
  function openRoomCard(entry) {
    if (mode !== 'floor') return;
    const { room, space, walkable } = entry;
    card.target = entry;
    $('room-card-tag').textContent = planFloor.name;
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
    hotRoom(entry, true);
  }
  function closeRoomCard() {
    if (card.el.hidden) return;
    card.el.hidden = true;
    if (card.target) hotRoom(card.target, false);
    card.target = null;
  }
  card.el.addEventListener('click', (event) => { if (!event.target.closest('button')) closeRoomCard(); });
  $('room-card-go').addEventListener('click', () => { const t = card.target; closeRoomCard(); if (t) goInto(t); });
  function goInto(entry) {
    if (entry.walkable) enterTour(entry.room.stop);
    else showPictures(entry.room);
  }

  /* ---------- Pictures: a stop's strip (bottom right) and the picture opened full screen, titled. ---------- */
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
  $('tour-still-back').addEventListener('click', closeStill);
  $('tour-still-image').addEventListener('click', closeStill);
  /* A room with no stop (here, or not made yet): its pictures, the first one open, as the live site's "See pictures". */
  function showPictures(room) {
    const list = (photos[`${planFloor.level}|${room.name}`] || []).map((file) => ({ file, title: `${planFloor.name} · ${room.name}` }));
    if (!list.length) return;
    inspecting = true;
    app.classList.add('inspecting');
    fillStrip(list);
    openStill(0);
  }

  /* ---------- The walkthrough, with each stop's pictures and detail dots. ---------- */
  const W = window.Walkthrough;
  async function enterTour(key) {
    if (busy) return;
    busy = true;
    /* Down into a room: it pushes in toward the room on the plan. */
    const onPlan = mode === 'floor' && planRooms.find((r) => r.room.stop === key);
    await dissolve(async () => {
      video.pause();
      closeRoomCard();
      closeStill();
      tip.hidden = true;
      $('unit').hidden = true;
      setMode('show');
      await W.enter(key);
    }, { dir: 'in', from: onPlan ? toStage(onPlan.room.button) : null });
    busy = false;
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
  /* The stair's ways off the first floor go to that floor's plan, while its stops are not made. */
  W.onWayOff = (spot) => {
    const level = /roof/i.test(spot.label) ? 2 : /ground/i.test(spot.label) ? 0 : null;
    if (level === null) return false;
    enterPlan(level);
    return true;
  };
  W.onDraw = (moving) => points.place(moving);

  /* The stop's detail dots, as tour-points.js: a dot each; pointed at, a gold line out to the corner of a box of text. */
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
      dots.forEach((dot) => {
        const at = !moving && W.toScreen({ yaw: dot.point.yaw, pitch: dot.point.pitch });
        const shown = !!at && Math.abs(at.x) < 0.94 && Math.abs(at.y) < 0.9;
        dot.el.hidden = !shown;
        if (shown) { dot.x = at.left; dot.y = at.top; dot.el.style.transform = `translate(${dot.x}px, ${dot.y}px)`; }
        if (!shown && open === dot) shut();
      });
      if (!open) return;
      const rect = stage.getBoundingClientRect();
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

  /* ---------- Back to the whole house. ---------- */
  async function goOrbit() {
    if (busy || mode === 'building') return;
    busy = true;
    await dissolve(async () => {
      leaveTour();
      closeStill();
      closeRoomCard();
      $('unit').hidden = true;
      planFloor = null;
      setMode('building');
      /* The plan's picture is cleared off the canvas, which lies over the film to take the pointer. */
      pen.setTransform(1, 0, 0, 1, 0, 0);
      pen.clearRect(0, 0, still.width, still.height);
      drawOrbit();
      play();
    }, { dir: 'out' });
    busy = false;
  }
  $('to-orbit').addEventListener('click', goOrbit);
  $('nav-orbit').addEventListener('click', goOrbit);
  $('start-walk').addEventListener('click', () => { if (tour) enterTour(tour.start); });

  /* Scrolling and keys, as on the live site (tour.js step; 2026-11-30, owner: "making every wheel control down to leave up
     to enter"): up steps in (the house to the floor pointed at, or the ground floor; a plan to the room pointed at, or the
     one picked, or the floor's first stop), down steps back out (a stop to its floor's plan, a plan to the house). */
  const atStage = (event) => { const b = stage.getBoundingClientRect(); return [event.clientX - b.left, event.clientY - b.top]; };
  const step = (direction, at = null) => {
    if (busy) return;
    if (mode === 'building') {
      if (direction < 0) return;
      const level = at ? floorAt(at[0] + stage.getBoundingClientRect().left, at[1] + stage.getBoundingClientRect().top) : hoverLevel;
      enterPlan(level ?? hoverLevel ?? 0, at);
    } else if (mode === 'floor') {
      if (direction < 0) { goOrbit(); return; }
      const entry = hoverRoom || card.target || planRooms.find((r) => r.walkable);
      if (!entry) return;
      if (pickTimer) { clearTimeout(pickTimer.id); pickTimer = null; }
      closeRoomCard();
      goInto(entry);
    } else if (mode === 'show' && direction < 0 && !W.busy) {
      const key = W.room;
      const f = plans.floors.find((item) => item.rooms.some((r) => r.stop === key));
      if (f) enterPlan(f.level);
    }
  };
  let wheelTotal = 0;
  let wheelUntil = 0;
  window.addEventListener('wheel', (event) => {
    if (event.target.closest && event.target.closest('.room-panel, dialog, .minimap')) return;
    if (!stillBox.hidden) return;
    const now = performance.now();
    if (busy || now < wheelUntil) { wheelTotal = 0; return; }
    wheelTotal += event.deltaY;
    if (Math.abs(wheelTotal) < 36) return;
    const direction = wheelTotal < 0 ? 1 : -1;
    wheelTotal = 0;
    wheelUntil = now + 950;
    step(direction, mode === 'building' ? atStage(event) : null);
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
    /* In the walkthrough the arrows look around (walkthrough.js). */
    if (mode === 'show') return;
    if (event.key === 'ArrowDown' || event.key === 'PageDown') step(1);
    if (event.key === 'ArrowUp' || event.key === 'PageUp') step(-1);
  });
  window.addEventListener('resize', () => { sizeCanvases(); if (mode === 'building') { drawOrbit(); drawGlow(); } else drawPlan(); });

  /* ---------- Questions (answers.js). ---------- */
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

  /* ---------- Book a visit (visit.js): reported as received only once this site's server has saved it. ---------- */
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

  /* ---------- Start: the orbit, once its pictures are in. ---------- */
  (async () => {
    try {
      [orbit, plans, photos, tour] = await Promise.all([loadData('orbit'), loadData('plans'), loadData('photos'), W.ready]);
      photos = photos || {};
      sizeCanvases();
      fillFloorIndex();
      /* The film starts once enough of it is in to play through; the loading bar follows what has arrived. */
      const fill = $('load-fill');
      video.src = orbit.video;
      const progress = () => { if (video.buffered.length && video.duration) fill.style.transform = `scaleX(${Math.min(1, video.buffered.end(video.buffered.length - 1) / video.duration)})`; };
      video.addEventListener('progress', progress);
      await new Promise((done) => {
        if (video.readyState >= 3) done();
        else { video.addEventListener('canplay', done, { once: true }); video.addEventListener('error', done, { once: true }); }
      });
      setMode('building');
      drawOrbit();
      $('loading').hidden = true;
      play();
      video.requestVideoFrameCallback(onFrame);
      requestAnimationFrame(loop);
    } catch (error) {
      $('loading').querySelector('p').textContent = `Could not start: ${error.message}`;
    }
  })();
})();
