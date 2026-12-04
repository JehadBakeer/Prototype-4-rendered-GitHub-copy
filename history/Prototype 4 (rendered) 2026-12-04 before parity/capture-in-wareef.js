/* Makes the Wareef no render walkthrough from the live 3D site (2026-12-01), from the Bayt Al Bustan capture script:
   a 360° picture of every stop and every move between stops as a video. Not loaded by the site. To use it:
     1. Run the capture server:  node "Prototype 4 (rendered)/tools/capture-server.js"
     2. Open the live site (Prototype 4 (live)) at  homes/wareef-a28/index.html?tour=upperhall  and wait for the tour.
     3. In the page:  (0, eval)(await (await fetch('http://127.0.0.1:4193/script')).text()); await captureNoRender()
   window.captureStatus shows how far it has got. Time is stepped one frame at a time, so every frame is exact however
   slow the laptop is.

   The moves (owner, 2026-12-01, approved list): each move has one or two videos, chosen by how far the way out lies
   from the stop's own view (its departure heading, where the camera first goes):
     within 45°:  one video, starting on the stop's own view;
     45° to 90°:  two, one from the stop's view and one facing the way out;
     beyond 90°:  one, facing the way out; the player first turns the picture round to it (a turn, then the move).
   The player turns to the start of whichever video is nearest the visitor's view before playing it.
   rooms: the stops made (first floor only for now, owner: "make only the first floor for now"); ways to stops not made
   become "coming soon" buttons. */
async function captureNoRender({ server = 'http://127.0.0.1:4193', fps = 30, width = 1280, height = 720, faceSize = 2048, panoWidth = 8192,
  rooms = ['upperhall', 'family', 'primary', 'bed02', 'bed03', 'bed04'], only = null, shots = true, moves = true, pictures = true, start = 'upperhall' } = {}) {
  const status = (window.captureStatus = { phase: 'starting', shots: [], clips: [], errors: [] });
  /* What was made before: a part not made this time keeps it (the videos' end angles, the stops' pictures and dots). */
  const oldTour = await fetch(`${server}/tour.json`, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const DEG = 180 / Math.PI;
  const wrapDeg = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
  const angles = (from, to) => {
    const dx = to[0] - from[0], dy = to[1] - from[1], dz = to[2] - from[2];
    return { yaw: Math.atan2(dx, dz) * DEG, pitch: Math.atan2(dy, Math.hypot(dx, dz)) * DEG };
  };
  const post = async (url, body) => {
    const response = await fetch(server + url, { method: 'POST', body });
    if (!response.ok) throw new Error(`${url}: ${await response.text()}`);
  };

  /* The page's clock, timers and frame loop, stepped by hand. */
  let now = performance.now();
  let queue = [];
  const timers = new Map();
  let timerId = 0;
  performance.now = () => now;
  window.requestAnimationFrame = (callback) => { queue.push(callback); return queue.length; };
  window.cancelAnimationFrame = () => {};
  window.setTimeout = (callback, ms = 0, ...args) => { timerId += 1; timers.set(timerId, { at: now + ms, callback, args }); return timerId; };
  window.clearTimeout = (id) => timers.delete(id);
  renderer.setAnimationLoop(null);
  const breathe = () => new Promise((done) => { const channel = new MessageChannel(); channel.port1.onmessage = () => done(); channel.port2.postMessage(0); });
  const step = async () => {
    now += 1000 / fps;
    [...timers].filter(([, timer]) => timer.at <= now).sort((a, b) => a[1].at - b[1].at).forEach(([id, timer]) => { timers.delete(id); timer.callback(...timer.args); });
    const due = queue;
    queue = [];
    due.forEach((callback) => callback(now));
    tweens.forEach((item) => {
      const progress = Math.min((now - item.start) / item.ms, 1);
      item.update(item.ease(progress));
      if (progress >= 1) { tweens.delete(item); if (item.movesBuilding) renderer.shadowMap.needsUpdate = true; item.resolve(); }
    });
    if (controls.enabled) controls.update();
    frameHooks.forEach((hook) => hook(now));
    await breathe();
    await breathe();
  };
  const until = async (test, most = 1800) => {
    for (let i = 0; i < most && !test(); i += 1) await step();
    if (!test()) throw new Error('Timed out waiting');
  };
  const settle = async (frames) => {
    for (let i = 0; i < frames; i += 1) { await step(); lamps[0].position.copy(lamps[0].goal); }
  };

  Object.assign(stageEl.style, { position: 'fixed', left: '0', top: '0', width: `${width}px`, height: `${height}px` });
  const fitStage = () => {
    renderer.setSize(width, height, false);
    view.width = width;
    view.height = height;
    camera.aspect = width / height;
    applyView();
  };
  fitStage();
  const gl = renderer.getContext();
  const grab = () => {
    renderer.render(scene, camera);
    const pixels = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    return pixels;
  };
  let sending = [];
  const sendLater = async (url, body) => {
    sending.push(post(url, body));
    if (sending.length >= 4) { await Promise.all(sending); sending = []; }
  };
  const sent = async () => { await Promise.all(sending); sending = []; };

  /* Into the tour, standing at a stop (as the Bustan capture: leave the tour, then start it again at that stop). */
  let inTour = !moneyButtons.hidden;
  const goTo = async (room) => {
    if (inTour) {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      await until(() => state.mode === 'building' && !state.busy);
    } else await until(() => ['floor', 'building'].includes(state.mode) && !state.busy);
    if (typeof hideEndCard === 'function') hideEndCard();
    startAt.set('tour', room);
    if (state.mode === 'floor') startFromPlans();
    else startGuide({ atEntrance: true });
    inTour = true;
    await until(() => !moneyButtons.hidden && moneyButtons.querySelectorAll('.tour-door').length > 0);
    await settle(45);
  };

  /* A stop's 360° picture: six square views from its eye, unwrapped into one equirectangular image. Its middle looks
     along yaw 0 (+z), its edges along yaw 180°; a larger yaw is further left. */
  const capturePano = async (room) => {
    const eye = camera.position.clone();
    renderer.setSize(faceSize, faceSize, false);
    const cam = new THREE.PerspectiveCamera(90, 1, camera.near, camera.far);
    const sheet = Object.assign(document.createElement('canvas'), { width: faceSize, height: faceSize });
    const sheetPen = sheet.getContext('2d', { willReadFrequently: true });
    const faces = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(([x, y, z]) => {
      cam.position.copy(eye);
      cam.up.set(0, 1, 0);
      if (y) cam.up.set(0, 0, y > 0 ? -1 : 1);
      cam.lookAt(eye.x + x, eye.y + y, eye.z + z);
      cam.updateMatrixWorld();
      renderer.render(scene, cam);
      sheetPen.drawImage(renderer.domElement, 0, 0, faceSize, faceSize);
      const m = cam.matrixWorld.elements;
      return { data: sheetPen.getImageData(0, 0, faceSize, faceSize).data, r: [m[0], m[1], m[2]], u: [m[4], m[5], m[6]], f: [-m[8], -m[9], -m[10]] };
    });
    fitStage();
    const W = panoWidth;
    const H = panoWidth / 2;
    const S = faceSize;
    const out = Object.assign(document.createElement('canvas'), { width: W, height: H });
    const outPen = out.getContext('2d');
    const picture = outPen.createImageData(W, H);
    const o = picture.data;
    for (let j = 0; j < H; j += 1) {
      const pitch = Math.PI / 2 - ((j + 0.5) / H) * Math.PI;
      const cp = Math.cos(pitch);
      const dy = Math.sin(pitch);
      for (let i = 0; i < W; i += 1) {
        const yaw = (180 - ((i + 0.5) / W) * 360) / DEG;
        const dx = Math.sin(yaw) * cp;
        const dz = Math.cos(yaw) * cp;
        let face = faces[0];
        let along = -2;
        for (let k = 0; k < 6; k += 1) {
          const f = faces[k].f;
          const d = f[0] * dx + f[1] * dy + f[2] * dz;
          if (d > along) { along = d; face = faces[k]; }
        }
        const x = (face.r[0] * dx + face.r[1] * dy + face.r[2] * dz) / along;
        const y = (face.u[0] * dx + face.u[1] * dy + face.u[2] * dz) / along;
        const px = Math.min(S - 1, Math.max(0, Math.floor(((x + 1) / 2) * S)));
        const py = Math.min(S - 1, Math.max(0, Math.floor(((1 - y) / 2) * S)));
        const from = (py * S + px) * 4;
        const to = (j * W + i) * 4;
        o[to] = face.data[from];
        o[to + 1] = face.data[from + 1];
        o[to + 2] = face.data[from + 2];
        o[to + 3] = 255;
      }
      if (j % 256 === 0) await breathe();
    }
    outPen.putImageData(picture, 0, 0);
    const blob = await new Promise((done) => out.toBlob(done, 'image/jpeg', 0.9));
    await post(`/shot/${room}`, blob);
    status.shots.push(room);
  };

  /* The stop's pictures (2026-12-01, owner: "move over all the functionality of the live site, like the photos"): the
     strip of stills the live site shows at a stop (MONEY_STOP_PICTURES), taken the same way as its takeViews: fov is the
     horizontal angle, a window view hides the sheer curtains, an "inside" view is drawn in the indoor look. */
  const stopPictures = async (room) => {
    const views = (typeof MONEY_STOP_PICTURES !== 'undefined' && MONEY_STOP_PICTURES[room]) || [];
    const saved = { position: camera.position.clone(), quaternion: camera.quaternion.clone(), fov: camera.fov, aspect: camera.aspect };
    const list = [];
    for (let i = 0; i < Math.min(4, views.length); i += 1) {
      const { eye, look, fov, inside, window: outOfWindow, title } = views[i];
      const curtains = outOfWindow ? moneyCurtains() : [];
      curtains.forEach((item) => { item.visible = false; });
      camera.aspect = 16 / 9;
      camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) / camera.aspect));
      camera.updateProjectionMatrix();
      camera.position.set(...eye);
      camera.lookAt(...look);
      camera.updateMatrixWorld();
      const before = inside ? { look: { ...lookNow }, ceilings: floorParts.map((item) => item.ceiling.visible) } : null;
      if (before) { floorParts.forEach((item) => { item.ceiling.visible = true; }); mixLook(before.look, 'inside', 1); }
      [walkRing, tagsRoot, sunPathGroup].forEach((item) => { if (item) item.visible = false; });
      const url = renderToPicture(camera, 1600, 900).toDataURL('image/jpeg', 0.88);
      if (before) { floorParts.forEach((item, k) => { item.ceiling.visible = before.ceilings[k]; }); mixLook(before.look, 'inside', 0); }
      curtains.forEach((item) => { item.visible = true; });
      await post(`/still/pictures/${room}-${i}`, await (await fetch(url)).blob());
      const floor = SITE.floors[moneyLevelAt(eye[1])];
      list.push({ file: `pictures/${room}-${i}.jpg`, title: floor && title ? `${floor.name} · ${title}` : title || '' });
    }
    camera.position.copy(saved.position);
    camera.quaternion.copy(saved.quaternion);
    camera.fov = saved.fov;
    camera.aspect = saved.aspect;
    camera.updateProjectionMatrix();
    return list;
  };
  /* The stop's detail dots (TOUR_POINTS, tour-points.js) as angles from its eye; a dot with something in the way is left out, as the live site does. */
  const stopPoints = (room, eye) => {
    /* As tour-points.js: the first point is the place itself, 3.2 m ahead of the stop's view and 0.75 m above the eye
       (it gets the room's own colour); what can hide a dot is the house as drawn, not glass. */
    const shot = MONEY_SHOTS[MONEY_ROOMS[room].shot];
    const ahead = new THREE.Vector3(shot.look[0] - eye[0], 0, shot.look[2] - eye[2]).normalize();
    const list = ((typeof TOUR_POINTS !== 'undefined' && TOUR_POINTS[room]) || []).map((point, i) => (i === 0 ? { ...point, room: true, at: [eye[0] + ahead.x * 3.2, eye[1] + 0.75, eye[2] + ahead.z * 3.2] } : point));
    const blockers = [];
    scene.traverse((item) => {
      if (!item.isMesh || !item.material || item.material.visible === false || item.material.transparent) return;
      let node = item;
      while (node) { if (!node.visible) return; node = node.parent; }
      blockers.push(item);
    });
    return list.filter(({ at }) => {
      const from = new THREE.Vector3(...eye);
      const to = new THREE.Vector3(...at);
      const ray = new THREE.Raycaster(from, to.clone().sub(from).normalize(), 0.05, from.distanceTo(to) - 0.35);
      ray.camera = camera;
      return !ray.intersectObjects(blockers, false).length;
    }).map(({ at, title, text, room: own }) => ({ ...angles(eye, at), title, text, room: !!own }));
  };

  /* Where a move first goes: the camera's heading once it is 0.4 m from the stop. */
  const departure = (choice, eye) => {
    const move = moneyLinkMove(choice.link, choice.backwards);
    const p = new THREE.Vector3();
    const look = new THREE.Vector3();
    for (let i = 1; i <= 400; i += 1) {
      move.pose(i / 400, p, look);
      if (Math.hypot(p.x - eye[0], p.z - eye[2]) >= 0.4) return angles(eye, p.toArray()).yaw;
    }
    return angles(eye, p.toArray()).yaw;
  };
  /* The approved rule: the start angles (offsets from the stop's own view, degrees, left positive). */
  const startOffsets = (off) => {
    const a = Math.abs(off);
    const r = Math.round(off * 10) / 10;
    if (a <= 45) return [0];
    if (a <= 90) return [0, r];
    return [r];
  };

  const captureClip = async (room, choice, offset, name) => {
    await goTo(room);
    filmPan.yaw = offset / DEG;
    await settle(3);
    let frame = 0;
    const send = async () => { await sendLater(`/frame/${name}/${frame}?w=${width}&h=${height}`, grab()); frame += 1; };
    await send();
    const button = [...moneyButtons.querySelectorAll('button')].find((item) => item.dataset.to === choice.to);
    if (!button) throw new Error(`No button from ${room} to ${choice.to}`);
    button.click();
    let guard = 0;
    while (moneyButtons.hidden && guard < 900) { await step(); await send(); guard += 1; }
    for (let tail = 0; tail < 36 && lamps[0].position.distanceTo(lamps[0].goal) > 0.01; tail += 1) { await step(); await send(); }
    lamps[0].position.copy(lamps[0].goal);
    await send();
    const look = new THREE.Vector3();
    camera.getWorldDirection(look);
    const end = { yaw: Math.atan2(look.x, look.z) * DEG, pitch: Math.asin(look.y) * DEG, fov: camera.fov };
    await sent();
    await post(`/finish/${name}?fps=${fps}`, '');
    status.clips.push(name);
    return end;
  };

  const tour = { start, frame: { width, height }, rooms: {}, links: [], placeholders: [] };
  rooms.forEach((key) => {
    const shot = MONEY_SHOTS[MONEY_ROOMS[key].shot];
    const v = angles(shot.eye, shot.look);
    tour.rooms[key] = { name: moneyRoomName(key), image: `shots/${key}.jpg`, range: { left: 180, width: 360 }, yaw: v.yaw, pitch: v.pitch, fov: shot.fov, pan: [180, 180], inside: MONEY_ROOMS[key].inside, eye: shot.eye, tilt: shot.tilt ? [Math.max(18, shot.tilt[0]), 18] : undefined };
  });
  /* A doorway's outline as the player draws it: its corners as [yaw, pitch] from the stop's eye. */
  /* Every way is the place itself to click, as on the live site (owner, 2026-12-01: "i dont like that i cant click on the rooms themselves"): its doorway or opening, or, where there is no door leaf, the soft patch the live site lights (soft). */
  const outlineOf = (shape, eye) => (shape ? shape.map((c) => { const a = angles(eye, [c.x, c.y, c.z]); return [a.yaw, a.pitch]; }) : undefined);

  try {
    if (!inTour) await until(() => ['floor', 'building'].includes(state.mode) && !state.busy);
    for (const room of rooms) {
      const wanted = !only || only.includes(room);
      const shot = MONEY_SHOTS[MONEY_ROOMS[room].shot];
      const base = angles(shot.eye, shot.look).yaw;
      if (wanted && shots) {
        status.phase = `360° picture of ${room}`;
        await goTo(room);
        await capturePano(room);
      }
      if (wanted && pictures) {
        status.phase = `pictures of ${room}`;
        if (!(wanted && shots)) await goTo(room);
        tour.rooms[room].pictures = await stopPictures(room);
        tour.rooms[room].points = stopPoints(room, shot.eye);
      } else if (oldTour && oldTour.rooms[room]) {
        tour.rooms[room].pictures = oldTour.rooms[room].pictures;
        tour.rooms[room].points = oldTour.rooms[room].points;
      }
      for (const choice of moneyChoices(room)) {
        const anchor = moneyAnchor(choice, shot.eye);
        const button = angles(shot.eye, anchor);
        const shape = moneyWayShape(choice, shot.eye, anchor);
        /* A way to a stop not made yet: a "coming soon" button that turns the view to it. */
        if (!rooms.includes(choice.to)) {
          const label = MONEY_ROOMS[choice.to].level === 2 || choice.to.startsWith('roof') ? 'Roof' : 'Ground floor';
          tour.placeholders.push({ room, label, button, face: button.yaw, door: outlineOf(shape, shot.eye), soft: !!(shape && shape.soft) });
          continue;
        }
        const off = wrapDeg(departure(choice, shot.eye) - base);
        /* No bottom row: as on the live site, a way behind the view is found by turning round to it. */
        const link = { from: room, to: choice.to, label: moneyRoomName(choice.to), bottom: false, button, door: outlineOf(shape, shot.eye), soft: !!(shape && shape.soft), departure: Math.round(off), clips: [], end: null };
        const offsets = startOffsets(off);
        for (let k = 0; k < offsets.length; k += 1) {
          const name = `${room}-to-${choice.to}-${k + 1}`;
          link.clips.push({ file: `moves/${name}.mp4`, startYaw: wrapDeg(base + offsets[k]) });
          if (wanted && moves) {
            status.phase = `move ${name}`;
            try {
              link.end = await captureClip(room, choice, offsets[k], name);
            } catch (error) {
              status.errors.push(`${name}: ${error.message}`);
            }
          }
        }
        if (!link.end && oldTour) {
          const was = oldTour.links.find((l) => l.from === link.from && l.to === link.to);
          if (was && was.end) link.end = was.end;
        }
        if (!link.end) {
          const toShot = MONEY_SHOTS[MONEY_ROOMS[choice.to].shot];
          const how = choice.backwards ? (choice.link.back || {}) : choice.link;
          const rest = angles(toShot.eye, toShot.look);
          link.end = { yaw: wrapDeg(rest.yaw + moneyTurnToward(toShot, how.arrive) * DEG), pitch: rest.pitch, fov: toShot.fov };
        }
        tour.links.push(link);
      }
    }
    status.phase = 'writing tour.json';
    await post('/tour', JSON.stringify(tour, null, 1));
    status.phase = 'done';
  } catch (error) {
    status.errors.push(error.message);
    status.phase = 'stopped';
  }
  window.captureTour = tour;
  return status;
}
