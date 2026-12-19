/* The floor plan minimap, as the live site's (Prototype 4 (live), js/minimap.js; owner, 2026-12-01: "a visual of the floor
   plan that is flat in grey/golden colour ... shows the user's position and where he is looking with a cone shape; when I
   hover over it I want to be able to click where I can go and have the rooms that have connections to my current
   highlighted"; bottom left, small until hovered).
   Added 2026-12-04 (owner: "make the rendered one as close to the live in terms of usability and feel and visuality").
   No 3D here, so the plan is drawn flat from the rooms' own measurements (content.js, SITE.floors[].rooms and spaces):
   the floor in grey, every room's walls in gold, the stair well with its treads. Same size, colours, place and
   behaviour as the live one: the gold dot and cone are where you stand and look; on a move the dot travels with the
   film; hovering grows it and lights the rooms you can go to; a click takes that way (the same as its doorway). */
(() => {
  const MAP = {
    /* The part of the plot drawn, in metres (the live site's MINIMAP): x west to east, z rear (north) to street (south). */
    west: -5.2, east: 5.2, north: -15.4, south: 16.2,
    scale: 6, detail: 30, cone: 3.6,
  };
  /* The stair well (building.js SHAFT on the live site). */
  const SHAFT = { west: 2.25, east: 4.74, north: -5.1, south: -0.47, turn: 3.72 };
  const W = MAP.east - MAP.west;
  const D = MAP.south - MAP.north;
  const NS = 'http://www.w3.org/2000/svg';
  const walk = window.Walkthrough;
  const stage = document.getElementById('stage');
  const app = document.getElementById('app');
  const make = (tag, attrs, parent) => {
    const item = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([key, value]) => item.setAttribute(key, value));
    parent.append(item);
    return item;
  };

  const box = Object.assign(document.createElement('div'), { className: 'minimap', hidden: true });
  const title = Object.assign(document.createElement('div'), { className: 'minimap-floor' });
  const paper = Object.assign(document.createElement('div'), { className: 'minimap-paper' });
  const plan = Object.assign(document.createElement('canvas'), { className: 'minimap-plan' });
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'minimap-marks');
  svg.setAttribute('viewBox', `${MAP.west} ${MAP.north} ${W} ${D}`);
  svg.setAttribute('preserveAspectRatio', 'none');
  const defs = make('defs', {}, svg);
  const fade = make('radialGradient', { id: 'minimap-cone', cx: 0, cy: 0, r: MAP.cone, gradientUnits: 'userSpaceOnUse' }, defs);
  make('stop', { offset: '0', 'stop-color': '#4a7a91', 'stop-opacity': '0.95' }, fade);
  make('stop', { offset: '1', 'stop-color': '#5e8fa6', 'stop-opacity': '0' }, fade);
  const here = make('rect', { class: 'minimap-here' }, svg);
  const targets = make('g', { class: 'minimap-targets' }, svg);
  const me = make('g', { class: 'minimap-me' }, svg);
  const cone = make('path', { class: 'minimap-cone', fill: 'url(#minimap-cone)' }, me);
  const pulse = make('circle', { class: 'minimap-pulse', r: 0.3 }, me);
  make('animate', { attributeName: 'r', values: '0.3;0.95', dur: '2.4s', repeatCount: 'indefinite' }, pulse);
  make('animate', { attributeName: 'opacity', values: '0.9;0', dur: '2.4s', repeatCount: 'indefinite' }, pulse);
  make('circle', { class: 'minimap-dot', r: 0.32 }, me);
  const label = Object.assign(document.createElement('div'), { className: 'minimap-label' });
  paper.append(plan, svg, label);
  /* The outside stop (the panorama looking at the villa) as a place on the map, in its empty strip in front of the
     house (owner 12-19: "i want the outside ... to be on the minimap, not the end of the screen"). */
  const outBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'minimap-out', hidden: true });
  outBtn.addEventListener('click', (event) => { event.stopPropagation(); box.classList.remove('is-open'); window.dispatchEvent(new CustomEvent('walk-door')); walk.goTo('outside'); });
  /* The whole floor plan, from the map's empty strip too (owner 12-19: "floor plan button in the mini map"). */
  const planBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'minimap-out minimap-plan-btn' });
  planBtn.addEventListener('click', (event) => { event.stopPropagation(); box.classList.remove('is-open'); window.dispatchEvent(new CustomEvent('mini-plan')); });
  const chips = Object.assign(document.createElement('div'), { className: 'minimap-chips' });
  chips.append(planBtn, outBtn);
  const paintOut = () => {
    const en = document.documentElement.lang === 'en';
    outBtn.textContent = en ? 'Outside the house' : 'خارج المنزل';
    planBtn.textContent = en ? 'Floor plan' : 'المخطط الكامل';
  };
  paintOut();
  new MutationObserver(paintOut).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  box.append(title, paper, chips);
  stage.append(box);
  paper.style.width = `${W * MAP.scale}px`;
  paper.style.height = `${D * MAP.scale}px`;

  const spacesOf = (level) => {
    const f = SITE.floors[level] || {};
    return [...(f.rooms || []), ...(f.spaces || [])].filter((s) => s.rect);
  };
  /* Which floor a stop is on, from its eye height (the live site's moneyLevelAt: floors at 0, 3.55 and 6.9 m). */
  const levelAt = (y) => (y > 6.5 ? 2 : y > 3.2 ? 1 : 0);
  const stopLevel = (key) => levelAt(walk.stops[key].eye[1]);
  /* The room a stop stands in: by name, or the one holding its eye (the live site's roomOfNode). */
  const rectOf = (key) => {
    const stop = walk.stops[key];
    const spaces = spacesOf(stopLevel(key));
    const [x, , z] = stop.eye;
    const found = spaces.find((s) => s.name.toLowerCase() === stop.name.toLowerCase())
      || spaces.find((s) => x >= s.rect[0] && x <= s.rect[2] && z >= s.rect[1] && z <= s.rect[3]);
    return found ? found.rect : [x - 1.2, z - 1.2, x + 1.2, z + 1.2];
  };

  /* The plan of a floor, drawn once: grey floor, gold walls (a band round every room, so shared walls read as one), the
     stair well's treads in a paler gold. */
  const plans = [];
  const paint = (level) => {
    if (plans[level]) return plans[level];
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(W * MAP.detail), height: Math.round(D * MAP.detail) });
    const pen = canvas.getContext('2d');
    pen.setTransform(MAP.detail, 0, 0, MAP.detail, -MAP.west * MAP.detail, -MAP.north * MAP.detail);
    const spaces = spacesOf(level);
    const rects = [...spaces.map((s) => s.rect)];
    if (level > 0) rects.push([SHAFT.west, SHAFT.north, SHAFT.east, SHAFT.south]);
    pen.fillStyle = '#dce6e9'; /* the new interface's colours (2026-12-17): light blue-grey floor, charcoal walls */
    rects.forEach(([w, n, e, s]) => pen.fillRect(w, n, e - w, s - n));
    /* Open spaces (terraces) a shade lighter, as they are outdoors. */
    pen.fillStyle = '#eef2f3';
    spaces.filter((s) => s.open).forEach(({ rect: [w, n, e, s] }) => pen.fillRect(w, n, e - w, s - n));
    if (level > 0) {
      pen.strokeStyle = '#7b8a91';
      pen.lineWidth = 0.05;
      pen.beginPath();
      for (let z = SHAFT.north + 0.28; z < SHAFT.south - 0.1; z += 0.28) {
        pen.moveTo(SHAFT.west + 0.08, z);
        pen.lineTo(SHAFT.turn - 0.06, z);
      }
      pen.stroke();
      pen.lineWidth = 0.08;
      pen.strokeRect(SHAFT.west, SHAFT.north, SHAFT.east - SHAFT.west, SHAFT.south - SHAFT.north);
    }
    pen.strokeStyle = '#24343c';
    pen.lineWidth = 0.13;
    pen.lineJoin = 'miter';
    spaces.filter((s) => !s.open).forEach(({ rect: [w, n, e, s] }) => pen.strokeRect(w, n, e - w, s - n));
    pen.strokeStyle = '#9aa5aa';
    pen.lineWidth = 0.07;
    spaces.filter((s) => s.open).forEach(({ rect: [w, n, e, s] }) => pen.strokeRect(w, n, e - w, s - n));
    plans[level] = canvas;
    return canvas;
  };
  /* The live minimap's own plan of each floor (its model cut and drawn from above, saved from the live page as
     minimap\floor-<level>.png, the same size); the plan drawn above stands in only if one cannot be loaded. */
  const pictures = [0, 1, 2].map((level) => {
    const img = new Image();
    img.onload = () => { if (shownLevel === level) { shownLevel = -1; showLevel(level); } };
    img.src = `minimap/floor-${level}.png`;
    return img;
  });
  let shownLevel = -1;
  const showLevel = (level) => {
    if (level === shownLevel) return;
    shownLevel = level;
    const picture = pictures[level];
    const drawn = picture && picture.complete && picture.naturalWidth ? picture : paint(level);
    plan.width = drawn.width;
    plan.height = drawn.height;
    plan.getContext('2d').drawImage(drawn, 0, 0);
    title.textContent = (SITE.floors[level] && SITE.floors[level].name) || '';
    lastTargets = '';
  };

  let lastTargets = '';
  let hot = null;
  const setLabel = (text, x, z) => {
    label.textContent = text || '';
    label.classList.toggle('on', !!text);
    if (text) {
      label.style.left = `${((x - MAP.west) / W) * 100}%`;
      label.style.top = `${((z - MAP.north) / D) * 100}%`;
    }
  };
  /* The ways on, as places on the plan: rooms on this floor, and a chip on the stair for each way up or down. */
  const buildTargets = (room, level) => {
    const signature = `${room}|${level}`;
    if (signature === lastTargets) return;
    lastTargets = signature;
    targets.replaceChildren();
    hot = null;
    setLabel('');
    const [hw, hn, he, hs] = rectOf(room);
    here.setAttribute('x', hw);
    here.setAttribute('y', hn);
    here.setAttribute('width', Math.max(he - hw, 0));
    here.setAttribute('height', Math.max(hs - hn, 0));
    /* Every stop on this floor is a place to go (2026-12-07, owner: "move anywhere in the floor by connecting paths"):
       one not next door is reached by playing the existing moves one after another (walkthrough.js goTo). The ways off
       the floor (the stair) stay as they were. */
    const rooms = Object.keys(walk.stops)
      .filter((key) => key !== room && key !== 'outside' && stopLevel(key) === level && walk.canReach(key)) /* outside: its own chip below */
      .map((key) => {
        const [w, n, e, s] = rectOf(key);
        return { way: { take: () => walk.goTo(key) }, name: walk.stops[key].name, kind: 'room', w, n, e, s, area: (e - w) * (s - n) };
      });
    const offFloor = walk.ways().filter((way) => !way.to || stopLevel(way.to) !== level).map((way) => {
      const up = /roof|up/i.test(way.label);
      return { way, name: `${up ? '↑' : '↓'} ${way.label}`, kind: 'stair', area: 0 };
    });
    const places = [...rooms, ...offFloor].sort((a, b) => b.area - a.area);
    const stairCount = places.filter((p) => p.kind === 'stair').length;
    let stairs = 0;
    places.forEach((place) => {
      const group = make('g', { class: `minimap-target is-${place.kind}`, 'aria-label': place.name }, targets);
      let cx;
      let cz;
      if (place.kind === 'room') {
        make('rect', { x: place.w, y: place.n, width: place.e - place.w, height: place.s - place.n }, group);
        cx = (place.w + place.e) / 2;
        cz = (place.n + place.s) / 2;
      } else {
        cx = (SHAFT.west + SHAFT.east) / 2;
        cz = (SHAFT.north + SHAFT.south) / 2 + (stairs - 0.5 * (stairCount - 1)) * 2.4;
        stairs += 1;
        make('rect', { x: SHAFT.west + 0.15, y: cz - 1.0, width: SHAFT.east - SHAFT.west - 0.3, height: 2.0, rx: 0.3 }, group);
        make('text', { x: cx, y: cz + 0.45 }, group).textContent = place.name.slice(0, 1);
      }
      group.addEventListener('pointerenter', () => {
        if (hot !== group && window.Sound) Sound.play('hover');
        hot = group;
        targets.querySelectorAll('.minimap-target').forEach((item) => item.classList.toggle('is-hot', item === group));
        setLabel(place.name, cx, cz);
      });
      group.addEventListener('pointerleave', () => {
        if (hot !== group) return;
        hot = null;
        group.classList.remove('is-hot');
        setLabel('');
      });
      group.addEventListener('click', (event) => {
        event.stopPropagation();
        box.classList.remove('is-open');
        window.dispatchEvent(new CustomEvent('walk-door'));
        place.way.take();
      });
    });
  };

  box.addEventListener('pointerenter', () => box.classList.add('is-open'));
  box.addEventListener('pointerleave', () => box.classList.remove('is-open'));
  /* Dragging on the map never turns the view behind it. */
  box.addEventListener('pointerdown', (event) => event.stopPropagation());
  box.addEventListener('wheel', (event) => event.stopPropagation(), { passive: true });

  const rad = (d) => (d * Math.PI) / 180;
  const wrap = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
  const ease = (t) => t * t * (3 - 2 * t);
  const still = document.getElementById('tour-still');
  const view = document.getElementById('tour-view');
  let last = '';
  /* the view's shape, kept by a ResizeObserver (PERFORMANCE PHASE 01: reading it every frame forced a layout) */
  let viewAspect = 16 / 9;
  const readAspect = () => { viewAspect = view.clientWidth / Math.max(1, view.clientHeight) || 16 / 9; };
  readAspect();
  if (window.ResizeObserver) new ResizeObserver(readAspect).observe(view); else window.addEventListener('resize', readAspect);
  (function frame() {
    requestAnimationFrame(frame);
    const room = walk.room;
    const show = app.dataset.mode === 'show' && !!room && still.hidden && !app.classList.contains('flying');
    const outOn = show && room !== 'outside' && !!walk.stops.outside && stopLevel(room) === 0 && walk.canReach('outside');
    if (outBtn.hidden === outOn) outBtn.hidden = !outOn;
    if (box.hidden === show) box.hidden = !show;
    if (!show) return;
    const motion = walk.motion;
    let [x, , z] = walk.stops[room].eye;
    let yaw = walk.view.yaw;
    showLevel(stopLevel(room));
    box.classList.toggle('is-moving', !!motion || walk.busy);
    if (motion) {
      /* On a move the dot travels with the film from stop to stop, and the cone turns from where it starts to where it lands. */
      const { link, clip, video } = motion;
      const t = video.duration ? Math.min(1, video.currentTime / video.duration) : 0;
      const k = ease(t);
      const to = walk.stops[link.to].eye;
      x += (to[0] - x) * k;
      z += (to[2] - z) * k;
      yaw = clip.startYaw + wrap(link.end.yaw - clip.startYaw) * k;
    } else if (!walk.busy) buildTargets(room, stopLevel(room));
    x = Math.min(MAP.east - 0.4, Math.max(MAP.west + 0.4, x));
    z = Math.min(MAP.south - 0.4, Math.max(MAP.north + 0.4, z));
    const aspect = viewAspect;
    const half = Math.atan(Math.tan(rad(walk.view.fov || 62) / 2) * aspect);
    const signature = [x, z, yaw, half].map((v) => v.toFixed(3)).join();
    if (signature === last) return;
    last = signature;
    const r = MAP.cone;
    const y = rad(yaw);
    const ax = Math.sin(y - half) * r;
    const az = Math.cos(y - half) * r;
    const bx = Math.sin(y + half) * r;
    const bz = Math.cos(y + half) * r;
    cone.setAttribute('d', `M0 0 L${ax.toFixed(3)} ${az.toFixed(3)} A${r} ${r} 0 ${half * 2 > Math.PI ? 1 : 0} 0 ${bx.toFixed(3)} ${bz.toFixed(3)} Z`);
    me.setAttribute('transform', `translate(${x.toFixed(3)} ${z.toFixed(3)})`);
  }());
})();
