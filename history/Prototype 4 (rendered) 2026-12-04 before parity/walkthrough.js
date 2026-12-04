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
  const frame = () => new Promise((done) => requestAnimationFrame(done));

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
  if (gl) {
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
  }
  /* What part of the full circle a stop's picture covers: from its left edge, going right. A picture with no range covers the whole 360°, its middle looking along +z. */
  const rangeOf = (key) => tour.rooms[key].range || { left: 180, width: 360 };
  const maxSize = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 8192;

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

  /* Pictures, loaded once and kept (a few at a time). Any size works: it is fitted to what the device can show. */
  const pictures = new Map();
  const loadPicture = (key) => {
    if (pictures.has(key)) return pictures.get(key);
    const promise = new Promise((done, fail) => {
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
        let source = img;
        if (img.naturalWidth !== w || img.naturalHeight !== h) {
          source = Object.assign(document.createElement('canvas'), { width: w, height: h });
          source.getContext('2d').drawImage(img, 0, 0, w, h);
        }
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, full ? gl.REPEAT : gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        const span = rangeOf(key);
        done({ texture, range: [rad(span.left), rad(span.width)] });
      };
      img.onerror = () => fail(new Error(`Missing picture ${tour.rooms[key].image}`));
      img.src = tour.rooms[key].image;
    });
    pictures.set(key, promise);
    /* Keeps the last few pictures in memory; older ones are let go. */
    if (pictures.size > 6) {
      const [oldest] = pictures.keys();
      if (oldest !== room) {
        pictures.get(oldest).then((p) => { if (gl) gl.deleteTexture(p.texture); }).catch(() => {});
        pictures.delete(oldest);
      }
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
    if (!shown) return;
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
  const doorActs = new Map();
  /* The middle of a doorway, for its label: the average of its corners' directions. */
  const middleOf = (outline) => {
    const sum = [0, 0, 0];
    outline.forEach(([yaw, pitch]) => axes({ yaw, pitch }).f.forEach((v, i) => { sum[i] += v; }));
    return { yaw: (Math.atan2(sum[0], sum[2]) * 180) / Math.PI, pitch: (Math.atan2(sum[1], Math.hypot(sum[0], sum[2])) * 180) / Math.PI };
  };
  const placeButtons = () => {
    if (window.Walkthrough && window.Walkthrough.onDraw) window.Walkthrough.onDraw(busy);
    doorsBox.classList.toggle('hidden', busy);
    buttons.forEach(({ element, target, door, outline }) => {
      if (door) {
        const corners = busy ? null : outline.map(([yaw, pitch]) => toScreen({ yaw, pitch }));
        const shown = corners && corners.every(Boolean);
        door.classList.toggle('hidden', !shown);
        if (shown) {
          const points = corners.map((c) => `${c.left.toFixed(1)},${c.top.toFixed(1)}`).join(' ');
          if (door.dataset.points !== points) {
            door.dataset.points = points;
            door.querySelectorAll('polygon').forEach((shape) => shape.setAttribute('points', points));
          }
        }
      }
      const at = toScreen(target);
      const visible = !busy && at && Math.abs(at.x) < ON_SCREEN.x && Math.abs(at.y) < ON_SCREEN.y && at.left > 12 && at.left < at.box.W - 12 && at.top > 12 && at.top < at.box.H - 12;
      element.classList.toggle('hidden', !visible);
      if (visible) {
        element.style.left = `${at.left}px`;
        element.style.top = `${at.top}px`;
      }
    });
  };
  /* As on the live site: at a stop each way is its lit doorway and a dot, no name; the name shows in a box once the
     pointer has rested on the dot or the doorway for half a second. A way with no door leaf is a soft lit patch. */
  const addWay = ({ label, outline: given, button, soon, act, bottom, soft }) => {
    /* A soft patch is a fixed area round its button (16° by 20°): the live site's 1.6 m patch, near the eye, spread wider
       than the screen and over the other ways (the stair down from the upper hall). */
    const outline = soft && button ? [[button.yaw + 8, button.pitch + 10], [button.yaw - 8, button.pitch + 10], [button.yaw - 8, button.pitch - 10], [button.yaw + 8, button.pitch - 10]] : given;
    const element = Object.assign(document.createElement('button'), { type: 'button', className: `door-label${soon ? ' soon' : ''}` });
    element.setAttribute('aria-label', label);
    element.append(Object.assign(document.createElement('span'), { className: 'door-name', textContent: label }));
    element.addEventListener('click', (event) => { event.stopPropagation(); act(); });
    element.addEventListener('pointerdown', (event) => event.stopPropagation());
    if (bottom) {
      bottomBox.append(element);
      return;
    }
    let door = null;
    if (outline) {
      door = document.createElementNS(SVG, 'g');
      door.setAttribute('class', `door${soon ? ' soon' : ''}${soft ? ' soft' : ''}`);
      ['door-fill', 'door-edge'].forEach((name) => {
        const shape = document.createElementNS(SVG, 'polygon');
        shape.setAttribute('class', name);
        door.append(shape);
      });
      doorsBox.append(door);
      doorActs.set(door, act);
    }
    /* Pointing at the doorway or its label, or tabbing to the label, lights both. */
    let nameTimer = 0;
    const hot = (on) => {
      element.classList.toggle('hot', on);
      if (door) door.classList.toggle('hot', on);
      clearTimeout(nameTimer);
      if (on) nameTimer = setTimeout(() => element.classList.add('named'), 500);
      else element.classList.remove('named');
    };
    [door, element].filter(Boolean).forEach((part) => {
      part.addEventListener('pointerenter', () => hot(true));
      part.addEventListener('pointerleave', () => hot(false));
    });
    element.addEventListener('focus', () => hot(true));
    element.addEventListener('blur', () => hot(false));
    buttonsBox.append(element);
    buttons.push({ element, door, outline, target: outline ? middleOf(outline) : button });
  };
  const showButtons = () => {
    buttonsBox.replaceChildren();
    bottomBox.replaceChildren();
    doorsBox.replaceChildren();
    doorActs.clear();
    buttons = [];
    tour.links.filter((link) => link.from === room).forEach((link) => {
      addWay({ label: link.label, outline: link.door, button: link.button, bottom: link.bottom, soft: link.soft, act: () => go(link) });
    });
    tour.placeholders.filter((spot) => spot.room === room).forEach((spot) => {
      addWay({ label: spot.label, outline: spot.door, button: spot.button, soon: true, soft: spot.soft, act: () => comingSoon(spot) });
    });
    bottomBox.classList.toggle('hidden', busy);
    placeButtons();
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
  /* A press on a doorway that does not move is a click on it; one that moves is a drag to look around, as anywhere else. */
  const CLICK_SLOP = 6;
  stage.addEventListener('pointerdown', (event) => {
    if (busy) return;
    const door = event.target.closest && event.target.closest('.door');
    const fixed = limits().fixed;
    if (fixed && !door) return;
    drag = { x: event.clientX, y: event.clientY, yaw: view.yaw, pitch: view.pitch, id: event.pointerId, act: door ? doorActs.get(door) : null, moved: false, fixed };
    stage.setPointerCapture(event.pointerId);
    if (!fixed) stage.classList.add('dragging');
    hint.classList.remove('on');
  });
  stage.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > CLICK_SLOP) drag.moved = true;
    if (drag.fixed) return;
    /* Dragging right turns the view left and dragging down looks up, like the 3D tour, and the picture follows the finger whatever the screen size. */
    const box = cover();
    const perPixel = (2 * Math.atan(lensOf(view.fov)[0]) * 180) / Math.PI / box.width;
    const perPixelUp = view.fov / box.height;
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
    if (press && !press.moved && press.act) press.act();
  });
  stage.addEventListener('pointercancel', endDrag);
  window.addEventListener('keydown', (event) => {
    if (stage.hidden || !room || busy || limits().fixed) return;
    if (event.key === 'ArrowLeft') lookTo(view.yaw + 6, view.pitch);
    if (event.key === 'ArrowRight') lookTo(view.yaw - 6, view.pitch);
    if (event.key === 'ArrowUp') lookTo(view.yaw, view.pitch + 4);
    if (event.key === 'ArrowDown') lookTo(view.yaw, view.pitch - 4);
  });
  window.addEventListener('resize', redraw);

  /* ---------- Videos: the moves out of the current stop are loaded ahead, so one starts the moment it is picked. ---------- */
  const videos = new Map();
  const videoFor = (file) => {
    if (videos.has(file)) return videos.get(file);
    const video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto' });
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.src = file;
    clipsBox.append(video);
    videos.set(file, video);
    return video;
  };
  const preloadMoves = () => {
    const wanted = new Set(tour.links.filter((link) => link.from === room).flatMap((link) => link.clips.map((clip) => clip.file)));
    videos.forEach((video, file) => {
      if (!wanted.has(file) && !video.classList.contains('on')) {
        video.removeAttribute('src');
        video.load();
        video.remove();
        videos.delete(file);
      }
    });
    wanted.forEach(videoFor);
  };
  /* Resolves once the video's first frame is on screen. */
  const firstFrame = (video) => new Promise((done) => {
    if ('requestVideoFrameCallback' in video) video.requestVideoFrameCallback(() => done());
    else video.addEventListener('playing', () => frame().then(done), { once: true });
  });

  /* Turns the view the short way to a yaw, at a steady speed with eased ends; a look up or down is levelled back to the stop's own pitch on the way, so a video starts where it was made. */
  const turnTo = async (yaw, seconds = null) => {
    const from = view.yaw;
    const delta = wrap(yaw - from);
    const fromPitch = view.pitch;
    const tilt = restPitch - fromPitch;
    /* The eased turn (smoothstep) peaks at 1.5 times its average speed. A few degrees take a moment; a half turn about 4.5 s. */
    const time = seconds ?? Math.max(Math.abs(delta), Math.abs(tilt)) * 1.5 / PEAK;
    if (time < 0.02) { view.yaw = wrap(yaw); view.pitch = restPitch; redraw(); return; }
    const start = performance.now();
    for (;;) {
      const t = Math.min((performance.now() - start) / (time * 1000), 1);
      view.yaw = wrap(from + delta * ease(t));
      view.pitch = t >= 1 ? restPitch : fromPitch + tilt * ease(t);
      draw();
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
  };

  const go = async (link) => {
    if (busy) return;
    busy = true;
    placeButtons();
    bottomBox.classList.add('hidden');
    hint.classList.remove('on');
    /* The video made from the start angle nearest the visitor's view; the view turns the last few degrees to it first. */
    const clip = link.clips.reduce((best, item) => (Math.abs(wrap(item.startYaw - view.yaw)) < Math.abs(wrap(best.startYaw - view.yaw)) ? item : best));
    const video = videoFor(clip.file);
    const next = loadPicture(link.to);
    await turnTo(clip.startYaw);
    try {
      video.currentTime = 0;
      const shownFirst = firstFrame(video);
      await video.play();
      await shownFirst;
      video.classList.add('on');
      motion = { link, clip, video };
      await new Promise((done) => {
        if (video.ended) done();
        else video.addEventListener('ended', done, { once: true });
      });
      /* The next stop's picture goes under the video's last frame, then the video steps aside. */
      await next;
      motion = null;
      await arrive(link.to, link.end);
      await frame();
      video.classList.remove('on');
      video.pause();
    } catch (error) {
      console.warn(error);
      motion = null;
      video.classList.remove('on');
      await arrive(link.to, link.end);
    }
    busy = false;
    /* No name on arrival: the live site shows none (owner's minimal HUD); the room's own dot names it. */
    showButtons();
    preloadMoves();
    window.dispatchEvent(new CustomEvent('walk-stop', { detail: link.to }));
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
      loading.classList.add('off');
      return tour;
    })(),
    /* Opens at a stop, on its own view. */
    async enter(key) {
      await Walkthrough.ready;
      stage.hidden = false;
      busy = false;
      await arrive(key, null);
      showButtons();
      preloadMoves();
      hint.classList.add('on');
      setTimeout(() => hint.classList.remove('on'), 4000);
      window.dispatchEvent(new CustomEvent('walk-stop', { detail: key }));
    },
    leave() {
      stage.hidden = true;
      room = null;
    },
    get room() { return room; },
    get motion() { return motion; },
    get stops() { return tour ? tour.rooms : {}; },
    /* The ways on from the stop, for the minimap: the links to other stops and the ways not made yet (the stair). */
    ways() {
      if (!tour || !room) return [];
      return [
        ...tour.links.filter((link) => link.from === room).map((link) => ({ to: link.to, label: link.label, take: () => go(link) })),
        ...tour.placeholders.filter((spot) => spot.room === room).map((spot) => ({ to: null, label: spot.label, take: () => comingSoon(spot) })),
      ];
    },
    get busy() { return busy; },
    get view() { return { ...view }; },
    /* Where an angle from the stop's eye lands on the screen (null when behind or off it), for app.js's dots. */
    toScreen,
    onWayOff: null,
    onDraw: null,
  };
  window.Walkthrough = Walkthrough;
})();
