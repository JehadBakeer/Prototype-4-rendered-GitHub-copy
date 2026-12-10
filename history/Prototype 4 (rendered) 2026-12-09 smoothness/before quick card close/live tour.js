/* The journey: building, cutaway floor, then rooms. Hover, scroll, click and keys all drive the same states. */
const byId = (id) => document.getElementById(id);
const appEl = byId('app');
const ui = {
  tip: byId('tip'), tipNumber: byId('tip-number'), tipName: byId('tip-name'), tipMeta: byId('tip-meta'), tipStatus: byId('tip-status'),
  leader: byId('leader'), leaderLine: byId('leader-line'), leaderDot: byId('leader-dot'), index: byId('floor-index'), prompt: byId('prompt'), legal: byId('legal'), start: byId('start-walk'),
  unit: byId('unit'), markers: byId('markers'), roombar: byId('roombar'), veil: byId('veil'), roomTabs: byId('room-tabs'),
  drawer: byId('importer'), cursor: byId('cursor'),
};

const state = { mode: 'building', busy: false, floor: null, room: 0, hoverFloor: null, hoverRoom: null, pickedRoom: null };
/* How tall a floor's walls stand on its plan, as a share of their height. They used to be cut down to 0.56; now they stay whole (2026-11-27, owner: "i dont like how the floor is cut from the above floors, make sure that the walls are in contact on the same y level and not changed at all"), and what clutters the top of the rooms (the ceilings' tops, beams, soffits, the stair's upper flights, and the lamps and curtain tracks hung from the ceilings) lifts away with the floors above instead (ceilingLift). */
const CUT = 1;
const allHits = floorParts.flatMap((floor) => floor.hits);
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2(9, 9);
const scratch = new THREE.Vector3();
const wait = (ms) => new Promise((done) => setTimeout(done, reduceMotion ? 0 : ms));
const clamp = (value, low, high) => Math.min(Math.max(value, low), high);

const wideView = () => view.width / view.height > 0.8;
const outsideFov = () => (wideView() ? 30 : 46);
/* Wide enough to take in a room, narrow enough that walls stay straight and nothing looks stretched at the edges. */
const insideFov = () => (wideView() ? 56 : 74);
const heroPose = () => ({ position: wideView() ? HERO.position : HERO.position.clone().multiplyScalar(1.35), target: HERO.target });

/* The three-quarter view, turned to whichever side of the house the given point is on. */
function heroPoseFacing(point) {
  const { position, target } = heroPose();
  const reach = Math.hypot(position.x - target.x, position.z - target.z);
  const angle = Math.atan2(point.x - target.x, point.z - target.z);
  return { position: new THREE.Vector3(target.x + Math.sin(angle) * reach, position.y, target.z + Math.cos(angle) * reach), target };
}

const detailsOf = (floor) => ({ ...floor.data, ...(floor.custom ? floor.custom.details : {}) });
const roomsOf = (floor) => (floor.custom ? floor.custom.rooms : floor.data.rooms);
const roomCentre = (room) => (room.rect ? [(room.rect[0] + room.rect[2]) / 2, (room.rect[1] + room.rect[3]) / 2] : room.eye);

byId('wordmark').textContent = SITE.name.toUpperCase();

/* The roof majlis's sliding glass door onto the front terrace stands slid open (2026-11-23, owner: "fix the top floor transition that goes through the glass"). The move between the roof majlis and the front terrace goes through the door's west pane (x 1.25 to 2.53 along z 4.6), which the model has shut, so the camera flew through the glass. That pane's lower sheet (below its transom at 8.98) is split off the roof's dark glass and slid 1.3 m east, behind the east pane and 5 cm into the room, the way a sliding door opens, leaving the west half a real opening. It was the only move in the house that crossed glass (every link checked). */
(function slideRoofGlassOpen() {
  const floor = floorParts[2];
  if (!floor) return;
  let glass = null;
  floor.walls.traverse((item) => { if (item.isMesh && item.name === 'L2__glass_dark') glass = item; });
  if (!glass || !glass.geometry.index) return;
  glass.updateMatrixWorld(true);
  const geometry = glass.geometry;
  const position = geometry.attributes.position;
  const index = geometry.index;
  const v = new THREE.Vector3();
  const inPane = (i) => {
    v.fromBufferAttribute(position, i).applyMatrix4(glass.matrixWorld);
    return v.x > 1.2 && v.x < 2.55 && v.y < 8.98 && v.z > 4.5 && v.z < 4.7;
  };
  const pane = [];
  const rest = [];
  for (let t = 0; t < index.count; t += 3) {
    const tri = [index.getX(t), index.getX(t + 1), index.getX(t + 2)];
    (tri.every(inPane) ? pane : rest).push(...tri);
  }
  if (!pane.length) return;
  const sheet = new THREE.BufferGeometry();
  Object.entries(geometry.attributes).forEach(([name, attribute]) => sheet.setAttribute(name, attribute));
  sheet.setIndex(pane);
  geometry.setIndex(rest);
  const slid = new THREE.Mesh(sheet, glass.material);
  slid.castShadow = glass.castShadow;
  slid.receiveShadow = glass.receiveShadow;
  slid.position.copy(glass.position);
  slid.quaternion.copy(glass.quaternion);
  slid.scale.copy(glass.scale);
  /* 1.3 m east and 5 cm into the room, in the world, turned into the glass's own frame. */
  const parent = glass.parent;
  const a = parent.worldToLocal(new THREE.Vector3(1.9, 8, 4.6));
  const b = parent.worldToLocal(new THREE.Vector3(1.9 + 1.3, 8, 4.6 - 0.05));
  slid.position.add(b.sub(a));
  parent.add(slid);
}());

/* The Orbit button, always on screen (2026-11-23, owner: "add a button that always shows that goes back to orbit ... make the transition for that button go from room to floor to orbit in that order"). From a stop in the tour it rises to that floor's plan, the same way as scrolling up, then flies out to the orbit; from a plan straight out to the orbit; from the house view anywhere but the orbit (the street) it flies there. It does nothing while something is already moving, and is greyed out in the orbit itself. */
const toOrbitButton = byId('to-orbit');
/* The Orbit button's way back is quicker than the same moves on their own (2026-11-23, owner: "make the transition to orbit faster"): each part at this share of its usual time, room to plan 1.6 s instead of 2.6 s, plan to orbit 0.7 s instead of 1.2 s, street to orbit 0.7 s. */
const ORBIT_HURRY = 0.6;
async function goToOrbit() {
  if (toOrbitButton.getAttribute('aria-disabled') === 'true') return;
  if (typeof moneyViews !== 'undefined') moneyViews.hide();
  if (state.mode === 'show') {
    if (typeof moneyUpToPlan === 'function') {
      moneyThenOrbit = true;
      moneyUpToPlan();
    }
    return;
  }
  if (state.busy) return;
  if (state.mode === 'floor') {
    await exitFloor(ORBIT_HURRY);
    return;
  }
  if (state.mode === 'building' && !inOrbit()) {
    state.busy = true;
    controls.enabled = false;
    await moveCamera(orbitPose(camera.position), 1200 * ORBIT_HURRY, (t) => THREE.MathUtils.smootherstep(t, 0, 1));
    useControls('building');
    startOrbit(false);
    state.busy = false;
  }
}
toOrbitButton.addEventListener('click', goToOrbit);
/* The top bar's Orbit does the same (2026-11-23, owner). */
byId('nav-orbit').addEventListener('click', goToOrbit);
frameHooks.add(() => {
  /* walk.js (inOrbit) may not have run yet on the first frames; a throw here stopped the page's frame loop for good (2026-12-07: the live site froze on its first view). */
  const here = state.mode === 'building' && !state.busy && typeof inOrbit === 'function' && inOrbit();
  if ((toOrbitButton.getAttribute('aria-disabled') === 'true') !== here) toOrbitButton.setAttribute('aria-disabled', String(here));
});
byId('place').textContent = SITE.location;
if (matchMedia('(pointer: coarse)').matches) byId('unit-hint').textContent = 'Tap a room for details. Double-tap to go in.';

function paintGlass(floor) {
  const closed = 1 - floor.clear;
  const lit = closed * skyNow.night;
  const hover = closed * floor.glow;
  floor.glass.bright.emissiveIntensity = 2.2 * lit + hover * 2;
  floor.glass.soft.emissiveIntensity = lit + hover * 1.8;
  floor.glass.dark.emissiveIntensity = 0.06 * lit + hover * 1.4;
  /* Once the glass has gone clear, as it does indoors, it is not drawn at all. Two-sided, reflective and nearly invisible, it cost a third of each frame. */
  [floor.glass.bright, floor.glass.soft, floor.glass.dark].forEach((pane) => {
    pane.opacity = 1 - floor.clear * 0.9;
    pane.visible = floor.clear < 0.98;
  });
  floor.band.opacity = floor.glow * 0.95;
  if (floor.outline) floor.outline.visible = floor.glow > 0;
  paintShell(floor, closed);
  requestRender();
}
dayListeners.add(() => floorParts.forEach(paintGlass));

/* The gold outline round a floor pointed at in the orbit follows that floor's own walls (2026-11-23, owner: "make the golden outline of the floor when in orbit fit the walls"); it was a plain rectangle round the whole house's footprint (FOOT), the same on every floor, which stood well off the smaller roof annex and cut across the courtyard.
   Worked out once per floor from the walk map of its walls (10 cm cells): the walls are grown by OUTLINE_CLOSE metres so doorways close up, everything the outside can't reach is the floor, which is then shrunk back by the same amount, so its edge lies on the walls' outer faces again; an opening wider than about twice that (the courtyard's open side) stays open. Along every edge between the floor and the outside a gold strip is laid just outside the wall, at the foot of the floor and at its ceiling, as before; all of it is one mesh, drawn only while the floor glows. */
const OUTLINE_CLOSE = 0.6;
function fitFloorOutline(floor) {
  if (floor.outlineTried || floor.custom) return;
  floor.outlineTried = true;
  if (floor.areaGrid === undefined) {
    try {
      floor.areaGrid = buildGrid(floor.level === 0 ? SITE.gridHalf : 15.6, [floor.walls], floorTop(floor.level), false);
    } catch (error) {
      floor.areaGrid = null;
    }
  }
  const grid = floor.areaGrid;
  if (!grid) return;
  const S = 0.1;
  const pad = OUTLINE_CLOSE * 2;
  const ox = FOOT.west - pad;
  const oz = FOOT.north - pad;
  const cols = Math.round((FOOT.east - FOOT.west + 2 * pad) / S);
  const rows = Math.round((FOOT.south - FOOT.north + 2 * pad) / S);
  const n = cols * rows;
  const solid = new Uint8Array(n);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const c = cellOf(grid, ox + (i + 0.5) * S);
      const r = cellOf(grid, oz + (j + 0.5) * S);
      /* The walk map's own edge is marked as wall; it is no wall of the house. */
      solid[j * cols + i] = c >= 2 && r >= 2 && c < grid.size - 2 && r < grid.size - 2 && grid.cells[r * grid.size + c] === 1 ? 1 : 0;
    }
  }
  if (!solid.some((v) => v)) return;
  /* A square grow (or shrink, with min) by R cells, done along the rows and then the columns. */
  const R = Math.round(OUTLINE_CLOSE / S);
  const spread = (src, grow) => {
    const pass = (from, along) => {
      const out = new Uint8Array(n);
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          let v = grow ? 0 : 1;
          for (let d = -R; d <= R; d += 1) {
            const a = along ? i + d : i;
            const b = along ? j : j + d;
            const cell = a >= 0 && b >= 0 && a < cols && b < rows ? from[b * cols + a] : 0;
            if (grow ? cell : !cell) { v = grow ? 1 : 0; break; }
          }
          out[j * cols + i] = v;
        }
      }
      return out;
    };
    return pass(pass(src, true), false);
  };
  const grown = spread(solid, true);
  /* The outside: flooded in from the edge of the area through everything the grown walls leave open. */
  const outside = new Uint8Array(n);
  const queue = [];
  for (let i = 0; i < cols; i += 1) [i, (rows - 1) * cols + i].forEach((k) => { if (!grown[k] && !outside[k]) { outside[k] = 1; queue.push(k); } });
  for (let j = 0; j < rows; j += 1) [j * cols, j * cols + cols - 1].forEach((k) => { if (!grown[k] && !outside[k]) { outside[k] = 1; queue.push(k); } });
  while (queue.length) {
    const k = queue.pop();
    const i = k % cols;
    const j = (k - i) / cols;
    [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].forEach(([a, b]) => {
      if (a < 0 || b < 0 || a >= cols || b >= rows) return;
      const m = b * cols + a;
      if (outside[m] || grown[m]) return;
      outside[m] = 1;
      queue.push(m);
    });
  }
  const inside = spread(outside.map((v) => 1 - v), false);
  /* Walls that reach the ceiling: the top line runs only along those, so it never hangs in the air over a terrace whose edge is only a low parapet (the roof annex's terraces). */
  let tall = null;
  try {
    const high = buildGrid(floor.level === 0 ? SITE.gridHalf : 15.6, [floor.walls], floorTop(floor.level), false, [ceilingOf(floor.level) - 0.4]);
    tall = new Uint8Array(n);
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const c = cellOf(high, ox + (i + 0.5) * S);
        const r = cellOf(high, oz + (j + 0.5) * S);
        tall[j * cols + i] = c >= 2 && r >= 2 && c < high.size - 2 && r < high.size - 2 && high.cells[r * high.size + c] === 1 ? 1 : 0;
      }
    }
  } catch (error) {
    tall = null;
  }
  /* A tall wall within 3 cells inside the edge at (i, j). */
  const tallNear = (i, j) => {
    if (!tall) return true;
    for (let b = j - 3; b <= j + 3; b += 1) for (let a = i - 3; a <= i + 3; a += 1) if (a >= 0 && b >= 0 && a < cols && b < rows && tall[b * cols + a]) return true;
    return false;
  };
  /* The edges between the floor and the outside, joined into runs: along x (between rows) and along z (between columns), each with the side the outside is on; top runs only where the wall is tall. */
  const runs = [];
  const addRuns = (count, length, isEdge, top) => {
    for (let line = 1; line < count; line += 1) {
      [1, -1].forEach((side) => {
        let start = -1;
        for (let t = 0; t <= length; t += 1) {
          const on = t < length && isEdge(line, t) === side && (!top || (count === rows ? tallNear(t, side > 0 ? line - 1 : line) : tallNear(side > 0 ? line - 1 : line, t)));
          if (on && start < 0) start = t;
          if (!on && start >= 0) { runs.push([line, start, t, side, count === rows, top]); start = -1; }
        }
      });
    }
  };
  /* side 1: the outside is on the far side of the line (larger z or x), -1 the near side; 0 no edge. */
  const rowEdge = (j, i) => { const a = inside[(j - 1) * cols + i]; const b = inside[j * cols + i]; return a && !b ? 1 : !a && b ? -1 : 0; };
  const colEdge = (i, j) => { const a = inside[j * cols + i - 1]; const b = inside[j * cols + i]; return a && !b ? 1 : !a && b ? -1 : 0; };
  [false, true].forEach((top) => {
    addRuns(rows, cols, rowEdge, top);
    addRuns(cols, rows, colEdge, top);
  });
  if (!runs.length) return;
  const W = 0.07;
  const positions = [];
  const boxAt = (x0, x1, y0, y1, z0, z1) => {
    const p = [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]];
    [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [3, 7, 6], [3, 6, 2], [0, 4, 7], [0, 7, 3], [1, 2, 6], [1, 6, 5]].forEach((f) => f.forEach((v) => positions.push(...p[v])));
  };
  const low = [0.02, 0.07];
  const high = [ceilingOf(floor.level) - 0.04, ceilingOf(floor.level) + 0.01];
  runs.forEach(([line, a, b, side, alongX, top]) => {
    const [y0, y1] = top ? high : low;
    if (alongX) {
      const z = oz + line * S;
      boxAt(ox + a * S - W, ox + b * S + W, y0, y1, side > 0 ? z : z - W, side > 0 ? z + W : z);
    } else {
      const x = ox + line * S;
      boxAt(side > 0 ? x : x - W, side > 0 ? x + W : x, y0, y1, oz + a * S - W, oz + b * S + W);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  const outline = new THREE.Mesh(geometry, floor.band);
  outline.castShadow = outline.receiveShadow = false;
  outline.userData.noWalk = true;
  outline.visible = floor.glow > 0;
  /* The rectangle it replaces goes. */
  floor.root.children.filter((item) => item.isMesh && item.material === floor.band).forEach((item) => floor.root.remove(item));
  floor.root.add(outline);
  floor.outline = outline;
}
/* Worked out ahead, while the page is idle in the house view, so pointing at a floor never waits for it. */
(function prepareOutlines() {
  const later = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 150));
  const work = () => {
    const floor = floorParts.find((item) => !item.outlineTried && !item.custom);
    if (!floor) return;
    if (state.mode !== 'building' || state.busy || tweens.size) { setTimeout(() => later(work), 500); return; }
    fitFloorOutline(floor);
    later(work);
  };
  setTimeout(() => later(work), 2500);
}());

/* Pointing at a floor in the orbit lights the whole floor, not just its windows (2026-11-23, owner: "i want the whole floor to light up not just the windows/interior"): its walls, doors and slab take on a gold glow. Those share their materials with the other floors, so while the glow is on each one wears a copy of its material with the glow added, and gets its own back once the glow has gone. */
const FLOOR_GLOW = { colour: new THREE.Color(GOLD), strength: 0.45 };
function shellOf(floor) {
  if (floor.shell) return floor.shell;
  const copies = new Map();
  const copyOf = (surface) => {
    if (!copies.has(surface)) copies.set(surface, surface.clone());
    return copies.get(surface);
  };
  const meshes = [];
  [floor.walls, floor.slab].forEach((group) => group.traverse((item) => {
    if (!item.isMesh || !item.material) return;
    const own = item.material;
    const list = Array.isArray(own) ? own : [own];
    /* Not the glass (it glows already), the invisible click planes, or anything that cannot glow. */
    if (list.some((surface) => surface.visible === false || surface.userData.glass || !surface.emissive)) return;
    meshes.push({ item, own, lit: Array.isArray(own) ? own.map(copyOf) : copyOf(own) });
  }));
  floor.shell = { meshes, copies: [...copies], on: false };
  return floor.shell;
}
function paintShell(floor, closed) {
  const on = floor.glow > 0;
  if (!on && !floor.shell) return;
  const shell = shellOf(floor);
  if (on && !shell.on) {
    /* Freshly copied each time the glow comes on, so the copies follow anything changed on the originals since. */
    shell.copies.forEach(([own, lit]) => {
      lit.copy(own);
      lit.emissive.copy(FLOOR_GLOW.colour);
      lit.needsUpdate = true;
    });
  }
  if (on) shell.copies.forEach(([, lit]) => { lit.emissiveIntensity = closed * floor.glow * FLOOR_GLOW.strength; });
  if (on !== shell.on) shell.meshes.forEach(({ item, own, lit }) => { item.material = on ? lit : own; });
  shell.on = on;
}

/* Opening a floor lifts the floors above it and the roof away; the floors below and the plot (garden, pool, pool house, courtyard, street) stay where they are, so the plan shows the ground around it (2026-11-06, owner). */
/* Only the ground floor's plan shows the plot around it; an upper floor's plan shows that floor alone, closer (2026-11-06, owner). */
/* The floors above no longer lift away into the sky (2026-11-09, owner: "the floor above the one i select is odd to see"): they and the roof simply go, under a quick dissolve (holdStill). amount 0: the whole house; anything between 0 and 1: the floors above and the roof gone; 1: the plan, this floor alone (with the plot on the ground floor). */
function arrange(level, amount) {
  const open = amount >= 1;
  floorParts.forEach((floor) => {
    const above = floor.level > level;
    const below = floor.level < level;
    floor.root.position.y = levelY(floor.level);
    floor.root.visible = above ? amount <= 0 : (!open || !below);
  });
  roofRoot.position.y = levelY(3);
  roofRoot.visible = amount <= 0;
  siteRoot.position.y = 0;
  siteRoot.visible = !open || level === 0;
  /* A floor's ceiling things go with the floors above it: back in place on every floor, and gone from this one whenever the floors above are. */
  floorParts.forEach((floor) => {
    ceilingLift(floor, 0);
    ceilingShown(floor, floor.level !== level || amount <= 0);
  });
}

/* A floor's ceiling things (planTops: the ceilings' tops, beams, soffits and the stair's upper flights; planHangs: the lamps, chandeliers and curtain tracks hung from the ceilings). They lift with the floors above (liftAbove) and go and come back with them (showAbove), so the plan shows the rooms clear with the walls whole. */
const ceilingParts = (floor) => (floor ? (floor.planTops || []).concat(floor.planHangs || []) : []);
function ceilingShown(floor, on) {
  ceilingParts(floor).forEach((mesh) => { mesh.visible = on; });
}
function ceilingLift(floor, height) {
  ceilingParts(floor).forEach((mesh) => {
    if (!mesh.userData.rest) {
      /* Where it sits, and which way is straight up in its parent's own frame, worked out once. */
      mesh.userData.rest = mesh.position.clone();
      mesh.parent.updateMatrixWorld(true);
      const origin = mesh.parent.worldToLocal(new THREE.Vector3(0, 0, 0));
      mesh.userData.up = mesh.parent.worldToLocal(new THREE.Vector3(0, 1, 0)).sub(origin);
    }
    mesh.position.copy(mesh.userData.rest).addScaledVector(mesh.userData.up, height);
  });
}

/* A still of the view as it is now, laid over the canvas, that then fades away: whatever changes under it (floors going or coming, the plot, the shadows) reads as one quick dissolve, with no jumps. */
const fadeStill = Object.assign(document.createElement('canvas'), { className: 'fade-still' });
fadeStill.hidden = true;
canvas.after(fadeStill);
const nextFrames = (count = 2) => new Promise((done) => {
  const tick = () => (count-- <= 0 ? done() : requestAnimationFrame(tick));
  tick();
});
function holdStill() {
  renderer.render(scene, camera);
  fadeStill.width = canvas.width;
  fadeStill.height = canvas.height;
  fadeStill.getContext('2d').drawImage(canvas, 0, 0);
  fadeStill.style.opacity = '1';
  fadeStill.style.transform = '';
  fadeStill.hidden = false;
}
/* Fades the still out over ms. follow, if given, is called each frame with t so the still can be moved to stay lined up with a moving camera. */
async function releaseStill(ms, follow) {
  /* Two frames first, so a slow first frame (the shadows redrawn under the still) never eats into the fade. */
  await nextFrames(2);
  await tween(ms, (t) => {
    if (follow) follow(t);
    fadeStill.style.opacity = String(1 - t);
  }, (t) => t);
  fadeStill.hidden = true;
}

/* The plot the plan view takes in, from the street gates to the back wall (x across, z from the street at +z to the back at -z). Wareef A28: 10 by 30 m. */
const PLAN_PLOT = { x0: -5.2, x1: 5.2, z0: -15.3, z1: 15.3 };

/* The plan is seen straight from above, with no angle (2026-11-06, owner), turned so the plot's long side runs across the screen: the street on the right, the garden and pool on the left. It is sized to fit the whole plot beside the floor's panel. */
const PLAN_AZIMUTH = -Math.PI / 2;
/* The floor's building across the ground, x and z in metres: its walls and floor slab (the plan's own split-off tops left out). Measured once the model is in; before that, the footprint in building.js. */
function planBox(floor) {
  if (floor.planBox) return floor.planBox;
  const box = new THREE.Box3();
  [floor.walls, floor.slab].forEach((group) => group.traverse((item) => {
    if (item.isMesh && item.material && item.material.visible !== false && !item.userData.planTop) box.expandByObject(item);
  }));
  if (box.isEmpty()) return { x0: FOOT.west, x1: FOOT.east, z0: FOOT.north, z1: FOOT.south };
  floor.planBox = { x0: box.min.x, x1: box.max.x, z0: box.min.z, z1: box.max.z };
  return floor.planBox;
}
function poseFor(level, floor) {
  if (!floor.custom) {
    const y = floorTop(level);
    /* Close in: the plot fills the screen edge to edge, leaving only room for the buttons along the bottom. */
    const freeWidth = view.width;
    const freeHeight = view.height - 130;
    /* Centred on the floor's own building (2026-11-19, owner: "make sure the home is always centred on the screen ... in the floor plan"): the middle of the box round its walls and floor. The ground floor's plan was centred on the plot, which runs a metre further out on the side path's side than the house does, and the roof's on the first floor's footprint, which runs 2 m further back than the roof annex; both stood off centre. */
    const box = planBox(floor);
    const cx = (box.x0 + box.x1) / 2;
    const cz = (box.z0 + box.z1) / 2;
    /* The ground floor still takes in the whole plot round it; an upper floor just the house, so it comes closer. */
    const area = level === 0 ? PLAN_PLOT : { x0: box.x0 - 0.4, x1: box.x1 + 0.4, z0: box.z0 - 0.4, z1: box.z1 + 0.4 };
    const across = 2 * Math.max(area.z1 - cz, cz - area.z0) * 1.01;
    const tall = 2 * Math.max(area.x1 - cx, cx - area.x0) * 1.03;
    const metresPerPixel = Math.max(across / freeWidth, tall / freeHeight);
    const distance = (metresPerPixel * view.height) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
    LOOKS.cutaway.fogNear = distance + 34;
    LOOKS.cutaway.fogFar = distance + 96;
    const target = new THREE.Vector3(cx, y, cz);
    /* Just off straight above (the orbit controls cannot sit exactly overhead), on the west, so east is up the screen. */
    const position = target.clone().add(new THREE.Vector3(-0.002 * distance, distance, 0));
    return { position, target };
  }
  const y = floorTop(level);
  const span = Math.max(floor.custom.span, 8);
  const sideways = view.width > 640;
  const freeWidth = sideways ? view.width - panelShift()[0] * 2 : view.width;
  const freeHeight = sideways ? view.height - 70 : view.height * 0.5;
  const metresPerPixel = Math.max((span * 1.55) / freeWidth, (span * 1.2) / freeHeight);
  const distance = (metresPerPixel * view.height) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  LOOKS.cutaway.fogNear = distance + 34;
  LOOKS.cutaway.fogFar = distance + 96;
  const position = new THREE.Vector3(-0.44, 0.69, 0.57).normalize().multiplyScalar(distance);
  position.y += y;
  return { position, target: new THREE.Vector3(0, y + 0.4, 0) };
}

function moveCamera(pose, ms, ease = easeInOut) {
  const fromPosition = camera.position.clone();
  const fromTarget = controls.target.clone();
  const target = new THREE.Vector3();
  return tween(ms, (t) => {
    camera.position.lerpVectors(fromPosition, pose.position, t);
    target.lerpVectors(fromTarget, pose.target, t);
    camera.lookAt(target);
    controls.target.copy(target);
  }, ease);
}

function shiftView(toX, toY, ms) {
  const fromX = view.shiftX;
  const fromY = view.shiftY;
  return tween(ms, (t) => {
    view.shiftX = fromX + (toX - fromX) * t;
    view.shiftY = fromY + (toY - fromY) * t;
    applyView();
  });
}

/* No side panel on the plans any more, so the view is never shifted to make room for one. */
function panelShift() {
  return [0, 0];
}

function setLamps(kind, floor, room, snap = true) {
  const y = floor ? floorTop(floor.level) : 0;
  /* A single lamp: over the house from outside, over the floor on a plan, and under the ceiling in the middle of the room inside, bright enough to stand in for the three it replaced. */
  if (kind === 'outside') {
    lamps[0].goal.set(0, 6, 0);
    lamps[0].base = 2;
  } else if (kind === 'cutaway') {
    lamps[0].goal.set(0, y + 7, 0);
    lamps[0].base = 1.5;
  } else {
    const [cx, cz] = roomCentre(room);
    lamps[0].goal.set(cx, y + 2.7, cz);
    lamps[0].base = 2.6;
  }
  if (snap) lamps.forEach((lamp) => lamp.position.copy(lamp.goal));
  paintLook();
}

/* Start walkthrough stays hidden until the opening's camera move has ended and the orbit has begun (2026-12-09); startOpening sets it. */
let openingOver = false;
function setMode(mode) {
  state.mode = mode;
  appEl.dataset.mode = mode;
  /* The plan's room colours exist only on the plan, never inside the house during the tour. */
  floorParts.forEach((floor) => (floor.roomPlanes || []).forEach((plane) => { plane.visible = mode === 'floor'; }));
  const building = mode === 'building';
  /* The floor list on the left, the hint and the legal line are gone (2026-11-19, owner: a minimal HUD); the floors are pointed at on the house itself. The walkthrough's start button stays while in the house view's orbit (owner, the same day: "while in the orbit keep the start walkthrough button"), and nowhere else. */
  ui.index.hidden = ui.prompt.hidden = ui.legal.hidden = true;
  ui.start.hidden = !building || !openingOver;
  ui.unit.hidden = mode !== 'floor' || !ui.drawer.hidden;
  ui.markers.hidden = mode !== 'floor';
  ui.roombar.hidden = mode !== 'room';
  byId('room-tools').hidden = mode !== 'room';
  if (!building) setHoverFloor(null);
  applySunPath();
}

/* The sun's arc only shows while its panel is open, so it never crowds the house. */
function applySunPath() {
  const open = !sunUi.body.hidden;
  if (open && state.mode === 'building') placeSunPath(true, 0, 24);
  else if (open && state.mode === 'floor') placeSunPath(true, floorTop(state.floor.level), (state.floor.custom ? state.floor.custom.span : SITE.span) * 0.8);
  else placeSunPath(false);
  requestRender();
}

function useControls(mode) {
  controls.enabled = true;
  controls.autoRotate = false;
  if (mode === 'building') {
    controls.minAzimuthAngle = -Infinity;
    controls.maxAzimuthAngle = Infinity;
    controls.minPolarAngle = 0.3;
    controls.maxPolarAngle = lowestView();
  } else {
    /* The plan stays straight overhead and does not turn; it can still be zoomed and slid. */
    controls.minAzimuthAngle = PLAN_AZIMUTH;
    controls.maxAzimuthAngle = PLAN_AZIMUTH;
    controls.minPolarAngle = 0;
    controls.maxPolarAngle = 0.002;
    controls.autoRotate = false;
  }
  controls.update();
}
controls.addEventListener('start', () => { controls.autoRotate = false; });

/* Round the house, how low the view may go. In front the street is open, so it can stand at eye level. Turning to the sides or back, where the neighbours are, it rises over them. */
/* overRoofs 1.38 (about 11° above level): the villas either side are gone (2026-11-17), so the orbit round the whole home can go round low without rising and falling. */
const STREET_VIEW = { eyeLevel: 1.66, overRoofs: 1.38, openFrom: 0.95, closedFrom: 1.25 };
function lowestView() {
  const azimuth = Math.abs(Math.atan2(camera.position.x - controls.target.x, camera.position.z - controls.target.z));
  const open = 1 - clamp((azimuth - STREET_VIEW.openFrom) / (STREET_VIEW.closedFrom - STREET_VIEW.openFrom), 0, 1);
  return STREET_VIEW.overRoofs + (STREET_VIEW.eyeLevel - STREET_VIEW.overRoofs) * open;
}
frameHooks.add(() => {
  if (state.mode !== 'building' || !controls.enabled) return;
  /* Round the orbit the angle is held fixed instead (walk.js, orbitTilt). */
  if (typeof inOrbit === 'function' && inOrbit()) return;
  /* Leaving the orbit's fixed angle, the street view's own lower limit comes back. */
  controls.minPolarAngle = 0.3;
  controls.maxPolarAngle += (lowestView() - controls.maxPolarAngle) * 0.12;
});

function setHoverFloor(floor) {
  if (state.hoverFloor === floor) return;
  if (state.hoverFloor) state.hoverFloor.glowTarget = 0;
  state.hoverFloor = floor;
  [...ui.index.children].forEach((button) => button.classList.toggle('active', !!floor && Number(button.dataset.level) === floor.level));
  ui.tip.hidden = !floor;
  ui.leader.toggleAttribute('hidden', !floor);
  if (!floor) return;
  fitFloorOutline(floor);
  floor.glowTarget = 1;
  const details = detailsOf(floor);
  ui.tipNumber.textContent = details.number;
  ui.tipName.textContent = details.name;
  ui.tipMeta.textContent = `${details.beds} bed · ${details.baths} bath · ${details.area} m²`;
  ui.tipStatus.textContent = details.status;
}

function paintRooms() {
  const { floor, hoverRoom, pickedRoom } = state;
  if (floor && floor.roomPlanes && !floor.custom) {
    floor.roomPlanes.forEach((plane) => {
      const { room } = plane.userData;
      plane.userData.want = room === pickedRoom ? 0.95 : room === hoverRoom ? 0.8 : 0;
    });
  }
  /* A dot's name shows only while the pointer is on its room (or the dot itself), never left on after a click. */
  [...ui.markers.children].forEach((marker) => marker.classList.toggle('active', marker.dataset.room !== '-1' && Number(marker.dataset.room) === hoverRoom));
  requestRender();
}

function setHoverRoom(index) {
  if (state.hoverRoom === index) return;
  state.hoverRoom = index;
  paintRooms();
}

function setPickedRoom(index) {
  state.pickedRoom = index;
  paintRooms();
}

/* The strong colour per kind of room (2026-11-06) is gone: rooms light up in a swirling grey instead (roomSwirl, 2026-11-23, owner). */

/* A room's lit area fitted to the room itself, not its bounding rectangle (2026-11-06, owner: "the areas don't have to be rectangles, they should fit the room"; Bedroom 05 and the terrace hung off the house). Inside the room's outline it keeps the ground that is free of walls (the walk map, cut from the model) and, on upper floors, has floor under it, then floods out from inside the room to what joins up.
   Fitted closer and drawn with a smooth edge (2026-11-23, owner: "make the highlights ... fit better and appear more natural talking about the shape"): it works on the walk map's own 10 cm grid (it was 25 cm, which left a stepped edge), it stops at the walls' faces instead of spreading one step over them, and it is returned as a mask, softened a little, that the highlight is cut from along its middle value (roomSwirl), so its outline follows the room in a smooth line with slightly rounded corners instead of square steps. Returned as { mask, cols, rows, rect }. */
const AREA_STEP = 0.1;
/* Whether there is floor under a spot is asked of the model with a ray, so it is asked on a coarser grid and shared by the fine cells in it. */
const AREA_FLOOR_STEP = 0.3;
/* How many cells the lit shape runs on into the walls round the room, and how many times it is softened (each about 10 cm more of fade). */
const AREA_REACH = 3;
const AREA_SOFT = 3;
function roomShape(floor, room) {
  const [rx0, rz0, rx1, rz1] = room.rect;
  const cols = Math.max(1, Math.round((rx1 - rx0) / AREA_STEP));
  const rows = Math.max(1, Math.round((rz1 - rz0) / AREA_STEP));
  const sx = (rx1 - rx0) / cols;
  const sz = (rz1 - rz0) / rows;
  const at = (i, j) => [rx0 + (i + 0.5) * sx, rz0 + (j + 0.5) * sz];
  /* Walls only (no furniture, which would leave holes under beds and sofas), cut from the model once per floor. */
  if (floor.areaGrid === undefined) {
    try {
      floor.areaGrid = buildGrid(floor.level === 0 ? SITE.gridHalf : 15.6, [floor.walls], floorTop(floor.level), false);
    } catch (error) {
      floor.areaGrid = null;
    }
  }
  const grid = floor.areaGrid;
  const wall = (x, z) => {
    if (!grid) return false;
    const c = cellOf(grid, x);
    const r = cellOf(grid, z);
    return c >= 0 && r >= 0 && c < grid.size && r < grid.size && grid.cells[r * grid.size + c] === 1;
  };
  const caster = new THREE.Raycaster();
  const down = new THREE.Vector3(0, -1, 0);
  const top = floorTop(floor.level);
  floor.root.updateMatrixWorld(true);
  const floorSeen = new Map();
  const onFloor = (x, z) => {
    if (floor.level === 0) return true;
    const ci = Math.floor((x - rx0) / AREA_FLOOR_STEP);
    const cj = Math.floor((z - rz0) / AREA_FLOOR_STEP);
    const key = ci * 4096 + cj;
    if (!floorSeen.has(key)) {
      const px = rx0 + (ci + 0.5) * AREA_FLOOR_STEP;
      const pz = rz0 + (cj + 0.5) * AREA_FLOOR_STEP;
      caster.set(new THREE.Vector3(px, top + 0.6, pz), down);
      caster.far = 1.2;
      floorSeen.set(key, caster.intersectObjects([floor.slab, floor.walls], true).some((h) => h.object.visible !== false && Math.abs(h.point.y - top) < 0.45));
    }
    return floorSeen.get(key);
  };
  const free = new Uint8Array(cols * rows);
  /* Where outlines overlap (the garden's takes in the pool and the pool house; Bedroom 05's the balcony), a spot belongs to the smallest outline around it, the most particular room. */
  const myArea = (rx1 - rx0) * (rz1 - rz0);
  const others = spacesOf(floor).filter((other) => other !== room && other.rect && (other.rect[2] - other.rect[0]) * (other.rect[3] - other.rect[1]) < myArea);
  const claimed = (x, z) => others.some((o) => x > o.rect[0] && x < o.rect[2] && z > o.rect[1] && z < o.rect[3]);
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const [x, z] = at(i, j);
      if (claimed(x, z) || wall(x, z) || !onFloor(x, z)) continue;
      free[j * cols + i] = 1;
    }
  }
  /* Flood from inside the room (its view point, else its middle), through free ground. */
  const seedXZ = room.eye && room.eye[0] >= rx0 && room.eye[0] <= rx1 && room.eye[1] >= rz0 && room.eye[1] <= rz1 ? room.eye : [(rx0 + rx1) / 2, (rz0 + rz1) / 2];
  let seed = -1;
  let best = Infinity;
  for (let k = 0; k < cols * rows; k += 1) {
    if (!free[k]) continue;
    const [x, z] = at(k % cols, Math.floor(k / cols));
    const dist = Math.hypot(x - seedXZ[0], z - seedXZ[1]);
    if (dist < best) { best = dist; seed = k; }
  }
  let keep = new Uint8Array(cols * rows);
  if (seed >= 0) {
    const queue = [seed];
    keep[seed] = 1;
    while (queue.length) {
      const k = queue.pop();
      const i = k % cols;
      const j = Math.floor(k / cols);
      [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].forEach(([a, b]) => {
        if (a < 0 || b < 0 || a >= cols || b >= rows) return;
        const n = b * cols + a;
        if (keep[n] || !free[n]) return;
        keep[n] = 1;
        queue.push(n);
      });
    }
  }
  /* A flood that found almost nothing (a map gap) falls back to all the free ground. */
  if (keep.reduce((sum, v) => sum + v, 0) < cols * rows * 0.15) keep = free.slice();
  /* Specks left by furniture legs or a thin post in the walk map are filled: a cell with free ground on three sides or more joins in. */
  const filled = keep.slice();
  for (let j = 0; j < rows; j += 1) {
    for (let i = 0; i < cols; i += 1) {
      const k = j * cols + i;
      if (keep[k]) continue;
      const near = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < cols && b < rows && keep[b * cols + a]).length;
      if (near >= 3) filled[k] = 1;
    }
  }
  /* Right into the corners (2026-11-23, owner: "let it fill the room, i can see the corners without fog"): the shape runs on AREA_REACH cells into the walls round it (only into walls, so never on into the next room), so the room's floor is covered right up to each wall and into each corner.
     Then it is softened widely (AREA_SOFT passes of a 3 x 3 average, about 30 cm), so the mist thins out gradually instead of stopping at a line (2026-11-23, owner: "dont make the edges so obvious"). Against a wall the thinning happens inside the wall, which stands taller than the mist and hides it; across an open side or a doorway it shows as a soft fade. The mask reaches far enough past the room's outline that the fade never runs off the edge of its quad. */
  const reach = AREA_REACH;
  const M = AREA_REACH + AREA_SOFT;
  const W = cols + 2 * M;
  const H = rows + 2 * M;
  let wide = new Uint8Array(W * H);
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) wide[(j + M) * W + i + M] = filled[j * cols + i];
  for (let step = 0; step < reach; step += 1) {
    const next = wide.slice();
    for (let j = 0; j < H; j += 1) {
      for (let i = 0; i < W; i += 1) {
        const k = j * W + i;
        if (wide[k]) continue;
        const [x, z] = at(i - M, j - M);
        if (!wall(x, z)) continue;
        if ([[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1], [i - 1, j - 1], [i + 1, j - 1], [i - 1, j + 1], [i + 1, j + 1]].some(([a, b]) => a >= 0 && b >= 0 && a < W && b < H && wide[b * W + a])) next[k] = 1;
      }
    }
    wide = next;
  }
  let soft = Float32Array.from(wide);
  for (let pass = 0; pass < AREA_SOFT; pass += 1) {
    const next = new Float32Array(W * H);
    for (let j = 0; j < H; j += 1) {
      for (let i = 0; i < W; i += 1) {
        let sum = 0;
        for (let b = j - 1; b <= j + 1; b += 1) for (let a = i - 1; a <= i + 1; a += 1) sum += a >= 0 && b >= 0 && a < W && b < H ? soft[b * W + a] : 0;
        next[j * W + i] = sum / 9;
      }
    }
    soft = next;
  }
  const mask = new Uint8Array(W * H * 4);
  soft.forEach((v, k) => {
    mask[k * 4] = Math.round(v * 255);
    mask[k * 4 + 3] = 255;
  });
  /* The middle of the room's own floor (the average of its cells), where its button sits (2026-11-23, owner: "fix the pos of the button to be in the centre of the room"). */
  let cx = 0;
  let cz = 0;
  let count = 0;
  filled.forEach((v, k) => {
    if (!v) return;
    const [x, z] = at(k % cols, Math.floor(k / cols));
    cx += x;
    cz += z;
    count += 1;
  });
  const centre = count ? [cx / count, cz / count] : [(rx0 + rx1) / 2, (rz0 + rz1) / 2];
  return { mask, cols: W, rows: H, rect: [rx0 - M * sx, rz0 - M * sz, rx1 + M * sx, rz1 + M * sz], centre };
}
/* One flat quad over the room's outline, in metres across the ground, its corners matching the mask's. */
function shapeGeometry(shape) {
  const [x0, z0, x1, z1] = shape.rect;
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([x0, 0, z0, x0, 0, z1, x1, 0, z0, x1, 0, z0, x0, 0, z1, x1, 0, z1], 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 0, 1, 1, 0, 1, 0, 0, 1, 1, 1], 2));
  geometry.computeVertexNormals();
  return geometry;
}
function shapeTexture(shape) {
  const texture = new THREE.DataTexture(shape.mask, shape.cols, shape.rows, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/* The ground level under an upper floor's plan (2026-11-23, owner: "make the ground level show but make it blurry and out of focus"). The plan hides everything below its floor; now, before each frame, the floors below (cut down like a plan) and the plot are drawn on their own from the same camera into a small picture, a quarter of the screen's size, that is blurred three times over and dimmed a little, and that picture is laid behind the floor's plan as its backdrop. It is drawn again only when the camera moves. */
/* Less blur (2026-11-23, owner: "the ground floor is way more blurry than it has to be"): drawn at half the screen's size and blurred twice, about 9 pixels of softening instead of about 30 (it was a quarter of the size, blurred three times wider and wider). */
const GROUND_BLUR = { scale: 0.5, passes: [1, 2], dim: 0.85 };
const groundBlur = (() => {
  const target = (depth) => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: depth });
  const sharp = target(true);
  const ping = target(false);
  const pong = target(false);
  const quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const quadScene = new THREE.Scene();
  /* A nine-sample Gaussian along one direction (step), in five reads. */
  const blur = new THREE.ShaderMaterial({
    uniforms: { map: { value: null }, step: { value: new THREE.Vector2() }, dim: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D map; uniform vec2 step; uniform float dim; varying vec2 vUv;
      void main() {
        vec4 c = texture2D(map, vUv) * 0.2270270270;
        c += (texture2D(map, vUv + step * 1.3846153846) + texture2D(map, vUv - step * 1.3846153846)) * 0.3162162162;
        c += (texture2D(map, vUv + step * 3.2307692308) + texture2D(map, vUv - step * 3.2307692308)) * 0.0702702703;
        gl_FragColor = vec4(c.rgb * dim, 1.0);
      }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  quadScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur));
  let key = '';
  let showing = false;
  const pass = (from, to, x, y, dim) => {
    blur.uniforms.map.value = from.texture;
    blur.uniforms.step.value.set(x / from.width, y / from.height);
    blur.uniforms.dim.value = dim;
    renderer.setRenderTarget(to);
    renderer.render(quadScene, quadCamera);
  };
  const off = () => {
    if (!showing) return;
    showing = false;
    key = '';
    scene.background = null;
    sky.visible = true;
  };
  return (now) => {
    const floor = state.floor;
    /* Only while an upper floor's plan is laid out (its plot and the floors below put away), moves into and out of its rooms included. */
    const on = floor && !floor.custom && floor.level > 0 && !siteRoot.visible && floor.root.visible && (state.mode === 'floor' || state.mode === 'moving');
    if (!on) { off(); return; }
    const width = Math.max(1, Math.round(view.width * GROUND_BLUR.scale));
    const height = Math.max(1, Math.round(view.height * GROUND_BLUR.scale));
    camera.updateMatrixWorld();
    const next = `${floor.level}|${width}x${height}|${camera.matrixWorld.elements.map((v) => v.toFixed(3)).join(',')}|${camera.projectionMatrix.elements.map((v) => v.toFixed(4)).join(',')}`;
    if (next !== key) {
      key = next;
      [sharp, ping, pong].forEach((item) => { if (item.width !== width || item.height !== height) item.setSize(width, height); });
      const below = floorParts.filter((item) => item.level < floor.level);
      below.forEach((item) => planTops(item));
      const saved = below.map((item) => [item.root.visible, item.walls.scale.y, ceilingParts(item).map((mesh) => mesh.visible)]);
      const shadows = renderer.shadowMap.needsUpdate;
      /* The shadows are left for the frame itself to redraw, with the house as it is shown. */
      renderer.shadowMap.needsUpdate = false;
      floor.root.visible = false;
      /* The floors below as plans too: walls whole, their ceiling things away. */
      below.forEach((item) => {
        planTops(item);
        item.root.visible = true;
        item.walls.scale.y = CUT;
        ceilingShown(item, false);
      });
      siteRoot.visible = true;
      scene.background = null;
      sky.visible = true;
      renderer.setRenderTarget(sharp);
      renderer.render(scene, camera);
      siteRoot.visible = false;
      below.forEach((item, i) => {
        item.root.visible = saved[i][0];
        item.walls.scale.y = saved[i][1];
        ceilingParts(item).forEach((mesh, k) => { mesh.visible = saved[i][2][k]; });
      });
      floor.root.visible = true;
      renderer.shadowMap.needsUpdate = shadows;
      let from = sharp;
      GROUND_BLUR.passes.forEach((spread, i) => {
        const last = i === GROUND_BLUR.passes.length - 1;
        pass(from, ping, spread, 0, 1);
        pass(ping, pong, 0, spread, last ? GROUND_BLUR.dim : 1);
        from = pong;
      });
      renderer.setRenderTarget(null);
    }
    scene.background = pong.texture;
    sky.visible = false;
    showing = true;
  };
})();
renderHooks.add(groundBlur);

/* A room lit up on the plan fills with mist (2026-11-23, owner, from two reference pictures: billowing white smoke with a cool tint and wispy curls, and grey mist lying among dark treetops seen from above). It was a grey swirl of bands, and before that a flat colour for each kind of room.
   In 3D (2026-11-23, owner: "make it 3d"): the mist stands in the room itself as ROOM_MIST.layers thin sheets stacked from the floor up to ROOM_MIST.height, each a slice through the same drifting 3D noise, so it has depth: it is thick near the floor and thins upward, its billows rise higher than the rest, and the furniture stands up through it (the sheets are hidden behind whatever is in front of them, so a bed or a sofa rises out of the mist like the treetops). Each billow is lit from above, near white on top to a cool dark grey low down. It used to be one flat sheet floating above the cut-down walls (2026-11-06).
   The noise is folded over itself (domain warping) so it billows and curls, and drifts slowly. Its edges fade softly (the mask, roomShape) and its spreading edge breaks up into wisps. The pattern is in metres, so it keeps its size however far the plan is zoomed. */
const ROOM_SWIRL = { time: { value: 0 } };
const ROOM_MIST = { layers: 9, height: 1.5 };
/* One sheet's material: h is the sheet's height through the mist, 0 at the floor to 1 at the top; the rest are shared by the room's sheets. */
function roomSwirl(shared, h) {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared, h: { value: h } },
    vertexShader: 'varying vec2 spot; varying vec2 vUv; void main() { spot = position.xz; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform float time; uniform float opacity; uniform float fill; uniform float reach; uniform float h; uniform float layers; uniform vec2 centre; uniform sampler2D shape; varying vec2 spot; varying vec2 vUv;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) {
        float v = 0.0; float a = 0.5;
        for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; }
        return v;
      }
      void main() {
        float inside = smoothstep(0.08, 0.8, texture2D(shape, vUv).r);
        if (inside <= 0.0) discard;
        float t = time;
        vec3 p = vec3(spot * 0.42, h * 0.8) + vec3(t * 0.03, t * 0.05, -t * 0.02);
        vec3 warp = vec3(fbm(p + vec3(0.0, 0.0, t * 0.04)), fbm(p + vec3(5.2, 1.3, 2.1) - t * 0.03), 0.0);
        float d = fbm(p + 1.8 * warp);
        float billow = smoothstep(0.3, 0.75, d);
        /* Thick near the floor, thinning upward; the billows reach higher than the rest. */
        float fall = 1.0 - smoothstep(0.0, 0.45 + 0.55 * billow, h);
        /* A little denser (2026-11-23, owner): more mist between the billows (the floor of 0.25 was 0.15), and more in all (the strength, 6.5 / layers below, was 5.0). */
        float density = (0.25 + 0.75 * billow) * fall;
        /* The spreading edge: out from the middle past the far corners as fill goes from 0 to 1, broken into wisps. */
        float wisp = (fbm(vec3(spot * 1.4, h + t * 0.2)) - 0.5) * 0.5;
        float edge = fill * 1.35;
        float spread = 1.0 - smoothstep(edge - 0.3, edge, length(spot - centre) / reach + wisp);
        /* Gold, the site's own (#e6bd7c) on top of the billows, deepening to a dark bronze low down (2026-11-23, owner: "switch the blue to gold"; it was a little blue, and before that grey-white). */
        vec3 deep = vec3(0.09, 0.05, 0.015);
        vec3 bright = vec3(0.79, 0.51, 0.2);
        vec3 colour = mix(deep, bright, clamp(0.3 + h * 0.45 + billow * 0.35, 0.0, 1.0));
        gl_FragColor = vec4(colour, min(1.0, opacity * density * inside * spread * (6.5 / layers)));
        #include <encodings_fragment>
      }`,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
}
/* Animated (2026-11-23, owner: "make it animated and let it fill the room"): pointed at, a room's mist spreads out from its middle to fill it, right into the corners, in ROOM_FILL.seconds, its edge breaking into wisps as it goes; let go, it fades away in ROOM_FILL.fade seconds. Each room's wanted strength is set by paintRooms (userData.want). The mist moves, and the page draws frames, only while a room is lit up or changing. */
const ROOM_FILL = { seconds: 0.6, fade: 0.25 };
let roomFillLast = 0;
frameHooks.add((now) => {
  const dt = Math.min((now - roomFillLast) / 1000, 0.1);
  roomFillLast = now;
  if (state.mode !== 'floor' || !state.floor || !state.floor.roomPlanes) return;
  let busy = false;
  state.floor.roomPlanes.forEach((plane) => {
    const u = plane.userData.uniforms;
    const want = plane.userData.want || 0;
    if (want > 0) {
      /* No spreading out from the middle any more (2026-11-23, owner: "remove the expansion, make it start out at a full room size"): the mist fills the whole room from the start and only fades in. */
      u.fill.value = 1;
      u.opacity.value += Math.sign(want - u.opacity.value) * Math.min(Math.abs(want - u.opacity.value), dt / ROOM_FILL.fade);
    } else if (u.opacity.value > 0) {
      u.opacity.value = Math.max(0, u.opacity.value - dt / ROOM_FILL.fade);
    }
    if (u.opacity.value > 0) busy = true;
  });
  if (!busy) return;
  ROOM_SWIRL.time.value = now / 1000;
  requestRender();
});

const planSpaces = (floor) => [...floor.data.rooms, ...(floor.data.spaces || [])];
/* A room's mist: ROOM_MIST.layers sheets, one above the other from just over its floor up to ROOM_MIST.height, sharing one shape and one set of animated values (userData.uniforms). */
function makeRoomPlane(floor, room, index) {
  const [x0, z0, x1, z1] = room.rect;
  /* The ground floor's plan takes in the plot, so its garden, pool and pool house light up too; other floors keep to the house. */
  const bounds = floor.level === 0 ? { west: PLAN_PLOT.x0, east: PLAN_PLOT.x1, north: PLAN_PLOT.z0, south: PLAN_PLOT.z1 } : FOOT;
  if (x0 < bounds.west - 0.5 || x1 > bounds.east + 0.5 || z0 < bounds.north - 0.5 || z1 > bounds.south + 0.5) return null;
  const shape = roomShape(floor, room);
  const geometry = shapeGeometry(shape);
  const shared = {
    time: ROOM_SWIRL.time,
    opacity: { value: 0 },
    fill: { value: 0 },
    reach: { value: Math.hypot(x1 - x0, z1 - z0) / 2 },
    centre: { value: new THREE.Vector2((x0 + x1) / 2, (z0 + z1) / 2) },
    shape: { value: shapeTexture(shape) },
    layers: { value: ROOM_MIST.layers },
  };
  const mist = new THREE.Group();
  for (let k = 0; k < ROOM_MIST.layers; k += 1) {
    const h = (k + 0.5) / ROOM_MIST.layers;
    const sheet = new THREE.Mesh(geometry, roomSwirl(shared, h));
    sheet.position.y = 0.04 + h * ROOM_MIST.height;
    sheet.castShadow = sheet.receiveShadow = false;
    sheet.renderOrder = 2;
    mist.add(sheet);
  }
  /* On the floor itself: the floor's surface in the floor's own frame. */
  mist.position.y = floorTop(floor.level) - floor.root.position.y;
  mist.userData.room = index;
  mist.userData.uniforms = shared;
  mist.userData.shape = shape;
  mist.visible = false;
  floor.root.add(mist);
  return mist;
}
function ensureRoomPlanes(floor) {
  /* Every way onto a plan comes through here, so the ceiling tops are split off before the walls are first cut down. */
  planTops(floor);
  if (floor.roomPlanes) return;
  floor.planeCache = floor.planeCache || [];
  floor.roomPlanes = planSpaces(floor).flatMap((room, index) => {
    if (floor.planeCache[index] === undefined) floor.planeCache[index] = makeRoomPlane(floor, room, index);
    return floor.planeCache[index] ? [floor.planeCache[index]] : [];
  });
}
/* Working out the rooms' shapes takes thousands of rays, which froze the page for a moment on the first click of each floor (2026-11-09, owner: "the site lags when i press on a floor"). So they are worked out ahead, one room at a time, whenever the page is idle on the house view. */
function prepareRoomPlanes() {
  const later = (fn) => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 1500 }) : setTimeout(fn, 120));
  const work = () => {
    const floor = floorParts.find((item) => !item.roomPlanes && !item.custom && planSpaces(item).some((_, index) => item.planeCache === undefined || item.planeCache[index] === undefined));
    if (!floor) return;
    if (state.mode !== 'building' || state.busy || tweens.size) { setTimeout(() => later(work), 400); return; }
    floor.planeCache = floor.planeCache || [];
    const index = planSpaces(floor).findIndex((_, i) => floor.planeCache[i] === undefined);
    floor.planeCache[index] = makeRoomPlane(floor, planSpaces(floor)[index], index);
    later(work);
  };
  setTimeout(() => later(work), 1500);
}

/* The model keeps the top of each floor's ceiling (upward-facing, at the ceiling's height) inside the walls. On the plan the walls are cut down (CUT), which brought those tops down to about 1.85 m, lying over the rooms like a lid, so the ground floor's rooms could not be seen (2026-11-18, owner: "fix the floor plans so that i can see the ground floor rooms"). They are split off once into meshes of their own (planTops) that are drawn only while the walls stand at full height: any wide face of the walls that faces up more than 2.4 m above the floor. */
function planTops(floor) {
  if (floor.planTops) return floor.planTops;
  const tops = [];
  const saved = floor.walls.scale.y;
  floor.walls.scale.y = 1;
  floor.walls.updateMatrixWorld(true);
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const n = new THREE.Vector3();
  /* Only the walls themselves (the stair, the glass and the door leaves in the same group keep every face). */
  const meshes = [];
  floor.walls.traverse((item) => { if (item.isMesh && !item.userData.planTop && /walls/i.test(`${item.name}|${item.parent ? item.parent.name : ''}`)) meshes.push(item); });
  /* The floor the walls stand on; anything facing up more than 2.4 m above it is a ceiling's top or the top of a wall over an opening, never something to see on the plan. */
  let base = meshes.length ? new THREE.Box3().setFromObject(meshes[0]).min.y : 0;
  meshes.forEach((item) => { const y = new THREE.Box3().setFromObject(item).min.y; if (y < base) base = y; });
  /* Asked before the house has loaded: nothing to split yet, and nothing kept, so it is done properly once the walls are there. */
  if (!meshes.length) {
    floor.walls.scale.y = saved;
    return tops;
  }
  /* Where the walls stand full height (2026-11-19, owner: "there is clutter in the ceilings ... beams across rooms and halls"): every upright face that reaches from near the floor to near the ceiling marks the ground under it, on a 0.1 m grid. A beam or a dropped soffit across a room hangs from the ceiling with no wall under it, so on the plan, where the walls are cut down, its faces came down to wall height and lay across the rooms and halls like walls. */
  const CELL = 0.1;
  const tall = new Set();
  const cellKey = (x, z) => `${Math.round(x / CELL)},${Math.round(z / CELL)}`;
  const triangles = (item, visit) => {
    const geometry = item.geometry.index ? item.geometry : item.geometry.setIndex([...Array(item.geometry.attributes.position.count).keys()]);
    const index = geometry.index;
    const position = geometry.attributes.position;
    for (let i = 0; i < index.count; i += 3) {
      const ia = index.getX(i);
      const ib = index.getX(i + 1);
      const ic = index.getX(i + 2);
      a.fromBufferAttribute(position, ia).applyMatrix4(item.matrixWorld);
      b.fromBufferAttribute(position, ib).applyMatrix4(item.matrixWorld);
      c.fromBufferAttribute(position, ic).applyMatrix4(item.matrixWorld);
      n.subVectors(b, a).cross(c.clone().sub(a));
      visit(ia, ib, ic, geometry);
    }
  };
  /* Glass walls and door leaves count as walls here (2026-11-27, owner: "the courtyard walls' top part lifts with the ceiling"): the frame heads over the courtyard's glass, at 2.7 m, stood over no solid wall, so they were taken for beams and lifted away with the floor above. */
  const standing = [...meshes];
  floor.root.traverse((item) => { if (item.isMesh && /glass|leaf/i.test(`${item.name}|${item.parent ? item.parent.name : ''}`)) standing.push(item); });
  floor.root.updateMatrixWorld(true);
  standing.forEach((item) => triangles(item, () => {
    const area = n.length() / 2;
    if (area < 1e-6 || Math.abs(n.clone().normalize().y) > 0.3) return;
    /* Glass is split at its transom (the courtyard's at 2.12 m) and door leaves stop near 2.1 m, so for them 1.8 m up is full height. */
    const reach = meshes.includes(item) ? 2.2 : 1.8;
    if (Math.min(a.y, b.y, c.y) > base + 0.6 || Math.max(a.y, b.y, c.y) < base + reach) return;
    /* An upright face is a line across the floor: mark it from end to end. */
    const xs = [a.x, b.x, c.x];
    const zs = [a.z, b.z, c.z];
    let i0 = 0;
    let i1 = 1;
    let far = -1;
    [[0, 1], [1, 2], [0, 2]].forEach(([p, q]) => { const d = Math.hypot(xs[p] - xs[q], zs[p] - zs[q]); if (d > far) { far = d; i0 = p; i1 = q; } });
    const steps = Math.max(1, Math.ceil(far / (CELL / 2)));
    for (let s = 0; s <= steps; s += 1) tall.add(cellKey(xs[i0] + ((xs[i1] - xs[i0]) * s) / steps, zs[i0] + ((zs[i1] - zs[i0]) * s) / steps));
  }));
  const overWall = (x, z) => {
    for (let dx = -2; dx <= 2; dx += 1) for (let dz = -2; dz <= 2; dz += 1) if (tall.has(cellKey(x + dx * CELL, z + dz * CELL))) return true;
    return false;
  };
  /* Only what is under a floor above is ceiling (2026-11-27, owner: "the courtyard walls' top part lifts with the ceiling"): the courtyard is open to the sky, so its walls' tops (and anything else with nothing over it) stay put. A spot is covered when, straight above it within 3 m, there is the slab of a floor above or the roof, each in its own place for the test. Asked on a 0.2 m grid, once per spot. */
  const overhead = [];
  const moved = [];
  floorParts.forEach((item) => {
    if (item.level <= floor.level) return;
    moved.push([item.root, item.root.position.y]);
    item.root.position.y = levelY(item.level);
    overhead.push(item.slab);
  });
  moved.push([roofRoot, roofRoot.position.y]);
  roofRoot.position.y = levelY(3);
  overhead.push(roofRoot);
  moved.forEach(([root]) => root.updateMatrixWorld(true));
  /* Standing on something: straight below it there is wall, glass or a door leaf reaching down into the room's height (below 2.3 m), as a window's head stands on its glass and the band over a window on its head. A beam across a room has only the floor below it. */
  const down = new THREE.Raycaster();
  const propped = (x, y, z) => {
    down.set(new THREE.Vector3(x, y - 0.01, z), new THREE.Vector3(0, -1, 0));
    down.far = Math.max(y - (base + 0.2), 0.01);
    return down.intersectObjects(standing, false).some((hit) => hit.point.y < base + 2.3);
  };
  const up = new THREE.Raycaster();
  const coveredAt = new Map();
  const covered = (x, y, z) => {
    const memo = `${Math.round(x / 0.2)},${Math.round(z / 0.2)},${Math.round(y)}`;
    if (!coveredAt.has(memo)) {
      up.set(new THREE.Vector3(x, y + 0.05, z), new THREE.Vector3(0, 1, 0));
      up.far = 3;
      /* Skipping the invisible click planes at each floor's height. */
      coveredAt.set(memo, up.intersectObjects(overhead, true).some((hit) => hit.object.material && hit.object.material.visible !== false));
    }
    return coveredAt.get(memo);
  };
  /* The stair too is cut where a plan cuts it (2026-11-19): its flights and rails more than 2.3 m up (the upper flights, the rails round the well at the floor above) are drawn only at full height, so the plan shows the stair's foot and not a frame of rails hanging over the stair hall. */
  const stairs = [];
  floor.walls.traverse((item) => { if (item.isMesh && !item.userData.planTop && /stair/i.test(`${item.name}|${item.parent ? item.parent.name : ''}`)) stairs.push(item); });
  [...meshes, ...stairs].forEach((item) => {
    const stair = stairs.includes(item);
    const keep = [];
    const lid = [];
    let geometry = null;
    triangles(item, (ia, ib, ic, g) => {
      geometry = g;
      if (stair) {
        (Math.min(a.y, b.y, c.y) > base + 2.3 ? lid : keep).push(ia, ib, ic);
        return;
      }
      const area = n.length() / 2;
      const facesUp = area > 1e-6 && n.normalize().y > 0.9;
      const high = (a.y + b.y + c.y) / 3 > base + 2.4;
      /* Wide, not a wall's top: the tops of walls are strips about 0.2 m across, so their faces are thin; a ceiling's faces are wide (the radius of the largest circle inside the face, 2 x area / perimeter, over 0.12 m). The wall tops stay, so the plan still draws the walls. */
      const wide = facesUp && (2 * area) / (a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(a)) > 0.12;
      /* A beam or soffit: a face wholly in the top of the room (above 2.3 m) with no full-height wall under it. */
      const hanging = Math.min(a.y, b.y, c.y) > base + 2.3 && !overWall((a.x + b.x + c.x) / 3, (a.z + b.z + c.z) / 3);
      /* A wide top over a wall or glass line is the wall's own top (a thick wall, a frame head, the courtyard's stone band), never a ceiling. */
      const cx = (a.x + b.x + c.x) / 3;
      const cz = (a.z + b.z + c.z) / 3;
      const ceilingLike = (facesUp && high && wide && !overWall(cx, cz)) || hanging;
      (ceilingLike && covered(cx, Math.max(a.y, b.y, c.y), cz) && !propped(cx, Math.min(a.y, b.y, c.y), cz) ? lid : keep).push(ia, ib, ic);
    });
    if (!geometry) return;
    if (!lid.length) return;
    const lidGeometry = new THREE.BufferGeometry();
    Object.entries(geometry.attributes).forEach(([name, attribute]) => lidGeometry.setAttribute(name, attribute));
    lidGeometry.setIndex(lid);
    geometry.setIndex(keep);
    const lidMesh = new THREE.Mesh(lidGeometry, item.material);
    lidMesh.userData.planTop = true;
    /* It lifts away with the floors above (ceilingLift, ceilingShown). */
    lidMesh.castShadow = item.castShadow;
    lidMesh.receiveShadow = item.receiveShadow;
    lidMesh.position.copy(item.position);
    lidMesh.quaternion.copy(item.quaternion);
    lidMesh.scale.copy(item.scale);
    item.parent.add(lidMesh);
    tops.push(lidMesh);
  });
  moved.forEach(([root, y]) => { root.position.y = y; root.updateMatrixWorld(true); });
  floor.walls.scale.y = saved;
  floor.walls.updateMatrixWorld(true);
  floor.planTops = tops;
  planHangs(floor);
  return tops;
}
/* The furniture hung from the ceilings, the pendant lamps, the chandeliers and the curtain tracks (2026-11-19, owner: "there is clutter in the ceilings that shouldn't be there, lamps, chandeliers"): the walls are cut down on the plan but the furniture is not, so they floated over the rooms. The furniture is merged by material, so each piece is found again as the triangles joined to one another; a piece that reaches up into the top of the room (above 2.5 m) without coming down near the floor (its lowest point above 1.2 m) is split off into a mesh of its own, drawn only while the walls stand at full height, as the ceilings' tops are. Tall pieces standing on the floor (wardrobes, curtains) stay. */
function planHangs(floor) {
  if (floor.planHangs || floor.custom) return;
  const meshes = [];
  floor.fit.traverse((item) => { if (item.isMesh && !item.userData.planHang) meshes.push(item); });
  if (!meshes.length) return;
  floor.root.updateMatrixWorld(true);
  /* Heights in the floor's own frame, whose floor is at FF, so it holds wherever the floor stands (the house view lifts the floors apart). */
  const base = FF;
  const toFloor = floor.root.matrixWorld.clone().invert();
  const hung = [];
  const v = new THREE.Vector3();
  meshes.forEach((item) => {
    const matrix = toFloor.clone().multiply(item.matrixWorld);
    const geometry = item.geometry.index ? item.geometry : item.geometry.setIndex([...Array(item.geometry.attributes.position.count).keys()]);
    const index = geometry.index;
    const position = geometry.attributes.position;
    /* Vertices at the same spot (to the millimetre) are one: the export splits them by face. */
    const world = new Float32Array(position.count * 3);
    const spot = new Map();
    const root = new Int32Array(position.count);
    for (let i = 0; i < position.count; i += 1) {
      v.fromBufferAttribute(position, i).applyMatrix4(matrix);
      world[i * 3] = v.x;
      world[i * 3 + 1] = v.y;
      world[i * 3 + 2] = v.z;
      const key = `${Math.round(v.x * 1000)},${Math.round(v.y * 1000)},${Math.round(v.z * 1000)}`;
      if (!spot.has(key)) spot.set(key, i);
      root[i] = spot.get(key);
    }
    /* Union-find over the triangles' corners. */
    const parent = new Int32Array(position.count).map((_, i) => i);
    const find = (i) => { while (parent[i] !== i) { parent[i] = parent[parent[i]]; i = parent[i]; } return i; };
    const join = (p, q) => { const a = find(root[p]); const b = find(root[q]); if (a !== b) parent[a] = b; };
    for (let i = 0; i < index.count; i += 3) {
      join(index.getX(i), index.getX(i + 1));
      join(index.getX(i), index.getX(i + 2));
    }
    const low = new Map();
    const top = new Map();
    for (let i = 0; i < position.count; i += 1) {
      const r = find(root[i]);
      const y = world[i * 3 + 1];
      low.set(r, Math.min(low.has(r) ? low.get(r) : Infinity, y));
      top.set(r, Math.max(top.has(r) ? top.get(r) : -Infinity, y));
    }
    const keep = [];
    const lift = [];
    for (let i = 0; i < index.count; i += 3) {
      const r = find(root[index.getX(i)]);
      (low.get(r) > base + 1.2 && top.get(r) > base + 2.5 ? lift : keep).push(index.getX(i), index.getX(i + 1), index.getX(i + 2));
    }
    if (!lift.length) return;
    const liftGeometry = new THREE.BufferGeometry();
    Object.entries(geometry.attributes).forEach(([name, attribute]) => liftGeometry.setAttribute(name, attribute));
    liftGeometry.setIndex(lift);
    geometry.setIndex(keep);
    const liftMesh = new THREE.Mesh(liftGeometry, item.material);
    liftMesh.userData.planHang = true;
    liftMesh.castShadow = item.castShadow;
    liftMesh.receiveShadow = item.receiveShadow;
    liftMesh.position.copy(item.position);
    liftMesh.quaternion.copy(item.quaternion);
    liftMesh.scale.copy(item.scale);
    item.parent.add(liftMesh);
    hung.push(liftMesh);
  });
  floor.planHangs = hung;
}
function closePlan(floor) {
  floor.walls.visible = true;
  floor.walls.scale.y = 1;
  floor.clear = 0;
  showCustom(floor, 0);
  paintGlass(floor);
  floor.fit.visible = true;
  floor.slab.visible = true;
  floor.shadowCopies.visible = false;
}
function openPlan(floor) {
  ensureRoomPlanes(floor);
  if (floor.custom) {
    floor.fit.visible = false;
    floor.slab.visible = false;
  } else floor.shadowCopies.visible = true;
  arrange(floor.level, 1);
  floor.walls.scale.y = floor.custom ? 0.02 : CUT;
  floor.clear = 1;
  showCustom(floor, 1);
  paintGlass(floor);
}
/* Switching floors on the plan screen goes straight from one plan to the other, never out to the house (2026-11-09, owner: "when i click a floor button it shows the outside remove that", "slick and snappy"). The camera glides from one overhead view to the other while the old plan, held as a still that keeps lined up with the camera, dissolves into the new one. */
const SWITCH_SECONDS = 0.7;
async function switchFloor(level) {
  if (state.busy || state.mode !== 'floor' || state.floor.level === level) return;
  state.busy = true;
  const from = state.floor;
  const floor = floorParts[level];
  closeGuide();
  setHoverRoom(null);
  setPickedRoom(null);
  setMode('moving');
  controls.enabled = false;
  /* Two points on the old plan and where they sit on screen now, to keep the still lined up as the camera moves. */
  const oldY = floorTop(from.level);
  const anchorA = new THREE.Vector3(controls.target.x, oldY, controls.target.z);
  const anchorB = anchorA.clone().add(new THREE.Vector3(0, 0, 4));
  const onScreen = (point) => {
    scratch.copy(point).project(camera);
    return [((scratch.x + 1) / 2) * view.width, ((1 - scratch.y) / 2) * view.height];
  };
  camera.updateMatrixWorld();
  const startA = onScreen(anchorA);
  const startB = onScreen(anchorB);
  holdStill();
  closePlan(from);
  state.floor = floor;
  openPlan(floor);
  setLamps('cutaway', floor);
  focusSun(floorTop(level));
  const pose = poseFor(level, floor);
  const fromPosition = camera.position.clone();
  const fromTarget = controls.target.clone();
  const target = new THREE.Vector3();
  requestRender();
  await nextFrames(2);
  /* One straight glide, overhead all the way, with a quintic ease; the still is gone by two thirds of the way. */
  await tween(SWITCH_SECONDS * 1000, (t) => {
    const s = THREE.MathUtils.smootherstep(t, 0, 1);
    camera.position.lerpVectors(fromPosition, pose.position, s);
    target.lerpVectors(fromTarget, pose.target, s);
    camera.lookAt(target);
    controls.target.copy(target);
    camera.updateMatrixWorld();
    const [ax, ay] = onScreen(anchorA);
    const [bx, by] = onScreen(anchorB);
    const scale = Math.hypot(bx - ax, by - ay) / Math.max(Math.hypot(startB[0] - startA[0], startB[1] - startA[1]), 1e-6);
    const dx = ax - startA[0] * scale;
    const dy = ay - startA[1] * scale;
    fadeStill.style.transform = `translate(${dx}px, ${dy}px) scale(${scale})`;
    fadeStill.style.opacity = String(1 - THREE.MathUtils.smoothstep(t, 0.04, 0.62));
  }, (t) => t);
  fadeStill.hidden = true;
  camera.position.copy(pose.position);
  controls.target.copy(pose.target);
  camera.lookAt(pose.target);
  /* The arc back out to the house still starts from where the visitor first stood, on whichever floor they end up. */
  floorArc.level = level;
  if (floor.custom) floor.walls.visible = false;
  fillUnit(floor);
  setMode('floor');
  useControls('floor');
  state.busy = false;
}

function fillUnit(floor) {
  /* Walk through this floor only shows on a floor the guided walk visits. */
  /* Walk through this floor shows on every floor the tour has stops on; it starts at that floor's stair. */
  byId('plan-start').hidden = !floor.custom && !planNodes(floor).length;
  /* The whole home's walkthrough starts on the ground floor anyway, so its plan only offers Walk through this floor (2026-11-06, owner). */
  byId('walk-floor').hidden = true;
  byId('unit-floors').replaceChildren(...floorParts.map((item) => {
    const button = Object.assign(document.createElement('button'), { type: 'button', textContent: item.data.name.replace(' Floor', '') });
    button.setAttribute('aria-pressed', String(item === floor));
    button.addEventListener('click', () => switchFloor(item.level));
    return button;
  }));
  const details = detailsOf(floor);
  byId('unit-tag').textContent = `Floor ${details.number} · ${details.status}`;
  byId('unit-name').textContent = details.name;
  byId('unit-stats').replaceChildren(...[[details.beds, 'Beds'], [details.baths, 'Baths'], [details.area, 'm²']].map(([value, label]) => {
    const row = document.createElement('div');
    row.append(Object.assign(document.createElement('dt'), { textContent: label }), Object.assign(document.createElement('dd'), { textContent: value }));
    return row;
  }));
  byId('unit-price').replaceChildren('Price', Object.assign(document.createElement('b'), { textContent: details.price }));
  byId('unit-text').textContent = details.text;
  byId('unit-rooms').replaceChildren(...roomsOf(floor).map((room, index) => {
    const item = document.createElement('li');
    const button = Object.assign(document.createElement('button'), { type: 'button' });
    button.append(Object.assign(document.createElement('span'), { textContent: room.name }), Object.assign(document.createElement('span'), { textContent: '→' }));
    button.addEventListener('click', () => pickRoom(index));
    button.addEventListener('pointerenter', () => setHoverRoom(index));
    button.addEventListener('pointerleave', () => setHoverRoom(null));
    item.append(button);
    return item;
  }));
  /* The dots on the plan are the tour's stops on this floor, each where its camera stands (2026-11-06, owner). Pointing at one lights up its room; a double click (or double tap) goes straight into that stop. */
  ui.markers.replaceChildren(...planNodes(floor).map((key) => {
    const eye = nodeEye(key);
    /* The area a dot belongs to: the one named after its stop (the garden, the pool), else the one it stands in. */
    const shotName = MONEY_SHOTS[MONEY_ROOMS[key].shot].name.toLowerCase();
    const byName = spacesOf(floor).findIndex((space) => space.rect && space.name.toLowerCase() === shotName);
    const room = byName >= 0 ? byName : spacesOf(floor).findIndex((space) => space.rect && eye[0] >= space.rect[0] && eye[0] <= space.rect[2] && eye[2] >= space.rect[1] && eye[2] <= space.rect[3]);
    const marker = Object.assign(document.createElement('button'), { type: 'button', className: 'marker' });
    marker.dataset.node = key;
    marker.dataset.room = room;
    /* The room's name on the plan (2026-11-27, owner: "while in the floor plan i should see the names of each room but when im in the node i shouldnt see them"); the doorway buttons at a stop stay nameless. */
    marker.append(document.createElement('i'), Object.assign(document.createElement('span'), { textContent: room >= 0 ? spacesOf(floor)[room].name : moneyRoomName(key) }));
    marker.setAttribute('aria-label', `${moneyRoomName(key)}: click for details, double click to go in`);
    marker.addEventListener('click', () => (room >= 0 ? pickRoom(room) : pickRoom(null, key)));
    marker.addEventListener('pointerenter', () => setHoverRoom(room >= 0 ? room : null));
    marker.addEventListener('pointerleave', () => setHoverRoom(null));
    return marker;
  }), ...spacesOf(floor).map((space, index) => {
    /* A room with no stop gets a picture dot instead: a click shows still pictures of it (2026-11-06, owner). */
    if (!space.rect || nodeForRoom(floor, space) || floor.custom) return null;
    const [x0, z0, x1, z1] = space.rect;
    if (x0 < FOOT.west - 0.5 || x1 > FOOT.east + 0.5 || z0 < FOOT.north - 0.5 || z1 > FOOT.south + 0.5) return null;
    const marker = Object.assign(document.createElement('button'), { type: 'button', className: 'marker photo' });
    marker.dataset.room = index;
    marker.dataset.photo = '1';
    marker.append(document.createElement('i'), Object.assign(document.createElement('span'), { textContent: space.name }));
    marker.setAttribute('aria-label', `${space.name}: click for details, double click for pictures`);
    marker.addEventListener('click', () => pickRoom(index));
    marker.addEventListener('pointerenter', () => setHoverRoom(index));
    marker.addEventListener('pointerleave', () => setHoverRoom(null));
    return marker;
  }).filter(Boolean));
}

/* Which pictures to take of a room (2026-11-06, owner: whole-room views from different angles, views out of its windows, never a wall up close, 1 to 4 depending on the room). Views are tested by casting rays across the frame against the floor's walls before any picture is taken:
   - whole-room views: standing spots at the corners and the middle, looking every 45°; the one that sees furthest wins, a wall close up (above all in the middle of the frame) rules a view out; a second from a clearly different direction when the room is big or has more than one door (an en suite or closet);
   - window views: from the middle, the directions that see out of the house; one view out of each, up to two, looking slightly down. */
/* A little below standing eye height, like an interiors photographer, so rooms read taller and furniture sits well in the frame (2026-11-06, owner: cinematic, wow factor, informative). */
const PICTURE_EYE = 1.35;
function roomPictureViews(floor, space) {
  /* Worked out ahead of time and kept in room-views.js: casting the rays here froze the page for about 3 seconds at every stop (2026-11-17). A room missing from it is worked out live, as before. */
  const stored = typeof ROOM_VIEWS !== 'undefined' && ROOM_VIEWS[`${floor.level}|${space.name}`];
  if (stored) return stored.map(({ eye, look, fov, window: outOfWindow }) => ({ eye: [...eye], look: [...look], fov, window: outOfWindow }));
  const y = floorTop(floor.level) + PICTURE_EYE;
  const [x0, z0, x1, z1] = space.rect;
  const w = x1 - x0;
  const d = z1 - z0;
  const inset = Math.min(0.5, w / 4, d / 4);
  floor.root.updateMatrixWorld(true);
  const caster = new THREE.Raycaster();
  const origin = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const furniture = new Set();
  if (floor.fit) floor.fit.traverse((o) => { if (o.isMesh) furniture.add(o); });
  const outsideHouse = (point) => !point || point.x < FOOT.west - 0.2 || point.x > FOOT.east + 0.2 || point.z < FOOT.north - 0.2 || point.z > FOOT.south + 0.2;
  const reach = (ex, ez, yaw, pitch) => {
    origin.set(ex, y, ez);
    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    caster.set(origin, dir);
    caster.far = 40;
    /* Glass is seen through, as it is in the pictures: rays carry on past it to what lies beyond. */
    const solid = (h) => h.object.visible && !(floor.roomPlanes || []).includes(h.object) && !/glass/i.test(h.object.name) && !(h.object.material && (h.object.material.visible === false || /glass/i.test(h.object.material.name || '')));
    const hit = caster.intersectObject(floor.root, true).find(solid);
    return hit ? { distance: hit.distance, point: hit.point, furniture: furniture.has(hit.object) } : { distance: 40, point: null, furniture: false };
  };
  /* How good a view is: the average distance seen over a 5 x 3 grid across a 70° frame; 0 if a wall is close up. */
  /* Ruled out: anything closer than 1.1 m in the frame (a bed end, a door), more than two rays closer than 1.8 m (a wall filling a side), or the middle meeting a wall within 2.6 m. Then the further it sees on average (up to 10 m), the better. */
  /* A view must also show something: furniture or a window. One that meets only bare walls is ruled out, and the more furniture and window it takes in, the better. */
  const score = (ex, ez, yaw) => {
    let total = 0;
    let nearest = Infinity;
    let near = 0;
    let interest = 0;
    /* 25 rays covering the whole 84° x 52° picture, edges and bottom included, so nothing close up can hide in a corner of the frame. */
    for (const a of [-0.72, -0.36, 0, 0.36, 0.72]) {
      for (const p of [-0.5, -0.3, -0.12, 0.06, 0.24]) {
        const hit = reach(ex, ez, yaw + a, p);
        const r = Math.min(hit.distance, 10);
        total += r;
        nearest = Math.min(nearest, r);
        if (r < 2.4) near += 1;
        if (hit.furniture && r >= 2.2) interest += 1;
        else if (outsideHouse(hit.point)) interest += 2;
      }
    }
    const middle = reach(ex, ez, yaw, -0.12).distance;
    if (middle < 3 || nearest < 1.7 || near > 4 || interest < 4) return 0;
    return interest + (total / 25) * 0.5;
  };
  /* Standing spots on a 3 x 3 grid across the room, skipping any squeezed into a passage or alcove (half its directions blocked within 1.6 m). */
  const spots = [];
  for (const fx of [0.2, 0.5, 0.8]) {
    for (const fz of [0.2, 0.5, 0.8]) {
      const ex = x0 + inset + (w - 2 * inset) * fx;
      const ez = z0 + inset + (d - 2 * inset) * fz;
      let blocked = 0;
      for (let k = 0; k < 8; k += 1) if (reach(ex, ez, (k * Math.PI) / 4, 0).distance < 1.6) blocked += 1;
      if (blocked < 4) spots.push([ex, ez]);
    }
  }
  /* First choice, the interiors photographer's: from a corner, looking across to the opposite corner (and a little either side), so two walls and the depth of the room are in the frame. Only if no corner view passes do other spots and straight-on views come in. */
  const cornerViews = [];
  const cornerSpots = [[x0 + inset, z0 + inset], [x1 - inset, z0 + inset], [x1 - inset, z1 - inset], [x0 + inset, z1 - inset]];
  cornerSpots.forEach(([ex, ez], i) => {
    const [ox, oz] = cornerSpots[(i + 2) % 4];
    const across = Math.atan2(ox - ex, oz - ez);
    for (const turn of [0, -0.26, 0.26]) {
      const s = score(ex, ez, across + turn);
      if (s > 0) cornerViews.push({ ex, ez, yaw: across + turn, s: s + 2, corner: i });
    }
  });
  const candidates = [];
  spots.forEach(([ex, ez]) => {
    for (let k = 0; k < 8; k += 1) {
      const yaw = (k * Math.PI) / 4;
      const s = score(ex, ez, yaw);
      if (s > 0) candidates.push({ ex, ez, yaw, s });
    }
  });
  cornerViews.sort((a, b) => b.s - a.s);
  candidates.sort((a, b) => b.s - a.s);
  candidates.unshift(...cornerViews);
  const views = [];
  const view = (ex, ez, yaw, pitch, fov) => ({ eye: [ex, y, ez], look: [ex + Math.sin(yaw) * Math.cos(pitch), y + Math.sin(pitch), ez + Math.cos(yaw) * Math.cos(pitch)], fov });
  const angleBetween = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
  const doors = entryDoors.filter((door) => door.level === floor.level && door.x >= x0 - 0.3 && door.x <= x1 + 0.3 && door.z >= z0 - 0.3 && door.z <= z1 + 0.3).length;
  const wholeViews = (w * d > 16 || doors > 1) ? 2 : 1;
  /* A second whole-room picture only if it is nearly as good as the first (two thirds of its score): fewer, better pictures. */
  const best = candidates.length ? candidates[0].s : 0;
  for (const c of candidates) {
    if (views.length >= wholeViews) break;
    if (views.length && c.s < best * 0.67) break;
    if (views.some((v) => angleBetween(v.yaw, c.yaw) < 2.1)) continue;
    views.push({ ...view(c.ex, c.ez, c.yaw, -0.1, 84), yaw: c.yaw });
  }
  /* Windows: from the middle, the directions where the view leaves the house (no wall hit, or a hit beyond the house's outline). */
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const outside = [];
  for (let k = 0; k < 24; k += 1) {
    const yaw = (k * Math.PI) / 12;
    const r = reach(cx, cz, yaw, -0.05);
    if (outsideHouse(r.point) && r.distance > 2.2) outside.push(yaw);
  }
  const windowDirs = [];
  outside.forEach((yaw) => {
    if (windowDirs.length < 2 && !windowDirs.some((other) => angleBetween(other, yaw) < 1.2)) windowDirs.push(yaw);
  });
  /* The pool: any room that can see it through a window gets a picture looking straight at it, tipped down onto the water, taken from as far back in the room as still sees it with nothing close in the frame (2026-11-06, owner). It comes before the plain window views. */
  /* Wareef A28 has no pool, so no room gets a pool picture (POOL is null). */
  const POOL = null;
  const poolSeen = (ex, ez) => {
    const dx = POOL[0] - ex;
    const dz = POOL[2] - ez;
    const yaw = Math.atan2(dx, dz);
    const pitch = Math.atan2(POOL[1] - y, Math.hypot(dx, dz));
    const hit = reach(ex, ez, yaw, pitch);
    return { yaw, pitch, clear: !hit.point || outsideHouse(hit.point) };
  };
  for (const [fx, fz] of (POOL ? [[0.5, 0.5], [0.2, 0.8], [0.8, 0.8], [0.2, 0.2], [0.8, 0.2], [0.5, 0.85], [0.5, 0.15]] : [])) {
    if (views.length >= 4) break;
    const ex = x0 + inset + (w - 2 * inset) * fx;
    const ez = z0 + inset + (d - 2 * inset) * fz;
    const seen = poolSeen(ex, ez);
    if (!seen.clear) continue;
    let nearest = Infinity;
    for (const a of [-0.6, 0, 0.6]) for (const p of [-0.35, 0]) nearest = Math.min(nearest, reach(ex, ez, seen.yaw + a, seen.pitch + p).distance);
    if (nearest < 1.4) continue;
    views.push({ ...view(ex, ez, seen.yaw, Math.max(seen.pitch, -0.35), 74), yaw: seen.yaw, pool: true });
    windowDirs.splice(0, windowDirs.length, ...windowDirs.filter((other) => angleBetween(other, seen.yaw) > 0.9));
    break;
  }
  /* Cinematic window views: stand back across the room from the window, so the room and the view out are seen together; the spot is taken as far back as the room allows while the view still passes the rules. */
  windowDirs.forEach((yaw) => {
    if (views.length >= 4) return;
    let pick = [cx, cz];
    for (const back of [2.5, 1.8, 1.2, 0.6]) {
      const bx = THREE.MathUtils.clamp(cx - Math.sin(yaw) * back, x0 + inset, x1 - inset);
      const bz = THREE.MathUtils.clamp(cz - Math.cos(yaw) * back, z0 + inset, z1 - inset);
      if (score(bx, bz, yaw) > 0) { pick = [bx, bz]; break; }
    }
    views.push({ ...view(pick[0], pick[1], yaw, -0.08, 76), yaw });
  });
  /* At least one picture, even in a cramped room: the best view found, or the middle looking along the room's long side. */
  if (!views.length) views.push(view(cx, cz, w > d ? Math.PI / 2 : 0, -0.12, 90));
  return views.slice(0, 4).map(({ eye, look, fov }) => ({ eye, look, fov }));
}
/* The room a tour stop shows pictures of: the room named after it on its floor, else the room it stands in. */
function roomOfNode(key) {
  const shot = MONEY_SHOTS[MONEY_ROOMS[key].shot];
  const level = MONEY_ROOMS[key].level ?? moneyLevelAt(shot.eye[1]);
  const floor = floorParts[level];
  if (!floor || floor.custom) return null;
  const spaces = spacesOf(floor).filter((space) => space.rect);
  const named = spaces.find((space) => space.name.toLowerCase() === shot.name.toLowerCase());
  const holding = spaces.find((space) => shot.eye[0] >= space.rect[0] && shot.eye[0] <= space.rect[2] && shot.eye[2] >= space.rect[1] && shot.eye[2] <= space.rect[3]);
  const space = named || holding;
  return space ? { floor, space } : null;
}

/* Still pictures of a room with no stop, taken from its own view point as if standing in it: the walls are put back to full height, its ceiling shown and its light on for the moment the pictures take, then the plan is put back. */
function inspectRoom(index) {
  const floor = state.floor;
  if (!floor || state.mode !== 'floor') return;
  const space = spacesOf(floor)[index];
  if (!space || !space.eye || !space.look) return;
  const wallsScale = floor.walls.scale.y;
  const before = floorParts.map((item) => ({ ceiling: item.ceiling.visible, clear: item.clear, copies: item.shadowCopies.visible }));
  const fromLook = { ...lookNow };
  /* Drawn as from inside the real house (2026-11-23, owner: "make sure that the render shows the env not the background of the floor plan"): every floor, the plot and the neighbourhood back, the walls at full height, the ceilings on, the glass clear, the indoor look (the outdoor one for an open space) instead of the plan's, and the shadows redrawn for it; all put back after. */
  arrange(floor.level, 0);
  floor.walls.scale.y = 1;
  floorParts.forEach((item) => {
    item.ceiling.visible = true;
    item.clear = 1;
    item.shadowCopies.visible = false;
    paintGlass(item);
  });
  mixLook(fromLook, space.open ? 'outside' : 'inside', 1);
  setLamps('room', floor, space, true);
  renderer.shadowMap.needsUpdate = true;
  /* The plan's room colours never show in the pictures. */
  (floor.roomPlanes || []).forEach((plane) => { plane.visible = false; });
  /* Nor the blurred ground the plan has behind it (groundBlur): the real sky instead. */
  const backdrop = scene.background;
  scene.background = null;
  sky.visible = true;
  const pictures = moneyViews.takeViews(roomPictureViews(floor, space));
  scene.background = backdrop;
  sky.visible = !backdrop;
  (floor.roomPlanes || []).forEach((plane) => { plane.visible = true; });
  arrange(floor.level, 1);
  floor.walls.scale.y = wallsScale;
  floorParts.forEach((item, i) => {
    item.ceiling.visible = before[i].ceiling;
    item.clear = before[i].clear;
    item.shadowCopies.visible = before[i].copies;
    paintGlass(item);
  });
  mixLook(fromLook, 'inside', 0);
  setLamps('cutaway', floor, null, true);
  renderer.shadowMap.needsUpdate = true;
  requestRender();
  moneyViews.inspect(`plan-${floor.level}-${index}`, pictures, `${floor.data.name} · ${space.name}`);
}

/* The tour's stops on a floor: the indoor stops whose camera stands on that level, inside one of its rooms (the courtyard's high view stands outside, so it has no dot). */
const nodeEye = (key) => MONEY_SHOTS[MONEY_ROOMS[key].shot].eye;
function planNodes(floor) {
  if (floor.custom) return [];
  return Object.keys(MONEY_ROOMS).filter((key) => {
    const [x, y, z] = nodeEye(key);
    const node = MONEY_ROOMS[key];
    /* Outdoor stops (garden, pool, pool house) and stops placed on a floor by hand (the courtyard's overview) show on the ground floor's plan, which takes in the plot, wherever they stand on it (2026-11-06, owner). */
    if (!node.inside || node.level !== undefined) {
      /* The roof terraces (2026-11-19) say level 2, so they show on the roof annex's plan. */
      return floor.level === (node.level ?? 0) && x >= PLAN_PLOT.x0 && x <= PLAN_PLOT.x1 && z >= PLAN_PLOT.z0 && z <= PLAN_PLOT.z1;
    }
    return moneyLevelAt(y) === floor.level && spacesOf(floor).some((space) => space.rect && x >= space.rect[0] && x <= space.rect[2] && z >= space.rect[1] && z <= space.rect[3]);
  });
}
/* The stop standing in a room on the plan, or null when the room has none (it then has pictures instead). */
function nodeForRoom(floor, room) {
  if (!room || !room.rect) return null;
  /* By name first (a stop can stand just outside its room, like the majlis's in its doorway), the stop named exactly after the room before others sharing its name; else the stop standing in it. */
  const name = room.name.toLowerCase();
  const named = Object.keys(MONEY_ROOMS).filter((key) => MONEY_SHOTS[MONEY_ROOMS[key].shot].name.toLowerCase() === name);
  if (named.length) return named.find((key) => key === name) || named[0];
  return planNodes(floor).find((key) => {
    const [x, , z] = nodeEye(key);
    return x >= room.rect[0] && x <= room.rect[2] && z >= room.rect[1] && z <= room.rect[3];
  }) || null;
}
/* The camera's way between a floor's plan and a stop (2026-11-06, owner): one path, worked out from the two views, played forward to go in and backward to come out, so there is only ever one move for each stop. It drops from straight overhead to a point above the stop, then down to the stop's own eye, turning from looking straight down to the stop's own view; the lens narrows or widens to match. */
/* Down from a plan into a stop: the same path, and by the same rule (2026-11-19, no sudden turns, the heading and tilt spread over the whole way), as long as the way up; it was 2.2 s, with the turn squeezed into its last two thirds. */
/* 2.6 s (2026-11-23, owner: "make the transition to and from the floor plan faster"); it was 3.2 s. */
const PLAN_MOVE_SECONDS = 2.6;
const PLAN_DESCEND_TURN_FROM = 0;
/* Up from a stop to its floor's plan, calmer (2026-11-19, owner: "make the animation from room to floor more calm and rotate the camera earlier"): it takes longer, and the view starts turning down onto the plan the moment it leaves the stop. The turn is spread over the whole rise (turnFrom 0), never squeezed into part of it (owner, the same day: "remember the angle speed camera rule, don't jerk the camera, make the angle change longer over a period of time"): about 90° from the stop's level view to straight down over 3.6 s, at most about 47° a second at its fastest, in the middle. Squeezed into the first 40% it peaked at about 120° a second and jerked. */
/* 3.2 s (2026-11-19, owner: "make the room floor animation faster"; it was 4.5 s, which kept the turning under 60° a second). Still one even turn over the whole way, now at most about 50-80° a second at its fastest, mid-way, depending on the stop. */
const PLAN_ASCEND_SECONDS = 2.6;
const PLAN_ASCEND_TURN_FROM = 0;
/* Coming down from a plan, the camera always lands on the stop's own default view (2026-11-23, owner: "fix all the camera directions after the floor to room transition, it should be the default node angle"). For a while it landed on whichever allowed view was turned least from the plan's heading (owner, earlier the same day: "choose the least amount of angles"), which left the visitor facing the wrong way at most stops. The heading still turns the short way round. Going up, the camera rises from the view the visitor is looking at, as it is. */
/* turnFrom: how far along the way down (u) the view starts turning from straight down to the stop's view; going up the same stretch is played backward. turn: the stop's view turned by this much (the visitor's drag, going up). */
/* ease: how the camera's place along the path follows u (quintic at both ends unless given). */
function planPathPose(level, key, u, position, look, turnFrom = 0.35, turn = 0, ease = null) {
  const plan = poseFor(level, floorParts[level]);
  const shot = MONEY_SHOTS[MONEY_ROOMS[key].shot];
  const eye = new THREE.Vector3(...shot.eye);
  const above = eye.clone().setY(Math.max(eye.y + 5, floorTop(level) + 7));
  const s = ease ? ease(u) : THREE.MathUtils.smootherstep(u, 0, 1);
  /* Quadratic curve: plan view, over the stop, the stop. */
  const a = plan.position.clone().lerp(above, s);
  const b = above.clone().lerp(eye, s);
  position.copy(a.lerp(b, s));
  /* The view turns from straight down to the stop's own direction late in the drop, so the room is seen from above first. */
  /* One smooth turn (2026-11-19, owner: "don't make the camera suddenly look at the direction needed for the floor plan, make it one smooth movement with no sudden changes in angle"): the heading (which way is up on the screen) and the tilt (from level to straight down) are turned together, each evenly over the whole way, the short way round. Blending the two directions as vectors kept the stop's heading until the view was almost straight down and then swung the picture round onto the plan's at the very end. */
  const down = plan.target.clone().sub(plan.position).normalize();
  const ahead = new THREE.Vector3(...shot.look).sub(eye).normalize();
  const yawOf = (d) => Math.atan2(d.x, d.z);
  const pitchOf = (d) => Math.asin(THREE.MathUtils.clamp(d.y, -1, 1));
  const tilt = THREE.MathUtils.smootherstep(u, turnFrom, 1);
  /* The heading is turned with a gentler ease (smoothstep, at most 1.5 times its average rate) as it can be up to half a turn. */
  const swing = THREE.MathUtils.smoothstep(u, turnFrom, 1);
  const yawDown = yawOf(down);
  const yawAhead = yawOf(ahead) + turn;
  const yaw = yawDown + Math.atan2(Math.sin(yawAhead - yawDown), Math.cos(yawAhead - yawDown)) * swing;
  const pitch = pitchOf(down) + (pitchOf(ahead) - pitchOf(down)) * tilt;
  const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  look.copy(position).add(dir);
  return THREE.MathUtils.lerp(outsideFov(), shot.fov, THREE.MathUtils.smootherstep(u, 0.3, 1));
}
/* The house as the camera passes: the cut-down walls grow back as it drops into the room, the room's light and the indoor look come in, and its ceiling closes over once the camera is below it. */
function planPathScene(level, key, u, floor) {
  floor.walls.scale.y = CUT + (1 - CUT) * THREE.MathUtils.smoothstep(u, 0.45, 0.9);
  floor.ceiling.visible = u > 0.92;
  floor.clear = 1;
  paintGlass(floor);
  mixLook(planPathScene.from, 'inside', THREE.MathUtils.smoothstep(u, PLAN_LIGHT[0], PLAN_LIGHT[1]));
}
/* The room's light, its sun and the real sky come in over the whole way down (u from 0 to 0.9), not only its second half, so what is seen out of the windows is right from the start (2026-11-23, owner); going up they go the same way back. It was 0.5 to 0.95. */
const PLAN_LIGHT = [0, 0.9];
/* Plays the path from the plan into a stop. Ends standing at the stop with the house whole, ready for the tour to take over without a fade. */
async function planDescend(key) {
  const floor = state.floor;
  const level = floor.level;
  closeGuide();
  setHoverRoom(null);
  setPickedRoom(null);
  setMode('moving');
  controls.enabled = false;
  const where = roomOfNode(key);
  if (where) setLamps('room', where.floor, where.space, false);
  planPathScene.from = { ...lookNow };
  const position = new THREE.Vector3();
  const look = new THREE.Vector3();
  /* The room's own sun comes in as the camera comes down into it, with the indoor look. */
  const daylight = moneySunOf('outside', daySun());
  const roomSun = moneySunOf(key, daySun());
  /* The view the camera comes down onto: the stop's own default view; the tour starts there, unturned. */
  const arriveYaw = 0;
  moneyStartYaw = 0;
  /* The outside is there from the start (2026-11-23, owner: "when going into a room that shows the outside render it at the start not the end"): on an upper floor the plot and the floors below come back the moment the camera sets off, in place of the blurred ground (under a short dissolve, while the camera is still slow), so the view out of the windows is right all the way down; the floors above come back as the ceiling closes over the camera. All of them came back only at the end. */
  if (level > 0) {
    holdStill();
    siteRoot.visible = true;
    floorParts.forEach((item) => { if (item.level < level) item.root.visible = true; });
    renderer.shadowMap.needsUpdate = true;
    requestRender();
    releaseStill(200);
  }
  let above = false;
  await tween(PLAN_MOVE_SECONDS * 1000, (t) => {
    camera.fov = planPathPose(level, key, t, position, look, PLAN_DESCEND_TURN_FROM, arriveYaw);
    camera.updateProjectionMatrix();
    camera.position.copy(position);
    camera.lookAt(look);
    planPathScene(level, key, t, floor);
    if (!above && t > 0.92) {
      showAbove(level, true);
      above = true;
    }
    moneyApplySun(daylight, roomSun, THREE.MathUtils.smoothstep(t, PLAN_LIGHT[0], PLAN_LIGHT[1]), t >= 1);
  }, (t) => t);
  /* The rest of the house comes back (out of sight above the ceiling) and the plan's extras go. */
  arrange(level, 0);
  floor.walls.scale.y = 1;
  floor.fit.visible = true;
  floor.slab.visible = true;
  floor.shadowCopies.visible = false;
  state.floor = null;
  setMode('building');
}
/* The same path played backward: from a stop up to its floor's plan, the walls cut down again as the camera rises. */
/* turn: the visitor's drag at the stop when they scrolled up, so the rise starts from the view they were looking at. */
/* onward: the Orbit button's way, going straight on out to the orbit (orbitFromStop), so the plan's own arrangement and buttons are skipped; the flight out puts things as it needs them. */
async function planAscend(level, key, turn = 0, pace = 1, onward = false) {
  const floor = floorParts[level];
  state.floor = floor;
  setMode('moving');
  controls.enabled = false;
  /* Going straight on, the plan's room shapes aren't needed (working them out the first time stalled the start by about 0.4 s), nor the cut walls' shadow stand-ins. */
  if (!onward) {
    ensureRoomPlanes(floor);
    floor.shadowCopies.visible = true;
  } else planTops(floor);
  planPathScene.from = { ...lookNow };
  const position = new THREE.Vector3();
  const look = new THREE.Vector3();
  let hidden = false;
  /* The real sun comes back as the camera rises out of the room. */
  const daylight = moneySunOf('outside', daySun());
  const roomSun = moneySunOf(key, daySun());
  /* The path itself is eased at both ends (planPathPose), so it sets off gently from the stop and settles softly onto the plan; easing it again would only rush the middle. */
  await tween(PLAN_ASCEND_SECONDS * pace * 1000, (t) => {
    const u = 1 - t;
    moneyApplySun(daylight, roomSun, THREE.MathUtils.smoothstep(u, PLAN_LIGHT[0], PLAN_LIGHT[1]), t >= 1);
    /* The floors above and the roof go as soon as the camera rises past this floor's ceiling; the plot and the floors below stay until the plan is reached, as on the way down. */
    if (!hidden && u < 0.9) {
      showAbove(level, false);
      setLamps('cutaway', floor, null, false);
      hidden = true;
    }
    camera.fov = planPathPose(level, key, u, position, look, PLAN_ASCEND_TURN_FROM, turn, onward ? softJoin : null);
    camera.updateProjectionMatrix();
    camera.position.copy(position);
    camera.lookAt(look);
    floor.walls.scale.y = CUT + (1 - CUT) * THREE.MathUtils.smoothstep(u, 0.45, 0.9);
    floor.ceiling.visible = u > 0.92;
    floor.clear = 1;
    paintGlass(floor);
    mixLook(planPathScene.from, 'cutaway', 1 - THREE.MathUtils.smoothstep(u, PLAN_LIGHT[0], PLAN_LIGHT[1]));
  }, (t) => t);
  const pose = poseFor(level, floor);
  camera.position.copy(pose.position);
  controls.target.copy(pose.target);
  camera.lookAt(pose.target);
  floor.walls.scale.y = CUT;
  if (onward) {
    state.mode = 'floor';
    return;
  }
  /* On the plan, the plan's own arrangement: an upper floor puts its plot and the floors below away (the blurred ground takes their place), under a short dissolve. */
  if (level > 0) {
    holdStill();
    arrange(level, 1);
    renderer.shadowMap.needsUpdate = true;
    requestRender();
    releaseStill(200);
  }
  fillUnit(floor);
  setMode('floor');
  useControls('floor');
}

/* The Orbit button from a stop: up to the floor's plan, a brief hold, then out to the orbit (2026-11-27, owner: "keep the two movements, first to the floor plan then to the orbit, just make the speed consistent and the stop brief"). The way up took 1.6 s and the way out only 0.7 s for nearly twice the distance, so it went about four times as fast (369 m/s against 94, turning up to 381° a second), after a 0.2 s stop while the plan was laid out and taken down again. Now the way out is timed so its top speed matches the way up's (worked out from the two paths for each stop), and the plan isn't laid out in between, so the hold is only the moment the camera rests on the plan. */
/* Where the two moves meet, each eases with a cubic instead of a quintic, so the camera isn't crawling for long on either side of the hold (quintic, 8% of each move went below a tenth of its top speed; cubic, under 3%). The ends at the stop and at the orbit keep the quintic. softJoin(x): cubic near 0 (the join), quintic near 1. */
const softJoin = (x) => (1 - x) * x * x * (3 - 2 * x) + x * x * x * x * (x * (x * 6 - 15) + 10);
/* The hold on the plan, in ms, between arriving and setting off again. */
const ORBIT_HOLD_MS = 80;
async function orbitFromStop(level, key, turn = 0) {
  const upSeconds = PLAN_ASCEND_SECONDS * ORBIT_HURRY;
  const outSeconds = matchedOutSeconds(level, key, turn, upSeconds);
  state.busy = true;
  await planAscend(level, key, turn, ORBIT_HURRY, true);
  await wait(ORBIT_HOLD_MS);
  state.busy = false;
  await exitFloor(ORBIT_HURRY, outSeconds, true);
}
/* The arc out from a plan, walked by distance: d (0 to 1, the share of the way travelled) gives the arc's own u. Played by its own u, the arc crawls for its first 0.85 s (its radius grows with the square of u), which read as a long stop on the plan; by distance it picks up speed at once. */
function arcByDistance(level, from) {
  const STEPS = 400;
  const lengths = [0];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const look = new THREE.Vector3();
  floorArcPose(level, from, 1, b, look);
  for (let i = 1; i <= STEPS; i += 1) {
    floorArcPose(level, from, 1 - i / STEPS, a, look);
    lengths.push(lengths[i - 1] + a.distanceTo(b));
    b.copy(a);
  }
  const total = lengths[STEPS];
  return (d) => {
    const goal = clamp(d, 0, 1) * total;
    let lo = 0;
    let hi = STEPS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] < goal) lo = mid; else hi = mid;
    }
    const v = (lo + (goal - lengths[lo]) / Math.max(lengths[hi] - lengths[lo], 1e-9)) / STEPS;
    return 1 - v;
  };
}
/* How long the way out takes to look as fast as the way up: each path's top speed taken against its distance from the floor's middle (how fast the picture moves, not metres a second), sampled as it is played (the way up linearly in time, its ease is in the path; the way out by distance with softJoin). Matching metres a second made the way out 3.9-4.5 s, far slower to the eye, as it runs high and far from the house (2026-11-27, owner: "the second movement from the floor to the orbit is way slower"); matched by eye it is about 1.4-1.6 s, and its turning (about 150-190° a second at most) comes close to the way up's. ORBIT_OUT_EASE stretches it a little, 1.1 times. */
const ORBIT_OUT_EASE = 1.1;
/* When the floors above land on the way out from a stop: from this share of the way out's time to this one, falling this many metres (exitFloor). */
const ORBIT_LAND = { from: 0.35, to: 0.75, fall: 30 };
function matchedOutSeconds(level, key, turn, upSeconds) {
  const STEPS = 400;
  const subject = poseFor(level, floorParts[level]).target;
  const position = new THREE.Vector3();
  const previous = new THREE.Vector3();
  const look = new THREE.Vector3();
  const flow = () => (position.distanceTo(previous) * STEPS) / Math.max(position.distanceTo(subject), 1);
  let upPeak = 0;
  planPathPose(level, key, 1, previous, look, PLAN_ASCEND_TURN_FROM, turn, softJoin);
  for (let i = 1; i <= STEPS; i += 1) {
    planPathPose(level, key, 1 - i / STEPS, position, look, PLAN_ASCEND_TURN_FROM, turn, softJoin);
    upPeak = Math.max(upPeak, flow());
    previous.copy(position);
  }
  const from = orbitPose(floorArc.from && floorArc.level === level ? floorArc.from.position : undefined);
  let outPeak = 0;
  const uAt = arcByDistance(level, from);
  floorArcPose(level, from, 1, previous, look);
  for (let i = 1; i <= STEPS; i += 1) {
    floorArcPose(level, from, uAt(softJoin(i / STEPS)), position, look);
    outPeak = Math.max(outPeak, flow());
    previous.copy(position);
  }
  return clamp((ORBIT_OUT_EASE * upSeconds * outPeak) / Math.max(upPeak, 1e-6), 1.4, 2.4);
}

/* From an outdoor stop the Orbit button flies straight out to the orbit, with no floor plan on the way (2026-11-27, owner: "if im in the outside node looking at the home when i press orbit go straight to it not to the floor plan ... if you dont need to deconstruct the home dont"). The house stays whole the whole way.
   The way: one curve from the stop's eye to the orbit (a quadratic, bending one way, rising once), walked by distance with a quintic ease. Orbit place: first on the side the visitor is looking from, so the view barely turns, else on the stop's own side. Path shape: straight up first, else out a little at low height and then up (the garden stop stands under the first floor's overhang). The first that keeps 0.3 m clear of everything is taken; if none is, it goes by the floor plan as from a room. The view's heading and tilt turn evenly over the whole way (never aimed at a point, which can spin as the camera passes over it), at most about 70° a second where it can, in 2 to 4 s (the garden stop looks away from the house, so its view turns round about 180°, at about 85° a second at most). */
const OUTDOOR_FLIGHT = { turnRate: 70, seconds: [2, 4], clearance: 0.3 };
const outdoorClearMemo = new Map();
function outdoorOrbitFlight(key, turn = 0) {
  const shot = MONEY_SHOTS[MONEY_ROOMS[key].shot];
  const P0 = new THREE.Vector3(...shot.eye);
  const ahead = new THREE.Vector3(...shot.look).sub(P0).normalize();
  const yaw0 = Math.atan2(ahead.x, ahead.z) + turn;
  const pitch0 = Math.asin(THREE.MathUtils.clamp(ahead.y, -1, 1));
  const centre = ORBIT.centre;
  const sides = [orbitPose(new THREE.Vector3(centre.x - Math.sin(yaw0) * 10, 0, centre.z - Math.cos(yaw0) * 10)), orbitPose(P0)];
  const obstacles = [];
  scene.updateMatrixWorld(true);
  scene.traverse((item) => {
    if (!item.isMesh || !item.material || item.material.visible === false || item === sky) return;
    for (let node = item; node; node = node.parent) if (!node.visible) return;
    obstacles.push(item);
  });
  const ray = new THREE.Raycaster();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  const c = OUTDOOR_FLIGHT.clearance;
  const offsets = [[0, 0, 0], [c, 0, 0], [-c, 0, 0], [0, 0, c], [0, 0, -c]].map((o) => new THREE.Vector3(...o));
  /* Each path is checked once (the house and its plot don't change); 40 steps, 5 rays each. */
  const clear = (P1, P2) => {
    const memo = `${key}|${P1.toArray().map((n) => n.toFixed(1))}|${P2.toArray().map((n) => n.toFixed(1))}`;
    if (!outdoorClearMemo.has(memo)) outdoorClearMemo.set(memo, clearNow(P1, P2));
    return outdoorClearMemo.get(memo);
  };
  const clearNow = (P1, P2) => {
    const SEGMENTS = 40;
    for (let i = 1; i < SEGMENTS; i += 1) {
      bezier(P0, P1, P2, i / SEGMENTS, a);
      bezier(P0, P1, P2, (i + 1) / SEGMENTS, b);
      d.subVectors(b, a);
      const length = d.length();
      d.normalize();
      for (const offset of offsets) {
        ray.set(a.clone().add(offset), d);
        ray.far = length;
        if (ray.intersectObjects(obstacles, false).length) return false;
      }
    }
    return true;
  };
  for (const orbit of sides) {
    const P2 = orbit.position.clone();
    const shapes = [new THREE.Vector3(P0.x, P2.y, P0.z), P0.clone().lerp(P2, 0.2).setY(P0.y + 4), P0.clone().lerp(P2, 0.35).setY(P0.y + 2), P0.clone().lerp(P2, 0.5).setY(P0.y + 4)];
    for (const P1 of shapes) if (clear(P1, P2)) return { P0, P1, P2, orbit, yaw0, pitch0 };
  }
  return null;
}
const bezier = (P0, P1, P2, s, out) => out.copy(P0).multiplyScalar((1 - s) ** 2).addScaledVector(P1, 2 * s * (1 - s)).addScaledVector(P2, s * s);
async function flyOutdoorToOrbit(flight, key) {
  const { P0, P1, P2, orbit, yaw0, pitch0 } = flight;
  setMode('moving');
  controls.enabled = false;
  arrange(0, 0);
  /* The path walked by distance. */
  const STEPS = 400;
  const lengths = [0];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  bezier(P0, P1, P2, 0, b);
  for (let i = 1; i <= STEPS; i += 1) {
    bezier(P0, P1, P2, i / STEPS, a);
    lengths.push(lengths[i - 1] + a.distanceTo(b));
    b.copy(a);
  }
  const total = lengths[STEPS];
  const atDistance = (dist) => {
    let lo = 0;
    let hi = STEPS;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (lengths[mid] < dist) lo = mid; else hi = mid;
    }
    return (lo + (dist - lengths[lo]) / Math.max(lengths[hi] - lengths[lo], 1e-9)) / STEPS;
  };
  /* The view: from the stop's (as the visitor turned it) to the orbit's, the short way round. */
  const end = orbit.target.clone().sub(P2).normalize();
  const yaw1 = Math.atan2(end.x, end.z);
  const pitch1 = Math.asin(THREE.MathUtils.clamp(end.y, -1, 1));
  const dYaw = Math.atan2(Math.sin(yaw1 - yaw0), Math.cos(yaw1 - yaw0));
  const dPitch = pitch1 - pitch0;
  const turnDegrees = THREE.MathUtils.radToDeg(Math.hypot(dYaw * Math.cos((pitch0 + pitch1) / 2), dPitch));
  const seconds = clamp((turnDegrees * 1.875) / OUTDOOR_FLIGHT.turnRate, OUTDOOR_FLIGHT.seconds[0], OUTDOOR_FLIGHT.seconds[1]);
  const fovFrom = camera.fov;
  const fovTo = outsideFov();
  const fromLook = { ...lookNow };
  const daylight = moneySunOf('outside', daySun());
  const stopSun = moneySunOf(key, daySun());
  const clearFrom = floorParts.map((item) => item.clear);
  setLamps('outside', null, null, false);
  const position = new THREE.Vector3();
  const dir = new THREE.Vector3();
  await tween(seconds * 1000, (g) => {
    bezier(P0, P1, P2, atDistance(g * total), position);
    const yaw = yaw0 + dYaw * g;
    const pitch = pitch0 + dPitch * g;
    dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    camera.position.copy(position);
    camera.lookAt(position.clone().add(dir));
    camera.fov = fovFrom + (fovTo - fovFrom) * g;
    camera.updateProjectionMatrix();
    floorParts.forEach((item, i) => { item.clear = clearFrom[i] * (1 - g); paintGlass(item); });
    mixLook(fromLook, 'outside', g);
    moneyApplySun(daylight, stopSun, 1 - g, g >= 1);
  }, (t) => THREE.MathUtils.smootherstep(t, 0, 1));
  camera.position.copy(orbit.position);
  controls.target.copy(orbit.target);
  camera.lookAt(orbit.target);
  camera.fov = fovTo;
  camera.updateProjectionMatrix();
  floorParts.forEach((item) => { item.clear = 0; item.ceiling.visible = false; paintGlass(item); });
  setLamps('outside');
  focusSun(5);
  view.shiftX = 0;
  view.shiftY = 0;
  applyView();
  renderer.shadowMap.needsUpdate = true;
  requestRender();
  state.floor = null;
  setMode('building');
  useControls('building');
  startOrbit(false);
}

/* From the plan into the tour, standing at that stop. */
function enterNode(key) {
  if (state.busy || state.mode !== 'floor' || !key) return;
  moneyNextNode = key;
  startGuide();
}
/* One click on a dot goes straight into its stop (2026-11-06, owner: "one click goes in the node"). */
function pickNode(key) {
  enterNode(key);
}

function showCustom(floor, amount) {
  if (!floor.custom) return;
  floor.custom.group.visible = amount > 0;
  floor.custom.group.scale.y = Math.max(amount, 0.001);
}

/* The floor plan's height and distance, turned to whichever side of the house the camera is already on, so the camera moves straight in and never swings round. */
function planPoseFacing(level, floor, point) {
  /* The house's own plans are always seen from straight above the same way, so they are never turned. */
  if (!floor.custom) return poseFor(level, floor);
  const { position, target } = poseFor(level, floor);
  const reach = Math.hypot(position.x - target.x, position.z - target.z);
  const angle = Math.atan2(point.x - target.x, point.z - target.z);
  return { position: new THREE.Vector3(target.x + Math.sin(angle) * reach, position.y, target.z + Math.cos(angle) * reach), target };
}

/* The flight between the house view and a floor's plan (2026-11-06, owner: "a bigger arc around the home to the back west wall of the courtyard, and scroll up reverses that animation"). One path, worked out from where the visitor stood, played forward to open a floor and backward to close it:
   - first a wide orbit round the house, rising, from wherever the view was to the west side, the view held on the middle of the house;
   - then in over the courtyard's back (west) wall and down to the straight-overhead plan, the view turning down onto the plan. */
/* 1.2 s (2026-11-23, owner: "make the transition to and from the floor plan faster"); it was 1.6 s. */
const FLOOR_ARC_SECONDS = 1.2;
const floorArc = { from: null, level: 0 };
const COURTYARD_WEST_WALL = new THREE.Vector3(-3.0, 0, 2.0);
/* Camera rules (money-shot-tour skill): one motion bending one way, the height changing once and never bobbing, the view turning while it moves, quintic ease. So the flight is a single inward spiral: it sweeps round the house the short way to the west while closing in, rising steadily the whole time, its eye on the house; its last stretch passes over the courtyard's west side and it ends straight above the plan. Looking at the house from right above it is looking straight down, so there is no separate tilt and nothing swings at the end. u is already eased by the caller. */
function floorArcPose(level, from, u, position, target) {
  const plan = poseFor(level, floorParts[level]);
  const centre0 = from.target.clone();
  const a0 = Math.atan2(from.position.x - centre0.x, from.position.z - centre0.z);
  const r0 = Math.hypot(from.position.x - centre0.x, from.position.z - centre0.z);
  /* Ends on the west side of the plan's middle, as the plan view itself sits (a hair west of straight above), so arrival matches it exactly. */
  const a1 = -Math.PI / 2;
  const turn = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
  const rEnd = Math.hypot(plan.position.x - plan.target.x, plan.position.z - plan.target.z);
  /* What the view holds on: the middle of the house, sliding to the middle of the plan. */
  target.lerpVectors(centre0, plan.target, u);
  const angle = a0 + turn * u;
  /* Closing in: wide while it sweeps round, drawing in over the courtyard's west side at the end. */
  const r = rEnd + (r0 - rEnd) * (1 - u) * (1 - u);
  position.set(target.x + Math.sin(angle) * r, from.position.y + (plan.position.y - from.position.y) * u, target.z + Math.cos(angle) * r);
}

/* The floors above lift off instead of vanishing (2026-11-23, owner: "make the transition into the floor have the upper floors lift not disappear ... lift the ceiling/ground of the floor above instantly"). They go up as one block, so nothing passes through anything, LIFT.far metres into the sky and out of the top of the frame in LIFT.seconds, starting the moment the flight does, so the ceiling is off at once.
   One consistent movement (2026-11-23, owner: "make the floors move in one consistent movement not two"): a steady speed the whole way, reached in the first LIFT.ramp seconds so it never jerks off the mark. It was a quick 4 m hop and then a second, accelerating climb. Leaving the plan plays it backward: they come down at the same steady speed and ease to rest as they land. */
const LIFT = { far: 60, seconds: 0.9, ramp: 0.12 };
function liftAt(seconds) {
  const s = clamp(seconds, 0, LIFT.seconds);
  const speed = LIFT.far / (LIFT.seconds - LIFT.ramp / 2);
  return s < LIFT.ramp ? (speed * s * s) / (2 * LIFT.ramp) : speed * (s - LIFT.ramp / 2);
}
function showAbove(level, on) {
  floorParts.forEach((item) => { if (item.level > level) item.root.visible = on; });
  roofRoot.visible = on;
  ceilingShown(floorParts[level], on);
}
function liftAbove(level, height) {
  floorParts.forEach((item) => { if (item.level > level) item.root.position.y = levelY(item.level) + height; });
  roofRoot.position.y = levelY(3) + height;
  ceilingLift(floorParts[level], height);
}

/* The flight in from the house (2026-11-09, owner: "smoother and faster, slick and snappy"): the floors above and the roof lift away (LIFT, 2026-11-23; they dissolved away before), then the camera flies the floor's arc (floorArcPose) in 1.6 s, the camera rules' shortest, while this floor's walls cut down; no shadow redraws during the flight (each one stalled a frame), one before and one after, each under a dissolve. Scrolling up on the plan plays the same arc backward. */
async function enterFloor(level) {
  if (state.busy || state.mode !== 'building') return;
  state.busy = true;
  const floor = floorParts[level];
  state.floor = floor;
  setMode('moving');
  controls.enabled = false;
  ensureRoomPlanes(floor);
  const wallsTo = floor.custom ? 0.02 : CUT;
  floorArc.level = level;
  floorArc.from = { position: camera.position.clone(), target: controls.target.clone() };
  const fromLook = { ...lookNow };
  view.shiftX = 0;
  view.shiftY = 0;
  applyView();
  holdStill();
  if (floor.custom) {
    floor.fit.visible = false;
    floor.slab.visible = false;
  } else floor.shadowCopies.visible = true;
  arrange(level, 0.5);
  setLamps('cutaway', floor);
  focusSun(floorTop(level));
  /* The shadows are redrawn once now, under the still, with the floors above out of the way, as they will be on the plan; then the floors above come back to be lifted off. */
  renderer.render(scene, camera);
  showAbove(level, true);
  liftAbove(level, 0);
  requestRender();
  const dissolve = releaseStill(260);
  await nextFrames(2);
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const liftStart = performance.now();
  let lifted = false;
  await tween(FLOOR_ARC_SECONDS * 1000, (t) => {
    const seconds = (performance.now() - liftStart) / 1000;
    if (!lifted) liftAbove(level, liftAt(seconds));
    if (!lifted && seconds >= LIFT.seconds) {
      showAbove(level, false);
      lifted = true;
    }
    floorArcPose(level, floorArc.from, t, position, target);
    camera.position.copy(position);
    camera.lookAt(target);
    controls.target.copy(target);
    /* Over the whole flight, from its first moment, so the rooms can be seen into as soon as the floors above lift (2026-11-23, owner: "when the floor lifts at first i cant see into the rooms"): the walls start coming down at once, and with them the ceilings' tops (planTops), which lay over the rooms like a lid while the walls stood full height; the glass clears and the plan's light comes in alongside. It started 30% of the way in. */
    const split = THREE.MathUtils.smoothstep(t, 0, 0.85);
    floor.walls.scale.y = 1 - (1 - wallsTo) * split;
    floor.clear = split;
    showCustom(floor, split);
    paintGlass(floor);
    mixLook(fromLook, 'cutaway', split);
  }, (t) => THREE.MathUtils.smootherstep(t, 0, 1));
  await dissolve;
  const pose = planPoseFacing(level, floor, camera.position);
  camera.position.copy(pose.position);
  controls.target.copy(pose.target);
  camera.lookAt(pose.target);
  /* The plot goes on an upper floor's plan, and the shadows catch up with the cut walls, under one last short dissolve. */
  holdStill();
  mixLook(fromLook, 'cutaway', 1);
  openPlan(floor);
  renderer.shadowMap.needsUpdate = true;
  requestRender();
  if (floor.custom) floor.walls.visible = false;
  fillUnit(floor);
  setMode('floor');
  useControls('floor');
  await releaseStill(200);
  state.busy = false;
}

/* The floor's arc played backward to where the visitor stood (2026-11-06, owner: scroll up reverses the animation), as quick as the way in: the plot and floors below come back under a dissolve, the walls grow back on the way, and the floors above and the roof come back under a dissolve at the end. */
/* speed: from the Orbit button, ORBIT_HURRY (a click on Back to building passes its event, which counts as normal speed). */
/* seconds: the arc's own length, when the caller has worked it out (orbitFromStop). onward: straight on from the way up from a stop (orbitFromStop): nothing on screen changes at the start (the plan was never laid out), so there is no still to dissolve, and the arc sets off with the gentler cubic ease (softJoin). */
async function exitFloor(speed, seconds, onward = false) {
  if (state.busy || state.mode !== 'floor') return;
  const pace = typeof speed === 'number' ? speed : 1;
  const arcSeconds = typeof seconds === 'number' ? seconds : FLOOR_ARC_SECONDS * pace;
  /* A quicker arc lands the floors above quicker too, so they are down when it ends. */
  const liftPace = Math.min(1, arcSeconds / LIFT.seconds);
  state.busy = true;
  const floor = state.floor;
  closeGuide();
  setHoverRoom(null);
  setMode('moving');
  controls.enabled = false;
  if (!onward) holdStill();
  floor.walls.visible = true;
  const wallsFrom = floor.walls.scale.y;
  arrange(floor.level, 0.5);
  setLamps('outside');
  focusSun(5);
  /* As on the way in: the shadows redrawn once under the still, then the floors above wait high in the sky to come back down (LIFT, played backward). */
  if (!onward) renderer.render(scene, camera);
  const landAt = Math.max(arcSeconds, LIFT.seconds * liftPace);
  liftAbove(floor.level, liftAt(landAt / liftPace));
  requestRender();
  const dissolve = onward ? Promise.resolve() : releaseStill(200 * pace);
  /* Onward, one frame: the shadows' redraw, during the hold. */
  await nextFrames(onward ? 1 : 2);
  const fromLook = { ...lookNow };
  const landStart = performance.now();
  let landing = false;
  camera.fov = outsideFov();
  camera.updateProjectionMatrix();
  /* Always back into the orbit round the whole home (2026-11-19, owner: "when i leave it the orbit should go around the whole home"), on the side the visitor came in from: from the orbit that is where they stood; from the street view (whose view turns round the front door) it is the orbit's place on the street side. */
  const from = orbitPose(floorArc.from && floorArc.level === floor.level ? floorArc.from.position : undefined);
  const startPosition = camera.position.clone();
  const startTarget = controls.target.clone();
  const position = new THREE.Vector3();
  const target = new THREE.Vector3();
  const uAt = onward ? arcByDistance(floor.level, from) : null;
  await tween(arcSeconds * 1000, (t) => {
    if (onward) {
      /* From a stop, the floors above come down early (2026-11-27, owner: "the top floors come down too late"), once the camera is clear of the house (a third of the way out it is about 20 m to the side and level with where they start, so they come in from above the frame and never pass in front of the lens), and are down by three quarters of the way; from ORBIT_LAND.fall metres, at the camera's own sort of speed. */
      const k = clamp(((performance.now() - landStart) / 1000 / arcSeconds - ORBIT_LAND.from) / (ORBIT_LAND.to - ORBIT_LAND.from), 0, 1);
      if (!landing && k > 0) {
        showAbove(floor.level, true);
        landing = true;
      }
      if (landing) liftAbove(floor.level, (ORBIT_LAND.fall / LIFT.far) * liftAt((1 - k) * LIFT.seconds));
    } else {
      const left = Math.max(landAt - (performance.now() - landStart) / 1000, 0) / liftPace;
      if (!landing && left < LIFT.seconds) {
        showAbove(floor.level, true);
        landing = true;
      }
      if (landing) liftAbove(floor.level, liftAt(left));
    }
    floorArcPose(floor.level, from, uAt ? uAt(t) : 1 - t, position, target);
    /* A plan that was zoomed or slid eases onto the arc in its first moments, with no jump. */
    const settle = THREE.MathUtils.smoothstep(t, 0, 0.15);
    camera.position.lerpVectors(startPosition, position, settle);
    target.lerpVectors(startTarget, target, settle);
    camera.lookAt(target);
    controls.target.copy(target);
    const split = 1 - THREE.MathUtils.smoothstep(1 - t, 0, 0.85);
    floor.walls.scale.y = wallsFrom + (1 - wallsFrom) * split;
    floor.clear = 1 - split;
    showCustom(floor, 1 - split);
    paintGlass(floor);
    mixLook(fromLook, 'outside', split);
  }, onward ? softJoin : (t) => THREE.MathUtils.smootherstep(t, 0, 1));
  await dissolve;
  holdStill();
  mixLook(fromLook, 'outside', 1);
  arrange(floor.level, 0);
  floor.walls.scale.y = 1;
  floor.clear = 0;
  showCustom(floor, 0);
  paintGlass(floor);
  view.shiftX = 0;
  view.shiftY = 0;
  applyView();
  renderer.shadowMap.needsUpdate = true;
  requestRender();
  await releaseStill(260 * pace);
  floorArc.from = null;
  floor.fit.visible = true;
  floor.slab.visible = true;
  floor.shadowCopies.visible = false;
  state.floor = null;
  setMode('building');
  useControls('building');
  /* The orbit carries on round the home, easing up to speed. */
  startOrbit(false);
  state.busy = false;
}

function fade(on) {
  ui.veil.classList.toggle('on', on);
  return wait(on ? 150 : 90);
}

const eye = { yaw: 0, pitch: 0, goalYaw: 0, goalPitch: 0, dragging: false };

function goInside(floor, room) {
  setSunOpen(false);
  arrange(floor.level, 0);
  floorParts.forEach((item) => {
    item.walls.scale.y = 1;
    item.ceiling.visible = true;
    item.shadowCopies.visible = false;
    item.clear = 1;
    paintGlass(item);
  });
  floorParts.forEach((item) => { if (item !== floor) showCustom(item, 0); });
  buildingRoot.visible = !floor.custom;
  if (floor.custom) {
    floor.fit.visible = false;
    floor.slab.visible = false;
    showCustom(floor, 1);
    floor.custom.setInside(true);
  }
  focusSun(5);
  blendLook('inside', 0);
  view.shiftX = view.shiftY = 0;
  camera.fov = insideFov();
  applyView();
  startWalking(floor, room);
}

function leaveInside(floor) {
  stopWalking();
  closeGuide();
  buildingRoot.visible = true;
  floorParts.forEach((item) => {
    item.ceiling.visible = false;
    item.clear = item === floor ? 1 : 0;
    paintGlass(item);
  });
  floor.walls.scale.y = floor.custom ? 0.02 : CUT;
  if (floor.custom) {
    floor.custom.setInside(false);
    floor.walls.visible = false;
  } else floor.shadowCopies.visible = true;
  arrange(floor.level, 1);
  focusSun(floorTop(floor.level));
  blendLook('cutaway', 0);
  setLamps('cutaway', floor);
  camera.fov = outsideFov();
  const [shiftX, shiftY] = panelShift();
  view.shiftX = shiftX;
  view.shiftY = shiftY;
  applyView();
}


/* The free walk inside a room is gone (2026-11-06, owner: "remove the free walk feature completely"): going into a room from the plan (double click, the room list, the arrow key) enters the tour at that room's stop instead. */
async function enterRoom(index) {
  if (state.busy || state.mode !== 'floor') return;
  const node = nodeForRoom(state.floor, spacesOf(state.floor)[index]);
  if (node) enterNode(node);
  else inspectRoom(index);
}

/* The old free walk into a room, kept only for reference; nothing calls it. */
async function enterRoomFreeWalk(index) {
  if (state.busy || state.mode !== 'floor') return;
  state.busy = true;
  const floor = state.floor;
  const room = landingOf(spacesOf(floor)[index]);
  state.room = index;
  closeGuide();
  setHoverRoom(null);
  setMode('moving');
  controls.enabled = false;
  controls.autoRotate = false;
  const y = floorTop(floor.level);
  const fovFrom = camera.fov;
  await Promise.all([
    moveCamera({ position: new THREE.Vector3(room.eye[0], y + 1.8, room.eye[1]), target: new THREE.Vector3(room.look[0], y + 1.5, room.look[1]) }, 820),
    shiftView(0, 0, 820),
    tween(820, (t) => {
      camera.fov = fovFrom + (insideFov() - fovFrom) * t;
      camera.updateProjectionMatrix();
    }),
  ]);
  await fade(true);
  goInside(floor, room);
  setMode('room');
  await fade(false);
  state.busy = false;
}

function switchRoom(index) {
  if (state.busy || state.mode !== 'room') return;
  takeOver();
  walkToSpace(roomsOf(state.floor)[index]);
}

async function exitRoom() {
  if (state.busy || state.mode !== 'room') return;
  state.busy = true;
  const floor = state.floor;
  const { x, z } = walk;
  setMode('moving');
  await fade(true);
  camera.fov = outsideFov();
  const pose = poseFor(floor.level, floor);
  leaveInside(floor);
  ensureRoomPlanes(floor);
  fillUnit(floor);
  const y = floorTop(floor.level);
  camera.position.set(x - 2.4, y + 10, z + 6);
  controls.target.set(x, y + 0.6, z);
  camera.lookAt(controls.target);
  await fade(false);
  await moveCamera(pose, 700);
  setMode('floor');
  useControls('floor');
  state.busy = false;
}

async function goHome() {
  if (state.mode === 'room') await exitRoom();
  if (state.mode === 'floor') await exitFloor();
}

function step(direction) {
  if (state.mode === 'building' && direction > 0) enterFloor(state.hoverFloor ? state.hoverFloor.level : 0);
  else if (state.mode === 'floor') {
    if (direction > 0) enterRoom(state.hoverRoom ?? state.pickedRoom ?? 0);
    else exitFloor();
  } else if (state.mode === 'room' && direction < 0) exitRoom();
}

/* One click on a room shows its card in the middle of the screen; a second click on the same room within DOUBLE_CLICK goes straight in, into its stop or, for a room with no stop, to its pictures (2026-11-30, owner: "make one click show a page in the midle of the screen that gives info of the room clicking on the page removes it. it has a button to enter the room and double clicking the room make you go in also"; it was one click straight in, 2026-11-06). key: a stop's dot whose stop stands in no room of the plan. */
const DOUBLE_CLICK = 450;
let pickTimer = 0;
const roomCard = {
  el: byId('room-card'), tag: byId('room-card-tag'), name: byId('room-card-name'), size: byId('room-card-size'),
  note: byId('room-card-note'), finish: byId('room-card-finish'), go: byId('room-card-go'), target: null,
};

/* The card opens on the click itself, with no wait for a possible second click (2026-12-09); a second click on the same room within DOUBLE_CLICK (on the room or on its card) still goes straight in. With a card open, a click on another room closes it and opens that room's card in the same click; on the same room it only closes it. */
let lastPick = null;
const pickedAgain = (index, key) => !!lastPick && lastPick.index === index && lastPick.key === key && performance.now() - lastPick.at < DOUBLE_CLICK;
function pickRoom(index, key = null) {
  const closed = cardClosedByPress ? cardClosedTarget : null;
  cardClosedByPress = false;
  if (pickedAgain(index, key)) {
    lastPick = null;
    closeRoomCard();
    goIntoPick(index, key);
    return;
  }
  if (closed && closed.index === index && closed.key === key) { lastPick = null; return; }
  lastPick = { index, key, at: performance.now() };
  closeRoomCard();
  openRoomCard(index, key);
}

function goIntoPick(index, key) {
  if (key) enterNode(key);
  else if (index !== null && index >= 0) enterRoom(index);
}

function openRoomCard(index, key) {
  const floor = state.floor;
  if (!floor || state.mode !== 'floor' || state.busy) return;
  const space = index !== null && index >= 0 ? spacesOf(floor)[index] : null;
  if (!space && !key) return;
  const node = key || nodeForRoom(floor, space);
  roomCard.target = { index, key };
  roomCard.tag.textContent = floor.data ? floor.data.name : '';
  roomCard.name.textContent = space ? space.name : moneyRoomName(key);
  roomCard.size.textContent = '';
  if (space && space.rect && !space.noSize) {
    const w = space.rect[2] - space.rect[0];
    const d = space.rect[3] - space.rect[1];
    roomCard.size.textContent = `About ${w.toFixed(1)} × ${d.toFixed(1)} m · ${Math.round(w * d)} m²`;
  }
  roomCard.note.textContent = (space && space.note) || '';
  roomCard.finish.replaceChildren(...[['Floor', space && space.floor], ['Walls', space && space.walls]].filter(([, value]) => typeof value === 'string').flatMap(([label, value]) => [
    Object.assign(document.createElement('dt'), { textContent: label }),
    Object.assign(document.createElement('dd'), { textContent: value }),
  ]));
  roomCard.go.textContent = node ? 'Go inside' : 'See pictures';
  roomCard.el.hidden = false;
  placeRoomCard();
  popRoomCard(roomCard.el);
  setPickedRoom(space ? index : null);
}
/* The card pops up (2026-12-10, owner: "the cards on the floor plan should pop up with an animation"): from the click's
   own frame, 200 ms, from 0.92 with a slight overshoot as it fades in; again on each new room picked. */
function popRoomCard(el) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (el.popping) el.popping.cancel();
  el.popping = el.animate([
    { opacity: 0, transform: 'scale(0.92)' },
    { opacity: 1, transform: 'scale(1.015)', offset: 0.7 },
    { opacity: 1, transform: 'scale(1)' },
  ], { duration: 200, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)' });
}

/* The card floats over its own room, not the whole screen (2026-12-03, owner: "change the card from covering the whole screen to hovering over the room keep it bigger than the room but smaller than the current scale"): centred on the room as it sits on screen, about 40% bigger than the room, never smaller than it reads well nor bigger than 60% of the width; kept clear of the screen's edges, the top button and the bottom buttons. It follows the room if the view moves. */
const ROOM_CARD = { grow: 1.4, minWidth: 420, maxWidth: 0.6, maxHeight: 0.7, edge: 16, top: 76, bottom: 76 };
function placeRoomCard() {
  if (roomCard.el.hidden || !roomCard.target || !state.floor) return;
  const { index, key } = roomCard.target;
  const space = index !== null && index >= 0 ? spacesOf(state.floor)[index] : null;
  const y = floorTop(state.floor.level);
  let points;
  if (space && space.rect) {
    const [x0, z0, x1, z1] = space.rect;
    points = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]];
  } else if (key && MONEY_ROOMS[key]) {
    const [x, , z] = nodeEye(key);
    points = [[x, z]];
  } else return;
  camera.updateMatrixWorld();
  let left = Infinity; let right = -Infinity; let top = Infinity; let bottom = -Infinity;
  points.forEach(([x, z]) => {
    scratch.set(x, y, z).project(camera);
    const sx = ((scratch.x + 1) / 2) * view.width;
    const sy = ((1 - scratch.y) / 2) * view.height;
    left = Math.min(left, sx); right = Math.max(right, sx); top = Math.min(top, sy); bottom = Math.max(bottom, sy);
  });
  const W = window.innerWidth;
  const H = window.innerHeight;
  const width = Math.round(Math.min(Math.max((right - left) * ROOM_CARD.grow, ROOM_CARD.minWidth), W * ROOM_CARD.maxWidth, W - 2 * ROOM_CARD.edge));
  const minHeight = Math.round(Math.min((bottom - top) * ROOM_CARD.grow, H * ROOM_CARD.maxHeight));
  const el = roomCard.el;
  if (el.style.width !== `${width}px`) el.style.width = `${width}px`;
  if (el.style.minHeight !== `${minHeight}px`) el.style.minHeight = `${minHeight}px`;
  const height = el.offsetHeight;
  const cx = (left + right) / 2;
  const cy = (top + bottom) / 2;
  const x = Math.round(Math.min(Math.max(cx - width / 2, ROOM_CARD.edge), W - width - ROOM_CARD.edge));
  const yTop = Math.round(Math.min(Math.max(cy - height / 2, ROOM_CARD.top), Math.max(ROOM_CARD.top, H - height - ROOM_CARD.bottom)));
  el.style.left = `${x}px`;
  el.style.top = `${yTop}px`;
}

function closeRoomCard() {
  if (roomCard.el.hidden) return;
  roomCard.el.hidden = true;
  roomCard.target = null;
  setPickedRoom(null);
}

/* One click closes the card; a double click goes inside, like "Go inside". */
let cardClickTimer = 0;
roomCard.el.addEventListener('click', (event) => {
  if (event.target.closest('button')) return;
  /* The second click of a double click on a room lands on its card, now open at once: still straight in. */
  if (roomCard.target && pickedAgain(roomCard.target.index, roomCard.target.key)) {
    const target = roomCard.target;
    lastPick = null;
    closeRoomCard();
    goIntoPick(target.index, target.key);
    return;
  }
  if (cardClickTimer) {
    clearTimeout(cardClickTimer);
    cardClickTimer = 0;
    const target = roomCard.target;
    closeRoomCard();
    if (target) goIntoPick(target.index, target.key);
    return;
  }
  cardClickTimer = setTimeout(() => { cardClickTimer = 0; closeRoomCard(); }, DOUBLE_CLICK);
});
roomCard.go.addEventListener('click', () => {
  const target = roomCard.target;
  closeRoomCard();
  if (target) goIntoPick(target.index, target.key);
});
window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && !roomCard.el.hidden) closeRoomCard();
});
/* A click anywhere closes the card, not only on the card (2026-12-06, owner: "make clicking anywhere on the screen remove the card not only clicking it"); the ×, Esc and a click on the card do too. A click on the plan that closes the card does only that, so it doesn't open another room's card straight away. */
let cardClosedByPress = false;
let cardClosedTarget = null;
window.addEventListener('pointerdown', (event) => {
  cardClosedByPress = false;
  if (roomCard.el.hidden || roomCard.el.contains(event.target)) return;
  cardClosedTarget = roomCard.target;
  closeRoomCard();
  cardClosedByPress = true;
}, true);
window.addEventListener('click', () => { setTimeout(() => { cardClosedByPress = false; }, 0); }, true);
byId('room-card-close').addEventListener('click', closeRoomCard);
/* The card belongs to the plan: it goes when the plan does. */
frameHooks.add(() => {
  if (state.mode !== 'floor' && !roomCard.el.hidden) closeRoomCard();
  else placeRoomCard();
});

/* The room under the pointer: where the pointer's ray meets the floor, the room whose shape (roomShape's mask) is strongest there. The mist is now sheets standing in the room (2026-11-23), which the old ray against the flat colour no longer found, so the mist only came on over a room's button (owner: "keep it on when the mouse is over the room not the little button"). */
const roomPickPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const roomPickPoint = new THREE.Vector3();
function roomAtPointer() {
  const { floor } = state;
  if (!floor.roomPlanes || floor.custom) return null;
  raycaster.setFromCamera(pointer, camera);
  roomPickPlane.constant = -floorTop(floor.level);
  if (!raycaster.ray.intersectPlane(roomPickPlane, roomPickPoint)) return null;
  let best = null;
  let strongest = 127;
  floor.roomPlanes.forEach((plane) => {
    const shape = plane.userData.shape;
    if (!shape) return;
    const [x0, z0, x1, z1] = shape.rect;
    const i = Math.floor(((roomPickPoint.x - x0) / (x1 - x0)) * shape.cols);
    const j = Math.floor(((roomPickPoint.z - z0) / (z1 - z0)) * shape.rows);
    if (i < 0 || j < 0 || i >= shape.cols || j >= shape.rows) return;
    const value = shape.mask[(j * shape.cols + i) * 4];
    if (value > strongest) {
      strongest = value;
      best = plane.userData.room;
    }
  });
  return best;
}
/* Where a room's button sits on the plan: the middle of the room's own floor, else the middle of its outline. */
function roomButtonSpot(floor, index) {
  const plane = (floor.roomPlanes || []).find((item) => item.userData.room === index);
  if (plane && plane.userData.shape && plane.userData.shape.centre) return plane.userData.shape.centre;
  return roomCentre(spacesOf(floor)[index]);
}

let pointerMoved = false;
let press = null;
const stagePick = { handler: null };

function trackPointer(event) {
  const bounds = canvas.getBoundingClientRect();
  pointer.set(((event.clientX - bounds.left) / bounds.width) * 2 - 1, -(((event.clientY - bounds.top) / bounds.height) * 2 - 1));
  pointerMoved = true;
}

canvas.addEventListener('pointerdown', (event) => {
  trackPointer(event);
  press = { x: event.clientX, y: event.clientY, moved: false, lastX: event.clientX, lastY: event.clientY };
  if (state.mode === 'room' && !guide.active) {
    eye.dragging = true;
    canvas.setPointerCapture(event.pointerId);
  }
});

canvas.addEventListener('pointermove', (event) => {
  trackPointer(event);
  if (!press) return;
  if (Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press.moved = true;
  if (eye.dragging) {
    eye.goalYaw += (event.clientX - press.lastX) * 0.0034;
    eye.goalPitch = clamp(eye.goalPitch + (event.clientY - press.lastY) * 0.0028, -1.1, 1.1);
    press.lastX = event.clientX;
    press.lastY = event.clientY;
  }
});

canvas.addEventListener('pointerup', (event) => {
  const tapped = press && !press.moved;
  press = null;
  eye.dragging = false;
  if (!tapped) return;
  trackPointer(event);
  if (stagePick.handler && stagePick.handler()) return;
  if (state.mode === 'building') {
    raycaster.setFromCamera(pointer, camera);
    const [hit] = raycaster.intersectObjects(allHits, false);
    if (hit) enterFloor(hit.object.userData.floor.level);
  } else if (state.mode === 'floor') {
    const room = roomAtPointer();
    if (room === null) { closeGuide(); closeRoomCard(); }
    else pickRoom(room);
  } else if (state.mode === 'room') walkToPointer();
});

canvas.addEventListener('pointerleave', () => {
  if (state.mode === 'building') setHoverFloor(null);
  if (typeof walkRing !== 'undefined') walkRing.visible = false;
  requestRender();
});

let wheelTotal = 0;
let wheelUntil = 0;
window.addEventListener('wheel', (event) => {
  if (event.target.closest && event.target.closest('.room-panel')) return;
  const scroller = event.target.closest && event.target.closest('.drawer, .unit, dialog');
  if (scroller && scroller.scrollHeight > scroller.clientHeight + 1) return;
  const now = performance.now();
  if (state.busy || now < wheelUntil || !ui.drawer.hidden) return;
  wheelTotal += event.deltaY;
  if (Math.abs(wheelTotal) < 36) return;
  /* Every wheel works one way (2026-11-30, owner: "making every wheel control down to leave up to enter"): up steps in (house to floor, floor to room), down steps back out. It was the other way round. */
  const direction = wheelTotal < 0 ? 1 : -1;
  wheelTotal = 0;
  wheelUntil = now + 950;
  step(direction);
}, { passive: true });

window.addEventListener('keydown', (event) => {
  if (event.target.closest('input, textarea, select, dialog')) return;
  if (event.key === 'Escape') {
    if (!guideUi.panel.hidden) closeGuide();
    else if (state.mode === 'room') leaveWalk();
    else step(-1);
    return;
  }
  if (state.mode === 'room') return;
  if (event.key === 'ArrowDown' || event.key === 'PageDown') step(1);
  if (event.key === 'ArrowUp' || event.key === 'PageUp') step(-1);
});

frameHooks.add(() => {
  floorParts.forEach((floor) => {
    if (floor.glow === floor.glowTarget) return;
    floor.glow += (floor.glowTarget - floor.glow) * 0.18;
    if (Math.abs(floor.glow - floor.glowTarget) < 0.01) floor.glow = floor.glowTarget;
    paintGlass(floor);
  });

  if (pointerMoved && !state.busy && !press) {
    pointerMoved = false;
    if (state.mode === 'building' && !ui.cursorOnIndex) {
      raycaster.setFromCamera(pointer, camera);
      const [hit] = raycaster.intersectObjects(allHits, false);
      setHoverFloor(hit ? hit.object.userData.floor : null);
    } else if (state.mode === 'floor' && !state.floor.custom) setHoverRoom(roomAtPointer());
    else if (state.mode === 'room') aimRing();
  }

  camera.updateMatrixWorld();
  if (state.mode === 'building' && state.hoverFloor) {
    const floor = state.hoverFloor;
    scratch.set(FOOT.east, levelY(floor.level) + FLOOR_H / 2, FOOT.south).project(camera);
    const anchorX = ((scratch.x + 1) / 2) * view.width;
    const anchorY = ((1 - scratch.y) / 2) * view.height;
    const tipWidth = ui.tip.offsetWidth;
    const tipHeight = ui.tip.offsetHeight;
    /* The HUD's way (2026-11-19, owner): a dot on the floor, a fine line out from it at an angle and then across to the bottom corner of the box, which sits up and to the right. */
    const tipX = clamp(anchorX + 64, 12, view.width - tipWidth - 12);
    const tipY = clamp(anchorY - 64 - tipHeight, 16, view.height - tipHeight - 16);
    ui.tip.style.transform = `translate(${tipX}px, ${tipY}px)`;
    const cornerY = tipY + tipHeight;
    ui.leaderLine.setAttribute('points', `${anchorX},${anchorY} ${anchorX + (tipX - anchorX) * 0.55},${cornerY} ${tipX},${cornerY}`);
    ui.leaderDot.setAttribute('cx', anchorX);
    ui.leaderDot.setAttribute('cy', anchorY);
  }
  if (state.mode === 'floor' && state.floor) {
    const y = floorTop(state.floor.level) + 1;
    [...ui.markers.children].forEach((marker) => {
      let x;
      let z;
      /* Every room's button in the middle of the room (2026-11-23, owner); a stop's button stood where its camera stands. A stop outside any room keeps that. */
      const room = Number(marker.dataset.room);
      if (marker.dataset.room !== undefined && room >= 0) [x, z] = roomButtonSpot(state.floor, room);
      else if (marker.dataset.node && MONEY_ROOMS[marker.dataset.node]) [x, , z] = nodeEye(marker.dataset.node);
      else return;
      scratch.set(x, y, z).project(camera);
      marker.style.transform = `translate(${((scratch.x + 1) / 2) * view.width - 6}px, ${((1 - scratch.y) / 2) * view.height - 8}px)`;
    });
  }
});

floorParts.slice().reverse().forEach((floor) => {
  const button = Object.assign(document.createElement('button'), { type: 'button' });
  button.dataset.level = floor.level;
  button.append(Object.assign(document.createElement('b'), { textContent: floor.data.number }), Object.assign(document.createElement('span'), { textContent: floor.data.name }));
  button.addEventListener('pointerenter', () => { ui.cursorOnIndex = true; setHoverFloor(floor); });
  button.addEventListener('pointerleave', () => { ui.cursorOnIndex = false; setHoverFloor(null); });
  button.addEventListener('focus', () => setHoverFloor(floor));
  button.addEventListener('blur', () => setHoverFloor(null));
  button.addEventListener('click', () => enterFloor(floor.level));
  ui.index.append(button);
});

byId('brand').addEventListener('click', goHome);
byId('nav-floors').addEventListener('click', goHome);
byId('back-plan').addEventListener('click', exitRoom);
/* From the house the walk takes in the whole home. From a floor plan, Walk through this floor walks that floor alone. */
['start-walk', 'plan-start', 'room-guide'].forEach((id) => byId(id).addEventListener('click', () => startGuide()));

const bookVisit = () => { byId('visit').showModal(); };
byId('open-tour').addEventListener('click', bookVisit);
byId('request-plan').addEventListener('click', bookVisit);

if (matchMedia('(hover: hover) and (pointer: fine)').matches) {
  window.addEventListener('pointermove', (event) => {
    ui.cursor.hidden = false;
    ui.cursor.style.transform = `translate(${event.clientX}px, ${event.clientY}px)`;
    ui.cursor.classList.toggle('hot', !!state.hoverFloor || state.hoverRoom !== null || !!(event.target.closest && event.target.closest('button')));
  });
}

camera.rotation.order = 'YXZ';
camera.fov = outsideFov();
camera.position.copy(heroPose().position);
applyView();
floorParts.forEach(paintGlass);
setLamps('outside');
focusSun(5);
setMode('building');
useControls('building');
prepareRoomPlanes();
