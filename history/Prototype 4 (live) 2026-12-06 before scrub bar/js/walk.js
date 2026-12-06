/* Walking through the home: collision map, routes, free walking and the guided walk. */
const CELL = 0.1;
const BODY_CELLS = 3;
const STEP = 0.05;
/* A person's pace, in metres a second. */
/* An unhurried viewing pace, a little slower than everyday walking. */
const CRUISE = 1.2;
const CRUISE_STAIRS = 0.9;
const CRUISE_AT_DOOR = 0.65;
const DOOR_LOOK_FROM = 2.2;
const DOOR_LOOK_TO = 1;
/* A room offers one or two things to look at, far enough away to look at comfortably. */
const MAX_LOOKS = 2;
const NEAREST_LOOK = 1;
/* Looking out of a window is a real stop: the view settles and drifts slowly across, with the lens unchanged. */
const WINDOW_SETTLE = 0.8;
/* A peek: a glance at the handle, the door swings in, a look through it, then on. Lengths are in seconds. */
const PEEK_HANDLE = 0.5;
const PEEK_HOLD = 2.1;
/* Milliseconds before a space walked through again is named again. */
const CAPTION_AGAIN_AFTER = 45000;
const DOOR_OPENS_AT = 1.15;
/* Metres of walk between going in by a door and coming back out by it, within which it is left open. */
const RETURN_WITHIN = 16;
/* How quickly a door swings, per second. About half a second to open. */
const DOOR_SWING = 5.6;
const LEAF_CLEARANCE = 0.35;
const DOOR_CENTRING = 1.4;
/* Metres in front of a door where the walk lines up with it, when it has to go through square. */
const DOOR_SQUARE_BEFORE = 0.7;
const GLANCE_REACH = 1.6;
const GLANCE_RANGE = 5.5;
/* Only a room this big is worth walking to the middle of. Anything else is taken in from just inside, the way a person pauses in a doorway. */
const BIG_ROOM_AREA = 25;
/* How far the pan on arriving turns to each side, in radians: a normal room, and a big one from its middle. */
const ENTER_SWEEP = 0.6;
const BIG_SWEEP = 1.1;
const ENTER_STEP_SECONDS = 1;
const ENTER_CLEAR_VIEW = 2.5;
/* For the look round at a stop (see gazePlan), in radians: how far the head may drift to one side while walking in, how far past the way out it may look before turning back to it,
   and what leaving out something worth a look costs, against turning further. PRETURN_FROM is the metres before a stop over which the head drifts. */
const PRETURN_MAX = 1.2;
/* With nothing in particular to one side, the head drifts only this far that way, just to take in the room's edge. */
const PRETURN_SCAN = 0.35;
/* Metres: a stop this soon after a door counts as just through it. */
const DOOR_JUST_BEFORE = 2.6;
/* Radians either side of where the view points that count as well inside the frame. */
const SEEN_WITHIN = 0.45;
/* The eyes go to the next stop's subject once it is ahead and nearer than ANTICIPATE_FROM metres, fully by ANTICIPATE_FULL, at most this much. */
const ANTICIPATE_FROM = 16;
const ANTICIPATE_FULL = 6;
const ANTICIPATE_MOST = 0.65;
/* How gently the walk slows into a stop, in metres a second squared. */
const ARRIVE_EASE = 0.5;
/* Metres after a stop over which the walk waits for the head to face the way ahead before gathering pace. */
const SET_OFF = 1.5;
const OVERSHOOT_MAX = 1;
const DROP_COST = 4;
const PRETURN_FROM = 1.6;
/* An open space is walked into heading this far inside its edge, and one that cannot be walked into is walked up to square over this many metres. */
const APPROACH_INSIDE = 0.8;
const APPROACH_SQUARE = 2;
/* Metres of path that set the way in and the way out of a stop, and the metres of the way in whose view a big room's turn counts as already seen. */
const ARRIVE_FROM = 2;
const LEAVE_TOWARD = 3;
const WALKED_IN = 4;
/* The sweep's turning speed in radians a second, how quickly it gathers and loses speed, and how near something (radians) it starts slowing for it. */
const PAN_SPEED = 0.75;
const PAN_EASE = 0.9;
const SWEEP_SLOW_ZONE = 0.35;
const TAU = Math.PI * 2;
/* About how wide the frame is, in radians, at the walking lens on a wide screen. */
const FRAME_WIDTH = 1.4;
/* Where the street starts, in front of the parking court's pergola. A walk ending on the ground goes out to here before heading back to the street view. */
const FLY_OUT_STREET = 16.5;
const EYE_HEIGHT = 1.55;
const STOP_HEIGHT = EYE_HEIGHT;
const STOP_PITCH = -0.05;
const STOP_TURNS = 48;
const GLIDE_PITCH = -0.06;
const ARRIVAL_TURN = 2.2;
const VIEW_TURNS = 32;
const VIEW_REACH = 8;
const FREE_SPEED = 1.7;
const BOOST_SPEED = 3.2;
const WALK_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'shift']);

const walk = { x: 0, z: 0, y: 0, level: 0, velocityX: 0, velocityZ: 0, pace: 0, stride: 0, keys: new Set(), route: null, space: null, last: 0 };
const guide = { active: false, playing: false, x: [], z: [], level: [], marks: [], stops: [], crossings: [], glances: [], index: 0, s: 0, act: null, chapters: new Set(), whole: false, lastStop: null, ticks: [], byDoor: new Map() };
const walkUi = {
  bar: byId('tourbar'), toggle: byId('tour-toggle'), stop: byId('tour-stop'), track: byId('tour-track'), fill: byId('tour-fill'),
  hint: byId('walk-hint'), caption: byId('room-caption'), live: byId('room-live'), menu: byId('room-menu'), info: byId('room-info'),
};

if (matchMedia('(pointer: coarse)').matches) walkUi.hint.textContent = 'Tap the floor to fly there. Drag to look around.';

/* The collision map is cut straight from the 3D geometry, so it also works for uploaded models. */
function newGrid(half) {
  const size = Math.ceil((half * 2) / CELL);
  return { half, size, cells: new Uint8Array(size * size), clear: null, route: null };
}

const cellOf = (grid, value) => Math.floor((value + grid.half) / CELL);

function markLine(grid, ax, az, bx, bz) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.7)) || 1;
  for (let i = 0; i <= steps; i += 1) {
    const column = cellOf(grid, ax + ((bx - ax) * i) / steps);
    const row = cellOf(grid, az + ((bz - az) * i) / steps);
    if (column >= 0 && row >= 0 && column < grid.size && row < grid.size) grid.cells[row * grid.size + column] = 1;
  }
}

const cutA = new THREE.Vector3();
const cutB = new THREE.Vector3();
const cutC = new THREE.Vector3();
const crossing = [0, 0, 0, 0];

function edgeCut(p, q, height, count) {
  if ((p.y - height) * (q.y - height) >= 0) return count;
  const t = (height - p.y) / (q.y - p.y);
  crossing[count * 2] = p.x + (q.x - p.x) * t;
  crossing[count * 2 + 1] = p.z + (q.z - p.z) * t;
  return count + 1;
}

function sliceMesh(grid, mesh, heights) {
  const { position } = mesh.geometry.attributes;
  const { index } = mesh.geometry;
  if (!position) return;
  const corners = index ? index.count : position.count;
  const instances = mesh.isInstancedMesh ? mesh.count : 1;
  const world = new THREE.Matrix4();
  const single = new THREE.Matrix4();
  for (let instance = 0; instance < instances; instance += 1) {
    if (mesh.isInstancedMesh) {
      mesh.getMatrixAt(instance, single);
      world.multiplyMatrices(mesh.matrixWorld, single);
    } else world.copy(mesh.matrixWorld);
    for (let i = 0; i + 2 < corners; i += 3) {
      cutA.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(world);
      cutB.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(world);
      cutC.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(world);
      const low = Math.min(cutA.y, cutB.y, cutC.y);
      const high = Math.max(cutA.y, cutB.y, cutC.y);
      for (let h = 0; h < heights.length; h += 1) {
        const height = heights[h];
        if (height >= low && height <= high) {
          let count = edgeCut(cutA, cutB, height, 0);
          count = edgeCut(cutB, cutC, height, count);
          if (count < 2) count = edgeCut(cutC, cutA, height, count);
          if (count === 2) markLine(grid, crossing[0], crossing[1], crossing[2], crossing[3]);
        }
      }
    }
  }
}

/* Marks all the ground a mesh covers, seen from above, as solid. */
function fillMesh(grid, mesh) {
  const { position } = mesh.geometry.attributes;
  const { index } = mesh.geometry;
  if (!position) return;
  const corners = index ? index.count : position.count;
  for (let i = 0; i + 2 < corners; i += 3) {
    cutA.fromBufferAttribute(position, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld);
    cutB.fromBufferAttribute(position, index ? index.getX(i + 1) : i + 1).applyMatrix4(mesh.matrixWorld);
    cutC.fromBufferAttribute(position, index ? index.getX(i + 2) : i + 2).applyMatrix4(mesh.matrixWorld);
    const area = (cutB.x - cutA.x) * (cutC.z - cutA.z) - (cutC.x - cutA.x) * (cutB.z - cutA.z);
    if (Math.abs(area) < 1e-6) continue;
    const fromColumn = Math.max(cellOf(grid, Math.min(cutA.x, cutB.x, cutC.x)), 0);
    const toColumn = Math.min(cellOf(grid, Math.max(cutA.x, cutB.x, cutC.x)), grid.size - 1);
    const fromRow = Math.max(cellOf(grid, Math.min(cutA.z, cutB.z, cutC.z)), 0);
    const toRow = Math.min(cellOf(grid, Math.max(cutA.z, cutB.z, cutC.z)), grid.size - 1);
    for (let row = fromRow; row <= toRow; row += 1) {
      const z = (row + 0.5) * CELL - grid.half;
      for (let column = fromColumn; column <= toColumn; column += 1) {
        const x = (column + 0.5) * CELL - grid.half;
        const a = ((cutB.x - x) * (cutC.z - z) - (cutC.x - x) * (cutB.z - z)) / area;
        const b = ((cutC.x - x) * (cutA.z - z) - (cutA.x - x) * (cutC.z - z)) / area;
        if (a >= 0 && b >= 0 && a + b <= 1) grid.cells[row * grid.size + column] = 1;
      }
    }
  }
}

const isWater = (mesh) => !mesh.isInstancedMesh && /water/i.test(mesh.material.name || '');

/* Glass counts as a wall even while it is not being drawn, as it is indoors: the walk goes through doors, never through windows. */
function collectMeshes(node, list) {
  if (node.userData.noWalk) return;
  if ((node.isMesh || node.isInstancedMesh) && (node.material.visible !== false || node.material.userData.glass)) list.push(node);
  node.children.forEach((child) => collectMeshes(child, list));
}

function finishGrid(grid, blockShaft) {
  const { size, cells } = grid;
  for (let i = 0; i < size; i += 1) {
    cells[i] = cells[(size - 1) * size + i] = cells[i * size] = cells[i * size + size - 1] = 1;
  }
  const clear = new Uint8Array(size * size).fill(255);
  const queue = new Int32Array(size * size);
  let head = 0;
  let tail = 0;
  cells.forEach((cell, i) => {
    if (!cell) return;
    clear[i] = 0;
    queue[tail] = i;
    tail += 1;
  });
  while (head < tail) {
    const i = queue[head];
    head += 1;
    const next = clear[i] + 1;
    if (next < 30) {
      [i - 1, i + 1, i - size, i + size].forEach((j) => {
        if (j >= 0 && j < clear.length && clear[j] === 255) {
          clear[j] = next;
          queue[tail] = j;
          tail += 1;
        }
      });
    }
  }
  grid.clear = clear;
  grid.route = clear.slice();
  if (!blockShaft) return;
  for (let row = cellOf(grid, SHAFT.north); row < cellOf(grid, SHAFT.south); row += 1) {
    grid.route.fill(0, row * size + cellOf(grid, SHAFT.west), row * size + cellOf(grid, SHAFT.east));
  }
}

/* The walking map's cuts, from the ankle to above the head. A map cut at other heights is for judging views. */
const WALK_CUTS = [0.12, 0.35, 0.7, 1.2, 1.75];

function buildGrid(half, roots, base, blockShaft, cuts = WALK_CUTS) {
  scene.updateMatrixWorld(true);
  const grid = newGrid(half);
  const meshes = [];
  roots.forEach((root) => collectMeshes(root, meshes));
  const heights = cuts.map((height) => base + height + 0.0137);
  meshes.forEach((mesh) => sliceMesh(grid, mesh, heights));
  /* Water lies below every cut, but nobody walks on it, so on the walking map a pool is solid right across. A view still carries over it. */
  if (cuts === WALK_CUTS) meshes.filter(isWater).forEach((mesh) => fillMesh(grid, mesh));
  finishGrid(grid, blockShaft);
  return grid;
}

function gridFor(floor) {
  if (floor.custom) {
    if (!floor.custom.grid) floor.custom.grid = buildGrid(Math.max(floor.custom.span * 0.8, 6) + 1, [floor.custom.inner], floorTop(floor.level), false);
    return floor.custom.grid;
  }
  if (!floor.grid) floor.grid = buildGrid(floor.level === 0 ? SITE.gridHalf : 15.6, floor.level === 0 ? [floor.walls, floor.fit, siteRoot] : [floor.walls, floor.fit], floorTop(floor.level), true);
  return floor.grid;
}

function stopHeight(floor) {
  return floor.custom ? Math.min(STOP_HEIGHT, floor.custom.height * 0.8) : STOP_HEIGHT;
}

/* One cut just under the hovering height, where furniture is out of the way and only walls block the view, one just above it to keep clear of beams and lamps, and one at eye level for judging what a glide will look at. */
function sightFor(floor) {
  const owner = floor.custom || floor;
  if (!owner.sight) {
    const roots = floor.custom ? [floor.custom.inner] : [floor.walls, floor.fit];
    const { half } = gridFor(floor);
    const base = floorTop(floor.level);
    const height = stopHeight(floor);
    owner.sight = buildGrid(half, roots, base, false, [height - 0.15]);
    owner.sight.over = buildGrid(half, roots, base, false, [height + 0.12, height + 0.35]);
    owner.sight.eyeLevel = buildGrid(half, roots, base, false, [1.7]);
  }
  return owner.sight;
}

function openAt(field, grid, x, z) {
  const column = cellOf(grid, x);
  const row = cellOf(grid, z);
  if (column < 0 || row < 0 || column >= grid.size || row >= grid.size) return false;
  return field[row * grid.size + column] >= BODY_CELLS;
}
const canStand = (grid, x, z) => openAt(grid.clear, grid, x, z);
const canRoute = (grid, x, z) => openAt(grid.route, grid, x, z);

function nearestOpen(grid, x, z) {
  if (canRoute(grid, x, z)) return [x, z];
  for (let radius = 1; radius < 24; radius += 1) {
    for (let turn = 0; turn < 16; turn += 1) {
      const angle = (turn / 16) * Math.PI * 2;
      const nearX = x + Math.cos(angle) * radius * CELL;
      const nearZ = z + Math.sin(angle) * radius * CELL;
      if (canRoute(grid, nearX, nearZ)) return [nearX, nearZ];
    }
  }
  return null;
}

function pushHeap(cells, ranks, cell, rank) {
  let i = cells.length;
  cells.push(cell);
  ranks.push(rank);
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (ranks[up] <= rank) break;
    cells[i] = cells[up];
    ranks[i] = ranks[up];
    i = up;
  }
  cells[i] = cell;
  ranks[i] = rank;
}

function popHeap(cells, ranks) {
  const top = cells[0];
  const cell = cells.pop();
  const rank = ranks.pop();
  const count = cells.length;
  if (count) {
    let i = 0;
    for (;;) {
      let child = 2 * i + 1;
      if (child >= count) break;
      if (child + 1 < count && ranks[child + 1] < ranks[child]) child += 1;
      if (ranks[child] >= rank) break;
      cells[i] = cells[child];
      ranks[i] = ranks[child];
      i = child;
    }
    cells[i] = cell;
    ranks[i] = rank;
  }
  return top;
}

const AROUND = [[0, 1, 1], [0, -1, 1], [1, 0, 1], [-1, 0, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];

function findCells(grid, start, goal) {
  const { size, route } = grid;
  const cost = new Float64Array(size * size).fill(Infinity);
  const parent = new Int32Array(size * size).fill(-1);
  const closed = new Uint8Array(size * size);
  const heapCells = [];
  const heapRanks = [];
  const goalRow = Math.floor(goal / size);
  const goalColumn = goal % size;
  cost[start] = 0;
  pushHeap(heapCells, heapRanks, start, 0);
  while (heapCells.length) {
    const cell = popHeap(heapCells, heapRanks);
    if (closed[cell]) continue;
    closed[cell] = 1;
    if (cell === goal) break;
    const row = Math.floor(cell / size);
    const column = cell % size;
    AROUND.forEach(([rowStep, columnStep, length]) => {
      const nextRow = row + rowStep;
      const nextColumn = column + columnStep;
      if (nextRow < 0 || nextColumn < 0 || nextRow >= size || nextColumn >= size) return;
      const next = nextRow * size + nextColumn;
      if (route[next] < BODY_CELLS) return;
      const room = Math.min(route[next], 10);
      const total = cost[cell] + length * (1 + 2.5 * ((10 - room) / 10) ** 2);
      if (total >= cost[next]) return;
      cost[next] = total;
      parent[next] = cell;
      pushHeap(heapCells, heapRanks, next, total + Math.hypot(nextRow - goalRow, nextColumn - goalColumn));
    });
  }
  if (start !== goal && parent[goal] < 0) return null;
  const cells = [goal];
  while (cells[cells.length - 1] !== start) cells.push(parent[cells[cells.length - 1]]);
  return cells.reverse();
}

function smoothPath(points, grid) {
  if (points.length < 3) return points;
  const picked = points.filter((_, i) => i % 9 === 0);
  if (picked[picked.length - 1] !== points[points.length - 1]) picked.push(points[points.length - 1]);
  for (let pass = 0; pass < 8; pass += 1) {
    for (let i = 1; i < picked.length - 1; i += 1) {
      const x = (picked[i - 1][0] + picked[i][0] * 2 + picked[i + 1][0]) / 4;
      const z = (picked[i - 1][1] + picked[i][1] * 2 + picked[i + 1][1]) / 4;
      if (canRoute(grid, x, z)) picked[i] = [x, z];
    }
  }
  if (picked.length < 2) return picked;
  const curve = new THREE.CatmullRomCurve3(picked.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = picked.length * 24;
  return curve.getSpacedPoints(Math.max(2, Math.round(curve.getLength() / STEP))).map((point) => [point.x, point.z]);
}

function routePoints(grid, from, to) {
  const start = nearestOpen(grid, from.x, from.z);
  const goal = nearestOpen(grid, to.x, to.z);
  if (!start || !goal) return null;
  const cellIndex = ([x, z]) => cellOf(grid, z) * grid.size + cellOf(grid, x);
  const cells = findCells(grid, cellIndex(start), cellIndex(goal));
  if (!cells) return null;
  return smoothPath(cells.map((cell) => [((cell % grid.size) + 0.5) * CELL - grid.half, (Math.floor(cell / grid.size) + 0.5) * CELL - grid.half]), grid);
}

function groundAt(level, x, z) {
  const base = floorTop(level);
  if (floorParts[level].custom) return base;
  if (level < 2 && z < SHAFT.south && z > SHAFT.north && x > SHAFT.west && x < SHAFT.east) {
    const half = RISES[level] / 2;
    if (x >= SHAFT.turn) return base + half;
    const run = (x - SHAFT.west) / (SHAFT.turn - SHAFT.west);
    return z > SHAFT.flightA ? base + half * run : base + RISES[level] - half * run;
  }
  return base;
}

/* The camera stays at a person's eye level everywhere. */
function flightHeight() {
  return EYE_HEIGHT;
}

function spacesOf(floor) {
  return floor.custom ? floor.custom.rooms : [...floor.data.rooms, ...(floor.data.spaces || [])];
}

function spaceAt(level, x, z) {
  const floor = floorParts[level];
  if (floor.custom) {
    return floor.custom.rooms.reduce((best, room) => (Math.hypot(room.eye[0] - x, room.eye[1] - z) < Math.hypot(best.eye[0] - x, best.eye[1] - z) ? room : best));
  }
  /* Rooms come before passing spaces. Where two outlines overlap, like a balcony along a bedroom, the smaller one is the more exact. */
  /* A plain loop, as this runs every frame. */
  const smallest = (list) => {
    let best = null;
    let bestArea = Infinity;
    for (const space of list) {
      const [west, north, east, south] = space.rect;
      const area = (east - west) * (south - north);
      if (x >= west && x <= east && z >= north && z <= south && area < bestArea) {
        best = space;
        bestArea = area;
      }
    }
    return best;
  };
  return smallest(floor.data.rooms) || smallest(floor.data.spaces || []) || walk.space;
}

/* The hall inside the front door. Its light is on as the walk comes up to the house. */
const frontHall = () => spaceAt(0, SITE.frontHall[0], SITE.frontHall[1]);

function findSpace(name) {
  for (let level = 0; level < floorParts.length; level += 1) {
    const space = spacesOf(floorParts[level]).find((item) => item.name === name);
    if (space) return { space, level };
  }
  throw new Error(`Tour stop not found: ${name}`);
}

let captionTimer = 0;
/* A room's name, and on the guided walk a line about it, the way an agent would say it on the way in. */
/* Nothing shows on the screen for a while any more (2026-11-19, owner: "points that show the details instead of them being there at the start for a time"): the caption is kept for screen readers only (the page hides it), and the details are in the tour's detail points. */
function showCaption(text, line = '') {
  clearTimeout(captionTimer);
  byId('room-live').textContent = [text, line].filter(Boolean).join('. ');
  const name = document.createElement('b');
  name.textContent = text;
  const more = document.createElement('span');
  more.textContent = line;
  walkUi.caption.replaceChildren(name, ...(line ? [more] : []));
  walkUi.caption.classList.toggle('on', !!text);
  captionTimer = setTimeout(() => walkUi.caption.classList.remove('on'), line ? 6500 : 4200);
}

const chapterUi = { box: byId('chapter'), kicker: byId('chapter-kicker'), title: byId('chapter-title'), line: byId('chapter-line') };
let chapterTimer = 0;
/* A title on the screen as the walk reaches a new part of the home, like a floor or the garden. */
/* The big titles on the left are gone (2026-11-19, owner: "remove the sub headings and the big titles on the left of the screen"); the page hides the box, so this only fills it in. */
function showChapter({ kicker, title, line }) {
  clearTimeout(chapterTimer);
  chapterUi.kicker.textContent = kicker;
  chapterUi.title.textContent = title;
  chapterUi.line.textContent = line || '';
  chapterUi.box.classList.add('on');
  chapterTimer = setTimeout(() => chapterUi.box.classList.remove('on'), 5200);
}

const namedAt = new WeakMap();

function floorChapter(level) {
  const details = detailsOf(floorParts[level]);
  return { kicker: `Floor ${details.number}`, title: details.name, line: details.text };
}

function enterSpace(space) {
  walk.space = space;
  byId('room-name').textContent = space.name;
  [...ui.roomTabs.children].forEach((tab) => tab.setAttribute('aria-current', String(tab.textContent === space.name)));
  /* A room the guided walk stops in is named when it stops there, with a line about it. A hall walked through again and again is named only the first time in a while. */
  const stopsHere = guide.active && guide.stops.some((stop) => stop.space === space && (stop.kind === 'enter' || stop.kind === 'big'));
  const namedLately = performance.now() - (namedAt.get(space) ?? -Infinity) < CAPTION_AGAIN_AFTER;
  if (!stopsHere && !namedLately) {
    showCaption(space.name);
    namedAt.set(space, performance.now());
  }
  if (guide.active && space.chapter && !guide.chapters.has(space.chapter)) {
    guide.chapters.add(space.chapter);
    showChapter(space.chapter);
  }
  walkUi.live.textContent = space.name;
  setLamps('room', floorParts[walk.level], space, false);
  guideFollows(space);
}

function refreshRoomBar() {
  const floor = floorParts[walk.level];
  const details = detailsOf(floor);
  byId('room-where').textContent = `Floor ${details.number} · ${details.name}`;
  ui.roomTabs.replaceChildren(...roomsOf(floor).map((item, index) => {
    const tab = Object.assign(document.createElement('button'), { type: 'button', className: 'chip', textContent: item.name });
    tab.addEventListener('click', () => switchRoom(index));
    return tab;
  }));
}

function setWalkLevel(level) {
  walk.level = level;
  state.floor = floorParts[level];
  refreshRoomBar();
  /* Reaching the top of a flight on the guided walk names the floor. */
  if (guide.active && !floorParts[level].custom && !guide.chapters.has(level)) {
    guide.chapters.add(level);
    showChapter(floorChapter(level));
  }
}

const headingTo = (x, z) => Math.atan2(-(x - walk.x), -(z - walk.z));
const turnTo = (angle) => eye.yaw + Math.atan2(Math.sin(angle - eye.yaw), Math.cos(angle - eye.yaw));

let hintTimer = 0;
function showHint() {
  walkUi.hint.hidden = false;
  clearTimeout(hintTimer);
  hintTimer = setTimeout(() => { walkUi.hint.hidden = true; }, 6000);
}

function startWalking(floor, room) {
  walk.level = floor.level;
  state.floor = floor;
  const grid = gridFor(floor);
  sightFor(floor);
  const spot = nearestOpen(grid, room.eye[0], room.eye[1]) || room.eye;
  [walk.x, walk.z] = spot;
  walk.y = groundAt(walk.level, walk.x, walk.z) + flightHeight();
  walk.velocityX = walk.velocityZ = 0;
  eye.yaw = eye.goalYaw = headingTo(room.look[0], room.look[1]);
  eye.pitch = eye.goalPitch = STOP_PITCH;
  camera.position.set(walk.x, walk.y, walk.z);
  camera.rotation.set(eye.pitch, eye.yaw, 0);
  camera.updateMatrixWorld();
  refreshRoomBar();
  walk.space = null;
  const inside = spaceAt(walk.level, walk.x, walk.z);
  enterSpace(inside || room);
  /* Starting outside, in front of the house, the light is on in the hall, where the flight in has already brought it. */
  setLamps('room', floor, inside || frontHall());
  walkUi.info.hidden = false;
  showHint();
}

function stopWalking() {
  guide.active = guide.playing = false;
  walk.route = null;
  walk.keys.clear();
  walk.pace = 0;
  walkUi.bar.hidden = walkUi.hint.hidden = true;
  walkUi.caption.classList.remove('on');
  ui.roomTabs.hidden = false;
  walkRing.visible = false;
  appEl.classList.remove('show-top', 'show-dock', 'menu-open');
  hideTags();
}

function takeOver() {
  if (filmControls) {
    filmControls.skip();
    return;
  }
  if (guide.active) endGuide();
  walk.route = null;
  walkUi.hint.hidden = true;
}

function leaveWalk() {
  if (guide.active) endGuide();
  else exitRoom();
}

function moveBy(dx, dz) {
  const nx = walk.x + dx;
  const nz = walk.z + dz;
  const crossesStair = (walk.x >= SHAFT.west) !== (nx >= SHAFT.west) && nz > SHAFT.north && nz < SHAFT.flightB;
  if (crossesStair && !floorParts[walk.level].custom) {
    const next = walk.x >= SHAFT.west ? walk.level + 1 : walk.level - 1;
    if (next < 0 || next >= floorParts.length || floorParts[next].custom) return;
    walk.x = nx;
    walk.z = nz;
    setWalkLevel(next);
    return;
  }
  const grid = gridFor(floorParts[walk.level]);
  if (canStand(grid, nx, nz)) {
    walk.x = nx;
    walk.z = nz;
  } else if (canStand(grid, nx, walk.z)) walk.x = nx;
  else if (canStand(grid, walk.x, nz)) walk.z = nz;
}

function freeStep(dt) {
  const { keys } = walk;
  const forward = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  const side = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  const speed = keys.has('shift') ? BOOST_SPEED : FREE_SPEED;
  const length = Math.hypot(forward, side) || 1;
  const aheadX = -Math.sin(eye.yaw);
  const aheadZ = -Math.cos(eye.yaw);
  const wantX = ((aheadX * forward + -aheadZ * side) / length) * speed;
  const wantZ = ((aheadZ * forward + aheadX * side) / length) * speed;
  const blend = 1 - Math.exp(-dt * 4.5);
  walk.velocityX += (wantX - walk.velocityX) * blend;
  walk.velocityZ += (wantZ - walk.velocityZ) * blend;
  walk.pace = Math.hypot(walk.velocityX, walk.velocityZ);
  if (walk.pace < 0.02) return;
  const fromX = walk.x;
  const fromZ = walk.z;
  moveBy(walk.velocityX * dt, walk.velocityZ * dt);
  if (walk.x === fromX) walk.velocityX = 0;
  if (walk.z === fromZ) walk.velocityZ = 0;
}

function routeStep(dt) {
  const { route } = walk;
  const remaining = (route.points.length - 1 - route.s) * STEP;
  const wanted = remaining > 0 ? route.speed * clamp(remaining / 2.4, 0.22, 1) : 0;
  walk.pace += (wanted - walk.pace) * (1 - Math.exp(-dt * 5));
  route.s = Math.min(route.s + (walk.pace * dt) / STEP, route.points.length - 1);
  const index = Math.floor(route.s);
  const [x, z] = route.points[index];
  const [nextX, nextZ] = route.points[Math.min(index + 1, route.points.length - 1)];
  const t = route.s - index;
  walk.x = x + (nextX - x) * t;
  walk.z = z + (nextZ - z) * t;
  if (!eye.dragging) {
    const ahead = route.points[Math.min(Math.round(route.s + ARRIVAL_TURN / STEP), route.points.length - 1)];
    eye.goalYaw = turnTo(remaining < ARRIVAL_TURN ? route.yaw : headingTo(ahead[0], ahead[1]));
  }
  if (route.s >= route.points.length - 1 && Math.abs(eye.goalYaw - eye.yaw) < 0.03) walk.route = null;
}

/* How far the eye can see along a heading before something tall stops it. */
function openReach(view, x, z, yaw) {
  for (let distance = 0.2; distance < VIEW_REACH; distance += 0.12) {
    const column = cellOf(view, x - Math.sin(yaw) * distance);
    const row = cellOf(view, z - Math.cos(yaw) * distance);
    if (view.cells[row * view.size + column] !== 0) return distance;
  }
  return VIEW_REACH;
}

/* A click beside a wall lands a little further into the room, so the camera has space to see. */
function roomierSpot(floor, x, z) {
  const grid = gridFor(floor);
  const view = sightFor(floor).eyeLevel;
  let best = [x, z];
  let bestScore = -Infinity;
  for (let i = -6; i <= 6; i += 1) {
    for (let j = -6; j <= 6; j += 1) {
      const nearX = x + i * 0.15;
      const nearZ = z + j * 0.15;
      const away = Math.hypot(nearX - x, nearZ - z);
      if (away <= 0.9 && canRoute(grid, nearX, nearZ) && sees(view, x, z, nearX, nearZ)) {
        const score = Math.min(grid.route[cellOf(grid, nearZ) * grid.size + cellOf(grid, nearX)], 9) * CELL - away * 0.6;
        if (score > bestScore) {
          bestScore = score;
          best = [nearX, nearZ];
        }
      }
    }
  }
  return best;
}

/* The arrival heading with the most open view across the whole frame, without spinning round for a small gain. */
function bestHeading(floor, x, z, travel) {
  const view = sightFor(floor).eyeLevel;
  const turnStep = (Math.PI * 2) / VIEW_TURNS;
  const reach = Array.from({ length: VIEW_TURNS }, (_, turn) => openReach(view, x, z, turn * turnStep));
  const wide = Math.tan(THREE.MathUtils.degToRad(insideFov()) / 2) * camera.aspect;
  const edge = Math.max(Math.round(Math.atan(wide) / turnStep), 2);
  let best = travel;
  let bestScore = -Infinity;
  for (let turn = 0; turn < VIEW_TURNS; turn += 1) {
    let seen = 0;
    let weight = 0;
    for (let i = -edge; i <= edge; i += 1) {
      const middle = 2 - Math.abs(i) / edge;
      seen += reach[(turn + i + VIEW_TURNS) % VIEW_TURNS] * middle;
      weight += middle;
    }
    const swing = Math.abs(Math.atan2(Math.sin(turn * turnStep - travel), Math.cos(turn * turnStep - travel)));
    const score = seen / weight + reach[turn] * 0.4 - swing * 0.35;
    if (score > bestScore) {
      bestScore = score;
      best = turn * turnStep;
    }
  }
  return best;
}

function walkToPoint(x, z, look) {
  const floor = floorParts[walk.level];
  const [goalX, goalZ] = look ? [x, z] : roomierSpot(floor, x, z);
  const points = routePoints(gridFor(floor), walk, { x: goalX, z: goalZ });
  if (!points) return false;
  const [endX, endZ] = points[points.length - 1];
  const yaw = look ? Math.atan2(endX - look[0], endZ - look[1]) : bestHeading(floor, endX, endZ, Math.atan2(walk.x - endX, walk.z - endZ));
  walk.velocityX = walk.velocityZ = 0;
  walk.route = { points, s: 0, yaw, speed: FREE_SPEED };
  eye.goalPitch = GLIDE_PITCH;
  walkUi.hint.hidden = true;
  return true;
}

function walkToSpace(space) {
  const { eye: spot, look } = landingOf(space);
  walkToPoint(spot[0], spot[1], look);
}

const walkRing = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.21, 36), new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
walkRing.rotation.x = -Math.PI / 2;
walkRing.visible = false;
scene.add(walkRing);
const walkPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

function aimRing() {
  if (guide.active) {
    walkRing.visible = false;
    return;
  }
  const y = groundAt(walk.level, walk.x, walk.z);
  walkPlane.constant = -y;
  raycaster.setFromCamera(pointer, camera);
  const hit = raycaster.ray.intersectPlane(walkPlane, scratch);
  const open = hit && hit.distanceTo(camera.position) < 18 && canRoute(gridFor(floorParts[walk.level]), hit.x, hit.z);
  walkRing.visible = !!open;
  if (open) walkRing.position.set(hit.x, y + 0.03, hit.z);
  requestRender();
}

function walkToPointer() {
  if (guide.active) return;
  aimRing();
  if (walkRing.visible) walkToPoint(walkRing.position.x, walkRing.position.z);
}

/* Wareef A28's three-flight stair: east up flight 1, south along the east wall up flight 2, back west up flight 3. */
const CLIMB = [[1.3, -4.6], [2.3, -4.6], [3.2, -4.6], [4.2, -4.55], [4.25, -3.6], [4.25, -2.5], [4.2, -1.1], [3.6, -0.95], [2.6, -0.95], [1.8, -0.95]];

function appendClimb(path, level) {
  const curve = new THREE.CatmullRomCurve3(CLIMB.map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = 500;
  curve.getSpacedPoints(Math.round(curve.getLength() / STEP)).forEach((point) => {
    path.x.push(point.x);
    path.z.push(point.z);
    path.level.push(point.x < SHAFT.west && point.z < SHAFT.flightB ? level + 1 : level);
  });
}

/* People walk through the middle of a doorway, not beside the hinge, so the path bends gently to the centre of each door it goes through. */
function centreOnDoors(path) {
  findCrossings(path).forEach(({ door, at }) => {
    const axis = door.alongX ? path.x : path.z;
    const middle = door.alongX ? door.x : door.z;
    const shift = middle - axis[at];
    const reach = Math.round(DOOR_CENTRING / STEP);
    for (let i = Math.max(0, at - reach); i <= Math.min(axis.length - 1, at + reach); i += 1) axis[i] += shift * bump(Math.abs(i - at) * STEP, DOOR_CENTRING);
  });
}

/* Where the walk lines up in front of a door it has to go through square, and how far past the reach of the leaf it carries on straight. */
function squareThrough(door, leg, at) {
  /* Which way across the door's line the walk goes through it. */
  const through = doorSides(door, leg.x[Math.max(at - 1, 0)], leg.z[Math.max(at - 1, 0)]).side < 0 ? 1 : -1;
  const normalX = door.alongX ? 0 : through;
  const normalZ = door.alongX ? through : 0;
  const past = Math.hypot(door.freeX, door.freeZ) * 2 + LEAF_CLEARANCE;
  return [{ x: door.x - normalX * DOOR_SQUARE_BEFORE, z: door.z - normalZ * DOOR_SQUARE_BEFORE }, { x: door.x + normalX * past, z: door.z + normalZ * past }];
}

/* A route cutting across a doorway corner to corner leaves its door no way to open that does not swing into the walker. People go through such a door square instead:
   up to the middle of it, straight through, and on past the reach of the leaf before turning. */
function appendRoute(path, from, to, level, depth = 0) {
  const grid = gridFor(floorParts[level]);
  const points = routePoints(grid, from, to);
  if (!points) {
    console.warn(`No route on floor ${level + 1}`, from, to);
    return;
  }
  if (depth < 3) {
    /* Judged on the leg as it will be walked, bent to the middle of each doorway. */
    const leg = { x: points.map(([x]) => x), z: points.map(([, z]) => z), level: points.map(() => level) };
    centreOnDoors(leg);
    const tight = findCrossings(leg).find(({ door, at }) => leafClearance(door, 1, leg, at) < LEAF_CLEARANCE && leafClearance(door, -1, leg, at) < LEAF_CLEARANCE);
    const square = tight && squareThrough(tight.door, leg, tight.at);
    const room = square && Math.hypot(to.x - tight.door.x, to.z - tight.door.z) > Math.hypot(square[1].x - tight.door.x, square[1].z - tight.door.z);
    if (room && canRoute(grid, square[0].x, square[0].z) && canRoute(grid, square[1].x, square[1].z)) {
      appendRoute(path, from, square[0], level, depth + 1);
      appendRoute(path, square[0], square[1], level, depth + 1);
      appendRoute(path, square[1], to, level, depth + 1);
      return;
    }
  }
  points.forEach(([x, z]) => {
    path.x.push(x);
    path.z.push(z);
    path.level.push(level);
  });
}

function stopFov() {
  return clamp(THREE.MathUtils.radToDeg(2 * Math.atan(1.19 / (view.width / view.height))), 60, 96);
}

function flood(grid, open, x, z) {
  const seen = new Uint8Array(grid.size * grid.size);
  const start = cellOf(grid, z) * grid.size + cellOf(grid, x);
  const queue = [start];
  seen[start] = 1;
  while (queue.length) {
    const cell = queue.pop();
    [cell - 1, cell + 1, cell - grid.size, cell + grid.size].forEach((next) => {
      if (seen[next] || !open(next)) return;
      seen[next] = 1;
      queue.push(next);
    });
  }
  return seen;
}

function sees(sight, ax, az, bx, bz) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.08);
  for (let i = 1; i < steps; i += 1) {
    const x = ax + ((bx - ax) * i) / steps;
    const z = az + ((bz - az) * i) / steps;
    if (sight.cells[cellOf(sight, z) * sight.size + cellOf(sight, x)]) return false;
  }
  return true;
}

/* Stops are searched for, not hand-placed, so uploaded models get them too: the spot and heading that fit the most of the room in one view.
   A room that bends out of sight, like a lounge around a stair core, gets a second look at what the first one missed. */
function stopPoses(space, level) {
  const floor = floorParts[level];
  const grid = gridFor(floor);
  const sight = sightFor(floor);
  const height = stopHeight(floor);
  const [startX, startZ] = nearestOpen(grid, space.eye[0], space.eye[1]) || space.eye;
  const [west, north, east, south] = space.rect || [startX - 9, startZ - 9, startX + 9, startZ + 9];
  const { size, half } = sight;
  const centre = (index) => (index + 0.5) * CELL - half;
  /* Uploaded rooms have no outline, so a room is the floor its marker can see that is closer to it than to any other marker. */
  const neighbours = space.rect ? [] : roomsOf(floor).filter((room) => room !== space);
  const inRoom = (cell) => {
    const x = centre(cell % size);
    const z = centre(Math.floor(cell / size));
    if (x <= west || x >= east || z <= north || z >= south) return false;
    return !!space.rect || (sees(sight, x, z, startX, startZ) && neighbours.every(({ eye: [otherX, otherZ] }) => Math.hypot(x - otherX, z - otherZ) > Math.hypot(x - startX, z - startZ)));
  };
  const room = flood(sight, (cell) => !sight.cells[cell] && inRoom(cell), startX, startZ);
  const reach = flood(grid, (cell) => grid.route[cell] >= BODY_CELLS, startX, startZ);
  const points = [];
  const spots = [];
  room.forEach((inside, cell) => {
    if (!inside) return;
    const column = cell % size;
    const row = Math.floor(cell / size);
    if (row % 6 === 0 && column % 6 === 0) points.push([centre(column), centre(row)]);
    if (row % 5 === 0 && column % 5 === 0 && reach[cell] && sight.clear[cell] >= 4 && sight.over.clear[cell] >= 5) spots.push([centre(column), centre(row)]);
  });
  if (!spots.length || !points.length) return [{ x: startX, z: startZ, yaw: Math.atan2(startX - space.look[0], startZ - space.look[1]), height, share: 0 }];
  const tall = Math.tan(THREE.MathUtils.degToRad(stopFov()) / 2) * 0.97;
  const wide = tall * (view.width / view.height);
  const sinPitch = Math.sin(STOP_PITCH);
  const cosPitch = Math.cos(STOP_PITCH);
  /* Where a floor point lands across the frame, from -1 to 1, or null when it is out of frame. */
  const across = ([pointX, pointZ], x, z, sinYaw, cosYaw) => {
    const dx = pointX - x;
    const dz = pointZ - z;
    const ahead = -dx * sinYaw - dz * cosYaw;
    const depth = ahead * cosPitch - height * sinPitch;
    const side = dx * cosYaw - dz * sinYaw;
    const rise = -ahead * sinPitch - height * cosPitch;
    return depth > 0.1 && Math.abs(side) < depth * wide && Math.abs(rise) < depth * tall ? side / (depth * wide) : null;
  };
  const turnStep = (Math.PI * 2) / STOP_TURNS;
  const edge = Math.round(Math.atan(wide) / turnStep);
  const search = (targets) => {
    let best = null;
    spots.forEach(([x, z]) => {
      const clear = targets.filter(([pointX, pointZ]) => sees(sight, x, z, pointX, pointZ));
      /* A wall or beam this close would fill that part of the frame. */
      const tight = Array.from({ length: STOP_TURNS }, (_, turn) => {
        const endX = x - Math.sin(turn * turnStep) * 2;
        const endZ = z - Math.cos(turn * turnStep) * 2;
        return sees(sight, x, z, endX, endZ) && sees(sight.over, x, z, endX, endZ) ? 0 : 1;
      });
      for (let turn = 0; turn < STOP_TURNS; turn += 1) {
        const yaw = turn * turnStep;
        const sinYaw = Math.sin(yaw);
        const cosYaw = Math.cos(yaw);
        let count = 0;
        let lean = 0;
        for (let i = 0; i < clear.length; i += 1) {
          const place = across(clear[i], x, z, sinYaw, cosYaw);
          if (place !== null) {
            count += 1;
            lean += place;
          }
        }
        let close = 0;
        for (let i = -edge; i <= edge; i += 1) close += tight[(turn + i + STOP_TURNS) % STOP_TURNS];
        const score = count - points.length * ((Math.abs(lean) / Math.max(count, 1)) * 0.25 + (close / (edge * 2 + 1)) * 0.3);
        if (!best || score > best.score) best = { x, z, yaw, height, score };
      }
    });
    return best;
  };
  const missedBy = (pose, targets) => targets.filter((point) => across(point, pose.x, pose.z, Math.sin(pose.yaw), Math.cos(pose.yaw)) === null || !sees(sight, pose.x, pose.z, point[0], point[1]));
  const first = search(points);
  const missed = missedBy(first, points);
  first.share = 1 - missed.length / points.length;
  const far = missed.filter(([x, z]) => Math.hypot(x - first.x, z - first.z) > 2.6);
  if (far.length < points.length * 0.2) return [first];
  const second = search(far);
  second.share = 1 - missedBy(second, missed).length / points.length;
  return [first, second];
}

/* How the walk treats a space. A place it only passes through has no stop at all. A very big room gets a walk to the middle and a full turn. Everywhere else it pauses just inside and looks around. */
function stopKind(space) {
  if (space.kind) return space.kind;
  if (space.walkThrough) return 'pass';
  const [west, north, east, south] = space.rect;
  const indoors = !space.open && west >= FOOT.west - 0.5 && east <= FOOT.east + 0.5 && north >= FOOT.north - 0.5 && south <= FOOT.south + 0.5;
  return indoors && (east - west) * (south - north) >= BIG_ROOM_AREA ? 'big' : 'enter';
}

function stopFor(space, level) {
  const kind = stopKind(space);
  const [west, north, east, south] = space.rect;
  const [aimX, aimZ] = space.stand || space.walkThrough || [(west + east) / 2, (north + south) / 2];
  const [x, z] = nearestWalkable(gridFor(floorParts[level]), aimX, aimZ, space.eye);
  return { space, level, kind, pose: { x, z, yaw: 0 } };
}

/* A stop that stands somewhere to look at something: a view from a window or a balcony, or a look through a door. */
function viewStop(space, level, kind, view) {
  const [x, z] = nearestWalkable(gridFor(floorParts[level]), view.stand[0], view.stand[1], view.stand);
  return { space, level, kind, view, pose: { x, z, yaw: 0 } };
}

/* A room's centre is often taken up by a table, so this finds the closest place a person could actually walk to. */
function nearestWalkable(grid, x, z, fallback) {
  for (let reach = 0; reach < 4; reach += 0.15) {
    const count = Math.max(1, Math.round(reach * 12));
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const nearX = x + Math.sin(angle) * reach;
      const nearZ = z + Math.cos(angle) * reach;
      if (canRoute(grid, nearX, nearZ)) return [nearX, nearZ];
    }
  }
  return fallback;
}

/* Which side of a door's line a point is on, and how far along the door it is. */
function doorSides(door, x, z) {
  return door.alongX ? { side: z - door.z, along: Math.abs(x - door.x) } : { side: x - door.x, along: Math.abs(z - door.z) };
}

const doorClearance = (door) => door.width + 0.3;

/* Every place the path walks through a door, so that door alone opens as the walk reaches it. */
function findCrossings(path) {
  const crossings = [];
  for (let i = 1; i < path.x.length; i += 1) {
    entryDoors.forEach((door) => {
      if (door.level !== path.level[i] || door.level !== path.level[i - 1]) return;
      const before = doorSides(door, path.x[i - 1], path.z[i - 1]);
      const after = doorSides(door, path.x[i], path.z[i]);
      if (before.side * after.side > 0 || after.along > door.width / 2 + 0.05) return;
      /* The door swings away from whoever is walking through it, unless that would put it in their way. */
      const swing = (door.freeZ * (path.x[i] - path.x[i - 1])) - (door.freeX * (path.z[i] - path.z[i - 1]));
      const away = swing >= 0 ? 1 : -1;
      crossings.push({ door, at: i, sign: leafClearance(door, away, path, i) >= LEAF_CLEARANCE || leafClearance(door, away, path, i) >= leafClearance(door, -away, path, i) ? away : -away });
    });
  }
  return crossings;
}

/* Whether a door swinging open this way, as the walk comes up to it, would pass through the walker on its way: true when the walk approaches from the side the door opens towards, within its reach. */
function sweepHits(door, sign, path, at) {
  const hingeX = door.pivot.position.x;
  const hingeZ = door.pivot.position.z;
  const length = Math.hypot(door.freeX, door.freeZ) * 2;
  const closedX = (door.freeX * 2) / length;
  const closedZ = (door.freeZ * 2) / length;
  const openX = sign > 0 ? closedZ : -closedZ;
  const openZ = sign > 0 ? -closedX : closedX;
  for (let i = Math.max(0, at - Math.round(DOOR_OPENS_AT / STEP)); i < at; i += 1) {
    const dx = path.x[i] - hingeX;
    const dz = path.z[i] - hingeZ;
    if (Math.hypot(dx, dz) < length + 0.25 && dx * closedX + dz * closedZ > -0.25 && dx * openX + dz * openZ > 0.15) return true;
  }
  return false;
}

/* How close the walk comes to a door's leaf if it swings this way, around the time it is open. */
function leafClearance(door, sign, path, at) {
  const hingeX = door.pivot.position.x;
  const hingeZ = door.pivot.position.z;
  const angle = 1.5 * sign;
  const reachX = door.freeX * 2 * Math.cos(angle) + door.freeZ * 2 * Math.sin(angle);
  const reachZ = door.freeZ * 2 * Math.cos(angle) - door.freeX * 2 * Math.sin(angle);
  const lengthSquared = reachX * reachX + reachZ * reachZ;
  let closest = Infinity;
  const end = Math.min(at + Math.round(doorClearance(door) / STEP), path.x.length - 1);
  for (let i = Math.max(0, at - Math.round(DOOR_OPENS_AT / STEP)); i <= end; i += 1) {
    const t = clamp(((path.x[i] - hingeX) * reachX + (path.z[i] - hingeZ) * reachZ) / lengthSquared, 0, 1);
    closest = Math.min(closest, Math.hypot(path.x[i] - hingeX - reachX * t, path.z[i] - hingeZ - reachZ * t));
  }
  return closest;
}

/* Things to glance at in passing: the point on the walk that comes closest to each one. Nothing here makes the walk stop. */
function findGlances(path, stops, marks) {
  const glances = [];
  stops.forEach((stop, index) => {
    /* A room that gets a stop of its own shows its looks there, not twice. */
    if (stop.kind !== 'pass') return;
    const from = index ? marks[index - 1] : 0;
    (stop.space.looks || []).slice(0, MAX_LOOKS).forEach((look) => {
      let at = -1;
      let closest = Infinity;
      for (let i = from; i <= marks[index]; i += 1) {
        const away = Math.hypot(path.x[i] - look.at[0], path.z[i] - look.at[1]);
        if (away < closest) {
          closest = away;
          at = i;
        }
      }
      if (at >= 0 && closest >= NEAREST_LOOK && closest < GLANCE_RANGE) glances.push({ at, x: look.at[0], z: look.at[1], y: look.y || 1 });
    });
  });
  return glances;
}

function guidePlan() {
  const floor = floorParts[walk.level];
  const anyCustom = floorParts.some((item) => item.custom);
  const places = anyCustom ? roomsOf(floor).map((space) => ({ space, level: floor.level })) : SITE.tour.map(findSpace);
  /* The room first, then its view, then a look into its en suite on the way out. */
  const stops = places.flatMap(({ space, level }) => [
    stopFor(space, level),
    ...(space.window ? [viewStop(space, level, 'window', space.window)] : []),
    ...(space.peek ? [viewStop(space, level, 'peek', space.peek)] : []),
  ]);
  const path = { x: [], z: [], level: [] };
  const marks = [];
  const reached = [];
  let here = anyCustom ? { x: walk.x, z: walk.z, level: walk.level } : { x: SITE.arrival[0], z: SITE.arrival[1], level: 0 };
  let left = null;
  stops.forEach((stop) => {
    const { space, level, pose, kind } = stop;
    /* Leaving a room by a way that has to go round its open door. */
    if (left && left.space !== space && left.space.leaveVia) {
      left.space.leaveVia.forEach(([x, z]) => {
        appendRoute(path, here, { x, z }, here.level);
        here = { x, z, level: here.level };
      });
    }
    left = stop;
    while (here.level < level) {
      appendRoute(path, here, { x: CLIMB[0][0], z: CLIMB[0][1] }, here.level);
      appendClimb(path, here.level);
      here = { x: CLIMB[CLIMB.length - 1][0], z: CLIMB[CLIMB.length - 1][1], level: here.level + 1 };
    }
    const started = path.x.length;
    /* An open space, like a pool or a court, is walked into where the way there reaches it, heading for its middle, so it opens up ahead on arrival rather than alongside. */
    if (kind === 'enter' && space.open && space.rect && !space.stand && here.level === level) {
      const [west, north, east, south] = space.rect;
      const middleX = (west + east) / 2;
      const middleZ = (north + south) / 2;
      const grid = gridFor(floorParts[level]);
      const trial = { x: [], z: [], level: [] };
      appendRoute(trial, here, pose, level);
      const reached = trial.x.findIndex((x, i) => x >= west && x <= east && trial.z[i] >= north && trial.z[i] <= south);
      if (reached >= 0) {
        const edgeX = trial.x[reached];
        const edgeZ = trial.z[reached];
        const inward = Math.hypot(middleX - edgeX, middleZ - edgeZ) || 1;
        [pose.x, pose.z] = nearestWalkable(grid, edgeX + ((middleX - edgeX) / inward) * APPROACH_INSIDE, edgeZ + ((middleZ - edgeZ) / inward) * APPROACH_INSIDE, [pose.x, pose.z]);
      } else if (!canRoute(grid, middleX, middleZ)) {
        /* A space that cannot be walked into, like a pool, is looked at from the middle of the side facing the way the walk comes, walked up to square, so all of it lies straight ahead. */
        const awayX = here.x - middleX;
        const awayZ = here.z - middleZ;
        const acrossX = awayX ? (awayX > 0 ? east - middleX : west - middleX) / awayX : Infinity;
        const acrossZ = awayZ ? (awayZ > 0 ? south - middleZ : north - middleZ) / awayZ : Infinity;
        const outX = acrossX < acrossZ ? Math.sign(awayX) : 0;
        const outZ = acrossX < acrossZ ? 0 : Math.sign(awayZ);
        const sideX = outX > 0 ? east : outX < 0 ? west : middleX;
        const sideZ = outZ > 0 ? south : outZ < 0 ? north : middleZ;
        for (let back = 0; back < 3; back += CELL) {
          if (!canRoute(grid, sideX + outX * back, sideZ + outZ * back)) continue;
          pose.x = sideX + outX * back;
          pose.z = sideZ + outZ * back;
          break;
        }
        const lineUp = { x: pose.x + outX * APPROACH_SQUARE, z: pose.z + outZ * APPROACH_SQUARE };
        if (canRoute(grid, lineUp.x, lineUp.z)) {
          appendRoute(path, here, lineUp, level);
          here = { ...lineUp, level };
        }
      }
    }
    /* Some rooms are entered round their open door rather than straight across. */
    if (kind !== 'window' && kind !== 'peek' && space.via) {
      space.via.forEach(([x, z]) => {
        appendRoute(path, here, { x, z }, level);
        here = { x, z, level };
      });
    }
    appendRoute(path, here, pose, level);
    /* Furniture can box in a room's centre, so the walk stands at the room's best open spot instead. */
    if (path.x.length === started && space.rect && !stop.view) {
      const open = stopPoses(space, level)[0];
      pose.x = open.x;
      pose.z = open.z;
      appendRoute(path, here, pose, level);
    }
    /* A place with no way to it at all is left out, and the walk carries on from where it is. */
    if (path.x.length === started) return;
    reached.push(stop);
    if (kind === 'enter' && !space.stand) {
      /* A room is taken in from just inside, so the walk pauses soon after it crosses in. */
      const [west, north, east, south] = space.rect;
      let inside = started;
      while (inside < path.x.length - 1 && !(path.x[inside] >= west && path.x[inside] <= east && path.z[inside] >= north && path.z[inside] <= south)) inside += 1;
      let end = Math.min(inside + Math.round(0.6 / STEP), path.x.length - 1);
      /* It also stands clear of the door it came through, so that door can swing shut behind it. */
      findCrossings(path).filter(({ at }) => at >= started && at <= end).forEach(({ door, at }) => {
        end = Math.min(Math.max(end, at + Math.round(doorClearance(door) / STEP)), path.x.length - 1);
      });
      path.x.length = path.z.length = path.level.length = end + 1;
      pose.x = path.x[end];
      pose.z = path.z[end];
    }
    marks.push(path.x.length - 1);
    here = { x: pose.x, z: pose.z, level };
    /* After the walk round the outside, back indoors by the front door, as a person would. */
    if (space.name === SITE.backInsideAfter) {
      const door = { x: SITE.arrival[0], z: SITE.arrival[1], level };
      const hall = { x: SITE.frontHall[0], z: SITE.frontHall[1], level };
      appendRoute(path, here, door, level);
      appendRoute(path, door, hall, level);
      here = hall;
    }
  });
  centreOnDoors(path);
  /* With the route settled, each stop's look round is planned from where the walk really stands, comes from and goes on to. */
  const crossings = findCrossings(path);
  /* Popping into a room and straight back out by the same door, the door is left open in between only when opening it again on the way out would swing it through the walker. Otherwise it closes behind, as doors should. */
  entryDoors.forEach((door) => {
    const through = crossings.filter((crossing) => crossing.door === door);
    through.forEach((crossing, i) => {
      const next = through[i + 1];
      crossing.keepOpen = Boolean(next) && (next.at - crossing.at) * STEP < RETURN_WITHIN && sweepHits(door, next.sign, path, next.at);
    });
  });
  reached.forEach((stop, index) => {
    if (stop.kind === 'enter' || stop.kind === 'big') stop.gaze = gazePlan(stop, path, marks[index], crossings);
  });
  return { ...path, marks, stops: reached, crossings, glances: findGlances(path, reached, marks) };
}

function placeOnPath() {
  const index = Math.min(Math.floor(guide.s), guide.x.length - 1);
  const next = Math.min(index + 1, guide.x.length - 1);
  const t = guide.s - index;
  walk.x = guide.x[index] + (guide.x[next] - guide.x[index]) * t;
  walk.z = guide.z[index] + (guide.z[next] - guide.z[index]) * t;
  if (guide.level[next] !== walk.level) setWalkLevel(guide.level[next]);
}

const shortAngle = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));
const bump = (distance, reach) => (distance >= reach ? 0 : (1 + Math.cos((distance / reach) * Math.PI)) / 2);
const pitchTo = (x, z, y) => Math.atan2(y - walk.y, Math.max(Math.hypot(x - walk.x, z - walk.z), 0.3));

/* Eyes lead the feet: mostly ahead, drifting to a door handle or something nearby as it comes up, and back again, with no pause in the walking. */
function guideLook() {
  const last = guide.x.length - 1;
  /* The eyes never look past the next stop before reaching it, or they would turn towards the way out before seeing the room. */
  const stop = guide.stops[guide.index];
  const mark = stop && stop.kind !== 'pass' ? guide.marks[guide.index] : last;
  const ahead = Math.min(Math.round(guide.s + 2.2 / STEP), Math.max(mark, Math.ceil(guide.s)));
  const x = guide.x[ahead];
  const z = guide.z[ahead];
  const settled = stop && stop.gaze ? stop.gaze.arrive : eye.goalYaw;
  let yaw = Math.hypot(x - walk.x, z - walk.z) > 0.3 ? headingTo(x, z) : settled;
  const rise = groundAt(guide.level[ahead], x, z) - groundAt(walk.level, walk.x, walk.z);
  let pitch = clamp(rise * 0.16 - 0.04, -0.3, 0.3);
  const lean = (toYaw, toPitch, weight) => {
    yaw += shortAngle(toYaw - yaw) * weight;
    pitch += (toPitch - pitch) * weight;
  };
  const toMark = (mark - guide.s) * STEP;
  /* Noticing it sooner: once the next stop's subject is ahead and coming close, the eyes go to it while still walking, rather than staying on the path in front. */
  const subject = stop && stop.kind !== 'pass' ? subjectOf(stop) : null;
  /* Not through a closed door, though: the handle comes first, and the room once the door is open. */
  const doorBetween = guide.crossings.some(({ at }) => at > guide.s && at <= mark);
  if (subject && !doorBetween && toMark >= PRETURN_FROM) {
    const toward = headingTo(subject[0], subject[1]);
    const near = clamp((ANTICIPATE_FROM - Math.hypot(subject[0] - walk.x, subject[1] - walk.z)) / (ANTICIPATE_FROM - ANTICIPATE_FULL), 0, 1);
    const inFront = clamp((1.2 - Math.abs(shortAngle(toward - yaw))) / 0.4, 0, 1);
    if (near * inFront > 0) lean(toward, pitchTo(subject[0], subject[1], floorTop(walk.level) + subject[2]), ANTICIPATE_MOST * near * inFront);
  }
  /* Walking into a stop, the head drifts to where its look round begins, or towards the view it was brought to see, so the stop starts with no turn back. */
  if (stop && stop.kind !== 'pass' && toMark < PRETURN_FROM) {
    const near = easeInOut(clamp(1 - toMark / PRETURN_FROM, 0, 1));
    if (stop.gaze) lean(stop.gaze.arrive + stop.gaze.way * stop.gaze.start, -0.04, near);
    else if (stop.view && stop.view.at) lean(headingTo(stop.view.at[0], stop.view.at[1]), -0.04, near * 0.6);
  }
  /* Glances in passing stay well ahead of the shoulder, never back over it. */
  guide.glances.forEach((glance) => {
    const weight = bump(Math.abs(glance.at - guide.s) * STEP, GLANCE_REACH);
    if (weight > 0 && Math.abs(shortAngle(headingTo(glance.x, glance.z) - yaw)) < 1.2) lean(headingTo(glance.x, glance.z), pitchTo(glance.x, glance.z, floorTop(walk.level) + glance.y), weight * 0.85);
  });
  guide.crossings.forEach(({ door, at }) => {
    const toDoor = (at - guide.s) * STEP;
    /* Only a door on the way to the next stop, never one on the leg after it. */
    if (toDoor < DOOR_LOOK_TO || toDoor > DOOR_LOOK_FROM || at > mark) return;
    const middle = (DOOR_LOOK_FROM + DOOR_LOOK_TO) / 2;
    lean(headingTo(door.handleX, door.handleZ), pitchTo(door.handleX, door.handleZ, floorTop(door.level) + 1.02), bump(Math.abs(toDoor - middle), (DOOR_LOOK_FROM - DOOR_LOOK_TO) / 2));
  });
  eye.goalYaw = turnTo(yaw);
  eye.goalPitch = pitch;
}

/* The one thing a stop is about, as [x, z, height above the floor]: what its faces or looks point at first, a view's target, or the middle of the room at eye level. */
function subjectOf(stop) {
  const { space, view } = stop;
  if (view && view.at) return [view.at[0], view.at[1], view.y ?? 1];
  const first = (space.faces || space.looks || [])[0];
  if (first) return [first.at[0], first.at[1], first.y ?? 1];
  return space.rect ? [(space.rect[0] + space.rect[2]) / 2, (space.rect[1] + space.rect[3]) / 2, EYE_HEIGHT] : null;
}

/* How the view moves at a stop, planned once the route is known, from the route and the room alone, so it works for any model.
   The rules, from watching people show a home:
   - One continuous turn. It starts from the way the walk arrives, passes each thing worth a look in order, slowing for each, and ends facing the way out. It never doubles back.
   - Of the two ways round, it takes the one that sees the most for the least turning. Dropping something worth a look costs more than turning further.
   - If the turn should begin a little to one side, like looking right before sweeping left across a room, the head drifts there while still walking in (see guideLook).
   - Something just past the way out may be looked at, followed by an easy turn back to it. Anything else behind is left out: the journey goes one way.
   - A big room gets a full circle from its middle, then on round to the way out.
   Turns are radians. Turning left is a larger yaw. In a plan, p is how far round the turn has gone, in the plan's direction, from the way in. */
function gazePlan(stop, path, mark, crossings) {
  const { space, level, pose, kind } = stop;
  /* Just through a door, the head is busy with the handle and the step, so it does not also drift aside to take in the room's edge. */
  const throughDoor = crossings.some(({ at }) => at <= mark && (mark - at) * STEP < DOOR_JUST_BEFORE);
  const last = path.x.length - 1;
  const along = (from, to) => Math.atan2(-(path.x[to] - path.x[from]), -(path.z[to] - path.z[from]));
  const before = Math.max(0, mark - Math.round(ARRIVE_FROM / STEP));
  const after = Math.min(last, mark + Math.round(LEAVE_TOWARD / STEP));
  const arrive = mark > before ? along(before, mark) : 0;
  const depart = after > mark ? along(mark, after) : arrive;
  const eyeY = floorTop(level) + EYE_HEIGHT;
  /* What is worth a look: the room's own faces if it has them, which matter most, or its looks. */
  const worth = (space.faces ? space.faces.map((item) => ({ ...item, weight: 1 })) : (space.looks || []).slice(0, MAX_LOOKS).map((item) => ({ ...item, weight: 0.6 })))
    .filter(({ at }) => Math.hypot(at[0] - pose.x, at[1] - pose.z) >= NEAREST_LOOK)
    .map(({ at, y = 1, seconds, weight }) => {
      const dx = at[0] - pose.x;
      const dz = at[1] - pose.z;
      return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(floorTop(level) + y - eyeY, Math.hypot(dx, dz)), slow: SWEEP_SLOW_ZONE / (seconds || ENTER_STEP_SECONDS), weight };
    });
  /* How far to each side of the way in there is open floor to take in, stopping short of a wall close by. */
  const sight = sightFor(floorParts[level]).eyeLevel;
  const reach = kind === 'big' ? BIG_SWEEP : ENTER_SWEEP;
  const clearSide = (side) => {
    let turn = reach;
    while (turn > 0.1 && openReach(sight, pose.x, pose.z, arrive + turn * side) < ENTER_CLEAR_VIEW) turn -= 0.1;
    return turn;
  };
  /* How far past the way in, on the side a turn comes round to last, the eyes already looked while walking in. They look about 2.2 metres ahead along the way. */
  const walkedIn = (way) => {
    let most = 0;
    for (let i = Math.max(0, mark - Math.round(WALKED_IN / STEP)); i < mark - Math.round(0.5 / STEP); i += 1) {
      most = Math.max(most, -way * shortAngle(along(i, Math.min(i + Math.round(2.2 / STEP), mark)) - arrive));
    }
    return most;
  };
  const plans = [1, -1].map((way) => {
    const round = (yaw) => ((way * shortAngle(yaw - arrive)) % TAU + TAU) % TAU;
    const toExit = after > mark ? round(depart) : 0;
    if (kind === 'big') {
      /* Turning a full circle, less the frame's own width and less what of that side was already in view walking in, shows every side. Something worth a look already well inside the frame as the turn starts counts as seen there.
         From there the turn either carries on round to the way out or turns back to it, whichever is less.
         When the way out comes less than half a frame short of that, the turn simply ends there: the sliver it leaves, beside the way in, is not worth turning past the way out and back for. */
      const atStart = (p) => TAU - p <= SEEN_WITHIN;
      const lastWorth = Math.max(0, ...worth.map((item) => round(item.yaw)).filter((p) => !atStart(p)).map((p) => p + 0.1));
      const allSeen = Math.max(TAU - FRAME_WIDTH - walkedIn(way), lastWorth);
      const onward = toExit >= allSeen ? toExit : toExit + TAU;
      let end = onward - allSeen <= allSeen - toExit ? onward : allSeen;
      if (after > mark && end === allSeen && allSeen - toExit <= FRAME_WIDTH / 2 && lastWorth <= toExit) end = toExit;
      const back = end === allSeen && after > mark ? toExit : null;
      const targets = worth.flatMap((item) => {
        const p = round(item.yaw);
        return [atStart(p) ? p - TAU : p, p + TAU].filter((at) => at <= end).map((at) => ({ ...item, p: at }));
      });
      return { way, start: 0, end, back, cost: end + (back === null ? 0 : 2 * (end - back)), targets };
    }
    /* Only a room seen from its doorway gets the small look to one side first. An open space has no doorway, so the turn simply starts where the walk arrives. */
    let start = throughDoor || space.open ? 0 : -Math.min(PRETURN_SCAN, clearSide(-way));
    let end = Math.max(toExit, clearSide(way));
    let dropped = 0;
    const seen = [];
    worth.forEach((item) => {
      const p = round(item.yaw);
      if (p <= end) seen.push({ ...item, p });
      /* Just past where the turn ends, but already well inside the frame there, so seen without turning past the way out and back for it. */
      else if (p - end <= SEEN_WITHIN && p - end < TAU - p) seen.push({ ...item, p });
      /* Already well inside the frame where the turn starts, so seen without first turning back for it. */
      else if (TAU - p <= SEEN_WITHIN) seen.push({ ...item, p: p - TAU });
      else if (TAU - p <= PRETURN_MAX) {
        /* Just to the other side of the way in: start the turn there instead. */
        start = Math.min(start, p - TAU - 0.05);
        seen.push({ ...item, p: p - TAU });
      } else if (p - end <= OVERSHOOT_MAX) {
        end = p + 0.05;
        seen.push({ ...item, p });
      } else dropped += item.weight;
    });
    const back = end > toExit + 0.05 && after > mark ? toExit : null;
    /* Turning the head while still walking in, and turning back after looking past the way out, count double: both are a change of direction. */
    return { way, start, end, back, targets: seen, cost: -2 * start + end + (back === null ? 0 : 2 * (end - back)) + dropped * DROP_COST };
  });
  const best = plans[0].cost <= plans[1].cost ? plans[0] : plans[1];
  return { arrive, ...best };
}

/* What happens on reaching a stop. The body stays still and only the view moves, and each of these ends by itself. */
function startAct(stop) {
  const start = eye.yaw;
  const looks = (stop.space.looks || [])
    .filter((look) => Math.hypot(look.at[0] - walk.x, look.at[1] - walk.z) >= NEAREST_LOOK)
    .slice(0, MAX_LOOKS)
    .map((look) => ({ yaw: headingTo(look.at[0], look.at[1]), pitch: pitchTo(look.at[0], look.at[1], floorTop(stop.level) + (look.y || 1)), seconds: look.seconds || ENTER_STEP_SECONDS }));
  guide.act = { kind: stop.kind, start, time: 0, yaw: stop.pose.yaw };
  if (stop.kind === 'enter' || stop.kind === 'big') {
    showCaption(stop.space.name, stop.space.note);
    /* The plan made with the route. It carries on from wherever the head has got to on the way in, never turning back to a starting point. */
    const { gaze } = stop;
    guide.act.gaze = gaze;
    guide.act.p = gaze.way * shortAngle(eye.yaw - gaze.arrive);
    guide.act.speed = 0;
    /* Anything worth a look that the head already turned well past on the way in is gone back to first: the one turn back allowed, as it has a purpose.
       Something still well inside the frame is not turned back for. The turn sets off slowly from beside it instead. */
    const missed = gaze.targets.filter((target) => target.p < guide.act.p - SEEN_WITHIN).map((target) => target.p);
    guide.act.legs = [...(missed.length ? [Math.min(...missed)] : []), gaze.end, ...(gaze.back === null ? [] : [gaze.back])];
    guide.act.sweepLeg = missed.length ? 1 : 0;
    guide.act.leg = 0;
  }
  if (stop.kind === 'window') {
    const { at, y, label, sunsetLabel, towardSun } = stop.view;
    guide.act.view = stop.view;
    if (towardSun) {
      /* Faces where the sun is, just under the horizon line, so the sky and the street both fill the frame. */
      guide.act.yaw = Math.atan2(-SUN_DIRECTION.x, -SUN_DIRECTION.z);
      guide.act.pitch = -0.035;
    } else {
      guide.act.yaw = headingTo(at[0], at[1]);
      guide.act.pitch = pitchTo(at[0], at[1], floorTop(stop.level) + y);
    }
    const nearSunset = Math.abs(day.hours - day.set) < 0.5;
    if (label) showCaption((nearSunset && sunsetLabel) || label);
  }
  if (stop.kind === 'peek') {
    const { at, y, door: [doorX, doorZ], label } = stop.view;
    const door = entryDoors
      .filter((item) => item.level === stop.level)
      .reduce((best, item) => (!best || Math.hypot(item.x - doorX, item.z - doorZ) < Math.hypot(best.x - doorX, best.z - doorZ) ? item : best), null);
    guide.act.door = door;
    guide.act.yaw = headingTo(at[0], at[1]);
    guide.act.pitch = pitchTo(at[0], at[1], floorTop(stop.level) + y);
    /* The room being looked into has its light on, as a person would switch it on to show it. */
    const shown = spaceAt(stop.level, at[0], at[1]);
    if (shown && shown !== walk.space) setLamps('room', floorParts[stop.level], shown, false);
    if (door) {
      /* The door swings into the room being shown, away from whoever opens it. */
      door.sign = door.freeZ * (at[0] - door.x) - door.freeX * (at[1] - door.z) >= 0 ? 1 : -1;
      guide.act.handleYaw = headingTo(door.handleX, door.handleZ);
      guide.act.handlePitch = pitchTo(door.handleX, door.handleZ, floorTop(stop.level) + 1.02);
    }
    if (label) showCaption(label);
  }
  /* A view is drifted across in the direction the head turns to reach it. */
  if (stop.kind === 'window' || stop.kind === 'peek') guide.act.drift = shortAngle(guide.act.yaw - eye.yaw) >= 0 ? 1 : -1;
}

function stepAct(dt) {
  const act = guide.act;
  act.time += dt;
  if (act.kind === 'enter' || act.kind === 'big') {
    /* The plan's legs in turn: settle at the start if the head is not quite there, the turn itself, then an easy turn back to the way out if it went just past it.
       Speed gathers and eases off smoothly, and drops near anything worth a look so the turn lingers there without stopping. */
    const { arrive, way, targets } = act.gaze;
    const goal = act.legs[act.leg];
    const direction = Math.sign(goal - act.p) || 1;
    const remaining = Math.abs(goal - act.p);
    let wanted = Math.min(PAN_SPEED, Math.sqrt(2 * PAN_EASE * remaining));
    if (act.leg === act.sweepLeg) targets.forEach((target) => { wanted = Math.min(wanted, target.slow + (PAN_SPEED - target.slow) * (1 - bump(Math.abs(target.p - act.p), SWEEP_SLOW_ZONE))); });
    act.speed += clamp(wanted - act.speed, -PAN_EASE * 2 * dt, PAN_EASE * dt);
    act.p += direction * Math.min(act.speed * dt, remaining);
    if (remaining < 0.01 && act.speed < 0.08) {
      act.leg += 1;
      if (act.leg >= act.legs.length) return true;
    }
    eye.goalYaw = turnTo(arrive + way * act.p);
    eye.goalPitch = targets.reduce((pitch, target) => pitch + (target.pitch - pitch) * bump(Math.abs(target.p - act.p), SWEEP_SLOW_ZONE), -0.04);
    return false;
  }
  if (act.kind === 'window') {
    /* Turns into the view and drifts slowly across it once, carrying on the way the head was already turning, never back and forth. */
    const seen = clamp(act.time / (WINDOW_SETTLE + act.view.hold), 0, 1);
    eye.goalYaw = turnTo(act.yaw + act.drift * act.view.pan * (2 * easeInOut(seen) - 1));
    eye.goalPitch = act.pitch;
    return seen >= 1;
  }
  if (act.kind === 'peek') {
    /* The hand goes to the handle first, then the eyes follow the door in and drift once across the room. */
    const atHandle = act.door && act.time < PEEK_HANDLE;
    const seen = clamp((act.time - PEEK_HANDLE) / PEEK_HOLD, 0, 1);
    eye.goalYaw = turnTo(atHandle ? act.handleYaw : act.yaw + act.drift * 0.12 * (2 * easeInOut(seen) - 1));
    eye.goalPitch = atHandle ? act.handlePitch : act.pitch;
    return act.time >= PEEK_HANDLE + PEEK_HOLD;
  }
  return true;
}

/* The progress line is scaled rather than resized, so the page never has to lay itself out again while walking, and a tick only changes as it is passed. */
function paintGuide() {
  const last = Math.max(guide.x.length - 1, 1);
  walkUi.fill.style.transform = `scaleX(${guide.s / last})`;
  guide.ticks.forEach((tick, i) => {
    const done = guide.marks[i] <= guide.s + 1;
    if (tick.done !== done) {
      tick.done = done;
      tick.classList.toggle('done', done);
    }
  });
}

function guideStep(dt) {
  const last = guide.x.length - 1;
  if (guide.playing) {
    if (guide.act) {
      walk.pace *= Math.exp(-dt * 6);
      if (stepAct(dt)) {
        guide.act = null;
        guide.index += 1;
        /* A walk through one floor ends with that floor's last room, rather than carrying on upstairs, and goes back to that floor's plan. */
        if (guide.lastStop !== null && guide.index > guide.lastStop) {
          endGuide();
          exitRoom();
          return;
        }
      }
      placeOnPath();
      paintGuide();
      return;
    }
    /* A place only passed through is not a stop, so the walk does not slow for it. */
    while (guide.stops[guide.index]?.kind === 'pass' && guide.marks[guide.index] <= guide.s) guide.index += 1;
    let nextStop = guide.index;
    while (guide.stops[nextStop]?.kind === 'pass') nextStop += 1;
    const stopMark = nextStop < guide.marks.length ? guide.marks[nextStop] : null;
    const toStop = stopMark === null ? Infinity : (stopMark - guide.s) * STEP;
    if (stopMark !== null && toStop < 0.08) {
      guide.index = nextStop;
      startAct(guide.stops[guide.index]);
      return;
    }
    const inShaft = walk.z < SHAFT.south && walk.z > SHAFT.north && walk.x > SHAFT.west - 0.4 && walk.x < SHAFT.east;
    const atDoor = guide.crossings.some(({ at }) => {
      const toDoor = (at - guide.s) * STEP;
      return toDoor > -0.4 && toDoor < DOOR_LOOK_FROM;
    });
    /* A person slows for a door without stopping at it, and settles into each stop. Feet follow the eyes: leaving a view, the walk only gathers pace once the head has turned to the way ahead. */
    const aheadAt = Math.min(Math.round(guide.s + 1.5 / STEP), last);
    const leaving = guide.index > 0 && (guide.s - guide.marks[guide.index - 1]) * STEP < SET_OFF;
    const offPath = leaving && aheadAt > guide.s + 2 ? Math.abs(shortAngle(eye.yaw - Math.atan2(-(guide.x[aheadAt] - walk.x), -(guide.z[aheadAt] - walk.z)))) : 0;
    const facing = clamp(1 - (offPath - 0.6) / 1, 0.15, 1);
    const wanted = Math.min(inShaft ? CRUISE_STAIRS : CRUISE, atDoor ? CRUISE_AT_DOOR : CRUISE, Math.max(toStop * 1.1, 0.25)) * facing;
    walk.pace += (wanted - walk.pace) * (1 - Math.exp(-dt * 3));
    /* Easing into a stop, never arriving at speed and halting. */
    if (stopMark !== null) walk.pace = Math.min(walk.pace, Math.sqrt(2 * ARRIVE_EASE * Math.max(toStop, 0)) + 0.04);
    guide.s = Math.min(guide.s + (walk.pace * dt) / STEP, stopMark === null ? last : stopMark);
    if (stopMark === null && (last - guide.s) * STEP < 0.3) {
      finishGuide();
      return;
    }
  } else walk.pace *= Math.exp(-dt * 6);
  placeOnPath();
  /* Paused in the middle of a look, the view stays where it was looking. */
  if (!guide.act) guideLook();
  paintGuide();
}

function syncGuideIndex() {
  guide.index = guide.marks.findIndex((mark) => mark >= guide.s);
  if (guide.index < 0) guide.index = guide.stops.length;
  guide.act = null;
}

/* Moves on from whatever the walk is doing to the next stop, for anyone who does not want to wait. */
function guideNext() {
  if (filmControls) {
    filmControls.next();
    return;
  }
  if (!guide.active) return;
  guide.act = null;
  if (guide.index >= guide.marks.length) return;
  if ((guide.marks[guide.index] - guide.s) * STEP < 0.3) guide.index += 1;
  if (guide.index >= guide.marks.length) {
    guide.s = guide.x.length - 1;
    return;
  }
  guide.s = Math.max(guide.s, guide.marks[guide.index] - Math.round(1.5 / STEP));
}
byId('tour-next').addEventListener('click', guideNext);

/* Goes back to the room before this one. It dips to dark and starts that room again, because walking a route backwards would look wrong. */
async function guidePrevious() {
  if (filmControls) {
    filmControls.previous();
    return;
  }
  if (!guide.active || guide.turningBack) return;
  guide.turningBack = true;
  let index = Math.min(guide.index, guide.stops.length) - 1;
  while (index > 0 && guide.stops[index].kind === 'pass') index -= 1;
  index = Math.max(index, 0);
  await fade(true);
  guide.act = null;
  guide.index = index;
  guide.s = Math.max(0, guide.marks[index] - Math.round(1.5 / STEP));
  walk.pace = 0;
  placeOnPath();
  const ahead = Math.min(Math.round(guide.s + 2.2 / STEP), guide.x.length - 1);
  eye.yaw = eye.goalYaw = headingTo(guide.x[ahead], guide.z[ahead]);
  await fade(false);
  guide.turningBack = false;
}
byId('tour-previous').addEventListener('click', guidePrevious);

function beginGuide(level, plan = guidePlan()) {
  const whole = !floorParts.some((floor) => floor.custom);
  Object.assign(guide, plan, { active: true, playing: true, index: 0, s: 0, act: null, chapters: new Set(), whole, lastStop: null });
  closeGuide();
  hideEndCard();
  walkUi.info.hidden = true;
  walkUi.caption.classList.remove('on');
  /* A floor the walk does not visit gets the whole walk. */
  if (level !== null && level !== undefined && guide.level.indexOf(level) >= 0) {
    const first = guide.level.indexOf(level);
    if (first > 0) guide.s = first;
    syncGuideIndex();
    if (whole) guide.lastStop = guide.stops.reduce((last, stop, index) => (stop.level === level ? index : last), null);
  }
  /* The sun stays where the visitor left it for the whole walk. */
  if (whole) {
    const startLevel = guide.level[Math.round(guide.s)] ?? 0;
    guide.chapters.add(startLevel);
    showChapter(floorChapter(startLevel));
  }
  walk.route = null;
  walk.keys.clear();
  walk.pace = 0;
  walkUi.hint.hidden = true;
  ui.roomTabs.hidden = true;
  walkUi.bar.hidden = false;
  walkUi.toggle.textContent = 'Pause';
  walkUi.track.querySelectorAll('.tour-stop').forEach((tick) => tick.remove());
  guide.ticks = guide.marks.map((mark) => {
    const tick = Object.assign(document.createElement('span'), { className: 'tour-stop' });
    tick.style.left = `${(mark / Math.max(guide.x.length - 1, 1)) * 100}%`;
    walkUi.track.append(tick);
    return tick;
  });
  /* Each door's crossings, gathered once, so deciding whether a door is open costs nothing per frame. */
  guide.byDoor = new Map(entryDoors.map((door) => [door, guide.crossings.filter((crossing) => crossing.door === door)]));
  placeOnPath();
  const ahead = Math.min(Math.round(guide.s + 3 / STEP), guide.x.length - 1);
  eye.yaw = eye.goalYaw = headingTo(guide.x[ahead], guide.z[ahead]);
  walk.y = groundAt(walk.level, walk.x, walk.z) + flightHeight();
  paintGuide();
}

function endGuide() {
  guide.active = guide.playing = false;
  guide.act = null;
  walkUi.bar.hidden = true;
  walkUi.info.hidden = false;
  ui.roomTabs.hidden = false;
  walk.velocityX = walk.velocityZ = 0;
  const grid = gridFor(floorParts[walk.level]);
  if (!canStand(grid, walk.x, walk.z)) {
    const spot = nearestOpen(grid, walk.x, walk.z);
    if (spot) [walk.x, walk.z] = spot;
  }
  showHint();
}

/* The whole-home flight ends by lifting off the roof terrace and pulling back to the street view. */
async function flyOut() {
  if (state.busy) return;
  guide.playing = false;
  /* A walk that ends indoors, like at the foot of the stair, cannot fly out through the walls, so it dips to dark and comes back on the street view. */
  if (walk.space && !walk.space.open) {
    state.busy = true;
    await fade(true);
    const hero = heroPose();
    stopWalking();
    setMode('moving');
    controls.enabled = false;
    floorParts.forEach((item) => {
      item.ceiling.visible = false;
      item.clear = 0;
      paintGlass(item);
    });
    setLamps('outside');
    blendLook('outside', 0);
    camera.rotation.z = 0;
    camera.fov = outsideFov();
    camera.position.copy(hero.position);
    camera.lookAt(hero.target);
    camera.updateProjectionMatrix();
    state.floor = null;
    controls.target.copy(hero.target);
    setMode('building');
    useControls('building');
    renderer.render(scene, camera);
    await fade(false);
    state.busy = false;
    return;
  }
  state.busy = true;
  const start = camera.position.clone();
  /* Far off along the view, so rising keeps the horizon in frame instead of tipping down. */
  const lookStart = new THREE.Vector3(start.x - Math.sin(eye.yaw) * 30, start.y + 1.5, start.z - Math.cos(eye.yaw) * 30);
  const hero = heroPose();
  stopWalking();
  setMode('moving');
  controls.enabled = false;
  floorParts.forEach((item) => { item.ceiling.visible = false; });
  setLamps('outside');
  /* From the roof: straight up over the parapet with the view held, then out over the street and round to the street view, turning back to the house on the way.
     From the ground, where a pergola may be overhead: out into the street at eye level first, then back to the street view, never rising through anything. */
  const fromRoof = start.y > floorTop(1);
  const path = new THREE.CatmullRomCurve3(fromRoof
    ? [start, new THREE.Vector3(start.x + 0.4, start.y + 4, start.z + 1.5), new THREE.Vector3(start.x + 5, start.y + 9, start.z + 12), new THREE.Vector3((start.x + hero.position.x) / 2 + 6, (start.y + hero.position.y) / 2 + 5, (start.z + hero.position.z) / 2 + 10), hero.position.clone()]
    : [start, new THREE.Vector3(start.x, start.y, FLY_OUT_STREET), new THREE.Vector3(start.x + (hero.position.x - start.x) * 0.6, start.y + (hero.position.y - start.y) * 0.6, (FLY_OUT_STREET + hero.position.z) / 2), hero.position.clone()], false, 'centripetal');
  const look = new THREE.Vector3();
  const fovFrom = camera.fov;
  const fovTo = outsideFov();
  camera.rotation.z = 0;
  await Promise.all([
    blendLook('outside', 2400),
    tween(5200, (t) => {
      path.getPoint(t, camera.position);
      look.lerpVectors(lookStart, hero.target, easeInOut(clamp((t - 0.22) / 0.66, 0, 1)));
      camera.lookAt(look);
      camera.fov = fovFrom + (fovTo - fovFrom) * t;
      camera.updateProjectionMatrix();
      floorParts.forEach((item) => {
        item.clear = 1 - t;
        paintGlass(item);
      });
    }, (t) => t * t * (3 - 2 * t)),
  ]);
  state.floor = null;
  controls.target.copy(hero.target);
  setMode('building');
  useControls('building');
  state.busy = false;
}

const endUi = { card: byId('end-card'), line: byId('end-line') };
endUi.line.textContent = SITE.summary || '';
byId('end-name').textContent = SITE.name;

function hideEndCard() {
  endUi.card.hidden = true;
  appEl.classList.remove('ending');
}

/* After the whole walk, the home's name and what to do next, where the view settles on the house. */
function showEndCard() {
  endUi.card.hidden = false;
  appEl.classList.add('ending');
  byId('end-visit').focus({ preventScroll: true });
}

byId('end-visit').addEventListener('click', () => {
  hideEndCard();
  bookVisit();
});
byId('end-again').addEventListener('click', () => {
  hideEndCard();
  startGuide();
});
byId('end-plans').addEventListener('click', () => {
  hideEndCard();
  enterFloor(0);
});
byId('end-close').addEventListener('click', hideEndCard);
canvas.addEventListener('pointerdown', hideEndCard);
/* Going anywhere else, by the menu or a floor number, puts it away too. */
frameHooks.add(() => {
  if (!endUi.card.hidden && state.mode !== 'building') hideEndCard();
});

async function finishGuide() {
  if (floorParts.some((floor) => floor.custom)) {
    endGuide();
    return;
  }
  const whole = guide.whole;
  await flyOut();
  if (whole) showEndCard();
}

/* The page opens with a drop from the sky to the three-quarter view, then one turn round the house that comes down to eye level in the street, with the whole house in view.
   The walkthrough, only when asked for, is one downward spiral from wherever the view is that tightens until it reaches the street straight out from the front door, where the walk takes over on the move.
   Lengths are in seconds and heights in metres. round is the opening turn: it holds near roundHeight, over the neighbours' roofs, until roundLow of the turn is done, and comes down over the open street.
   It turns westward at the end, so it comes along the street to the parking court. indoorsFrom is how far through the spiral the indoor light starts coming in. */
const FLIGHT = { sky: 5, skyTurn: 1.9, skyHeight: 320, skyBack: 150, round: 14, roundHeight: 19, roundLow: 0.75, spiral: 12, spiralShortest: 6, speedingUp: 0.06, slowing: 0.15, indoorsFrom: 0.4, overRoofs: 8 };
const flightSkip = byId('flight-skip');

/* Runs a camera move frame by frame, with a way to skip it. Answers true if it was skipped. */
function runFlight(total, skipLabel, onFrame) {
  return new Promise((resolve) => {
    const started = performance.now();
    let running = true;
    const finish = (skipped) => {
      running = false;
      flightSkip.hidden = true;
      flightSkip.onclick = null;
      resolve(skipped);
    };
    flightSkip.textContent = skipLabel;
    flightSkip.hidden = false;
    flightSkip.onclick = () => finish(true);
    (function step(now) {
      if (!running) return;
      /* A frame's timestamp can fall just before the moment the flight began. */
      const seconds = clamp((now - started) / 1000, 0, total);
      onFrame(seconds);
      requestRender();
      if (seconds >= total) finish(false);
      else requestAnimationFrame(step);
    }(started));
  });
}

function skyPose(seconds, hero, angle, radius, position) {
  const t = 1 - (1 - seconds / FLIGHT.sky) ** 3;
  const turned = angle + FLIGHT.skyTurn * (1 - t);
  const back = FLIGHT.skyBack + (radius - FLIGHT.skyBack) * t;
  position.set(hero.target.x + Math.sin(turned) * back, FLIGHT.skyHeight + (hero.position.y - FLIGHT.skyHeight) * t, hero.target.z + Math.cos(turned) * back);
}

/* A shortcut for trying one part of the walk: ?stop=Living jumps to that stop with no opening, ?kind=window picks its window stop, and ?stop=plans goes straight to the floor plans. */
const startAt = new URLSearchParams(location.search);

function jumpToStop(name, kind) {
  controls.enabled = false;
  goInside(floorParts[0], { eye: SITE.arrival, look: [SITE.arrival[0], 6] });
  setMode('room');
  beginGuide(null);
  const index = guide.stops.findIndex((stop) => stop.space.name.toLowerCase() === name.toLowerCase() && (!kind || stop.kind === kind));
  if (index < 0) return;
  guide.index = index;
  guide.s = Math.max(0, guide.marks[index] - Math.round(3 / STEP));
  placeOnPath();
  const ahead = Math.min(Math.round(guide.s + 2.2 / STEP), guide.x.length - 1);
  eye.yaw = eye.goalYaw = headingTo(guide.x[ahead], guide.z[ahead]);
  if (guide.level[Math.round(guide.s)] !== walk.level) setWalkLevel(guide.level[Math.round(guide.s)]);
}

/* Holds the first view until the page is ready, so the opening does not start on a half-loaded neighbourhood. */
async function prepareOpening() {
  await Promise.race([surroundingsReady, wait(4000)]);
  if (reduceMotion || startAt.has('stop') || startAt.has('film')) return;
  state.busy = true;
  setMode('moving');
  controls.enabled = false;
  const hero = heroPose();
  dropStraight(0, hero, camera.position);
  camera.lookAt(hero.target);
  requestRender();
}

/* The opening (2026-11-17, owner): a straight drop from the sky to the front of the house at eye level, a moment there, then a lift into an orbit round the whole home that keeps going on its own; the visitor can drag it round at any time, and it carries on a few seconds after they let go.
   ORBIT: centre [x, y, z] the point it circles; reach how far out (metres, along the ground) on a wide screen (narrow screens go further out to fit the house); rise the camera's height above the centre; seconds for one turn round; hold the seconds at eye level before the lift; lift the seconds the lift takes, gathering speed into the orbit; resume the seconds after a drag before it carries on, and ease the seconds it takes to get back up to speed. */
/* centre: the middle of the home (HOME_CENTRE, building.js), so it stays in the middle of the screen all the way round (2026-11-19, owner: "make sure the home is always centred on the screen"); it was (0, 4, -0.5), a metre to one side and a metre low. */
const ORBIT = { centre: HOME_CENTRE.clone(), reach: 44, rise: 10.5, seconds: 55, hold: 1.2, lift: 6, resume: 4, ease: 2 };
const orbitReach = () => ORBIT.reach * (wideView() ? 1 : 1.9);
const orbitRise = () => ORBIT.rise * (wideView() ? 1 : 1.9);
/* A place on the orbit, on the side of the home that faces a point (the street view, by default): the house views come back here, with the home in the middle of the screen, instead of to the street view, which turned round a point at the front door so the home swung off to one side when dragged (2026-11-19). */
function orbitPose(toward = heroPose().position) {
  const c = ORBIT.centre;
  const angle = Math.atan2(toward.x - c.x, toward.z - c.z);
  return { position: new THREE.Vector3(c.x + Math.sin(angle) * orbitReach(), c.y + orbitRise(), c.z + Math.cos(angle) * orbitReach()), target: c.clone() };
}
/* Turning speed, radians a second; the angle (atan2 of x and z round the centre) goes down as it turns. */
const orbitSpeed = () => (2 * Math.PI) / ORBIT.seconds;
const orbitState = { on: false, pausedUntil: 0, speed: 0, last: 0 };

/* From high above the street, well back from the house, forward and down to the eye-level view of the front, looking at the house all the way; fast at first, coming to rest at the bottom (2026-11-19, owner: "make the camera start further away from the house so it moves more forward"; the straight drop also came down right beside the villa across the street and through the street trees).
   The way down, surveyed against the model: the villa across the street stands at x 0 to 3, z 32 to 47 (9.7 m), a row of street trees at x 5 to 9, z 34 to 36 (5.6 m) right behind the street view, more trees at z 44 to 46 (4 m), and the next row of houses from z 62 (8 m). So it comes in along the open street at x 6 to 10. The street tree right behind the street view leans over it (its crown 4 to 6 m up reaches z 33), so the sweep is still about 10 m up 3 m back and 6 m up 1 m back, over the crowns, and comes down just in front of them, where the air is clear from the treetops to eye level. */
/* One sweep (2026-11-19, owner: "keep the one sweep movement"): a single smooth curve, coming in and down together, steepening as it nears the ground. The height above the street view goes as the distance back to the power of DROP_SWEEP.bend (under 1, so it stays up over the trees and comes down steeply just in front of them), from DROP_SWEEP.height up and DROP_SWEEP.back metres back, toward DROP_SWEEP.from. */
const DROP_SWEEP = { from: [10, 150], back: 118, height: 60, bend: 0.55 };
let dropCurve = null;
function dropSweepCurve(hero) {
  const end = hero.position;
  const dir = new THREE.Vector3(DROP_SWEEP.from[0] - end.x, 0, DROP_SWEEP.from[1] - end.z).normalize();
  const points = [];
  for (let k = 0; k <= 48; k += 1) {
    const d = DROP_SWEEP.back * (1 - k / 48) ** 2;
    points.push(end.clone().addScaledVector(dir, d).setY(end.y + DROP_SWEEP.height * (d / DROP_SWEEP.back) ** DROP_SWEEP.bend));
  }
  return new THREE.CatmullRomCurve3(points, false, 'centripetal');
}
function dropStraight(seconds, hero, position) {
  const t = 1 - (1 - Math.min(seconds / FLIGHT.sky, 1)) ** 3;
  /* Narrow screens stand further out in the street (heroPose), where this way doesn't fit: they keep the straight drop. */
  if (!wideView()) {
    position.copy(hero.position);
    position.y = FLIGHT.skyHeight + (hero.position.y - FLIGHT.skyHeight) * t;
    return;
  }
  if (!dropCurve) dropCurve = dropSweepCurve(hero);
  dropCurve.getPointAt(t, position);
}

/* The lift: from the eye-level view up and out into the orbit, turning from rest up to the orbit's own speed, so the orbit carries straight on from it. */
function liftPose(seconds, hero, position, look) {
  const T = ORBIT.lift;
  const s = Math.min(seconds, T);
  const c = ORBIT.centre;
  const angle0 = Math.atan2(hero.position.x - c.x, hero.position.z - c.z);
  const reach0 = Math.hypot(hero.position.x - c.x, hero.position.z - c.z);
  /* Speed grows evenly from nothing to the orbit's speed over the lift. */
  const angle = angle0 - (orbitSpeed() * s * s) / (2 * T);
  /* It climbs first and moves out after, so it clears the street tree just behind the eye-level spot (x 7.3, z 34.4, 5.3 m high) before going out over it. */
  const up = THREE.MathUtils.smootherstep(s / T, 0, 0.6);
  const out = THREE.MathUtils.smootherstep(s / T, 0.2, 1);
  const reach = reach0 + (orbitReach() - reach0) * out;
  position.set(c.x + Math.sin(angle) * reach, hero.position.y + (c.y + orbitRise() - hero.position.y) * up, c.z + Math.cos(angle) * reach);
  look.lerpVectors(hero.target, c, THREE.MathUtils.smootherstep(s / T, 0, 1));
}

/* The orbit going on by itself in the house view, at a steady speed that does not depend on the frame rate. A drag stops it; it eases back up to speed once the visitor has let go for a few seconds. */
function startOrbit(atSpeed = true) {
  orbitState.on = true;
  orbitState.pausedUntil = 0;
  orbitState.speed = atSpeed ? orbitSpeed() : 0;
  orbitState.last = performance.now();
}
controls.addEventListener('start', () => { orbitState.pausedUntil = Infinity; orbitState.speed = 0; });
controls.addEventListener('end', () => { orbitState.pausedUntil = performance.now() + ORBIT.resume * 1000; });
/* Round the orbit the view keeps one height and one angle down onto the house, turned or dragged (2026-11-18, owner: "make the orbit around the house in one angle, no up and down"): a drag only turns it round. */
const orbitTilt = () => Math.atan2(orbitReach(), orbitRise());
const inOrbit = () => state.mode === 'building' && controls.target.distanceTo(ORBIT.centre) < 0.5;
frameHooks.add((now) => {
  const dt = Math.min((now - orbitState.last) / 1000, 0.1);
  orbitState.last = now;
  if (inOrbit()) controls.minPolarAngle = controls.maxPolarAngle = orbitTilt();
  if (!orbitState.on || state.mode !== 'building' || !controls.enabled || now < orbitState.pausedUntil) return;
  /* Only round the orbit's own centre: after the tour the house view is back in the street, and it stays still there. */
  if (!inOrbit()) return;
  orbitState.speed = Math.min(orbitState.speed + (orbitSpeed() / ORBIT.ease) * dt, orbitSpeed());
  camera.position.sub(controls.target).applyAxisAngle(camera.up, -orbitState.speed * dt).add(controls.target);
  camera.lookAt(controls.target);
  requestRender();
});

/* The home kept in the middle of the screen all the way round the orbit (2026-11-19, owner: "make sure the home is always centred on the screen ... the orbit should go around the whole home"). The orbit turns round the middle of the home, but the home is long (30 m) and seen in perspective, so its near end looms larger: seen end on it sat low on the screen with its near end at the bottom edge, and seen corner-on it sat off to one side. So for each angle round the orbit the picture of the home (its walls, floors and roof, sampled) is worked out once, and the view is slid on the screen (view.shiftX/Y, a shift of the picture only, the camera itself unmoved) by however far the middle of that picture is from the middle of the screen. The slide eases in and out (about a third of a second), so it never jumps on arriving in the orbit or leaving it, and away from the orbit (the tour, the plans) it goes back to nothing. Worked out again when the screen's shape changes. */
/* lead: during the lift into the orbit, how much of the orbit's slide is already on (0 to 1), so it is fully in place when the orbit takes over. */
const orbitCentring = { key: '', table: null, x: 0, y: 0, last: 0, lead: 0 };
const ORBIT_CENTRING_STEPS = 72;
function orbitCentreTable() {
  const key = `${view.width}x${view.height}|${orbitReach().toFixed(2)}|${orbitRise().toFixed(2)}|${camera.fov.toFixed(2)}|${ORBIT.centre.toArray().join(',')}`;
  if (orbitCentring.key === key) return orbitCentring.table;
  const points = [];
  const v = new THREE.Vector3();
  const take = (item) => {
    if (!item.isMesh || !item.material || item.material.visible === false) return;
    const position = item.geometry.attributes.position;
    const step = Math.max(1, Math.floor(position.count / 120));
    for (let i = 0; i < position.count; i += step) points.push(v.fromBufferAttribute(position, i).applyMatrix4(item.matrixWorld).clone());
  };
  floorParts.forEach((floor) => [floor.walls, floor.slab].forEach((group) => group.traverse(take)));
  roofRoot.traverse(take);
  /* Not loaded yet: nothing to centre, and nothing kept, so it is worked out once the house is in. */
  if (points.length < 50) return null;
  const c = ORBIT.centre;
  const cam = new THREE.PerspectiveCamera(camera.fov, view.width / view.height, 0.1, 1000);
  const q = new THREE.Vector3();
  const table = [];
  for (let k = 0; k < ORBIT_CENTRING_STEPS; k += 1) {
    const angle = (k / ORBIT_CENTRING_STEPS) * Math.PI * 2;
    cam.position.set(c.x + Math.sin(angle) * orbitReach(), c.y + orbitRise(), c.z + Math.cos(angle) * orbitReach());
    cam.lookAt(c);
    cam.updateMatrixWorld();
    let x0 = Infinity;
    let x1 = -Infinity;
    let y0 = Infinity;
    let y1 = -Infinity;
    points.forEach((p) => {
      q.copy(p).project(cam);
      x0 = Math.min(x0, q.x);
      x1 = Math.max(x1, q.x);
      y0 = Math.min(y0, q.y);
      y1 = Math.max(y1, q.y);
    });
    /* In pixels: how far right of and below the middle of the screen the middle of the home's picture is. */
    table.push([((x0 + x1) / 4) * view.width, (-(y0 + y1) / 4) * view.height]);
  }
  orbitCentring.key = key;
  orbitCentring.table = table;
  return table;
}
frameHooks.add((now) => {
  const dt = Math.min((now - orbitCentring.last) / 1000, 0.1);
  orbitCentring.last = now;
  let wantX = 0;
  let wantY = 0;
  const lead = inOrbit() ? 1 : orbitCentring.lead;
  if (lead > 0) {
    const table = orbitCentreTable();
    if (table) {
      const c = ORBIT.centre;
      const turn = (Math.atan2(camera.position.x - c.x, camera.position.z - c.z) / (Math.PI * 2) + 1) % 1;
      const at = turn * ORBIT_CENTRING_STEPS;
      const k = Math.floor(at) % ORBIT_CENTRING_STEPS;
      const f = at - Math.floor(at);
      const [ax, ay] = table[k];
      const [bx, by] = table[(k + 1) % ORBIT_CENTRING_STEPS];
      wantX = (ax + (bx - ax) * f) * lead;
      wantY = (ay + (by - ay) * f) * lead;
    }
  }
  const ease = 1 - Math.exp(-dt * 3);
  orbitCentring.x += (wantX - orbitCentring.x) * ease;
  orbitCentring.y += (wantY - orbitCentring.y) * ease;
  if (Math.abs(orbitCentring.x) < 0.05 && Math.abs(orbitCentring.y) < 0.05 && !wantX && !wantY) {
    orbitCentring.x = 0;
    orbitCentring.y = 0;
  }
  if (Math.abs(view.shiftX - orbitCentring.x) > 0.02 || Math.abs(view.shiftY - orbitCentring.y) > 0.02) {
    view.shiftX = orbitCentring.x;
    view.shiftY = orbitCentring.y;
    applyView();
  }
});

const dropPose = () => ({ position: wideView() ? DROP.position : DROP.position.clone().multiplyScalar(1.35), target: DROP.target });

/* The opening turn: once round the house from the three-quarter view, down to the street. */
function roundPose(seconds, from, to, position, look) {
  const mix = (a, b, t) => a + (b - a) * t;
  const angleOf = (pose) => Math.atan2(pose.position.x - pose.target.x, pose.position.z - pose.target.z);
  const reachOf = (pose) => Math.hypot(pose.position.x - pose.target.x, pose.position.z - pose.target.z);
  const share = turnShare(seconds / FLIGHT.round);
  const turn = Math.PI * 2 + shortAngle(angleOf(from) - angleOf(to));
  const angle = angleOf(to) + turn * (1 - share);
  const reach = mix(reachOf(from), reachOf(to), share);
  const high = mix(from.position.y, FLIGHT.roundHeight, Math.min(share / FLIGHT.roundLow, 1));
  const height = mix(high, to.position.y, easeInOut(clamp((share - FLIGHT.roundLow) / (1 - FLIGHT.roundLow), 0, 1)));
  look.lerpVectors(from.target, to.target, share);
  position.set(look.x + Math.sin(angle) * reach, height, look.z + Math.cos(angle) * reach);
}

async function startOpening() {
  const hero = heroPose();
  /* The old guided walk is gone (2026-11-06, owner), so ?stop=<room> now opens the money-shot tour, like ?tour. */
  const stopName = startAt.get('stop');
  if (stopName && stopName !== 'plans') startAt.set('tour', startAt.get('tour') || 'hall');
  if (stopName === 'plans') {
    await enterFloor(0);
    return;
  }
  /* The film editor (?film=edit) and ?tour start straight in the street view, with no opening and no orbit. */
  if (!reduceMotion && !startAt.has('film') && !startAt.has('tour')) {
    const look = new THREE.Vector3();
    let skipped = await runFlight(FLIGHT.sky, 'Skip to the house', (seconds) => {
      dropStraight(seconds, hero, camera.position);
      camera.lookAt(hero.target);
    });
    /* The stutter between the drop and the orbit (2026-11-23, owner): the table that keeps the home centred in the orbit (orbitCentreTable, tens of thousands of points projected) was worked out on the first frame of the orbit, stalling it, and then the slide that centres the home started from nothing with a jolt. Now the table is worked out here, while the camera stands still at eye level, and the slide comes in gradually over the lift (orbitCentring.lead), so the orbit takes over with it already in place. */
    orbitCentreTable();
    if (!skipped) skipped = await runFlight(ORBIT.hold, 'Skip to the house', () => {});
    if (!skipped) {
      skipped = await runFlight(ORBIT.lift, 'Skip to the house', (seconds) => {
        liftPose(seconds, hero, camera.position, look);
        camera.lookAt(look);
        orbitCentring.lead = THREE.MathUtils.smootherstep(seconds / ORBIT.lift, 0, 1);
      });
    }
    /* Skipped or not, it ends at the orbit's start and turns from there. */
    liftPose(ORBIT.lift, hero, camera.position, look);
    controls.target.copy(ORBIT.centre);
    camera.lookAt(ORBIT.centre);
    setMode('building');
    useControls('building');
    orbitCentring.lead = 0;
    startOrbit(!skipped);
    state.busy = false;
    return;
  }
  /* It settles in the street with the whole house in view. The floor plans and both walks start from here. */
  camera.position.copy(hero.position);
  controls.target.copy(hero.target);
  camera.lookAt(hero.target);
  setMode('building');
  useControls('building');
  state.busy = false;
  if (startAt.get('film') === 'edit') openFilmEditor();
  /* ?tour=kitchen opens the ground floor tour standing at that stop, with no opening (for trying a stop or a move). */
  if (startAt.has('tour')) startGuide({ atEntrance: true });
}

/* Share of the turn done by u, 0 to 1: speeds up gently, holds steady, then slows into the stop. */
function turnShare(u) {
  const { speedingUp: a, slowing: b } = FLIGHT;
  const whole = 1 - a / 2 - b / 2;
  if (u < a) return (u * u) / (2 * a) / whole;
  if (u > 1 - b) return (1 - ((1 - u) * (1 - u)) / (2 * b) - a / 2 - b / 2) / whole;
  return (u - a / 2) / whole;
}

function flightPose(seconds, from, to, position, look) {
  const mix = (a, b, t) => a + (b - a) * t;
  if (seconds >= from.spiral) {
    position.copy(to.court);
    look.copy(to.courtLook);
    return;
  }
  const u = seconds / from.spiral;
  const angle = to.angle + from.turn * (1 - turnShare(u));
  /* Height and distance fall together for the whole turn, slowly at first, so it stays a spiral and never circles and then drops.
     Height and the view settle at the end, but distance is still closing on the door at from.arrive, so the walk takes over on the move rather than from a halt. */
  const fall = u * u * (3 - 2 * u);
  const reach = u * u * (3 - from.arrive + (from.arrive - 2) * u);
  const radius = mix(from.radius, to.radius, reach);
  /* A long way round from street level rises over the neighbours' roofs in the middle of the turn. */
  position.set(Math.sin(angle) * radius, mix(from.height, to.court.y, fall) + from.lift * Math.sin(Math.PI * u) ** 2, Math.cos(angle) * radius);
  look.lerpVectors(from.target, to.courtLook, fall * fall);
}

/* The door in from the street: the entry door nearest where the walk starts. */
const frontDoor = () => entryDoors.filter((door) => door.level === 0).reduce((best, door) => (Math.hypot(door.x - SITE.arrival[0], door.z - SITE.arrival[1]) < Math.hypot(best.x - SITE.arrival[0], best.z - SITE.arrival[1]) ? door : best));

function flyToPorch() {
  const [x, z] = SITE.arrival;
  const [spotX, spotZ] = nearestOpen(gridFor(floorParts[0]), x, z) || SITE.arrival;
  walk.level = 0;
  walk.x = spotX;
  walk.z = spotZ;
  const eyeHeight = groundAt(0, spotX, spotZ) + flightHeight();
  /* It stops straight out from the front door, as far back as the street lens needs to show the door the size the walking lens shows it from where the walk starts, looking at the point of the door the walk will look at.
     So when the walk takes over with the wider lens, nearer the door, the door stays just where it was on screen. */
  const doorZ = frontDoor().z;
  const near = spotZ - doorZ;
  const halfHeight = (fov) => Math.tan(THREE.MathUtils.degToRad(fov / 2));
  const courtX = spotX;
  const courtZ = doorZ + (near * halfHeight(insideFov())) / halfHeight(camera.fov);
  /* It starts from wherever the visitor has turned the view to and takes the shorter way round, so the further it has to turn, the longer it takes. */
  const startAngle = Math.atan2(camera.position.x, camera.position.z);
  const endAngle = Math.atan2(courtX, courtZ);
  const turn = shortAngle(startAngle - endAngle);
  const spiral = FLIGHT.spiralShortest + (FLIGHT.spiral - FLIGHT.spiralShortest) * (Math.abs(turn) / Math.PI);
  const lift = clamp((Math.abs(turn) - 1) / 1, 0, 1) * Math.max(FLIGHT.overRoofs, FLIGHT.roundHeight - camera.position.y);
  /* It reaches the door at the speed that makes the door grow on screen as fast as the walk then makes it grow, at its walking pace, with the wider lens from nearer in. */
  const radius = Math.hypot(camera.position.x, camera.position.z);
  const handOff = (CRUISE * (courtZ - doorZ)) / near;
  const arrive = clamp((handOff * spiral) / Math.max(radius - Math.hypot(courtX, courtZ), 1e-3), 0, 3);
  const from = { radius, height: camera.position.y, target: controls.target.clone(), turn, spiral, lift, arrive };
  const to = {
    angle: Math.atan2(courtX, courtZ), radius: Math.hypot(courtX, courtZ),
    court: new THREE.Vector3(courtX, eyeHeight, courtZ), courtLook: new THREE.Vector3(spotX, eyeHeight + near * Math.tan(STOP_PITCH), doorZ),
  };
  const total = spiral;
  const indoorsAt = spiral * FLIGHT.indoorsFrom;
  const look = new THREE.Vector3();
  let lowering = null;
  camera.rotation.z = 0;
  /* The lens stays as it is for the whole flight. The wider indoor lens comes in as the walk takes over in front of the door. */
  return runFlight(total, 'Skip to the door', (seconds) => {
    flightPose(seconds, from, to, camera.position, look);
    camera.lookAt(look);
    /* The indoor look, clear glass and the light in the hall come in on the way down and are all in as the spiral ends, so nothing changes as the walk takes over or on going in. */
    const t = THREE.MathUtils.smoothstep(seconds, indoorsAt, spiral);
    if (t <= 0) return;
    if (!lowering) {
      /* The ceilings go in first, while the glass is still dark, so they never show doing it. */
      floorParts.forEach((item) => { item.ceiling.visible = true; });
      const before = { look: { ...lookNow }, lamp: lamps[0].position.clone(), base: lamps[0].base };
      setLamps('room', floorParts[0], frontHall(), false);
      lowering = { ...before, hallBase: lamps[0].base };
    }
    lamps[0].position.lerpVectors(lowering.lamp, lamps[0].goal, t);
    lamps[0].base = lowering.base + (lowering.hallBase - lowering.base) * t;
    mixLook(lowering.look, 'inside', t);
    floorParts.forEach((item) => {
      item.clear = t;
      paintGlass(item);
    });
  });
}

/* From the floor plans, the floors come back together into the whole house; from the ground floor's plan the tour then starts inside, at the entrance (2026-11-05, owner). */
async function startFromPlans() {
  await startGuide();
}
byId('walk-floor').addEventListener('click', startFromPlans);
byId('nav-walk').addEventListener('click', startFromPlans);

async function startGuide({ atEntrance = false } = {}) {
  if (state.busy || guide.active || !['building', 'floor', 'room'].includes(state.mode)) return;
  const customFloor = floorParts.find((floor) => floor.custom);
  /* The human-like guided walk is gone (2026-11-06, owner: "remove this type of human like walk through"): every walkthrough, from any floor's plan, a room view, the street or the end card, is the money-shot tour. From inside the plans it starts at the entrance. Only an uploaded custom floor keeps the old walk, as it has no money shots. */
  if (!customFloor) {
    if (state.mode === 'room') await exitRoom();
    let quiet = false;
    if (state.mode === 'floor') {
      /* From a floor's plan the tour starts at the stop picked on the plan, or else at that floor's stair: the stair hall on the ground floor, the upper hall above (2026-11-06, owner: "walk through floor lands me at the stairs"). The camera flies down from the plan into the stop (one path, played back in reverse on the way out), so the tour starts without a fade. */
      /* The ground floor's plan starts at the living room since the family hall stop went (2026-11-18). */
      const key = moneyNextNode || (state.floor.level === 1 ? 'upperhall' : 'living');
      moneyNextNode = null;
      startAt.set('tour', key);
      state.busy = true;
      await planDescend(key);
      state.busy = false;
      atEntrance = true;
      quiet = true;
    }
    if (state.mode !== 'building' || state.busy) return;
    state.busy = true;
    await showGroundFloor({ atEntrance, quiet });
    state.busy = false;
    /* Left by scrolling up: the same path played backward, up to that floor's plan. */
    if (moneyPlanAfter !== null) {
      const { level, key, turn } = moneyPlanAfter;
      moneyPlanAfter = null;
      /* From the Orbit button: room, then floor, then orbit, in that order (2026-11-23, owner), at one consistent speed with only a brief hold on the plan (orbitFromStop, 2026-11-27). */
      const hurry = moneyThenOrbit;
      moneyThenOrbit = false;
      if (hurry) {
        /* From an outdoor stop, straight out to the orbit with the house whole, when the way is clear (outdoorOrbitFlight, 2026-11-27, owner). */
        const flight = !MONEY_ROOMS[key].inside && outdoorOrbitFlight(key, turn || 0);
        if (flight) {
          state.busy = true;
          await flyOutdoorToOrbit(flight, key);
          state.busy = false;
        } else await orbitFromStop(level, key, turn || 0);
        return;
      }
      state.busy = true;
      await planAscend(level, key, turn || 0, 1);
      state.busy = false;
    }
    return;
  }
  /* A walkthrough started from the ground floor's plan goes to the tour, starting inside at the entrance, instead of the old guided walk; the other floors keep theirs. */
  if (state.mode === 'floor' && state.floor && state.floor.level === 0 && !customFloor && !reduceMotion) {
    await exitFloor();
    atEntrance = true;
  }
  state.busy = true;
  const from = state.mode;
  /* From the street view, the ground floor is shown as a tour (showcase.js, money-tour.js): from the street, or straight inside at the entrance when it starts from the floor plans. */
  if (from === 'building' && !customFloor && !reduceMotion) {
    await showGroundFloor({ atEntrance });
    state.busy = false;
    return;
  }
  if (from === 'building') {
    setMode('moving');
    controls.enabled = false;
    if (!customFloor) await moveCamera({ position: new THREE.Vector3(SITE.arrival[0], 2, 24), target: new THREE.Vector3(SITE.arrival[0], 2.2, 6) }, 1000);
    await fade(true);
    const floor = customFloor || floorParts[0];
    goInside(floor, customFloor ? floor.custom.rooms[0] : { eye: SITE.arrival, look: [SITE.arrival[0], 6] });
    setMode('room');
  } else if (from === 'floor') {
    setMode('moving');
    controls.enabled = false;
    controls.autoRotate = false;
    await fade(true);
    goInside(state.floor, roomsOf(state.floor)[0]);
    setMode('room');
  } else await fade(true);
  beginGuide(from === 'building' ? null : walk.level);
  drawUnderVeil();
  await fade(false);
  state.busy = false;
}

/* Draws the first view inside while the screen is still dark, so the one slow frame of a newly shown scene happens out of sight. */
function drawUnderVeil() {
  camera.position.set(walk.x, walk.y, walk.z);
  camera.rotation.set(eye.pitch, eye.yaw, 0);
  camera.updateMatrixWorld();
  renderer.render(scene, camera);
}

function toggleGuide() {
  if (filmControls) {
    filmControls.toggle();
    return;
  }
  guide.playing = !guide.playing;
  walkUi.toggle.textContent = guide.playing ? 'Pause' : 'Play';
}

walkUi.toggle.addEventListener('click', toggleGuide);
walkUi.stop.addEventListener('click', takeOver);
walkUi.menu.addEventListener('click', () => appEl.classList.toggle('menu-open'));

/* The top bar shows only while the pointer is near the top of the screen, everywhere (2026-11-19, owner: "no buttons at the top of the screen unless I hover over them"). */
window.addEventListener('pointermove', (event) => {
  if (event.buttons) return;
  appEl.classList.toggle('show-top', event.clientY < 80);
  if (state.mode !== 'room' || eye.dragging) return;
  appEl.classList.toggle('show-dock', event.clientY > innerHeight - 110);
});

window.addEventListener('keydown', (event) => {
  if (filmControls && event.key === ' ' && !event.target.closest('button, input, textarea, select, dialog')) {
    event.preventDefault();
    filmControls.toggle();
    return;
  }
  if (state.mode !== 'room' || event.target.closest('input, textarea, select, dialog')) return;
  const key = event.key.toLowerCase();
  if (guide.active) {
    if (key !== ' ' && !WALK_KEYS.has(key)) return;
    event.preventDefault();
    if (key === ' ' && !event.target.closest('button')) toggleGuide();
    return;
  }
  if (!WALK_KEYS.has(key)) return;
  event.preventDefault();
  walk.keys.add(key);
  if (key !== 'shift') takeOver();
});
window.addEventListener('keyup', (event) => walk.keys.delete(event.key.toLowerCase()));
window.addEventListener('blur', () => walk.keys.clear());

/* Doors stay shut. On the guided walk, one opens only for the walk going through it. Walking freely, one opens when you head into it. Either way it closes behind you. */
/* The ground floor film (showcase.js) sets this to open the doors it goes through, on its own timing. */
let doorsWanted = null;
/* While the film plays, the tour bar's Pause, Previous room, Next room and Skip work its clock (showcase.js). */
let filmControls = null;
function doorWanted(door) {
  if (doorsWanted) return doorsWanted(door);
  if (state.mode !== 'room' || walk.level !== door.level) return false;
  if (guide.active) {
    if (guide.act && guide.act.kind === 'peek' && guide.act.door === door) return guide.act.time > PEEK_HANDLE * 0.6;
    /* Popping into a room and straight back out the same way, a person leaves its door open in between, so it never swings back across them. */
    const through = guide.byDoor.get(door) || [];
    const visit = through.find(({ at, keepOpen }, i) => keepOpen && guide.s > at - DOOR_OPENS_AT / STEP && guide.s < through[i + 1].at);
    if (visit) {
      if (!door.open) door.sign = visit.sign;
      return true;
    }
    const crossing = through.find(({ at }) => {
      const toDoor = (at - guide.s) * STEP;
      if (toDoor > DOOR_OPENS_AT) return false;
      /* It stays open until the walker is through and clear of its swing. */
      return toDoor > 0 || Math.hypot(walk.x - door.pivot.position.x, walk.z - door.pivot.position.z) < door.width + 0.1;
    });
    if (crossing && !door.open) door.sign = crossing.sign;
    return Boolean(crossing);
  }
  const away = Math.hypot(walk.x - door.x, walk.z - door.z);
  if (away > 1.6) return false;
  const facing = (door.x - walk.x) * -Math.sin(eye.yaw) + (door.z - walk.z) * -Math.cos(eye.yaw);
  const wanted = away < 0.7 || (walk.pace > 0.15 && facing > away * 0.5);
  if (wanted && !door.open) door.sign = (door.freeZ * -Math.sin(eye.yaw)) - (door.freeX * -Math.cos(eye.yaw)) >= 0 ? 1 : -1;
  return wanted;
}

/* The screen slides open as the walk comes to a window stop that has one, and closes once it moves on. */
function updateScreen(dt) {
  if (!slidingScreen) return;
  const stop = guide.active ? guide.stops[guide.index] : null;
  const wanted = stop && stop.kind === 'window' && stop.view.screen && (guide.act || (guide.marks[guide.index] - guide.s) * STEP < 3) ? 1 : 0;
  if (slidingScreen.open === wanted) return;
  slidingScreen.open += clamp(wanted - slidingScreen.open, -SLIDING_SCREEN.rate * dt, SLIDING_SCREEN.rate * dt);
  const eased = easeInOut(slidingScreen.open);
  slidingScreen.mesh.position.set(slidingScreen.base.x + eased * SLIDING_SCREEN.travelX, slidingScreen.base.y, slidingScreen.base.z + eased * SLIDING_SCREEN.travelZ);
  requestRender();
}

/* Doors swing at the same speed whatever the frame rate, so on a slow laptop one is never still opening as the walk goes through. */
function updateDoors(dt) {
  updateScreen(dt);
  entryDoors.forEach((door) => {
    const near = doorWanted(door) ? 1 : 0;
    if (door.open === near) return;
    door.open += (near - door.open) * (1 - Math.exp(-dt * DOOR_SWING));
    if (Math.abs(near - door.open) < 0.01) door.open = near;
    /* No shadow redraw for a door. Indoors the sun barely reaches a door leaf, and a redraw would make every doorway stutter. */
    door.pivot.rotation.y = door.open * 1.5 * door.sign;
    requestRender();
  });
}

const lastPose = [];
frameHooks.add((now) => {
  const dt = clamp((now - walk.last) / 1000, 0, 0.05);
  walk.last = now;
  updateDoors(dt);
  if (state.mode !== 'room') return;
  if (guide.active) guideStep(dt);
  else if (walk.route) routeStep(dt);
  else freeStep(dt);
  if (state.mode !== 'room') return;

  const space = spaceAt(walk.level, walk.x, walk.z);
  if (space && space !== walk.space) enterSpace(space);
  let lampsMoving = false;
  lamps.forEach((lamp) => {
    if (lamp.position.distanceToSquared(lamp.goal) < 1e-6) return;
    lamp.position.lerp(lamp.goal, 1 - Math.exp(-dt * 3));
    lampsMoving = true;
  });

  const height = groundAt(walk.level, walk.x, walk.z) + flightHeight();
  walk.y += (height - walk.y) * (1 - Math.exp(-dt * 5));
  /* A very slight rise and fall with each step. */
  walk.stride += walk.pace * dt * 5.4;
  const step = reduceMotion ? 0 : Math.sin(walk.stride) * 0.011 * Math.min(walk.pace / CRUISE, 1);
  camera.position.set(walk.x, walk.y + step, walk.z);

  const guided = guide.active || (walk.route && !eye.dragging);
  const ease = 1 - Math.exp(-dt * (guided ? 2.8 : 16));
  const yawStep = (eye.goalYaw - eye.yaw) * ease;
  eye.yaw += guided ? clamp(yawStep, -1.3 * dt, 1.3 * dt) : yawStep;
  eye.pitch += (eye.goalPitch - eye.pitch) * ease;
  camera.rotation.order = 'YXZ';
  camera.rotation.set(eye.pitch, eye.yaw, 0);

  /* The lens never changes while walking, not even for a view: a person's eyes do not zoom. */
  const fov = insideFov();
  let zooming = false;
  if (Math.abs(fov - camera.fov) > 0.05) {
    camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 3));
    camera.updateProjectionMatrix();
    zooming = true;
  }
  /* Draws only when something on screen changed, so a paused walk leaves the laptop idle. */
  const pose = [camera.position.x, camera.position.y, camera.position.z, camera.rotation.x, camera.rotation.y];
  /* Before the first pose is kept, every comparison is with nothing, so it counts as a change. */
  if (zooming || lampsMoving || pose.some((value, i) => !(Math.abs(value - lastPose[i]) <= 1e-5))) {
    lastPose.splice(0, pose.length, ...pose);
    requestRender();
  }
});
