/* Prototype 4 (rendered): the orbit film with the live floor glow, and the flights between the orbit and each floor's
   plan (2026-12-04, owner: "the goal for the rendered site is to be exactly like the live site but have it pre rendered";
   "dont make animations for each room just from each floor and in/out to orbit"; "the floors dont highlight").
   Made from the live site's own scene and functions, its clock stepped by hand so every frame is exact however slow
   the laptop is. Not loaded by the site. Run the capture server, open the live site at  homes/wareef-a28/index.html
   (no ?tour, so it comes to the orbit), then in the page:
     (0, eval)(await (await fetch('http://127.0.0.1:4193/script/flights')).text()); await captureFlights()
   captureFlights({ orbit: false }) skips the film, { flights: false } the flights, { levels: [1], starts: [0] } one.
   Refresh the live page afterwards.

   orbit.mp4 (1600 x 1800, 60 fps, 3240 frames, one turn in 54 s):
     top        1600 x 900   the picture, with the live orbit's own centring slide (orbitCentreTable) on every frame
     800 x 450 tiles below it:
       left     the floor under the pointer: the live site's own click boxes (floor.hits, the house's footprint the
                height of each floor) drawn in flat colours, red ground, green first, blue roof annex; nearest wins,
                as the live raycast does, so a tree in front of the house still points at the floor behind it
       right    the ground floor's glow
       2nd row  the first floor's glow (left) and the roof annex's (right)
     A glow tile is exactly what lighting that floor adds to the picture on the live site (tour.js setHoverFloor:
     walls and slab glowing gold, FLOOR_GLOW; the glass lit; the gold outline along its walls): the picture with the
     floor lit, less the picture without, in grey. The site adds it back in gold, faded in and out as the live glow is.
   orbit.json  also has, for every degree, where each floor's tip line starts (the live site's anchor: the house's
               south-east corner at mid floor, FOOT.east, FOOT.south).
   flights\in-<floor>-<start>.mp4 and out-<floor>-<start>.mp4 (1600 x 900, 60 fps): the live enterFloor from the orbit
               at each of STARTS evenly spaced angles to the plan, and exitFloor from the plan back to that angle, with
               a second of the orbit picking up again after it, as the live site does. flights.json lists them. */
async function captureFlights({ server = 'http://127.0.0.1:4193', orbit = true, flights = true, levels = [0, 1, 2], starts = null, opening = false, count = 18, width = 1600, height = 900, frames = 3240 } = {}) {
  const status = (window.captureStatus = { phase: 'starting', done: [], errors: [] });
  const post = async (url, body) => {
    const response = await fetch(server + url, { method: 'POST', body });
    if (!response.ok) throw new Error(`${url}: ${await response.text()}`);
    return response.text();
  };
  const toBlob = (canvas, quality = 0.92) => new Promise((done) => canvas.toBlob(done, 'image/jpeg', quality));
  const fps = 60;

  /* The page's clock, stepped by hand. */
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
  let lastShadowDraw = 0;
  const frameCopy = document.createElement('canvas');
  const frameCopyPen = frameCopy.getContext('2d');
  /* One frame exactly as the live loop (stage.js) runs it, always drawn. */
  const step = async (draw = true) => {
    now += 1000 / fps;
    [...timers].filter(([, timer]) => timer.at <= now).sort((a, b) => a[1].at - b[1].at).forEach(([id, timer]) => { timers.delete(id); timer.callback(...timer.args); });
    const due = queue;
    queue = [];
    due.forEach((callback) => callback(now));
    let buildingMoved = false;
    tweens.forEach((item) => {
      const progress = Math.min((now - item.start) / item.ms, 1);
      item.update(item.ease(progress));
      if (item.movesBuilding) buildingMoved = true;
      if (progress >= 1) { tweens.delete(item); if (item.movesBuilding) renderer.shadowMap.needsUpdate = true; item.resolve(); }
    });
    if (controls.enabled) controls.update();
    frameHooks.forEach((hook) => hook(now));
    if (draw) {
      if (buildingMoved && now - lastShadowDraw > 280) renderer.shadowMap.needsUpdate = true;
      if (renderer.shadowMap.needsUpdate) lastShadowDraw = now;
      hideHelpers();
      renderHooks.forEach((hook) => hook(now));
      renderer.render(scene, camera);
      /* Kept at once: once the page breathes, the browser may clear the 3D canvas, and a frame read from it then is
         black (the black flashes in the first flights, 2026-12-04). */
      if (frameCopy.width !== gl.width || frameCopy.height !== gl.height) Object.assign(frameCopy, { width: gl.width, height: gl.height });
      frameCopyPen.globalCompositeOperation = 'copy';
      frameCopyPen.drawImage(gl, 0, 0);
    }
    await breathe();
  };
  const until = async (test, most = 3000) => {
    for (let i = 0; i < most && !test(); i += 1) await step();
    if (!test()) throw new Error('Timed out waiting');
  };
  const hideHelpers = () => { [typeof walkRing !== 'undefined' && walkRing, typeof tagsRoot !== 'undefined' && tagsRoot, typeof sunPathGroup !== 'undefined' && sunPathGroup].forEach((item) => { if (item) item.visible = false; }); };

  /* The live page takes no mouse or keys while this runs, and no floor stays lit from where the mouse last was. */
  const shield = Object.assign(document.createElement('div'), { title: 'Capturing for Prototype 4 (rendered). Please wait.' });
  Object.assign(shield.style, { position: 'fixed', inset: '0', zIndex: '2147483647', cursor: 'wait', background: 'transparent' });
  const swallow = (event) => { event.stopPropagation(); event.preventDefault(); };
  const EVENTS = ['pointerdown', 'pointermove', 'pointerup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'contextmenu', 'pointerleave'];
  EVENTS.forEach((type) => window.addEventListener(type, swallow, true));
  document.body.append(shield);
  if (typeof pointer !== 'undefined' && pointer.set) pointer.set(9, 9);

  Object.assign(stageEl.style, { position: 'fixed', left: '0', top: '0', width: `${width}px`, height: `${height}px` });
  renderer.setSize(width, height, false);
  view.width = width;
  view.height = height;
  camera.aspect = width / height;
  applyView();
  const gl = renderer.domElement;

  /* The picture as the visitor sees it: the 3D view with the live site's dissolve still (fadeStill) laid over it. */
  const sheet = Object.assign(document.createElement('canvas'), { width, height });
  const pen = sheet.getContext('2d');
  const drawView = (ctx, w, h) => {
    ctx.drawImage(frameCopy, 0, 0, frameCopy.width, frameCopy.height, 0, 0, w, h);
    if (typeof fadeStill !== 'undefined' && !fadeStill.hidden) {
      const alpha = Number(fadeStill.style.opacity || 1);
      if (alpha > 0) {
        ctx.globalAlpha = alpha;
        ctx.drawImage(fadeStill, 0, 0, fadeStill.width, fadeStill.height, 0, 0, w, h);
        ctx.globalAlpha = 1;
      }
    }
  };

  /* The orbit's circle, the live site's own (walk.js): angle going down as it turns, starting facing the street. */
  const c = ORBIT.centre;
  const start = Math.atan2(heroPose().position.x - c.x, heroPose().position.z - c.z);
  const angleOf = (f) => start - (f * 2 * Math.PI) / frames;
  const placeOn = (f) => {
    const a = angleOf(f);
    controls.target.copy(c);
    camera.position.set(c.x + Math.sin(a) * orbitReach(), c.y + orbitRise(), c.z + Math.cos(a) * orbitReach());
    camera.lookAt(c);
    /* The live orbit's centring slide for this angle, exactly (walk.js orbitCentring), so it never lags behind. */
    const table = orbitCentreTable();
    if (table) {
      const turn = (Math.atan2(camera.position.x - c.x, camera.position.z - c.z) / (Math.PI * 2) + 1) % 1;
      const at = turn * table.length;
      const k = Math.floor(at) % table.length;
      const t = at - Math.floor(at);
      const [ax, ay] = table[k];
      const [bx, by] = table[(k + 1) % table.length];
      orbitCentring.x = ax + (bx - ax) * t;
      orbitCentring.y = ay + (by - ay) * t;
      view.shiftX = orbitCentring.x;
      view.shiftY = orbitCentring.y;
    }
    applyView();
    camera.updateMatrixWorld();
  };
  /* Where a film time (seconds) lands for the camera's angle now. */
  const filmTimeOfCamera = () => {
    const a = Math.atan2(camera.position.x - c.x, camera.position.z - c.z);
    let turns = (start - a) / (2 * Math.PI);
    turns -= Math.floor(turns);
    return (turns * frames) / fps;
  };

  const restore = () => {
    EVENTS.forEach((type) => window.removeEventListener(type, swallow, true));
    shield.remove();
  };

  try {
    await until(() => (state.mode === 'show' && typeof moneyButtons !== 'undefined' && !moneyButtons.hidden) || (state.mode === 'building' && !state.busy), 6000);
    for (let i = 0; i < 30; i += 1) await step();
    if (!inOrbit()) {
      goToOrbit();
      await until(() => state.mode === 'building' && !state.busy && inOrbit(), 6000);
    }
    /* The live site's fixed look (its fixed day's sunset less 0.35 h), as everything else on the rendered site. */
    setDayTime(day.set - 0.35);
    for (let i = 0; i < 30; i += 1) await step();
    if (typeof setHoverFloor === 'function') setHoverFloor(null);
    floorParts.forEach((floor) => { floor.glow = floor.glowTarget = 0; paintGlass(floor); if (typeof fitFloorOutline === 'function') fitFloorOutline(floor); });

    if (orbit) {
      status.phase = 'orbit film';
      orbitState.on = false;
      controls.enabled = false;
      const TW = width / 2;
      const TH = height / 2;
      const film = Object.assign(document.createElement('canvas'), { width, height: height + TH * 2 });
      const filmPen = film.getContext('2d');
      const half = () => Object.assign(document.createElement('canvas'), { width: TW, height: TH });
      const base = half();
      const basePen = base.getContext('2d');
      const lit = half();
      const litPen = lit.getContext('2d');
      const TILES = { mask: [0, height], glow: [[TW, height], [0, height + TH], [TW, height + TH]] };
      /* The click boxes in flat colours, everything else left undrawn. */
      const hits = new Set(floorParts.flatMap((floor) => floor.hits));
      const boxColour = new Map(floorParts.flatMap((floor) => floor.hits.map((hit) => [hit, new THREE.MeshBasicMaterial({ color: [0xff0000, 0x00ff00, 0x0000ff][floor.level], toneMapped: false, fog: false })])));
      const hidden = new THREE.MeshBasicMaterial({ visible: false });
      const drawBoxes = () => {
        const swapped = [];
        scene.traverse((item) => {
          if (item.isMesh) { swapped.push([item, 'material', item.material]); item.material = hits.has(item) ? boxColour.get(item) : hidden; }
          else if ((item.isPoints || item.isLine || item.isSprite) && item.visible) { swapped.push([item, 'visible', true]); item.visible = false; }
        });
        const saved = { background: scene.background, fog: scene.fog };
        scene.background = new THREE.Color(0x000000);
        scene.fog = null;
        renderer.render(scene, camera);
        filmPen.drawImage(gl, 0, 0, gl.width, gl.height, TILES.mask[0], TILES.mask[1], TW, TH);
        swapped.forEach(([item, key, value]) => { item[key] = value; });
        scene.background = saved.background;
        scene.fog = saved.fog;
      };
      const tips = [];
      const tipOf = (floor) => {
        const v = new THREE.Vector3(FOOT.east, levelY(floor.level) + FLOOR_H / 2, FOOT.south).project(camera);
        return [+((v.x + 1) / 2).toFixed(4), +((1 - v.y) / 2).toFixed(4)];
      };
      for (let f = 0; f < frames; f += 1) {
        placeOn(f);
        await step(false);
        placeOn(f);
        hideHelpers();
        renderer.render(scene, camera);
        filmPen.fillStyle = '#000';
        filmPen.fillRect(0, 0, film.width, film.height);
        filmPen.drawImage(gl, 0, 0, gl.width, gl.height, 0, 0, width, height);
        basePen.drawImage(gl, 0, 0, gl.width, gl.height, 0, 0, TW, TH);
        drawBoxes();
        for (const floor of floorParts) {
          floor.glow = 1;
          paintGlass(floor);
          renderer.render(scene, camera);
          litPen.globalCompositeOperation = 'copy';
          litPen.drawImage(gl, 0, 0, gl.width, gl.height, 0, 0, TW, TH);
          litPen.globalCompositeOperation = 'difference';
          litPen.drawImage(base, 0, 0);
          litPen.globalCompositeOperation = 'source-over';
          floor.glow = 0;
          paintGlass(floor);
          filmPen.filter = 'grayscale(1)';
          filmPen.drawImage(lit, ...TILES.glow[floor.level]);
          filmPen.filter = 'none';
        }
        if (f % 9 === 0) tips.push(floorParts.map(tipOf));
        await post(`/frame/orbit/${f}?type=jpg`, await toBlob(film, 0.92));
        if (f % 60 === 0) status.done.push(`film ${f}`);
      }
      status.phase = 'making the orbit film';
      await post('/finish/orbit?fps=60&gop=6', '');
      await post('/json/orbit', JSON.stringify({
        video: 'orbit.mp4', fps, frames, perDegree: frames / 360, seconds: frames / fps, width, height, degrees: 360,
        maskInFilm: { x: TILES.mask[0], y: TILES.mask[1], width: TW, height: TH },
        glowInFilm: TILES.glow.map(([x, y]) => ({ x, y, width: TW, height: TH })),
        filmHeight: film.height,
        /* The glow tiles are grey: the live glow's added light, as its brightness (Rec. 601 weights, the canvas grayscale). */
        glowColour: [0.902, 0.741, 0.486],
        tips,
        floors: SITE.floors.map((f, i) => ({ level: i, number: f.number, name: f.name, status: f.status, price: f.price, beds: f.beds, baths: f.baths, area: f.area })),
      }));
      status.done.push('orbit film');
    }

    if (flights) {
      status.phase = 'flights';
      /* The floors not made this time keep their flights (flights.json is added to, not replaced). */
      const before = await fetch(`${server}/flights.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
      const list = { count, fps, width, height, frames, levels: (before && before.levels) || {}, ...(before && before.opening ? { opening: before.opening } : {}) };
      const which = starts || Array.from({ length: count }, (_, k) => k);
      /* Records frames while a live move runs, then a few more, and makes them into flights\<name>.mp4. */
      const record = async (name, move, tail = 0) => {
        let done = false;
        const running = Promise.resolve(move()).then(() => { done = true; });
        let n = 0;
        /* Up to four frames on their way to the server at once, so the next frame is drawn meanwhile. */
        const sending = new Set();
        const grab = async () => {
          pen.clearRect(0, 0, width, height);
          drawView(pen, width, height);
          const blob = await toBlob(sheet, 0.9);
          const job = post(`/frame/${name}/${n}?type=jpg`, blob).finally(() => sending.delete(job));
          sending.add(job);
          n += 1;
          if (sending.size >= 4) await Promise.race(sending);
        };
        for (let i = 0; i < 3000 && !done; i += 1) { await step(); await grab(); }
        await running;
        for (let i = 0; i < tail; i += 1) { await step(); await grab(); }
        await Promise.all(sending);
        await post(`/finish/${name}?fps=${fps}&gop=${fps}`, '');
        return n;
      };
      for (const level of levels) {
        const entry = (list.levels[level] = []);
        for (const k of which) {
          if (window.captureStop) throw new Error('stopped by hand (window.captureStop)');
          const f = Math.round((k * frames) / count);
          /* In the orbit, still, at this start. */
          orbitState.on = false;
          controls.enabled = false;
          placeOn(f);
          await step();
          placeOn(f);
          const inName = `in-${level}-${String(k).padStart(2, '0')}`;
          const inFrames = await record(inName, () => enterFloor(level));
          if (state.mode !== 'floor') throw new Error(`${inName}: did not reach the plan`);
          for (let i = 0; i < 10; i += 1) await step();
          /* The plan picture is the flight's own last frame (with the live plan's blurred ground under an upper floor), so the
             flight lands on it exactly. The plan's camera is the same, so plans.json's room shapes still fit. */
          if (k === which[0]) {
            pen.clearRect(0, 0, width, height);
            drawView(pen, width, height);
            await post(`/still/plans/floor-${level}`, await toBlob(sheet, 0.92));
          }
          /* Back out, with a second of the orbit picking up again after landing (startOrbit(false), the centring slide). */
          const outName = `out-${level}-${String(k).padStart(2, '0')}`;
          const outFrames = await record(outName, () => exitFloor(), fps);
          const endTime = filmTimeOfCamera();
          entry.push({ start: k, startTime: f / fps, in: `flights/${inName}.mp4`, inFrames, out: `flights/${outName}.mp4`, outFrames, endTime: +endTime.toFixed(4), endSpeed: +orbitState.speed.toFixed(5), fullSpeed: +orbitSpeed().toFixed(5) });
          status.done.push(`${inName} ${inFrames} / ${outName} ${outFrames}`);
          await post('/json/flights', JSON.stringify(list));
        }
      }
      /* The page's opening (walk.js startOpening): the drop from the sky to the street, the hold, the lift into the orbit,
         and a second of the orbit after it, at full speed. */
      if (opening) {
        status.phase = 'opening';
        orbitState.on = false;
        controls.enabled = false;
        state.busy = true;
        const openingFrames = await record('opening', () => startOpening(), fps);
        list.opening = { file: 'flights/opening.mp4', frames: openingFrames, endTime: +filmTimeOfCamera().toFixed(4), endSpeed: +orbitState.speed.toFixed(5), fullSpeed: +orbitSpeed().toFixed(5) };
        status.done.push(`opening ${openingFrames}`);
        await post('/json/flights', JSON.stringify(list));
      }
    }
    status.phase = 'done';
  } catch (error) {
    status.errors.push(error.message);
    status.phase = 'stopped';
  } finally {
    restore();
  }
  return status;
}
