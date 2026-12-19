/* The no render walkthrough of Wareef A28 (2026-12-01; first floor only for now, owner: "make only the first floor for now"), the player made for Bayt Al Bustan. The tour with no 3D at all. Every stop is one 360° picture (shots/<room>.jpg) and every move is a video (moves/<from>-to-<to>-<n>.mp4); tour.json says how they join. Swap any picture or video for another of the same kind and the walkthrough uses it.
   A stop's picture is shown through the same lens as the camera that made it, so dragging looks like turning your head, and a video's last frame lands exactly on the next stop's picture.
   Angles are in degrees. Yaw 0 looks along +z, and a larger yaw is further to the left. */
(() => {
  /* Lining up for a video (owner, 2026-12-01: "if the angle of the camera is too far from the starting angle of the transition make two moves, one to the preferred angle, another to the next room"): each move has one or two videos, made from the stop's own view and/or facing the way out. The view first turns to the nearest one's start, then it plays. A turn never jerks: its fastest point stays under PEAK degrees a second (owner's rule, under about 50-60°/s), the ends eased. */
  const PEAK = 55;
  const SOON_TURN = 0.5;              // seconds to face a way that is not built yet
  const TILT = 18;                    // degrees the visitor may look up or down from a stop's own view
  const POLE = 66;                    // no edge of the view goes nearer the top or bottom of the picture than this (stretched there)
  const ON_SCREEN = { x: 0.88, y: 0.8 };

  const stage = document.getElementById('tour');
  const canvas = document.getElementById('tour-view');
  const clipsBox = document.getElementById('tour-clips');
  const buttonsBox = document.getElementById('tour-buttons');
  const doorsBox = document.getElementById('tour-doors');
  const bottomBox = document.getElementById('tour-bottom');
  const caption = document.getElementById('tour-caption');
  const hint = document.getElementById('tour-hint');
  const loading = document.getElementById('tour-loading');

  const rad = (d) => (d * Math.PI) / 180;
  const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
  const ease = (t) => t * t * (3 - 2 * t);
  const frame = window.SiteFrame || (() => new Promise((done) => requestAnimationFrame(done)));

  let tour = null;
  let room = null;
  const view = { yaw: 0, pitch: 0, fov: 56 };
  let busy = false;
  /* The move under way, for the minimap (minimap.js): the link and its video while it plays, so the dot can travel. */
  let motion = null;

  /* ---------- The picture: a stop's panorama seen through a normal lens, no 3D scene.
     Served, it is drawn with WebGL. Opened straight from the folder, browsers will not let WebGL use pictures on disk, so it is drawn on a plain 2D canvas instead, as a fine mesh of triangles: the same view, a little slower. ---------- */
  const fromFile = location.protocol === 'file:';
  const gl = fromFile ? null : canvas.getContext('webgl', { antialias: false, alpha: false, preserveDrawingBuffer: false });
  const pen = gl ? null : canvas.getContext('2d');
  if (!gl && !pen) {
    loading.textContent = 'This browser cannot show the walkthrough.';
    return;
  }
  let u = null;
  const setupGL = () => {
    const shader = (type, source) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      return s;
    };
    const program = gl.createProgram();
    gl.attachShader(program, shader(gl.VERTEX_SHADER, 'attribute vec2 p; varying vec2 ndc; void main() { ndc = p; gl_Position = vec4(p, 0.0, 1.0); }'));
    gl.attachShader(program, shader(gl.FRAGMENT_SHADER, `
      precision highp float;
      varying vec2 ndc;
      uniform sampler2D pano;
      uniform vec3 forward, right, up;
      uniform vec2 lens;
      uniform vec2 range; // the yaw at the picture's left edge and the angle it spans, in radians
      const float PI = 3.14159265358979;
      void main() {
        vec3 d = normalize(forward + ndc.x * lens.x * right + ndc.y * lens.y * up);
        float yaw = atan(d.x, d.z);
        float pitch = asin(clamp(d.y, -1.0, 1.0));
        float across = mod(range.x - yaw, 2.0 * PI) / range.y;
        gl_FragColor = texture2D(pano, vec2(across, 0.5 + pitch / PI));
      }`));
    gl.linkProgram(program);
    gl.useProgram(program);
    const quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const where = gl.getAttribLocation(program, 'p');
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, 2, gl.FLOAT, false, 0, 0);
    const uniform = (name) => gl.getUniformLocation(program, name);
    u = { forward: uniform('forward'), right: uniform('right'), up: uniform('up'), lens: uniform('lens'), range: uniform('range') };
  };
  if (gl) setupGL();
  /* The graphics card's context lost (a driver reset, a phone under memory pressure; PERFORMANCE PHASE 01): kept
     restorable, and on its return the program is built again and the pictures on the card are made again from the
     files still in memory, the current stop's first. */
  let glLost = false;
  canvas.addEventListener('webglcontextlost', (event) => { event.preventDefault(); glLost = true; });
  canvas.addEventListener('webglcontextrestored', () => {
    glLost = false;
    setupGL();
    pictures.clear();
    pictureNeed.clear();
    flatTexture.texture = null;
    if (room) loadPicture(room).then((p) => { shown = p; redraw(); }).catch(() => {});
  });
  /* What part of the full circle a stop's picture covers: from its left edge, going right. A picture with no range covers the whole 360°, its middle looking along +z. */
  const rangeOf = (key) => tour.rooms[key].range || { left: 180, width: 360 };
  /* A phone (2026-12-14, owner: "the phone version has a broken panoram that lags"): its 360 pictures go to the graphics
     card at 4096 x 2048 at most (an 8192 x 4096 one is 100+ MB there, and several at once overran a phone's memory, so
     pictures came up broken), and only 3 are kept there at a time (8 on a computer or tablet). */
  const PHONE = !!(window.SiteTouch && SiteTouch.small);
  const TOUCH = !!(window.SiteTouch && SiteTouch.touch);
  const maxSize = Math.min(gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 8192, PHONE ? 4096 : Infinity);
  const ON_CARD = PHONE ? 3 : 8;

  /* The camera's axes for a view, the same way the 3D camera's lookAt builds them. */
  const axes = ({ yaw, pitch }) => {
    const y = rad(yaw);
    const p = rad(pitch);
    const f = [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)];
    const r = [-Math.cos(y), 0, Math.sin(y)];
    const up = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
    return { f, r, up };
  };
  const lensOf = (fov) => {
    const t = Math.tan(rad(fov) / 2);
    return [t * (canvas.width / canvas.height), t];
  };

  /* ---------- What may come next, loaded while the visitor looks (owner, 2026-12-05: "make the process of loading
     potential next steps in the meantime"). Files are fetched once and kept in memory (the 360 pictures, about 1 MB each,
     and the move films). A picture is decoded off the page's thread (createImageBitmap) and handed to the graphics card a
     strip at a time, one strip a frame, so the view on screen never stalls; one needed now goes up whole. The work
     waits while anything moves and runs one piece at a time. ---------- */
  const files = new Map();
  /* sizes and last use of the files held (PERFORMANCE PHASE 01: the cap and eviction in keepAll below) */
  const fileSizes = new Map();
  const fileUsed = new Map();
  const fileOf = (url) => {
    fileUsed.set(url, performance.now());
    if (!files.has(url)) {
      const promise = fetch(url).then((r) => { if (!r.ok) throw new Error(`${url}: ${r.status}`); return r.blob(); });
      promise.then((blob) => { if (files.get(url) === promise) fileSizes.set(url, blob.size); }, () => { if (files.get(url) === promise) files.delete(url); });
      files.set(url, promise);
    }
    return files.get(url);
  };
  const fileUrls = new Map();
  const fileUrlOf = async (url) => {
    fileUsed.set(url, performance.now());
    if (!fileUrls.has(url)) {
      const blob = await fileOf(url);
      if (!fileUrls.has(url)) fileUrls.set(url, URL.createObjectURL(blob));
    }
    return fileUrls.get(url);
  };
  const ahead = { jobs: [], running: false };
  /* held: set by app.js while one of its films plays (a flight, a floor switch), so no quiet loading competes with it
     (2026-12-10, smoothness: the flight out of a floor dropped about 40 of its 153 frames). */
  let held = false;
  /* Phones and tablets (2026-12-14, owner: "the lag persists on some images"): nothing is prepared while a finger turns
     the view, so the stops with many ways out (each readying its neighbours) turn as smoothly as the rest. */
  const turning = () => TOUCH && stage.classList.contains('dragging');
  const quietFrame = async () => { do { await frame(); } while (busy || held || turning()); };
  const runAhead = async () => {
    if (ahead.running) return;
    ahead.running = true;
    while (ahead.jobs.length) {
      await quietFrame();
      await frame();
      const job = ahead.jobs.shift();
      try { await job(); } catch (error) { /* a file that will not load is simply loaded when asked for */ }
    }
    ahead.running = false;
  };
  const planAhead = (jobs) => {
    ahead.jobs = jobs;
    runAhead();
  };

  /* ---------- Rooms ahead, in guided order, within a cap (PERFORMANCE PHASE 01, owner 12-19 chose "Follow the new
     brief": "Avoid downloading all room panoramas upfront ... Implement bounded caching and eviction"). This replaces
     "keep everything" (2026-12-12), which fetched the whole house (~90 MB of pictures and films, 240 files) right after
     the opening. Now only the stop the visitor is at and the next AHEAD_STOPS stops of the guided tour are fetched (each
     with its 360 picture, the move films arriving there and its stills), one file at a time, only while nothing moves
     and nothing nearer is waiting (prepareNext's jobs go first). It runs again at every arrival. Files outside that
     window and away from the current stop are let go, least recently used first, once the files held pass FILE_BUDGET
     (their blob addresses revoked); one let go is simply fetched again if it is needed (the browser's cache usually
     still has it). ---------- */
  const AHEAD_STOPS = PHONE ? 2 : TOUCH ? 3 : 4;
  /* (window.SITE_FILE_BUDGET_MB overrides it, for testing the eviction) */
  const FILE_BUDGET = (window.SITE_FILE_BUDGET_MB || (PHONE ? 60 : TOUCH ? 100 : 160)) * 1e6;
  const keeper = { gen: 0, running: false, done: false, held: new Map(), window: new Set() };
  const guidedOrder = () => {
    const order = [];
    const g = window.SiteGuide;
    ((g && g.stops) || []).forEach((key) => tour.rooms[key] && !order.includes(key) && order.push(key));
    for (let i = 0, queue = [tour.start, ...order]; i < queue.length; i += 1) {
      const key = queue[i];
      if (!tour.rooms[key]) continue;
      if (!order.includes(key)) order.push(key);
      tour.links.forEach((link) => { if (link.from === key && !queue.includes(link.to)) queue.push(link.to); });
    }
    Object.keys(tour.rooms).forEach((key) => !order.includes(key) && order.push(key));
    return order;
  };
  const windowOf = (from) => {
    const order = guidedOrder();
    const i = Math.max(0, order.indexOf(from));
    const stops = order.slice(i, i + AHEAD_STOPS + 1);
    const blobs = [];
    const stills = [];
    stops.forEach((key, j) => {
      const stop = tour.rooms[key];
      const real = realOf(key);
      blobs.push(real ? real.image : stop.image);
      const prev = j ? stops[j - 1] : null;
      tour.links.forEach((link) => { if (link.to === key && link.from === prev) (link.clips || []).forEach((clip) => clip && clip.file && blobs.push(clip.file)); });
      (stop.pictures || []).forEach((p) => p && p.file && stills.push(p.file));
    });
    return { blobs: [...new Set(blobs.filter(Boolean))], stills: [...new Set(stills)] };
  };
  /* The files the current stop needs or leads to, never let go. */
  const protectedFiles = () => {
    const keep = new Set(keeper.window);
    videos.forEach((video, file) => keep.add(file));
    if (room && tour.rooms[room]) {
      const real = realOf(room);
      keep.add(real ? real.image : tour.rooms[room].image);
      tour.links.forEach((link) => {
        if (link.from !== room && link.to !== room) return;
        (link.clips || []).forEach((clip) => clip && clip.file && keep.add(clip.file));
        const other = link.from === room ? link.to : link.from;
        const r2 = realOf(other);
        if (tour.rooms[other]) keep.add(r2 ? r2.image : tour.rooms[other].image);
      });
    }
    return keep;
  };
  const heldBytes = () => { let n = 0; fileSizes.forEach((v) => { n += v; }); return n; };
  const evictFiles = () => {
    if (heldBytes() <= FILE_BUDGET) return;
    const keep = protectedFiles();
    const old = [...fileSizes.keys()].filter((url) => !keep.has(url)).sort((a, b) => (fileUsed.get(a) || 0) - (fileUsed.get(b) || 0));
    for (const url of old) {
      if (heldBytes() <= FILE_BUDGET) break;
      files.delete(url);
      fileSizes.delete(url);
      fileUsed.delete(url);
      const u = fileUrls.get(url);
      if (u) { URL.revokeObjectURL(u); fileUrls.delete(url); }
    }
  };
  const keepAll = async () => {
    const gen = ++keeper.gen;
    keeper.running = true;
    keeper.done = false;
    try {
      await Walkthrough.ready;
      const g = window.SiteGuide;
      const from = room || ((g && g.stops && g.stops.find((k) => tour.rooms[k])) || tour.start);
      const { blobs, stills } = windowOf(from);
      keeper.window = new Set(blobs);
      /* stills outside the window are let go (the browser's cache still has them) */
      [...keeper.held.keys()].forEach((url) => { if (!stills.includes(url)) keeper.held.delete(url); });
      for (const url of blobs) {
        if (gen !== keeper.gen) return;
        if (files.has(url)) { fileUsed.set(url, performance.now()); continue; }
        while (ahead.running || ahead.jobs.length) await frame();
        await quietFrame();
        if (gen !== keeper.gen) return;
        try { await fileUrlOf(url); } catch (error) { /* a file that will not load is simply loaded when asked for */ }
      }
      for (const url of stills) {
        if (gen !== keeper.gen) return;
        if (keeper.held.has(url)) continue;
        await quietFrame();
        /* Held, not decoded: drawn the moment an <img> asks for it. */
        const img = new Image();
        img.src = url;
        keeper.held.set(url, img);
        await new Promise((done) => { img.onload = img.onerror = done; });
      }
      evictFiles();
      if (gen === keeper.gen) keeper.done = true;
    } finally {
      if (gen === keeper.gen) keeper.running = false;
    }
  };

  /* Pictures, loaded once and kept (a few at a time). Any size works: it is fitted to what the device can show. */
  const pictures = new Map();
  const pictureNeed = new Map();
  const PICTURE_STRIP = 128;
  const NEED_STRIP = 256;
  /* The photoreal switch (2026-12-07, owner: "apply the rendered photoreal panoramas in the rendered site just a switch
     nothing more"): the four finished path-traced panoramas (Panorama Render\renders\<stop>-final.jpg, copied to photoreal\)
     in place of the stop's own picture. Each was made level from the stop's eye, centred on the direction eye -> look
     (Panorama Render\js\stops.js), with yaw falling to the right as here, so its left edge is that direction + 180°. */
  const REAL_CAMERAS = {
    /* Dining and outside left out (2026-12-18): the photoreal ground floor set from the owner's email now is their own
       picture (tour.json, photoreal: true), made from the stop's own view so its moves join it. */
    roofterrace: { eye: [2.0, 8.53, 5.7], look: [-1.6, 7.9, 9.9] },
  };
  /* On by default (2026-12-09, owner: "make the photo real the default option"); the switch turns it off. */
  let photoreal = true;
  const realOf = (key) => {
    const cam = photoreal && REAL_CAMERAS[key];
    if (!cam) return null;
    const centre = (Math.atan2(cam.look[0] - cam.eye[0], cam.look[2] - cam.eye[2]) * 180) / Math.PI;
    return { id: `${key}~real`, image: `photoreal/${key}.jpg`, range: { left: centre + 180, width: 360 } };
  };
  const loadPicture = (stopKey, quiet = false) => {
    const real = realOf(stopKey);
    const key = real ? real.id : stopKey;
    const imageOf = () => (real ? real.image : tour.rooms[stopKey].image);
    const rangeOf = () => (real ? real.range : tour.rooms[stopKey].range || { left: 180, width: 360 });
    if (!quiet) pictureNeed.set(key, true);
    if (pictures.has(key)) return pictures.get(key);
    if (quiet) pictureNeed.set(key, false);
    /* A phone takes the plain way below (picture -> canvas at 4096 x 2048 -> graphics card, flipped by WebGL itself): the
       banded upload relies on createImageBitmap flipping each band, which not every phone browser does, and a band laid
       the wrong way up shows as a broken, striped panorama (2026-12-14). */
    const promise = gl && window.createImageBitmap && !TOUCH ? (async () => {
      const blob = await fileOf(imageOf());
      /* Not flipped whole here (2026-12-10, smoothness: flipping a whole 8192 x 4096 picture held the page ~150 ms for each
         picture readied on a plan); each band is flipped as it is cut, below. */
      const options = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
      let bmp = await createImageBitmap(blob, options);
      const full = rangeOf(key).width >= 360;
      const pow = (n) => 2 ** Math.round(Math.log2(n));
      const fit = Math.min(1, maxSize / bmp.width, maxSize / bmp.height);
      const w = full ? Math.min(maxSize, pow(bmp.width)) : Math.round(bmp.width * fit);
      const h = full ? Math.min(maxSize / 2, w / 2) : Math.round(bmp.height * fit);
      if (bmp.width !== w || bmp.height !== h) {
        const sized = await createImageBitmap(bmp, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        bmp.close();
        bmp = sized;
      }
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      /* Handed to the graphics card in bands, never whole (2026-12-10, smoothness: measured on this laptop, a whole
         8192 x 4096 picture at once stopped the page for 250-450 ms, and the old strips' first copy through a 2D canvas
         135-445 ms; a band cut off the picture (off the page's thread) goes up in about 10 ms per 128 rows). Needed now:
         NEED_STRIP rows a frame; otherwise PICTURE_STRIP rows a frame, only while nothing moves. */
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
      for (let y = 0; y < h;) {
        const needed = () => !quiet || pictureNeed.get(key);
        if (!needed()) do { await frame(); } while ((busy || held) && !needed());
        const rows = Math.min(needed() ? NEED_STRIP : PICTURE_STRIP, h - y);
        /* Rows y.. of the picture (top down), flipped, go to the card's rows counted from the bottom, as before. */
        const band = await createImageBitmap(bmp, 0, y, w, rows, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, h - y - rows, gl.RGB, gl.UNSIGNED_BYTE, band);
        band.close();
        y += rows;
        if (y < h && needed()) await frame();
      }
      bmp.close();
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, full ? gl.REPEAT : gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      const span = rangeOf(key);
      return { texture, range: [rad(span.left), rad(span.width)] };
    })() : new Promise((done, fail) => {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        if (!gl) {
          const span = rangeOf(key);
          done({ img, width: img.naturalWidth, height: img.naturalHeight, full: span.width >= 360, range: [rad(span.left), rad(span.width)] });
          return;
        }
        /* A full circle has to wrap round, which WebGL does only at power-of-two sizes; a part of one is used at its own size. Old phones take 4096 at most. */
        const full = rangeOf(key).width >= 360;
        const pow = (n) => 2 ** Math.round(Math.log2(n));
        const fit = Math.min(1, maxSize / img.naturalWidth, maxSize / img.naturalHeight);
        const w = full ? Math.min(maxSize, pow(img.naturalWidth)) : Math.round(img.naturalWidth * fit);
        const h = full ? Math.min(maxSize / 2, w / 2) : Math.round(img.naturalHeight * fit);
        /* A picture is drawn onto a canvas only when it has to be made smaller, and that canvas is let go straight after
           (2026-12-14, owner: "on my iphone the drag doesnt work anymore" after every picture went through a 4096 x 2048
           canvas: iPhones allow only so much canvas memory in a page). */
        let source = img;
        if (img.naturalWidth !== w || img.naturalHeight !== h) {
          source = Object.assign(document.createElement('canvas'), { width: w, height: h });
          source.getContext('2d').drawImage(img, 0, 0, w, h);
        }
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
        if (source !== img) { source.width = 0; source.height = 0; }
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, full ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const span = rangeOf(key);
        done({ texture, range: [rad(span.left), rad(span.width)] });
      };
      img.onerror = () => fail(new Error(`Missing picture ${imageOf()}`));
      /* From the copy kept in memory (fileUrlOf), so a picture already fetched is not fetched again. */
      if (gl) fileUrlOf(imageOf()).then((u) => { img.src = u; }, () => { img.src = imageOf(); });
      else img.src = imageOf();
    });
    pictures.set(key, promise);
    promise.catch(() => { if (pictures.get(key) === promise) pictures.delete(key); });
    /* Keeps the stop's own picture and those of the stops it leads to on the graphics card (8 at most); older ones are
       let go (their files stay in memory, so one comes back without fetching). */
    const idOf = (k) => (realOf(k) ? realOf(k).id : k);
    const keep = new Set([idOf(room), key, ...(tour && room ? tour.links.filter((link) => link.from === room).map((link) => idOf(link.to)) : [])]);
    for (const old of [...pictures.keys()]) {
      if (pictures.size <= ON_CARD) break;
      if (keep.has(old)) continue;
      pictures.get(old).then((p) => { if (gl && p.texture) gl.deleteTexture(p.texture); }).catch(() => {});
      pictures.delete(old);
      pictureNeed.delete(old);
    }
    return promise;
  };

  let shown = null;
  let drawQueued = false;
  /* The 2D way: the screen cut into a grid of triangles; each corner is looked up in the panorama exactly as WebGL would, and each triangle's piece of the picture is stretched onto it. */
  /* While dragging, a coarser grid keeps it smooth; the fine one is drawn again as soon as the drag ends. */
  const FINE = [24, 14];
  const COARSE = [12, 7];
  let GRID = FINE;
  const triangle = (picture, p0, p1, p2) => {
    const cx = (p0.dx + p1.dx + p2.dx) / 3;
    const cy = (p0.dy + p1.dy + p2.dy) / 3;
    /* Each triangle is grown by under a pixel so no hairline gaps show between them. */
    const grow = (p) => {
      const vx = p.dx - cx;
      const vy = p.dy - cy;
      const l = Math.hypot(vx, vy) || 1;
      return [p.dx + (vx / l) * 0.7, p.dy + (vy / l) * 0.7];
    };
    const [x0, y0, x1, y1, x2, y2] = [p0.sx, p0.sy, p1.sx, p1.sy, p2.sx, p2.sy];
    const det = x0 * (y1 - y2) + x1 * (y2 - y0) + x2 * (y0 - y1);
    if (Math.abs(det) < 1e-9) return;
    const solve = (a0, a1, a2) => [
      (a0 * (y1 - y2) + a1 * (y2 - y0) + a2 * (y0 - y1)) / det,
      (a0 * (x2 - x1) + a1 * (x0 - x2) + a2 * (x1 - x0)) / det,
      (a0 * (x1 * y2 - x2 * y1) + a1 * (x2 * y0 - x0 * y2) + a2 * (x0 * y1 - x1 * y0)) / det,
    ];
    const [a, c, e] = solve(p0.dx, p1.dx, p2.dx);
    const [b, d, f] = solve(p0.dy, p1.dy, p2.dy);
    pen.save();
    pen.beginPath();
    pen.moveTo(...grow(p0));
    pen.lineTo(...grow(p1));
    pen.lineTo(...grow(p2));
    pen.closePath();
    pen.clip();
    pen.setTransform(a, b, c, d, e, f);
    /* Only the part of the picture the triangle needs; a full circle carries on past its right edge from its left. */
    const left = Math.floor(Math.min(x0, x1, x2)) - 2;
    const right = Math.ceil(Math.max(x0, x1, x2)) + 2;
    const top = Math.max(0, Math.floor(Math.min(y0, y1, y2)) - 2);
    const bottom = Math.min(picture.height, Math.ceil(Math.max(y0, y1, y2)) + 2);
    const piece = (from, to, shift) => {
      const sx = Math.max(0, from);
      const ex = Math.min(picture.width, to);
      if (ex > sx && bottom > top) pen.drawImage(picture.img, sx, top, ex - sx, bottom - top, sx + shift, top, ex - sx, bottom - top);
    };
    piece(left, right, 0);
    if (picture.full && right > picture.width) piece(left - picture.width, right - picture.width, picture.width);
    if (picture.full && left < 0) piece(left + picture.width, right + picture.width, -picture.width);
    pen.restore();
  };
  const drawFlat = () => {
    const { f, r, up } = axes(view);
    const [lx, ly] = lensOf(view.fov);
    const W = canvas.width;
    const H = canvas.height;
    const [leftYaw, span] = shown.range;
    GRID = stage.classList.contains('dragging') ? COARSE : FINE;
    const corners = [];
    for (let j = 0; j <= GRID[1]; j += 1) {
      for (let i = 0; i <= GRID[0]; i += 1) {
        const x = -1 + (2 * i) / GRID[0];
        const y = 1 - (2 * j) / GRID[1];
        const d = [f[0] + x * lx * r[0] + y * ly * up[0], f[1] + x * lx * r[1] + y * ly * up[1], f[2] + x * lx * r[2] + y * ly * up[2]];
        const yaw = Math.atan2(d[0], d[2]);
        const pitch = Math.asin(d[1] / Math.hypot(d[0], d[1], d[2]));
        const across = ((((leftYaw - yaw) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) / span;
        corners.push({ dx: ((x + 1) / 2) * W, dy: ((1 - y) / 2) * H, sx: across * shown.width, sy: (0.5 - pitch / Math.PI) * shown.height });
      }
    }
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#111';
    pen.fillRect(0, 0, W, H);
    const at = (i, j) => corners[j * (GRID[0] + 1) + i];
    for (let j = 0; j < GRID[1]; j += 1) {
      for (let i = 0; i < GRID[0]; i += 1) {
        let cell = [at(i, j), at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)];
        /* A cell across the seam of a full circle keeps its corners together. */
        const xs = cell.map((p) => p.sx);
        if (shown.full && Math.max(...xs) - Math.min(...xs) > shown.width / 2) {
          cell = cell.map((p) => (p.sx < shown.width / 2 ? { ...p, sx: p.sx + shown.width } : p));
        }
        triangle(shown, cell[0], cell[1], cell[2]);
        triangle(shown, cell[1], cell[3], cell[2]);
      }
    }
  };

  const draw = () => {
    drawQueued = false;
    if (!shown || glLost) return;
    if (!gl) {
      drawFlat();
      placeButtons();
      return;
    }
    const { f, r, up } = axes(view);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.bindTexture(gl.TEXTURE_2D, shown.texture);
    gl.uniform2fv(u.range, shown.range);
    gl.uniform3fv(u.forward, f);
    gl.uniform3fv(u.right, r);
    gl.uniform3fv(u.up, up);
    gl.uniform2fv(u.lens, lensOf(view.fov));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    placeButtons();
  };
  const redraw = () => {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(draw);
  };

  /* ---------- Where a point in the picture lands on the screen (the picture fills the screen, cropped like the videos). ---------- */
  const cover = () => {
    const W = stage.clientWidth;
    const H = stage.clientHeight;
    const aspect = canvas.width / canvas.height;
    const width = Math.max(W, H * aspect);
    const height = width / aspect;
    return { W, H, width, height, left: (W - width) / 2, top: (H - height) / 2 };
  };
  const toScreen = (target) => {
    const t = axes(target);
    const { f, r, up } = axes(view);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const z = dot(t.f, f);
    if (z <= 0.05) return null;
    const [lx, ly] = lensOf(view.fov);
    const x = dot(t.f, r) / z / lx;
    const y = dot(t.f, up) / z / ly;
    const box = cover();
    return { x, y, left: box.left + ((x + 1) / 2) * box.width, top: box.top + ((1 - y) / 2) * box.height, box };
  };

  /* ---------- Ways on: the whole doorway is the button. It lights up gold when pointed at, like a floor in the house view, and a small quiet label names where it goes. Each shows only while its place is in view. ---------- */
  const SVG = 'http://www.w3.org/2000/svg';
  let buttons = [];
  /* The middle of a doorway, for its label: the average of its corners' directions. */
  const middleOf = (outline) => {
    const sum = [0, 0, 0];
    outline.forEach(([yaw, pitch]) => axes({ yaw, pitch }).f.forEach((v, i) => { sum[i] += v; }));
    return { yaw: (Math.atan2(sum[0], sum[2]) * 180) / Math.PI, pitch: (Math.atan2(sum[1], Math.hypot(sum[0], sum[2])) * 180) / Math.PI };
  };
  /* The switch, shown only at the stops that have a photoreal panorama. */
  const realButton = Object.assign(document.createElement('button'), { type: 'button', className: 'photoreal-switch', textContent: 'Photoreal', hidden: true });
  realButton.setAttribute('aria-pressed', 'true');
  stage.append(realButton);
  /* Only once the panoramas are in the site's photoreal\ folder. */
  let realReady = false;
  /* (The site's server answers no HEAD request, so one picture is fetched whole; it is kept for when it is shown.) */
  /* (PERFORMANCE PHASE 01: checked once the visit has started, not while the start screen loads: it is 0.66 MB) */
  const checkReal = () => fileOf('photoreal/roofterrace.jpg').then(() => { realReady = true; if (room && !busy) placeButtons(); }).catch(() => {});
  if (window.SiteStarted) setTimeout(checkReal, 0); else window.addEventListener('site-start', checkReal, { once: true });
  realButton.addEventListener('pointerdown', (event) => event.stopPropagation());
  realButton.addEventListener('click', async (event) => {
    event.stopPropagation();
    if (busy || !room) return;
    photoreal = !photoreal;
    realButton.setAttribute('aria-pressed', String(photoreal));
    const key = room;
    const picture = await loadPicture(key);
    if (room === key && !busy) { shown = picture; draw(); }
  });
  const placeButtons = () => {
    realButton.hidden = !realReady || busy || !room || !REAL_CAMERAS[room];
    if (window.Walkthrough && window.Walkthrough.onDraw) window.Walkthrough.onDraw(busy);
    doorsBox.classList.toggle('hidden', busy);
    /* The live site's way (money-tour.js placeButtons): each doorway's corners in the model, projected through the stop's
       own camera as the view is turned (2026-12-05, owner: the node buttons' highlights rendered live). */
    const live3d = !busy && window.Live3D && tour.rooms[room] && tour.rooms[room].eye;
    if (live3d) Live3D.setStopCamera(tour.rooms[room].eye, view.yaw, view.pitch, view.fov, canvas.width / canvas.height);
    const box3d = live3d ? cover() : null;
    const onStage = (ndc) => ndc.map(([x, y]) => [box3d.left + ((x + 1) / 2) * box3d.width, box3d.top + ((1 - y) / 2) * box3d.height]);
    buttons.forEach((way) => {
      const { element, target, group, outline } = way;
      if (group) {
        let screen = null;
        if (busy) screen = null;
        else if (live3d && way.corners) { const ndc = Live3D.projectStop(way.corners); screen = ndc && onStage(ndc); }
        else {
          const corners = outline.map(([yaw, pitch]) => toScreen({ yaw, pitch }));
          screen = corners.every(Boolean) ? corners.map((c) => [c.left, c.top]) : null;
        }
        const shown = !!screen;
        way.screen = screen;
        group.toggleAttribute('hidden', !shown);
        if (shown) {
          const points = way.screen.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
          if (group.dataset.points !== points) {
            group.dataset.points = points;
            group.querySelectorAll('polygon').forEach((shape) => shape.setAttribute('points', points));
          }
        }
      }
      const at = toScreen(target);
      const visible = !busy && at && Math.abs(at.x) < ON_SCREEN.x && Math.abs(at.y) < ON_SCREEN.y && at.left > 12 && at.left < at.box.W - 12 && at.top > 12 && at.top < at.box.H - 12;
      element.hidden = !visible;
      if (visible) {
        element.style.left = `${at.left}px`;
        element.style.top = `${at.top}px`;
      }
    });
    /* Buttons never sit on each other (2026-12-17, owner: "two overlapping buttons ... make sure that never happens"):
       a button that would cover one already placed moves just above or below it, the nearest free place. */
    const placed = [];
    /* Nor under the screen's own controls (owner 12-19: "make sure the ui doesnt over lap with the elements in the model"):
       the player bar, the minimap and the room's top row count as placed already. */
    const origin = buttonsBox.getBoundingClientRect();
    document.querySelectorAll('.wx-bar-room, .minimap, .wx-roomtop-row, .wx-roomname').forEach((node) => {
      if (node.hidden || !node.offsetParent && getComputedStyle(node).position !== 'fixed') return;
      const r = node.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) return;
      placed.push({ x: r.left + r.width / 2 - origin.left, y: r.top + r.height / 2 - origin.top, w: r.width, h: r.height, fixed: true });
    });
    buttons.filter((way) => !way.element.hidden).sort((a, b) => parseFloat(a.element.style.top) - parseFloat(b.element.style.top)).forEach((way) => {
      const el = way.element;
      const x = parseFloat(el.style.left);
      const y0 = parseFloat(el.style.top);
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      const hits = (y) => placed.some((r) => Math.abs(r.x - x) * 2 < r.w + w + 8 && Math.abs(r.y - y) * 2 < r.h + h + 8);
      let y = y0;
      for (let k = 1; hits(y) && k < 8; k += 1) {
        const step = Math.ceil(k / 2) * (h + 8) * (k % 2 ? -1 : 1);
        y = y0 + step;
      }
      if (hits(y)) { el.hidden = true; return; }
      if (y !== y0) el.style.top = `${y}px`;
      placed.push({ x, y, w, h });
    });
    if (hotWay && !hotWay.screen && hotWay.element.hidden) setHot(null);
  };
  /* As the live site's (money-tour.js): at a stop each way is a dot (.tour-door) and its doorway (.tour-way), which fills
     with a soft gold fog under a faint edge while pointed at; the name shows in a box once the pointer has rested there
     for half a second (live.css). The doorway takes no pointer of its own: the stop's picture finds the way under the
     pointer, so a drag that starts on a doorway still turns the view. A way with no door leaf is a soft cloud. */
  let hotWay = null;
  const setHot = (way) => {
    if (hotWay === way) return;
    if (hotWay) { hotWay.element.classList.remove('is-hot'); if (hotWay.group) hotWay.group.classList.remove('is-hot'); }
    hotWay = way;
    if (way) { way.element.classList.add('is-hot'); if (way.group) way.group.classList.add('is-hot'); }
  };
  const areaOf = (points) => Math.abs(points.reduce((sum, [x, y], i) => { const [nx, ny] = points[(i + 1) % points.length]; return sum + x * ny - nx * y; }, 0)) / 2;
  /* The way under a point of the stop (where one doorway is seen through another, the smaller on screen). */
  const wayAt = (x, y) => buttons.filter((way) => {
    const points = way.screen;
    if (!points) return false;
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i, i += 1) {
      const [xi, yi] = points[i];
      const [xj, yj] = points[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }).sort((a, b) => areaOf(a.screen) - areaOf(b.screen))[0] || null;
  /* The stair's ways off this floor carry the live site's names: down to Family Living, up to the Roof Majlis. */
  const LIVE_NAMES = { 'ground floor': 'Family Living', roof: 'Roof Majlis' };
  const addWay = ({ label, outline: given, button, soon, act, bottom, soft, corners, dot }) => {
    /* A soft patch is a fixed area round its button (16° by 20°): the live site's 1.6 m patch, near the eye. */
    const outline = soft && button ? [[button.yaw + 8, button.pitch + 10], [button.yaw - 8, button.pitch + 10], [button.yaw - 8, button.pitch - 10], [button.yaw + 8, button.pitch - 10]] : given;
    const name = LIVE_NAMES[label.toLowerCase()] || label;
    const element = Object.assign(document.createElement('button'), { type: 'button', className: `tour-door${soon ? ' is-soon' : ''}` });
    element.addEventListener('click', (event) => { event.stopPropagation(); window.dispatchEvent(new CustomEvent('walk-door')); act(); });
    element.addEventListener('pointerdown', (event) => event.stopPropagation());
    if (bottom || !outline) {
      /* A way behind the stop's view sits in the bottom row with its name, as the live site's way outside. */
      element.classList.add('is-behind');
      element.textContent = name;
      bottomBox.append(element);
      return;
    }
    element.setAttribute('aria-label', name);
    element.append(Object.assign(document.createElement('span'), { className: 'tour-door-name', textContent: name }));
    const group = document.createElementNS(SVG, 'g');
    group.setAttribute('class', `tour-way${soon ? ' is-soon' : ''}${soft ? ' is-soft' : ''}`);
    (soft ? ['tour-way-fog'] : ['tour-way-fog', 'tour-way-edge']).forEach((cls) => {
      const shape = document.createElementNS(SVG, 'polygon');
      shape.setAttribute('class', cls);
      group.append(shape);
    });
    doorsBox.append(group);
    const way = { element, group, outline, corners, act, screen: null, target: dot || middleOf(outline) };
    element.addEventListener('pointerenter', () => setHot(way));
    element.addEventListener('pointerleave', () => setHot(null));
    element.addEventListener('focus', () => setHot(way));
    element.addEventListener('blur', () => setHot(null));
    buttonsBox.append(element);
    buttons.push(way);
  };
  const showButtons = () => {
    /* The fog's filters and the bottom row live in these boxes: only the ways themselves are cleared. */
    bottomBox.replaceChildren();
    buttonsBox.querySelectorAll(':scope > .tour-door').forEach((item) => item.remove());
    doorsBox.querySelectorAll('.tour-way').forEach((item) => item.remove());
    setHot(null);
    buttons = [];
    tour.links.filter((link) => link.from === room).forEach((link) => {
      addWay({ label: link.label, outline: link.door, button: link.button, bottom: link.bottom, soft: link.soft, corners: link.corners, dot: link.dot, act: () => go(link) });
    });
    /* The live site has no "coming soon" here: the stair's ways are ways like the rest (they open those floors' plans). */
    (tour.placeholders || []).filter((spot) => spot.room === room).forEach((spot) => {
      addWay({ label: spot.label, outline: spot.door, button: spot.button, soft: spot.soft, act: () => comingSoon(spot) });
    });
    /* In the street, the bottom row has Leave the tour (money-tour.js). */
    if (room === 'outside') {
      const leaveButton = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: 'Leave the tour' });
      leaveButton.addEventListener('click', (event) => { event.stopPropagation(); if (!busy && Walkthrough.onLeave) Walkthrough.onLeave(); });
      leaveButton.addEventListener('pointerdown', (event) => event.stopPropagation());
      bottomBox.append(leaveButton);
    }
    bottomBox.classList.toggle('hidden', busy);
    placeButtons();
    /* The first stop of the page load shows the drag hint, once (drag-hint.js), as the live site does. */
    if (window.dragHint) window.dragHint.show();
  };

  let captionTimer = 0;
  const say = (text, seconds = 2.6) => {
    caption.textContent = text;
    caption.classList.add('on');
    clearTimeout(captionTimer);
    captionTimer = setTimeout(() => caption.classList.remove('on'), seconds * 1000);
  };

  /* ---------- Dragging to look around, within the stop's limits. ---------- */
  const limits = () => {
    const stop = tour.rooms[room];
    const [left, right] = stop.pan;
    return { base: stop.yaw, left, right, wraps: left >= 180 && right >= 180, fixed: !left && !right };
  };
  const clampYaw = (yaw) => {
    const l = limits();
    if (l.wraps) return wrap(yaw);
    const offset = Math.max(-l.right, Math.min(l.left, wrap(yaw - l.base)));
    return wrap(l.base + offset);
  };
  /* How far, in degrees, a view runs off the picture: past the sides of a part-circle picture, or too near its top or bottom. 0 when every edge of the screen is on it. */
  const EDGE = 8;
  const overflow = (yaw, pitch) => {
    const span = rangeOf(room);
    const full = span.width >= 360;
    const { f, r, up } = axes({ yaw, pitch });
    const [lx, ly] = lensOf(view.fov);
    let worst = 0;
    for (let i = 0; i <= EDGE; i += 1) {
      const s = -1 + (2 * i) / EDGE;
      for (const [x, y] of [[s, 1], [s, -1], [1, s], [-1, s]]) {
        const d = [f[0] + x * lx * r[0] + y * ly * up[0], f[1] + x * lx * r[1] + y * ly * up[1], f[2] + x * lx * r[2] + y * ly * up[2]];
        const p = (Math.asin(d[1] / Math.hypot(...d)) * 180) / Math.PI;
        worst = Math.max(worst, Math.abs(p) - POLE);
        if (!full) {
          const a = (((span.left - (Math.atan2(d[0], d[2]) * 180) / Math.PI) % 360) + 360) % 360;
          if (a > span.width) worst = Math.max(worst, Math.min(a - span.width, 360 - a));
        }
      }
    }
    return worst;
  };
  /* Moves toward a wanted view as far as it can without running further off the picture than it already is (some stops' side limits already reach a hair past the edge; they keep working as before). */
  const reach = (from, to, cost) => {
    const allowed = Math.max(cost(from), 0) + 1e-6;
    if (cost(to) <= allowed) return to;
    let lo = 0;
    let hi = 1;
    for (let k = 0; k < 12; k += 1) {
      const mid = (lo + hi) / 2;
      if (cost(from + (to - from) * mid) <= allowed) lo = mid; else hi = mid;
    }
    return from + (to - from) * lo;
  };
  let restPitch = 0;
  /* A stop may let the view look further down or up (tilt: [down, up], as the live site's shots; the upper hall looks 35° down to the stair). */
  const clampPitch = (pitch) => {
    const [down, up] = (room && tour.rooms[room].tilt) || [TILT, TILT];
    return Math.max(restPitch - down, Math.min(restPitch + up, pitch));
  };
  /* Looks to a new yaw and pitch, each kept inside the stop's limits and on the picture. */
  const lookTo = (yaw, pitch) => {
    const wantYaw = clampYaw(yaw);
    view.yaw = wrap(reach(view.yaw, view.yaw + wrap(wantYaw - view.yaw), (y) => (view.pitch === restPitch ? 0 : overflow(y, view.pitch))));
    view.pitch = reach(view.pitch, clampPitch(pitch), (p) => overflow(view.yaw, p));
    redraw();
  };

  let drag = null;
  /* The new interface (2026-12-17, owner's UI boards PDF): moving between rooms is the player's next / previous, so the
     doorways are neither drawn nor pressed (waysOff); a pause holds the guide's turns and the move films (paused). */
  let waysOff = true;
  let skipMoves = (() => { try { return localStorage.getItem('wareef-moves') === 'off'; } catch (error) { return false; } })();
  let paused = false;
  /* A press on a doorway that does not move is a click on it; one that moves is a drag to look around, as anywhere else. */
  const CLICK_SLOP = 6;
  stage.addEventListener('pointerdown', (event) => {
    if (busy) return;
    const box = stage.getBoundingClientRect();
    const way = waysOff ? null : wayAt(event.clientX - box.left, event.clientY - box.top);
    const fixed = limits().fixed;
    if (fixed && !way) return;
    drag = { x: event.clientX, y: event.clientY, yaw: view.yaw, pitch: view.pitch, id: event.pointerId, act: way ? way.act : null, moved: false, fixed };
    stage.setPointerCapture(event.pointerId);
    if (!fixed) stage.classList.add('dragging');
    hint.classList.remove('on');
  });
  stage.addEventListener('pointermove', (event) => {
    if (!waysOff && !drag && !busy && event.pointerType === 'mouse' && !(event.target.closest && event.target.closest('.tour-door'))) {
      const box = stage.getBoundingClientRect();
      setHot(wayAt(event.clientX - box.left, event.clientY - box.top));
      stage.style.cursor = hotWay ? 'pointer' : '';
    }
    if (!drag || event.pointerId !== drag.id) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > CLICK_SLOP) {
      drag.moved = true;
      /* The visitor takes the view (the new interface pauses the guide on it). */
      window.dispatchEvent(new CustomEvent('walk-drag'));
    }
    if (drag.fixed) return;
    /* Dragging right turns the view left and dragging down looks up, like the 3D tour, and the picture follows the finger whatever the screen size. */
    const box = cover();
    /* 2.5 times as quick as the picture following the finger (2026-12-09, owner: drag sensitivity about 1.5x, then "make the sensitivity even higher"). */
    const DRAG_GAIN = 2.5;
    const perPixel = (DRAG_GAIN * 2 * Math.atan(lensOf(view.fov)[0]) * 180) / Math.PI / box.width;
    const perPixelUp = (DRAG_GAIN * view.fov) / box.height;
    lookTo(drag.yaw + (event.clientX - drag.x) * perPixel, drag.pitch + (event.clientY - drag.y) * perPixelUp);
  });
  const endDrag = () => {
    const wasDragging = stage.classList.contains('dragging');
    drag = null;
    stage.classList.remove('dragging');
    if (wasDragging && !gl) redraw();
  };
  stage.addEventListener('pointerup', () => {
    const press = drag;
    endDrag();
    if (press && !press.moved && press.act) { window.dispatchEvent(new CustomEvent('walk-door')); press.act(); }
  });
  stage.addEventListener('pointercancel', endDrag);
  stage.addEventListener('pointerleave', () => { if (!drag) { setHot(null); stage.style.cursor = ''; } });
  /* The arrow keys step through the stop's pictures, as on the live site (app.js), and no longer turn the view. */
  window.addEventListener('resize', redraw);

  /* ---------- Videos: the moves out of the current stop are loaded ahead, so one starts the moment it is picked. ---------- */
  const videos = new Map();
  const videoFor = (file) => {
    if (videos.has(file)) return videos.get(file);
    const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    /* From memory when its file is already here. */
    video.src = fileUrls.get(file) || file;
    clipsBox.append(video);
    videos.set(file, video);
    return video;
  };
  const videoReady = (video) => new Promise((done) => {
    if (video.readyState >= 2) { done(); return; }
    const end = () => { clearTimeout(timer); video.removeEventListener('loadeddata', end); video.removeEventListener('error', end); done(); };
    const timer = setTimeout(end, 4000);
    video.addEventListener('loadeddata', end);
    video.addEventListener('error', end);
  });
  /* What the stop can lead to, loaded one piece at a time once it is on screen: first the move films out of it (each file
     kept in memory, then its player made ready on its first frame), then the pictures of the stops they lead to. */
  const prepareNext = () => {
    const out = tour.links.filter((link) => link.from === room);
    const wanted = new Set(out.flatMap((link) => link.clips.map((clip) => clip.file)));
    videos.forEach((video, file) => {
      if (!wanted.has(file) && !video.classList.contains('on')) {
        video.removeAttribute('src');
        video.load();
        video.remove();
        videos.delete(file);
      }
    });
    /* On a phone or tablet the films are only fetched into memory, not opened in a player each (2026-12-14, owner: "it
       still lags on my iphone when the room im in has many connections"): an iPhone decoding five or six films at
       once to their first frame stalled the turning view. The film's player opens on the tap, from memory. */
    const films = [...wanted].map((file) => async () => {
      await fileUrlOf(file);
      if (!TOUCH && !videos.has(file)) await videoReady(videoFor(file));
    });
    /* On a phone or tablet the next stops' pictures are only fetched into memory, not made ready on the graphics card:
       readying each one (a 4096 x 2048 picture drawn and handed over) stalled the turning view, and a phone holds just
       a few on the card at once anyway. */
    const stops = [...new Set(out.map((link) => link.to))].map((key) => () => (TOUCH ? fileOf((realOf(key) || tour.rooms[key]).image) : loadPicture(key, true)));
    planAhead([...films, ...stops]);
  };
  /* Resolves once the video's first frame is on screen. */
  const firstFrame = (video) => new Promise((done) => {
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(() => done());
    else video.addEventListener('playing', () => frame().then(done), { once: true });
  });

  /* Turns the view the short way to a yaw, at a steady speed with eased ends; a look up or down is levelled back to the stop's own pitch on the way, so a video starts where it was made. */
  const turnTo = async (yaw, seconds = null, near = null) => {
    const from = view.yaw;
    const delta = wrap(yaw - from);
    const fromPitch = view.pitch;
    const tilt = restPitch - fromPitch;
    /* The quick first turn (2026-12-05, owner: the turn before a move "is still too slow"): the same as the turn before a floor's
       flight (app.js glideMs): 0.45 s for a few degrees up to 0.7 s for a half turn, smootherstep eased, then straight into the video.
       It used to be held under PEAK, which made a half turn about 4.9 s. */
    const turn = Math.max(Math.abs(delta), Math.abs(tilt));
    if (turn < 0.05 && seconds == null) { view.yaw = wrap(yaw); view.pitch = restPitch; redraw(); if (near) near(); return; }
    /* Under 15° it is shorter still, so a nudge of a few degrees is not a pause (no less than 0.15 s). */
    const time = seconds ?? Math.max(0.15, (0.45 + 0.25 * Math.min(1, turn / 180)) * Math.sqrt(Math.min(1, turn / 15)));
    const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const start = performance.now();
    for (;;) {
      const t = Math.min((performance.now() - start) / (time * 1000), 1);
      view.yaw = wrap(from + delta * smoother(t));
      view.pitch = t >= 1 ? restPitch : fromPitch + tilt * smoother(t);
      draw();
      /* near: called once 0.1 s before the turn ends (a chained film is set going then). */
      if (near && (1 - t) * time <= 0.1) { near(); near = null; }
      if (t >= 1) break;
      await frame();
    }
  };

  /* ---------- Going from stop to stop. ---------- */
  const arrive = async (key, end) => {
    room = key;
    const stop = tour.rooms[key];
    shown = await loadPicture(key);
    view.yaw = end ? end.yaw : stop.yaw;
    view.pitch = end ? end.pitch : stop.pitch;
    view.fov = end ? end.fov : stop.fov;
    restPitch = view.pitch;
    stage.classList.toggle('fixed', limits().fixed);
    draw();
    /* the rooms-ahead window moves with the visitor (PERFORMANCE PHASE 01) */
    if (keeper.gen) keepAll();
  };

  /* The video made from the start angle nearest a view's yaw. */
  const clipFor = (link, yaw) => link.clips.reduce((best, item) => (Math.abs(wrap(item.startYaw - yaw)) < Math.abs(wrap(best.startYaw - yaw)) ? item : best));

  const go = (link) => goPath([link]);

  /* One move of a chain (busy is already set): the view turns the last few degrees to the film's start angle, the film
     plays, the next stop's picture takes over. */
  /* In a chain (2026-12-09, owner: "remove the pauses when connecting multiple moves"): every film ends by slowing to a
     stop and holding still while the room's light settles, and starts from rest. Between two films of a trip the slow
     ends play faster (up to CHAIN_RATE, eased in and out of it), the still tail is skipped, and the next film is already
     playing, hidden, as the turn finishes, so it shows the moment the turn ends. */
  const CHAIN_RATE = 2;
  const CHAIN_OUT = 0.9;   // seconds at the end of a film played faster when another follows
  const CHAIN_IN = 0.6;    // seconds at the start of a film played faster when it follows another
  const CHAIN_CUT = 0.2;   // the still tail skipped, seconds
  const FLAT_FADE = 450;   // ms, the photoreal (flat) moves fading in and out (only where the page has no WebGL)
  const FLAT_EDGE = 0.12;  // s at each end of a flat move drawn only as the cropped panorama
  const FLAT_BLEND = 0.4;  // s over which the whole frame is blended in (and out again before the end)
  /* A flat move played over the view: while its frames are still a panorama (its first and last moments) each is handed
     to the graphics card and drawn through the same lens as the stop's picture, on the view the visitor stands at (the
     stop the film leaves, then the view the next stop opens on); the video element on top fades from 0 to whole and
     back, so the cropped panorama and the whole frame cross over while the film itself turns from one to the other. */
  const flatTexture = { texture: null };
  /* A clip marked pano in tour.json (hall -> majlis) is a 360 film throughout: it is drawn cropped the whole way, the
     view turning (eased) from where the visitor stood to the view the next stop opens on. */
  const flatCrop = (video, link, clip = {}) => {
    if (!flatTexture.texture) {
      flatTexture.texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, flatTexture.texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    const startView = { yaw: view.yaw, pitch: view.pitch, fov: view.fov };
    const endView = link.end ? { yaw: link.end.yaw, pitch: link.end.pitch, fov: link.end.fov || view.fov } : startView;
    const panoRange = [Math.PI, 2 * Math.PI];
    const smooth = (t) => t * t * (3 - 2 * t);
    /* clip.crop (tour.json) = [s, s]: until when the film's frames are still the panorama it leaves, and from when they
       are already the one it reaches (measured from the film: frames still alike the first / last one); the whole frame
       is blended in after the first and out before the second. A film without it keeps FLAT_EDGE at each end. */
    const [cropIn, cropOut] = clip.crop || [FLAT_EDGE, null];
    const weight = (t, d) => {
      const out = cropOut != null ? cropOut : d - FLAT_EDGE;
      const inW = smooth(Math.min(1, Math.max(0, (t - cropIn) / FLAT_BLEND)));
      const outW = d ? smooth(Math.min(1, Math.max(0, (out - t) / FLAT_BLEND))) : 1;
      return Math.min(inW, outW);
    };
    const middle = (d) => (cropIn + (cropOut != null ? cropOut : d - FLAT_EDGE)) / 2;
    const drawFrame = (v) => {
      if (video.readyState < 2) return;
      const { f, r, up } = axes(v);
      gl.bindTexture(gl.TEXTURE_2D, flatTexture.texture);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform2fv(u.range, panoRange);
      gl.uniform3fv(u.forward, f);
      gl.uniform3fv(u.right, r);
      gl.uniform3fv(u.up, up);
      gl.uniform2fv(u.lens, lensOf(v.fov));
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };
    let live = true;
    video.style.opacity = '0';
    const step = () => {
      if (!live) return;
      const d = video.duration || 0;
      const t = video.currentTime;
      const w = clip.pano ? 0 : weight(t, d);
      video.style.opacity = String(w);
      /* Under a whole frame nothing needs drawing; past the middle the view is the one the next stop opens on. */
      if (clip.pano) {
        const k = d ? Math.min(1, t / d) : 0;
        const e = k * k * k * (k * (k * 6 - 15) + 10);
        drawFrame({ yaw: startView.yaw + wrap(endView.yaw - startView.yaw) * e, pitch: startView.pitch + (endView.pitch - startView.pitch) * e, fov: startView.fov + (endView.fov - startView.fov) * e });
      } else if (w < 0.999) drawFrame(d && t > middle(d) ? endView : startView);
      requestAnimationFrame(step);
    };
    step();
    return {
      /* The film's last frame (the next stop's panorama) drawn on that stop's view; the video steps aside. */
      async finish() {
        live = false;
        video.style.opacity = '0';
        drawFrame(endView);
        view.yaw = endView.yaw;
        view.pitch = endView.pitch;
        view.fov = endView.fov;
      },
    };
  };
  const playMove = async (link, { after = false, before = false } = {}) => {
    const clip = clipFor(link, view.yaw);
    const video = videoFor(clip.file);
    const next = loadPicture(link.to);
    /* The video is wound to its start while the view turns, so it plays the moment the turn ends. */
    if (video.currentTime !== 0) video.currentTime = 0;
    video.playbackRate = after ? CHAIN_RATE : 1;
    /* The next stop's picture is made ready before the film starts (usually it already is, loaded while the visitor
       looked round), never while the film plays. */
    /* Phones and tablets (2026-12-17, owner: "it waits too long to start the transition, I want it instant"): they only
       fetch the next stops' pictures ahead and ready one on the graphics card when it is needed, which held the start;
       there the film starts at once and the picture is readied while it plays (it goes up under the film's last frame). */
    await Promise.all([TOUCH ? null : next.catch(() => {}), videoReady(video)]);
    let started = null;
    const start = () => {
      if (started) return started;
      if (video.currentTime !== 0) video.currentTime = 0;
      const shownFirst = firstFrame(video);
      started = video.play().then(() => shownFirst);
      return started;
    };
    /* In a chain the film is set going under the picture 0.1 s before the turn ends (its first moments barely move), so
       its decoder's start-up is not a hold. */
    await turnTo(clip.startYaw, null, after ? () => { start().catch(() => {}); } : null);
    try {
      await start();
      if (!after) window.Sound && Sound.play('move', { seconds: video.duration || null });
      /* The photoreal moves (2026-12-18, owner's email: "photo real version of some panoramas and transitions") are made
         flat, 2:1: their first frame is the whole panorama they leave and their last the whole one they reach. Owner: "cant
         you crop the last frame so that it works normally": their first and last moments are drawn as a panorama, cropped
         to the view on screen exactly as the stop's own picture is (so the start and the end join with no jump), and the
         whole frame shows only in between, blended in and out while the film turns from panorama to camera move. */
      const flat = video.videoWidth / (video.videoHeight || 1) > 1.9;
      const flatRun = flat && gl ? flatCrop(video, link, clip) : null;
      video.classList.toggle('flat', flat && !gl);
      video.classList.add('on');
      motion = { link, clip, video };
      if (paused) video.pause();
      await new Promise((done) => {
        if (video.ended) { done(); return; }
        video.addEventListener('ended', done, { once: true });
        if (!after && !before) return;
        const smooth = (t) => t * t * (3 - 2 * t);
        (function pace() {
          if (video.ended) return;
          const d = video.duration || 0;
          const t = video.currentTime;
          if (before && d && t >= d - CHAIN_CUT) { done(); return; }
          let rate = 1;
          if (after && t < CHAIN_IN) rate = Math.max(rate, 1 + (CHAIN_RATE - 1) * (1 - smooth(t / CHAIN_IN)));
          if (before && d && t > d - CHAIN_CUT - CHAIN_OUT) rate = Math.max(rate, 1 + (CHAIN_RATE - 1) * smooth(Math.min(1, (t - (d - CHAIN_CUT - CHAIN_OUT)) / CHAIN_OUT)));
          if (Math.abs(video.playbackRate - rate) > 0.02) video.playbackRate = rate;
          requestAnimationFrame(pace);
        }());
      });
      video.playbackRate = 1;
      if (flatRun) await flatRun.finish();
      /* The next stop's picture goes under the video's last frame, then the video steps aside. */
      await next;
      motion = null;
      await arrive(link.to, link.end);
      await frame();
      /* Phones and tablets (2026-12-17, owner: "when it ends the screen shows the old panorama for a moment"): their
         graphics put the new stop's picture on screen a few frames after it is drawn, so the film stays over it longer. */
      if (TOUCH) { await frame(); await frame(); await frame(); }
      video.classList.remove('on');
      video.style.opacity = '';
      if (flat && !gl) await new Promise((done) => setTimeout(done, FLAT_FADE));
      video.pause();
    } catch (error) {
      console.warn(error);
      motion = null;
      video.style.opacity = '';
      video.classList.remove('on');
      await arrive(link.to, link.end);
    }
  };

  /* A string of moves played as one trip (2026-12-07, owner: the minimap should "move anywhere in the floor by connecting
     paths and adjusting camera angles"): each existing film in turn, and at each stop on the way only the quick turn from
     where the last film lands to where the next one starts. No buttons or loading in between; every film and picture of
     the trip is fetched into memory at the start. */
  const goPath = async (path) => {
    if (busy || !path.length) return;
    busy = true;
    placeButtons();
    bottomBox.classList.add('hidden');
    hint.classList.remove('on');
    /* No drag hint while the trip plays: its 5 s of stillness start again on arrival (drag-hint.js). */
    if (window.dragHint && window.dragHint.hold) window.dragHint.hold(true);
    /* Every film of the trip into memory and its player made ready, and every stop's picture made ready, before the first
       film starts (alongside its turn), so nothing loads between moves. */
    /* Moves off (2026-12-17, owner: "chose whether to skip the transitions and end up at the next stop or go through them"):
       a quick dip and the visitor stands at the trip's last stop, on the view the last film would have landed on. */
    if (skipMoves) {
      const lastLink = path[path.length - 1];
      await loadPicture(lastLink.to).catch(() => {});
      canvas.style.transition = 'opacity 0.18s ease';
      canvas.style.opacity = '0';
      await new Promise((done) => setTimeout(done, 190));
      await arrive(lastLink.to, lastLink.end);
      canvas.style.opacity = '1';
      setTimeout(() => { canvas.style.transition = ''; }, 220);
      busy = false;
      showButtons();
      if (window.dragHint && window.dragHint.hold) window.dragHint.hold(false);
      prepareNext();
      window.dispatchEvent(new CustomEvent('walk-stop', { detail: lastLink.to }));
      return;
    }
    let yaw = view.yaw;
    const films = path.map((link) => {
      const file = clipFor(link, yaw).file;
      yaw = link.end.yaw;
      return file;
    });
    if (path.length > 1) {
      await Promise.all([
        ...films.map(async (file) => {
          await fileUrlOf(file).catch(() => {});
          await videoReady(videoFor(file));
        }),
        ...path.map((link) => loadPicture(link.to).catch(() => {})),
      ]);
    }
    for (let i = 0; i < path.length; i += 1) await playMove(path[i], { after: i > 0, before: i < path.length - 1 });
    const last = path[path.length - 1].to;
    busy = false;
    /* No name on arrival: the live site shows none (owner's minimal HUD); the room's own dot names it. */
    showButtons();
    if (window.dragHint && window.dragHint.hold) window.dragHint.hold(false);
    prepareNext();
    window.dispatchEvent(new CustomEvent('walk-stop', { detail: last }));
  };

  /* The way from the stop to another on the same floor, through the existing moves: fewest moves first, then the least
     turning at the stops between (each move's end angle to the next film's start angle). Null if there is none. */
  const levelOf = (key) => { const y = tour.rooms[key].eye[1]; return y > 6.5 ? 2 : y > 3.2 ? 1 : 0; };
  const routeTo = (target) => {
    if (!tour || !room || !tour.rooms[target] || target === room) return null;
    const level = levelOf(room);
    if (levelOf(target) !== level) return null;
    const turnOf = (link, yaw) => Math.abs(wrap(clipFor(link, yaw).startYaw - yaw));
    /* States are (stop, the move that came in), as that sets the angle the next turn starts from. */
    const best = new Map();
    const open = [{ key: room, yaw: view.yaw, cost: 0, path: [] }];
    while (open.length) {
      open.sort((a, b) => a.cost - b.cost);
      const at = open.shift();
      if (at.key === target) return at.path;
      const id = `${at.key}|${at.path.length ? at.path[at.path.length - 1].from : ''}`;
      if (best.has(id)) continue;
      best.set(id, at.cost);
      tour.links.filter((link) => link.from === at.key && levelOf(link.to) === level && !at.path.some((l) => l.from === link.to)).forEach((link) => {
        open.push({ key: link.to, yaw: link.end.yaw, cost: at.cost + 1 + turnOf(link, at.yaw) / 360, path: [...at.path, link] });
      });
    }
    return null;
  };

  const comingSoon = async (spot) => {
    if (busy) return;
    /* A way off this floor (the stair down, the stair up) leaves the walkthrough for that floor's plan, as the live site's stair does, while its stops are not made (app.js). */
    if (Walkthrough.onWayOff && Walkthrough.onWayOff(spot)) return;
    busy = true;
    placeButtons();
    await turnTo(clampYaw(spot.face), SOON_TURN);
    busy = false;
    say(`${spot.label}: coming soon`);
    placeButtons();
  };

  /* ---------- The walkthrough as one part of the site (app.js opens it at a stop and leaves it again). ---------- */
  const Walkthrough = {
    ready: (async () => {
      /* tour.js carries the same data for a page opened straight from the folder; served, tour.json is read fresh. */
      tour = fromFile && window.TOUR_DATA ? window.TOUR_DATA : await fetch('tour.json', { cache: 'no-cache' }).then((response) => response.json()).catch(() => window.TOUR_DATA);
      if (!tour) throw new Error('tour.json and tour.js are both missing');
      /* Phones (2026-12-14, owner: "the photo real images are fine just the normal ones lag"): the stops' own 8192 x 4096
         pictures took a phone a long, memory-hungry decode and shrink each time; a phone reads 4096 x 2048 copies in
         shots/phone/ instead (the size the photoreal ones already are). */
      /* And the moves between stops: 854 x 480 copies in moves/phone/ (24 MB instead of 71 MB, 2026-12-15, owner: a phone
         on a bad connection). */
      /* (2026-12-18: the files sit in a folder per floor, 0-ground / 1-first / 2-roof; a stop whose picture is already
         phone-sized, as the photoreal ground floor ones, names it in phoneImage and has no copy in shots/phone/.) */
      if (PHONE) tour.links.forEach((link) => (link.clips || []).forEach((clip) => { if (/^moves\/(?!phone\/).+\.mp4$/.test(clip.file)) clip.file = clip.file.replace('moves/', 'moves/phone/'); }));
      if (PHONE) Object.values(tour.rooms).forEach((stop) => { if (stop.phoneImage) stop.image = stop.phoneImage; else if (stop.image && /^shots\/(?!phone\/).+\.jpg$/.test(stop.image)) stop.image = stop.image.replace('shots/', 'shots/phone/'); });
      loading.classList.add('off');
      return tour;
    })(),
    /* Opens at a stop, on its own view. */
    async enter(key, end = null) {
      await Walkthrough.ready;
      stage.hidden = false;
      busy = false;
      await arrive(key, end && Number.isFinite(end.yaw) ? { yaw: end.yaw, pitch: end.pitch, fov: end.fov || tour.rooms[key].fov } : null);
      showButtons();
      prepareNext();
      hint.classList.add('on');
      setTimeout(() => hint.classList.remove('on'), 4000);
      window.dispatchEvent(new CustomEvent('walk-stop', { detail: key }));
    },
    leave() {
      stage.hidden = true;
      room = null;
      ahead.jobs = [];
    },
    /* For app.js (a floor's plan): these stops' picture files fetched into memory, and the ones in `ready` also made ready
       on the graphics card, quietly, one at a time. */
    async preload(keys, ready = []) {
      await Walkthrough.ready;
      const known = (key) => tour.rooms[key];
      planAhead([
        ...ready.filter(known).map((key) => () => (TOUCH ? fileOf((realOf(key) || tour.rooms[key]).image) : loadPicture(key, true))),
        ...keys.filter(known).map((key) => () => fileOf(tour.rooms[key].image)),
      ]);
    },
    set hold(value) { held = !!value; },
    /* For app.js (2026-12-12): keep every file of the walkthrough in memory, then `extra`, within KEEP_BUDGET. */
    keepAll,
    get kept() { return { mb: Math.round(heldBytes() / 1e6), files: fileSizes.size, budgetMb: Math.round(FILE_BUDGET / 1e6), done: keeper.done, window: [...keeper.window] }; },
    /* true while rooms near the visitor are loading (app.js holds the orbit films' download back meanwhile) */
    get prefetching() { return ahead.running || ahead.jobs.length > 0 || keeper.running; },
    get room() { return room; },
    get motion() { return motion; },
    get stops() { return tour ? tour.rooms : {}; },
    /* The ways on from the stop, for the minimap: the links to other stops and the ways not made yet (the stair). */
    ways() {
      if (!tour || !room) return [];
      return [
        ...tour.links.filter((link) => link.from === room).map((link) => ({ to: link.to, label: link.label, take: () => go(link) })),
        ...(tour.placeholders || []).filter((spot) => spot.room === room).map((spot) => ({ to: null, label: spot.label, take: () => comingSoon(spot) })),
      ];
    },
    /* For the minimap: whether a stop on this floor can be reached, and going there by the chained moves. */
    canReach: (key) => !!routeTo(key),
    goTo(key) {
      const path = routeTo(key);
      if (path) goPath(path);
    },
    /* For the guided tour (guide.js, 2026-12-11): a slow, eased look to a yaw and pitch; the view set at once (a stop's
       arrival view); and a trip through the given stops by the existing films, resolving once it has arrived. */
    async look(yaw, pitch, seconds = 1.4) {
      let fy = view.yaw;
      let fp = view.pitch;
      let dy = wrap(yaw - fy);
      let dp = pitch - fp;
      const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
      let t0 = performance.now();
      let ms = seconds * 1000;
      for (;;) {
        /* Paused (the new interface): the turn waits; on resume it carries on from wherever the visitor left the view,
           over what was left of it (at least 0.8 s), so the camera goes back to the guide's way smoothly. */
        if (paused) {
          const done = Math.min((performance.now() - t0) / ms, 1);
          while (paused) await frame();
          fy = view.yaw; fp = view.pitch; dy = wrap(yaw - fy); dp = pitch - fp;
          ms = Math.max(800, ms * (1 - done));
          t0 = performance.now();
        }
        const t = Math.min((performance.now() - t0) / ms, 1);
        view.yaw = wrap(fy + dy * smoother(t));
        view.pitch = fp + dp * smoother(t);
        draw();
        if (t >= 1) break;
        await frame();
      }
    },
    /* The new interface's pause: the guide's turns wait and a move film freezes on its frame. */
    get paused() { return paused; },
    set paused(value) {
      paused = !!value;
      if (motion && motion.video) { if (paused) motion.video.pause(); else motion.video.play().catch(() => {}); }
    },
    get skipMoves() { return skipMoves; },
    set skipMoves(value) { skipMoves = !!value; try { localStorage.setItem('wareef-moves', skipMoves ? 'off' : 'on'); } catch (error) { /* private mode */ } },
    /* The doorway pointed at, taken (the wheel up in a room, ui.js); false if none is lit. */
    takeHot() { if (waysOff || busy || !hotWay || hotWay.element.hidden) return false; window.dispatchEvent(new CustomEvent('walk-door')); hotWay.act(); return true; },
    get waysOff() { return waysOff; },
    set waysOff(value) { waysOff = !!value; buttonsBox.hidden = waysOff; if (waysOff) setHot(null); },
    face(yaw, pitch) {
      view.yaw = wrap(yaw);
      view.pitch = pitch;
      restPitch = pitch;
      draw();
    },
    async travel(keys) {
      if (!tour || !room || busy) return false;
      const path = [];
      let at = room;
      for (const key of keys) {
        const link = tour.links.find((item) => item.from === at && item.to === key);
        if (!link) return false;
        path.push(link);
        at = key;
      }
      await goPath(path);
      return room === at;
    },
    get busy() { return busy; },
    get view() { return { ...view }; },
    /* Where an angle from the stop's eye lands on the screen (null when behind or off it), for app.js's dots. */
    toScreen,
    onWayOff: null,
    onLeave: null,
    /* The way under a point of the stage (for app.js: no detail dot over a doorway). */
    wayAt: (x, y) => (stage.hidden ? null : wayAt(x, y)),
    onDraw: null,
  };
  window.Walkthrough = Walkthrough;
})();
