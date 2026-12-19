/* The live site's 3D, drawn live over the rendered site's pictures (2026-12-05, owner: "Masks render normally, live; same
   with the fog for the rooms and the highlights for the node buttons"). The live site's own model (models\house.glb,
   env.glb, model.json, copied from Prototype 4 (live)) is put together as the live site does it (building.js: each floor
   at its height, the roof, the plot, the neighbourhood, the planting), and never drawn shaded: it is drawn only into the
   depth buffer, so whatever stands in front hides what is behind, and over that, through a camera matched to the picture
   on screen, the live site's own effects:
     Orbit  the floor pointed at lit gold as the live glow (tour.js paintShell: its walls, doors and slab, its glass) with
            its gold outline fitted to its walls (fitFloorOutline), over the orbit film, the camera placed for the film's
            frame on screen (the live orbit: walk.js ORBIT, its circle and its centring slide); the floor under the pointer
            found by a raycast at the live site's hit boxes (tour.js allHits).
     Plan   the selected room's fog (2026-12-19): pre-rendered looping films, one per room (fog/, tools/fog), drawn over
            the plan picture's corner for that room; see "The plan's room fog" below.
   The stops' lit doorways are the live site's too: their corners in the model, projected through the stop's camera
   (walkthrough.js). */
(() => {
  const GOLD = 0x5e8fa6; /* the new interface's yellow (owner 12-17: everything in the new style's colours); was 0xe6bd7c */
  const FF = 0.03;
  const CEILINGS = [3.28, 3.08, 2.95];
  const FLOOR_H = 3.35;
  const FOOT = { west: -3.05, east: 5.0, north: -15.0, south: 11.1 };
  const CENTRE = new THREE.Vector3(0.98, 5.2, -0.05);
  const HERO = new THREE.Vector3(5.5, 1.8, 32);
  const ORBIT = { reach: 44, rise: 10.5 };
  /* The films were made at 1600 x 900 through the live camera's outside lens (30°). */
  const FILM = { width: 1600, height: 900, fov: 30, frames: 3240, fps: 60 };
  const CELL = 0.1;
  const GRID_HALF = (window.SITE && SITE.gridHalf) || 30;
  /* How strongly the glow shows, in the picture's own colours: matched to the live glow's added light, measured from
     the live site (the lit frame less the unlit one) on the walls and on the glass. */
  /* Matched to the old filmed glow (orbit-tiles.mp4, now retired): the same mean brightness over the lit floor (about 85 of 255). */
  const GLOW = { walls: 0.09, glass: 0.15, band: 0.95 };

  let BASES = [0, 3.55, 6.9, 9.91];
  const levelY = (level) => BASES[level];
  const floorTop = (level) => levelY(level) + FF;
  const ceilingOf = (level) => CEILINGS[level];

  const scene = new THREE.Scene();
  const buildingRoot = new THREE.Group();
  const siteRoot = new THREE.Group();
  const roofRoot = new THREE.Group();
  scene.add(siteRoot, buildingRoot);
  buildingRoot.add(roofRoot);
  const floors = [0, 1, 2].map((level) => {
    const root = new THREE.Group();
    const walls = new THREE.Group();
    const fit = new THREE.Group();
    const slab = new THREE.Group();
    root.add(walls, fit, slab);
    buildingRoot.add(root);
    return { level, root, walls, fit, slab, glass: [], hits: [], plants: [], outline: null, areaGrid: undefined, rooms: null };
  });

  /* ---------- Drawn into the depth buffer only ---------- */
  const depthOf = new Map();
  const depthMaterial = (side) => {
    if (!depthOf.has(side)) depthOf.set(side, new THREE.MeshBasicMaterial({ colorWrite: false, side }));
    return depthOf.get(side);
  };
  const toDepth = (root) => root.traverse((item) => {
    if (!item.isMesh) return;
    const own = Array.isArray(item.material) ? item.material[0] : item.material;
    if (own && own.visible === false) { item.visible = false; return; }
    item.userData.side = own ? own.side : THREE.FrontSide;
    item.material = depthMaterial(item.userData.side);
  });

  /* ---------- The model, put together as building.js does ---------- */
  const fetchBytes = async (url, onBytes) => {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    const total = Number(response.headers.get('Content-Length')) || 0;
    if (!response.body || !onBytes) return response.arrayBuffer();
    const reader = response.body.getReader();
    const parts = [];
    let got = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      parts.push(value);
      got += value.length;
      onBytes(got, total);
    }
    const all = new Uint8Array(got);
    let at = 0;
    parts.forEach((part) => { all.set(part, at); at += part.length; });
    return all.buffer;
  };
  const parse = (buffer) => new Promise((done, fail) => new THREE.GLTFLoader().parse(buffer, '', (gltf) => done(gltf.scene), fail));
  const box = (parent, x0, x1, y0, y1, z0, z1, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0), material);
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    parent.add(mesh);
    return mesh;
  };

  /* The lot walls across the street and the villas' front boundary, which the live site leaves out (building.js
     clearStreetView, clearVillaFront), so they hide nothing here that they do not hide there. */
  const STREET_VIEW_CLEAR = { material: 'ENV_LotWall', west: -12, east: 16, north: 16, south: 44 };
  const clearStreetView = (item) => {
    const geometry = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone();
    const { position } = geometry.attributes;
    const triangles = position.count / 3;
    const corner = new THREE.Vector3();
    const run = Array.from({ length: triangles }, (_, i) => i);
    const rootOf = (i) => (run[i] === i ? i : (run[i] = rootOf(run[i])));
    const seen = new Map();
    for (let i = 0; i < position.count; i += 1) {
      corner.fromBufferAttribute(position, i);
      const key = `${corner.x.toFixed(3)},${corner.y.toFixed(3)},${corner.z.toFixed(3)}`;
      const triangle = Math.floor(i / 3);
      if (seen.has(key)) run[rootOf(seen.get(key))] = rootOf(triangle);
      else seen.set(key, triangle);
    }
    const blocking = new Set();
    for (let i = 0; i < position.count; i += 1) {
      corner.fromBufferAttribute(position, i).applyMatrix4(item.matrixWorld);
      if (corner.x > STREET_VIEW_CLEAR.west && corner.x < STREET_VIEW_CLEAR.east && corner.z > STREET_VIEW_CLEAR.north && corner.z < STREET_VIEW_CLEAR.south) blocking.add(rootOf(Math.floor(i / 3)));
    }
    const kept = [];
    for (let t = 0; t < triangles; t += 1) if (!blocking.has(rootOf(t))) kept.push(t * 3, t * 3 + 1, t * 3 + 2);
    geometry.setIndex(kept);
    item.geometry = geometry;
  };
  const VILLA_FRONT_CLEAR = { material: /Adjacent villa/, south: 28.4, north: 29.6, above: 0.15 };
  const clearVillaFront = (item) => {
    const geometry = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry.clone();
    const { position } = geometry.attributes;
    const corner = new THREE.Vector3();
    const kept = [];
    for (let t = 0; t < position.count / 3; t += 1) {
      let inBand = true;
      let top = -Infinity;
      for (let k = 0; k < 3; k += 1) {
        corner.fromBufferAttribute(position, t * 3 + k).applyMatrix4(item.matrixWorld);
        if (corner.z < VILLA_FRONT_CLEAR.south || corner.z > VILLA_FRONT_CLEAR.north) inBand = false;
        top = Math.max(top, corner.y);
      }
      if (!(inBand && top > VILLA_FRONT_CLEAR.above)) kept.push(t * 3, t * 3 + 1, t * 3 + 2);
    }
    if (kept.length === position.count) return;
    geometry.setIndex(kept);
    item.geometry = geometry;
  };

  /* The planting, as building.js scatters it (from model.json). */
  const scatter = (geometry, list, place, parent) => {
    if (!list.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, depthMaterial(THREE.FrontSide), list.length);
    const holder = new THREE.Object3D();
    list.forEach((item, index) => { place(holder, item); holder.updateMatrix(); mesh.setMatrixAt(index, holder.matrix); });
    mesh.userData.noWalk = true;
    parent.add(mesh);
    return mesh;
  };
  const plant = (model) => {
    const plantLevel = (y) => (y > levelY(2) - 0.3 ? 2 : y > levelY(1) - 0.3 ? 1 : 0);
    [0, 1, 2].forEach((level) => {
      const here = (model.plants || []).filter((p) => plantLevel(p[3]) === level);
      const base = level ? levelY(level) : 0;
      const parent = level ? floors[level].root : siteRoot;
      const keep = (mesh) => { if (mesh && level) floors[level].plants.push(mesh); };
      keep(scatter(new THREE.IcosahedronGeometry(1, 0), here.filter(([kind]) => kind === 'shrub'), (h, [, x, z, y, height, radius]) => {
        h.position.set(x, y - base + height / 2, z); h.rotation.set(0, x * 3 + z, 0); h.scale.set(radius, height / 2, radius);
      }, parent));
      const trees = here.filter(([kind]) => kind === 'tree');
      keep(scatter(new THREE.CylinderGeometry(0.05, 0.09, 1, 6), trees, (h, [, x, z, y, height]) => {
        h.position.set(x, y - base + height * 0.3, z); h.rotation.set(0, 0, 0); h.scale.set(1, height * 0.6, 1);
      }, parent));
      keep(scatter(new THREE.IcosahedronGeometry(1, 1), trees, (h, [, x, z, y, height, radius]) => {
        h.position.set(x, y - base + height * 0.68, z); h.rotation.set(0, x + z, 0); h.scale.set(radius, height * 0.36, radius);
      }, parent));
    });
    /* Palms near the house were left out by the live site so they never stand in the orbit's way. */
    const palms = (model.palms || []).filter(([x, z]) => Math.hypot(x, z) > 20);
    scatter(new THREE.CylinderGeometry(0.15, 0.27, 1, 6), palms, (h, [x, z, height]) => { h.position.set(x, height / 2 - 0.1, z); h.rotation.set(0, 0, 0); h.scale.set(1, height, 1); }, siteRoot);
    const crown = new THREE.ConeGeometry(2.6, 1.6, 8);
    scatter(crown, palms, (h, [x, z, height, size]) => { h.position.set(x, height - 0.4, z); h.rotation.set(0, 0, 0); h.scale.setScalar(size); }, siteRoot);
  };

  let ready = null;
  const load = (onProgress = () => {}) => {
    if (ready) return ready;
    ready = (async () => {
      const sizes = { house: 0, env: 0, model: 0 };
      const got = { house: 0, env: 0, model: 0 };
      const tell = (key) => (n, total) => { got[key] = n; sizes[key] = total || sizes[key]; onProgress(got.house + got.env + got.model, sizes.house + sizes.env + sizes.model); };
      const [houseBytes, envBytes, modelBytes] = await Promise.all([
        fetchBytes('models/house.glb', tell('house')), fetchBytes('models/env.glb', tell('env')), fetchBytes('models/model.json', tell('model')),
      ]);
      const model = JSON.parse(new TextDecoder().decode(modelBytes));
      if (model.bases) BASES = model.bases;
      floors.forEach((floor) => { floor.root.position.y = levelY(floor.level); });
      roofRoot.position.y = levelY(3);
      const house = await parse(houseBytes);
      const parts = {};
      [...house.children].forEach((node) => {
        const [group, kind] = node.name.split('__');
        (parts[group] = parts[group] || []).push({ kind, node });
      });
      ['GF', 'L1', 'L2'].forEach((key, level) => {
        const floor = floors[level];
        (parts[key] || []).forEach(({ kind, node }) => {
          if (kind.startsWith('glass_')) { floor.walls.add(node); node.traverse((item) => { if (item.isMesh) floor.glass.push(item); }); }
          else if (kind.startsWith('leaf_')) { node.userData.noWalk = true; floor.walls.add(node); }
          else if (kind === 'fit') floor.fit.add(node);
          else if (kind === 'slab') floor.slab.add(node);
          else { if (kind === 'stair') node.userData.noWalk = true; floor.walls.add(node); }
        });
        /* The live site's hit box round each floor (building.js newFloor), never drawn. */
        const hit = box(floor.root, FOOT.west, FOOT.east, 0, ceilingOf(level) + 0.25, FOOT.north, FOOT.south, new THREE.MeshBasicMaterial({ visible: false }));
        hit.userData.floor = level;
        hit.userData.noWalk = true;
        hit.visible = true;
        floor.hits.push(hit);
      });
      (parts.ROOF || []).forEach(({ node }) => roofRoot.add(node));
      (parts.SITE || []).forEach(({ node }) => siteRoot.add(node));
      const ground = new THREE.Mesh(new THREE.PlaneGeometry(3200, 3200), depthMaterial(THREE.FrontSide));
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.6;
      ground.userData.noWalk = true;
      siteRoot.add(ground);
      plant(model);
      const world = await parse(envBytes);
      world.userData.noWalk = true;
      world.updateMatrixWorld(true);
      world.traverse((item) => {
        if (!item.isMesh) return;
        if (item.material.name === STREET_VIEW_CLEAR.material) clearStreetView(item);
        if (VILLA_FRONT_CLEAR.material.test(item.material.name || '') && item.parent && item.parent.name === 'near') clearVillaFront(item);
      });
      siteRoot.add(world);
      [buildingRoot, siteRoot].forEach(toDepth);
      floors.forEach((floor) => floor.hits.forEach((hit) => { hit.material = new THREE.MeshBasicMaterial({ visible: false }); }));
      scene.updateMatrixWorld(true);
      centreTable();
      return true;
    })();
    return ready;
  };

  /* ---------- The renderer: one canvas, laid over whatever picture is shown ---------- */
  const canvas = Object.assign(document.createElement('canvas'), { className: 'live-3d' });
  /* The gold outline is drawn normally (it covers what is behind it), the glow added onto the picture: two layers, the
     outline copied off to its own canvas each frame. */
  const bandCanvas = Object.assign(document.createElement('canvas'), { className: 'live-3d live-band' });
  const bandPen = bandCanvas.getContext('2d');
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.NoToneMapping;
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = false;
    renderer.localClippingEnabled = true;
  } catch (error) { renderer = null; }
  /* How many canvas pixels per CSS pixel (2026-12-06, owner: "why isn't it a constant 60 fps"): the orbit film was then
     854 x 480 (1600 x 900 again since 2026-12-12), so its lit floor is drawn at one per CSS pixel at most (was the screen's 1.25, half again the work for no
     sharper picture); the plan's mist is soft, so 0.75 (about a third of the pixels it had). */
  /* (2026-12-13: 0.6 was tried for the 1600 x 900 film; on the Radeon, which the browser uses, it made no real difference,
     46 vs 48 pictures a second while a floor glows, so the gold edge stays sharp at 1.) */
  const ORBIT_RATIO = 1;
  const MIST_RATIO = 0.75;
  /* Places both canvases over a picture's rect on the stage (CSS pixels) and sizes them by ratio. */
  const placeOver = (rect, ratio = ORBIT_RATIO) => {
    [canvas, bandCanvas].forEach((item) => Object.assign(item.style, { left: `${rect.x}px`, top: `${rect.y}px`, width: `${rect.w}px`, height: `${rect.h}px` }));
    const w = Math.max(1, Math.round(rect.w * ratio));
    const h = Math.max(1, Math.round(rect.h * ratio));
    if (renderer && (canvas.width !== w || canvas.height !== h)) renderer.setSize(w, h, false);
    if (bandCanvas.width !== w || bandCanvas.height !== h) { bandCanvas.width = w; bandCanvas.height = h; }
  };
  const clearAll = () => {
    if (!renderer) return;
    renderer.setRenderTarget(null);
    renderer.clear(true, true, true);
    bandPen.clearRect(0, 0, bandCanvas.width, bandCanvas.height);
  };

  /* ---------- The orbit's camera for a film time ---------- */
  const camera = new THREE.PerspectiveCamera(FILM.fov, FILM.width / FILM.height, 0.5, 4000);
  const start = Math.atan2(HERO.x - CENTRE.x, HERO.z - CENTRE.z);
  /* The live orbit's centring slide (walk.js orbitCentreTable), for the film's own size: the middle of the home's
     picture at each of 72 angles, in pixels. */
  let table = null;
  function centreTable() {
    const points = [];
    const v = new THREE.Vector3();
    const take = (item) => {
      if (!item.isMesh || item.isInstancedMesh || item.visible === false || item.userData.floor !== undefined) return;
      const position = item.geometry.attributes.position;
      const step = Math.max(1, Math.floor(position.count / 120));
      for (let i = 0; i < position.count; i += step) points.push(v.fromBufferAttribute(position, i).applyMatrix4(item.matrixWorld).clone());
    };
    floors.forEach((floor) => [floor.walls, floor.slab].forEach((group) => group.traverse(take)));
    roofRoot.traverse(take);
    const cam = new THREE.PerspectiveCamera(FILM.fov, FILM.width / FILM.height, 0.1, 1000);
    const q = new THREE.Vector3();
    table = [];
    for (let k = 0; k < 72; k += 1) {
      const angle = (k / 72) * Math.PI * 2;
      cam.position.set(CENTRE.x + Math.sin(angle) * ORBIT.reach, CENTRE.y + ORBIT.rise, CENTRE.z + Math.cos(angle) * ORBIT.reach);
      cam.lookAt(CENTRE);
      cam.updateMatrixWorld();
      let x0 = Infinity; let x1 = -Infinity; let y0 = Infinity; let y1 = -Infinity;
      points.forEach((p) => {
        q.copy(p).project(cam);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      });
      table.push([((x0 + x1) / 4) * FILM.width, (-(y0 + y1) / 4) * FILM.height]);
    }
  }
  /* Film time (seconds, forward) -> the live camera that made that frame (tools\capture-flights.js placeOn). */
  const orbitCamera = (t) => {
    const f = t * FILM.fps;
    const a = start - (f * 2 * Math.PI) / FILM.frames;
    camera.fov = FILM.fov;
    camera.aspect = FILM.width / FILM.height;
    camera.position.set(CENTRE.x + Math.sin(a) * ORBIT.reach, CENTRE.y + ORBIT.rise, CENTRE.z + Math.cos(a) * ORBIT.reach);
    camera.up.set(0, 1, 0);
    camera.lookAt(CENTRE);
    if (table) {
      const turn = (Math.atan2(camera.position.x - CENTRE.x, camera.position.z - CENTRE.z) / (Math.PI * 2) + 1) % 1;
      const at = turn * table.length;
      const k = Math.floor(at) % table.length;
      const u = at - Math.floor(at);
      const [ax, ay] = table[k];
      const [bx, by] = table[(k + 1) % table.length];
      camera.setViewOffset(FILM.width, FILM.height, ax + (bx - ax) * u, ay + (by - ay) * u, FILM.width, FILM.height);
    } else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    return camera;
  };

  /* ---------- The lit floor (tour.js paintShell, paintGlass, fitFloorOutline) ---------- */
  const goldLinear = new THREE.Color(GOLD);
  const glowScenes = floors.map(() => null);
  const glowMaterials = floors.map(() => ({
    walls: new THREE.MeshBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide }),
    glass: new THREE.MeshBasicMaterial({ color: 0x000000, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: THREE.DoubleSide }),
    band: new THREE.MeshBasicMaterial({ color: GOLD, transparent: true, opacity: 0, depthWrite: false, toneMapped: false }),
  }));
  const glassGold = new THREE.Color(0xffe9a8);
  /* The floor's own walls, doors, slab and glass, each a copy sharing its geometry, standing where it stands. */
  const glowSceneOf = (level) => {
    if (glowScenes[level]) return glowScenes[level];
    const floor = floors[level];
    const group = new THREE.Scene();
    const glass = new Set(floor.glass);
    [floor.walls, floor.slab].forEach((root) => root.traverse((item) => {
      if (!item.isMesh || item.visible === false) return;
      const copy = new THREE.Mesh(item.geometry, glass.has(item) ? glowMaterials[level].glass : glowMaterials[level].walls);
      copy.matrixAutoUpdate = false;
      copy.matrix.copy(item.matrixWorld);
      copy.matrixWorld.copy(item.matrixWorld);
      group.add(copy);
    }));
    fitFloorOutline(floor);
    glowScenes[level] = { group, band: new THREE.Scene() };
    if (floor.outline) {
      const band = new THREE.Mesh(floor.outline, glowMaterials[level].band);
      band.matrixAutoUpdate = false;
      band.matrix.copy(floor.root.matrixWorld);
      band.matrixWorld.copy(floor.root.matrixWorld);
      glowScenes[level].band.add(band);
    }
    return glowScenes[level];
  };

  /* The walk map (walk.js buildGrid), cut from the floor's walls, for the outline and the rooms' mist. */
  const newGrid = (half) => { const size = Math.ceil((half * 2) / CELL); return { half, size, cells: new Uint8Array(size * size) }; };
  const cellOf = (grid, value) => Math.floor((value + grid.half) / CELL);
  const markLine = (grid, ax, az, bx, bz) => {
    const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / (CELL * 0.7)) || 1;
    for (let i = 0; i <= steps; i += 1) {
      const column = cellOf(grid, ax + ((bx - ax) * i) / steps);
      const row = cellOf(grid, az + ((bz - az) * i) / steps);
      if (column >= 0 && row >= 0 && column < grid.size && row < grid.size) grid.cells[row * grid.size + column] = 1;
    }
  };
  const cutA = new THREE.Vector3();
  const cutB = new THREE.Vector3();
  const cutC = new THREE.Vector3();
  const crossing = [0, 0, 0, 0];
  const edgeCut = (p, q, height, count) => {
    if ((p.y - height) * (q.y - height) >= 0) return count;
    const t = (height - p.y) / (q.y - p.y);
    crossing[count * 2] = p.x + (q.x - p.x) * t;
    crossing[count * 2 + 1] = p.z + (q.z - p.z) * t;
    return count + 1;
  };
  const sliceMesh = (grid, mesh, heights) => {
    const { position } = mesh.geometry.attributes;
    const { index } = mesh.geometry;
    if (!position) return;
    const corners = index ? index.count : position.count;
    const world = mesh.matrixWorld;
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
  };
  const collectMeshes = (node, list) => {
    if (node.userData.noWalk) return;
    if (node.isMesh && node.visible !== false && !node.isInstancedMesh) list.push(node);
    node.children.forEach((child) => collectMeshes(child, list));
  };
  const WALK_CUTS = [0.12, 0.35, 0.7, 1.2, 1.75];
  const buildGrid = (half, roots, base, cuts = WALK_CUTS) => {
    const grid = newGrid(half);
    const meshes = [];
    roots.forEach((root) => collectMeshes(root, meshes));
    const heights = cuts.map((height) => base + height + 0.0137);
    meshes.forEach((mesh) => sliceMesh(grid, mesh, heights));
    const { size, cells } = grid;
    for (let i = 0; i < size; i += 1) cells[i] = cells[(size - 1) * size + i] = cells[i * size] = cells[i * size + size - 1] = 1;
    return grid;
  };
  const areaGridOf = (floor) => {
    if (floor.areaGrid === undefined) {
      try { floor.areaGrid = buildGrid(floor.level === 0 ? GRID_HALF : 15.6, [floor.walls], floorTop(floor.level)); } catch (error) { floor.areaGrid = null; }
    }
    return floor.areaGrid;
  };

  /* tour.js fitFloorOutline: the floor's edge traced round its walls (doorways closed by 0.6 m), a gold strip at its foot
     and, where the wall reaches the ceiling, at its top. Returned as geometry in the floor's own frame. */
  const OUTLINE_CLOSE = 0.6;
  function fitFloorOutline(floor) {
    if (floor.outlineTried) return;
    floor.outlineTried = true;
    const grid = areaGridOf(floor);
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
        solid[j * cols + i] = c >= 2 && r >= 2 && c < grid.size - 2 && r < grid.size - 2 && grid.cells[r * grid.size + c] === 1 ? 1 : 0;
      }
    }
    if (!solid.some((v) => v)) return;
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
    let tall = null;
    try {
      const high = buildGrid(floor.level === 0 ? GRID_HALF : 15.6, [floor.walls], floorTop(floor.level), [ceilingOf(floor.level) - 0.4]);
      tall = new Uint8Array(n);
      for (let j = 0; j < rows; j += 1) {
        for (let i = 0; i < cols; i += 1) {
          const c = cellOf(high, ox + (i + 0.5) * S);
          const r = cellOf(high, oz + (j + 0.5) * S);
          tall[j * cols + i] = c >= 2 && r >= 2 && c < high.size - 2 && r < high.size - 2 && high.cells[r * high.size + c] === 1 ? 1 : 0;
        }
      }
    } catch (error) { tall = null; }
    const tallNear = (i, j) => {
      if (!tall) return true;
      for (let b = j - 3; b <= j + 3; b += 1) for (let a = i - 3; a <= i + 3; a += 1) if (a >= 0 && b >= 0 && a < cols && b < rows && tall[b * cols + a]) return true;
      return false;
    };
    const runs = [];
    const addRuns = (count, length, isEdge, top) => {
      for (let line = 1; line < count; line += 1) {
        [1, -1].forEach((side) => {
          let begin = -1;
          for (let t = 0; t <= length; t += 1) {
            const on = t < length && isEdge(line, t) === side && (!top || (count === rows ? tallNear(t, side > 0 ? line - 1 : line) : tallNear(side > 0 ? line - 1 : line, t)));
            if (on && begin < 0) begin = t;
            if (!on && begin >= 0) { runs.push([line, begin, t, side, count === rows, top]); begin = -1; }
          }
        });
      }
    };
    const rowEdge = (j, i) => { const a = inside[(j - 1) * cols + i]; const b = inside[j * cols + i]; return a && !b ? 1 : !a && b ? -1 : 0; };
    const colEdge = (i, j) => { const a = inside[j * cols + i - 1]; const b = inside[j * cols + i]; return a && !b ? 1 : !a && b ? -1 : 0; };
    [false, true].forEach((top) => { addRuns(rows, cols, rowEdge, top); addRuns(cols, rows, colEdge, top); });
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
    floor.outline = geometry;
  }

  /* Draws the orbit's lit floors for film time t: glows[level] 0 to 1 (faded as the live glow is), over rect (where the
     film sits on the stage). */
  const drawOrbit = (t, glows, rect) => {
    if (!renderer || !table) return false;
    placeOver(rect);
    const cam = orbitCamera(t);
    renderer.setRenderTarget(null);
    renderer.clear(true, true, true);
    if (!glows.some((g) => g > 0.001)) { bandPen.clearRect(0, 0, bandCanvas.width, bandCanvas.height); return true; }
    renderer.render(scene, cam);
    /* The outline first, copied to its own layer, then the glow added. */
    let bands = false;
    glows.forEach((g, level) => {
      if (g <= 0.001) return;
      const lit = glowSceneOf(level);
      glowMaterials[level].band.opacity = g * GLOW.band;
      if (lit.band.children.length) { renderer.render(lit.band, cam); bands = true; }
    });
    bandPen.clearRect(0, 0, bandCanvas.width, bandCanvas.height);
    if (bands) bandPen.drawImage(canvas, 0, 0);
    renderer.clear(true, false, false);
    glows.forEach((g, level) => {
      if (g <= 0.001) return;
      const lit = glowSceneOf(level);
      glowMaterials[level].walls.color.copy(goldLinear).multiplyScalar(g * GLOW.walls);
      glowMaterials[level].glass.color.copy(glassGold).multiplyScalar(g * GLOW.glass);
      renderer.render(lit.group, cam);
    });
    return true;
  };
  /* The floor under a point of the film (u, v from 0 to 1 across it), at film time t: the live site's raycast at its
     floors' hit boxes. */
  const raycaster = new THREE.Raycaster();
  const allHits = () => floors.flatMap((floor) => floor.hits);
  const pickOrbit = (u, v, t) => {
    if (!table || u < 0 || v < 0 || u > 1 || v > 1) return null;
    const cam = orbitCamera(t);
    raycaster.setFromCamera({ x: u * 2 - 1, y: 1 - v * 2 }, cam);
    const [hit] = raycaster.intersectObjects(allHits(), false);
    return hit ? hit.object.userData.floor : null;
  };
  /* Where the live tip's line starts for a floor at film time t (u, v across the film). */
  const tipOf = (level, t) => {
    if (!table) return null;
    const cam = orbitCamera(t);
    const p = new THREE.Vector3(FOOT.east, levelY(level) + FLOOR_H / 2, FOOT.south).project(cam);
    return [(p.x + 1) / 2, (1 - p.y) / 2];
  };

  /* ---------- The plan's rooms: the live mist (tour.js roomShape, roomSwirl, makeRoomPlane) ---------- */
  const PLAN_PLOT = { x0: -5.2, x1: 5.2, z0: -15.3, z1: 15.3 };
  const planSpaces = (level) => [...(SITE.floors[level].rooms || []), ...(SITE.floors[level].spaces || [])];
  const AREA_STEP = 0.1;
  const AREA_FLOOR_STEP = 0.3;
  const AREA_REACH = 3;
  const AREA_SOFT = 3;
  function roomShape(floor, room) {
    const [rx0, rz0, rx1, rz1] = room.rect;
    const cols = Math.max(1, Math.round((rx1 - rx0) / AREA_STEP));
    const rows = Math.max(1, Math.round((rz1 - rz0) / AREA_STEP));
    const sx = (rx1 - rx0) / cols;
    const sz = (rz1 - rz0) / rows;
    const at = (i, j) => [rx0 + (i + 0.5) * sx, rz0 + (j + 0.5) * sz];
    const grid = areaGridOf(floor);
    const wall = (x, z) => {
      if (!grid) return false;
      const c = cellOf(grid, x);
      const r = cellOf(grid, z);
      return c >= 0 && r >= 0 && c < grid.size && r < grid.size && grid.cells[r * grid.size + c] === 1;
    };
    const caster = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const top = floorTop(floor.level);
    const floorSeen = new Map();
    const onFloor = (x, z) => {
      if (floor.level === 0) return true;
      const ci = Math.floor((x - rx0) / AREA_FLOOR_STEP);
      const cj = Math.floor((z - rz0) / AREA_FLOOR_STEP);
      const key = ci * 4096 + cj;
      if (!floorSeen.has(key)) {
        caster.set(new THREE.Vector3(rx0 + (ci + 0.5) * AREA_FLOOR_STEP, top + 0.6, rz0 + (cj + 0.5) * AREA_FLOOR_STEP), down);
        caster.far = 1.2;
        floorSeen.set(key, caster.intersectObjects([floor.slab, floor.walls], true).some((h) => h.object.visible !== false && Math.abs(h.point.y - top) < 0.45));
      }
      return floorSeen.get(key);
    };
    const free = new Uint8Array(cols * rows);
    const myArea = (rx1 - rx0) * (rz1 - rz0);
    const others = planSpaces(floor.level).filter((other) => other !== room && other.rect && (other.rect[2] - other.rect[0]) * (other.rect[3] - other.rect[1]) < myArea);
    const claimed = (x, z) => others.some((o) => x > o.rect[0] && x < o.rect[2] && z > o.rect[1] && z < o.rect[3]);
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const [x, z] = at(i, j);
        if (claimed(x, z) || wall(x, z) || !onFloor(x, z)) continue;
        free[j * cols + i] = 1;
      }
    }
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
          const m = b * cols + a;
          if (keep[m] || !free[m]) return;
          keep[m] = 1;
          queue.push(m);
        });
      }
    }
    if (keep.reduce((sum, v) => sum + v, 0) < cols * rows * 0.15) keep = free.slice();
    const filled = keep.slice();
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < cols; i += 1) {
        const k = j * cols + i;
        if (keep[k]) continue;
        const near = [[i - 1, j], [i + 1, j], [i, j - 1], [i, j + 1]].filter(([a, b]) => a >= 0 && b >= 0 && a < cols && b < rows && keep[b * cols + a]).length;
        if (near >= 3) filled[k] = 1;
      }
    }
    const M = AREA_REACH + AREA_SOFT;
    const W = cols + 2 * M;
    const H = rows + 2 * M;
    let wide = new Uint8Array(W * H);
    for (let j = 0; j < rows; j += 1) for (let i = 0; i < cols; i += 1) wide[(j + M) * W + i + M] = filled[j * cols + i];
    for (let step = 0; step < AREA_REACH; step += 1) {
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
    soft.forEach((v, k) => { mask[k * 4] = Math.round(v * 255); mask[k * 4 + 3] = 255; });
    return { mask, cols: W, rows: H, rect: [rx0 - M * sx, rz0 - M * sz, rx1 + M * sx, rz1 + M * sz] };
  }
  /* Each room's shape (for the fog bake, tools/fog: the rooms' masks the fog films were rendered in). */
  const roomShapes = (level) => planSpaces(level).filter((room) => room.rect).map((room) => ({ name: room.name, rect: room.rect, eye: room.eye || null, shape: roomShape(floors[level], room) }));
  /* Each floor's glow drawn once to the screen's own canvas (a render target would build other GPU programs: no tone
     mapping) and wiped at once, under the loading screen: the first draw builds those programs and sends the model to the
     GPU, up to two seconds on this laptop. Done here, the first floor pointed at lights at once. */
  const warm = (level) => () => {
    if (!renderer || !table) return;
    const cam = orbitCamera(0);
    const lit = glowSceneOf(level);
    renderer.setRenderTarget(null);
    renderer.render(scene, cam);
    if (lit.band.children.length) renderer.render(lit.band, cam);
    renderer.render(lit.group, cam);
    renderer.clear(true, true, true);
    bandPen.clearRect(0, 0, bandCanvas.width, bandCanvas.height);
  };
  /* All of it done back to back while the loading screen is still up (each job is one long piece of work: done later, while
     the film turns, it would stop the page for up to a second). Resolves when done; prepare.times holds each job's ms. */
  const prepare = (onStep) => new Promise((resolve) => {
    const jobs = [0, 1, 2].flatMap((level) => [() => fitFloorOutline(floors[level]), () => glowSceneOf(level), warm(level)]);
    const total = jobs.length;
    prepare.times = [];
    const work = () => {
      const job = jobs.shift();
      if (!job) { resolve(); return; }
      const start = performance.now();
      try { job(); } catch (error) { /* left for when it is needed */ }
      prepare.times.push(Math.round(performance.now() - start));
      if (onStep) onStep(1 - jobs.length / total);
      setTimeout(work, 0);
    };
    if (!renderer || !table) { resolve(); return; }
    work();
  });

  /* The plan's camera (tour.js poseFor) for the film size, its picture's own (straight down, east up the screen). */
  const planCamera = new THREE.PerspectiveCamera(FILM.fov, FILM.width / FILM.height, 0.5, 4000);
  const planBoxOf = (floor) => {
    if (floor.planBox) return floor.planBox;
    const b = new THREE.Box3();
    [floor.walls, floor.slab].forEach((group) => group.traverse((item) => { if (item.isMesh && item.visible !== false) b.expandByObject(item); }));
    floor.planBox = b.isEmpty() ? { x0: FOOT.west, x1: FOOT.east, z0: FOOT.north, z1: FOOT.south } : { x0: b.min.x, x1: b.max.x, z0: b.min.z, z1: b.max.z };
    return floor.planBox;
  };
  /* A slide of the plan's picture, in film pixels, per floor: what is left between this camera and where the picture's
     rooms really are (plans.json, the room outlines projected by the live camera when the picture was taken). */
  const planShift = [null, null, null];
  const posePlan = (level) => {
    const floor = floors[level];
    const y = floorTop(level);
    const box = planBoxOf(floor);
    const cx = (box.x0 + box.x1) / 2;
    const cz = (box.z0 + box.z1) / 2;
    const area = level === 0 ? PLAN_PLOT : { x0: box.x0 - 0.4, x1: box.x1 + 0.4, z0: box.z0 - 0.4, z1: box.z1 + 0.4 };
    const across = 2 * Math.max(area.z1 - cz, cz - area.z0) * 1.01;
    const tall = 2 * Math.max(area.x1 - cx, cx - area.x0) * 1.03;
    const metresPerPixel = Math.max(across / FILM.width, tall / (FILM.height - 130));
    const distance = (metresPerPixel * FILM.height) / (2 * Math.tan(THREE.MathUtils.degToRad(FILM.fov / 2)));
    const target = new THREE.Vector3(cx, y, cz);
    planCamera.position.copy(target).add(new THREE.Vector3(-0.002 * distance, distance, 0));
    planCamera.up.set(0, 1, 0);
    planCamera.lookAt(target);
    planCamera.fov = FILM.fov;
    planCamera.aspect = FILM.width / FILM.height;
    const shift = planShift[level];
    if (shift) planCamera.setViewOffset(FILM.width, FILM.height, shift[0], shift[1], FILM.width, FILM.height);
    else planCamera.clearViewOffset();
    planCamera.updateProjectionMatrix();
    planCamera.updateMatrixWorld();
    return planCamera;
  };
  /* Lines the camera up with the plan picture: the rooms' corners (plans.json, u/v) against this camera's. */
  const fitPlan = (level, rooms) => {
    planShift[level] = null;
    const cam = posePlan(level);
    let dx = 0;
    let dy = 0;
    let n = 0;
    const top = floorTop(level);
    rooms.forEach((room) => {
      const space = planSpaces(level).find((s) => s.name === room.name);
      if (!space || !space.rect || !room.outline) return;
      const [w, nn, e, s] = space.rect;
      [[w, nn], [e, nn], [e, s], [w, s]].forEach(([x, z], k) => {
        const p = new THREE.Vector3(x, top, z).project(cam);
        const [u, v] = String(room.outline[k]).split(/[ ,]+/).map(Number);
        dx += u - (p.x + 1) / 2;
        dy += v - (1 - p.y) / 2;
        n += 1;
      });
    });
    if (!n) return null;
    /* A view offset slides the picture the other way. */
    planShift[level] = [(-dx / n) * FILM.width, (-dy / n) * FILM.height];
    return { dx: (dx / n) * FILM.width, dy: (dy / n) * FILM.height, points: n };
  };
  /* ---------- The plan's room fog (2026-12-19, owner: "replace the room mist with photorealistic, ground-hugging
     volumetric fog ... chilled theatrical fog", in the brand's steel blue #5E8FA6, ui.css) ----------
     The plan's camera never moves (posePlan: one fixed view per floor; zoom and the upright turn on tall screens only
     move the picture), so the fog is rendered offline, not live (tools/fog: a ray-marched volume over the model's own
     depth, 3D noise, height falloff, light from the plan picture's sun with self-shadowing, the room's own mask; the
     furniture rises out of it). Each room is one short looping film, fog/<level>-<room>.mp4 (phones fog/phone/): the
     fog's coverage on top, its light at half size below. Here only the selected room's film plays, drawn as one small
     quad over its corner of the plan; its colour comes from the coverage and the light (dense = steel blue, thin =
     lighter and see-through, lit tops lighter, creases darker), laid over the plan normally (no glow, no added light).
     One room at a time: a newly selected room rolls in while the last one thins away; once nothing is selected the
     film pauses and nothing is drawn. */
  const FOG = { dir: 'fog/', meta: null, metaWanted: null, keep: 3, inSeconds: 1.4, outSeconds: 0.7, swapSeconds: 0.35 };
  const fogMeta = () => {
    if (!FOG.metaWanted) FOG.metaWanted = fetch(`${FOG.dir}fog.json`).then((r) => (r.ok ? r.json() : null)).then((m) => { FOG.meta = m; return m; }).catch(() => null);
    return FOG.metaWanted;
  };
  const fogCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const fogScene = new THREE.Scene();
  const fogQuad = new THREE.PlaneGeometry(1, 1);
  const fogMaterial = (texture, room) => new THREE.ShaderMaterial({
    uniforms: {
      film: { value: texture },
      /* the film's layout: coverage plane height and the light plane's top, as parts of the frame */
      plane: { value: new THREE.Vector4(room.size[1] / room.frame[1], (room.size[1] + room.pad) / room.frame[1], (room.size[1] / 2) / room.frame[1], (room.size[0] / 2) / room.frame[0]) },
      centre: { value: new THREE.Vector2(0.5, 0.5) },
      aspect: { value: (room.size[0] / room.size[1]) },
      grow: { value: 0 },
      fade: { value: 0 },
      /* evens the rooms out (tools/fog publish): the film's fog thickened or thinned as optical depth */
      gain: { value: room.gain || 1 },
      sRange: { value: new THREE.Vector2(1, 3) },
    },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4((modelMatrix * vec4(position, 1.0)).xy, 0.0, 1.0); }',
    fragmentShader: `
      uniform sampler2D film; uniform vec4 plane; uniform vec2 centre; uniform float aspect; uniform float grow; uniform float fade; uniform float gain; uniform vec2 sRange;
      varying vec2 vUv;
      const vec3 STEEL = vec3(0.3686, 0.5608, 0.6510); /* #5E8FA6 */
      void main() {
        float down = 1.0 - vUv.y;
        float a = texture2D(film, vec2(vUv.x, 1.0 - down * plane.x)).g;
        if (a < 0.004) discard;
        a = 1.0 - pow(1.0 - min(a, 0.995), gain);
        float s = texture2D(film, vec2(vUv.x * plane.w, 1.0 - plane.y - clamp(down, 0.01, 0.99) * plane.z)).g;
        /* rolling in from the room's middle, the front following the fog's own billows */
        float r = length((vUv - centre) * vec2(aspect, 1.0)) / max(aspect, 1.0);
        float front = grow * 1.5 - 0.2;
        float reach = 1.0 - smoothstep(front - 0.22, front, r + (0.5 - a) * 0.35);
        /* thinning away: the thin parts go first */
        float stay = fade * smoothstep(1.0 - fade, 1.35 - fade, a + 0.3);
        float cover = a * reach * stay * mix(0.35, 1.0, grow);
        if (cover < 0.004) discard;
        vec3 light = STEEL + (1.0 - STEEL) * 0.62;
        vec3 tone = mix(light, STEEL, smoothstep(0.10, 0.72, a));
        float lit = clamp((sRange.x + s * (sRange.y - sRange.x)) / 2.3, 0.55, 1.3);
        vec3 colour = clamp(tone * lit, 0.0, 1.0);
        float alpha = cover * 0.9;
        gl_FragColor = vec4(colour * alpha, alpha);
      }`,
    transparent: true,
    premultipliedAlpha: true,
    depthTest: false,
    depthWrite: false,
  });
  const fogFilms = new Map(); /* name -> { video, texture, mesh, room } (the last few, paused) */
  const fogActive = []; /* at most two: the selected room, and the one thinning away */
  let fogLevel = null;
  let fogButtons = {};
  const fogFilmOf = (level, name) => {
    const key = `${level}:${name}`;
    if (fogFilms.has(key)) { const film = fogFilms.get(key); fogFilms.delete(key); fogFilms.set(key, film); return film; }
    const meta = FOG.meta && FOG.meta.floors[level] && FOG.meta.floors[level][name];
    if (!meta) return null;
    const video = document.createElement('video');
    Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto' });
    video.setAttribute('muted', '');
    video.setAttribute('playsinline', '');
    video.setAttribute('aria-hidden', 'true');
    Object.assign(video.style, { position: 'fixed', left: '0', top: '0', width: '1px', height: '1px', opacity: '0', pointerEvents: 'none' });
    const small = window.SiteTouch && SiteTouch.small;
    video.src = `${FOG.dir}${small ? 'phone/' : ''}${meta.file}`;
    document.body.append(video);
    const texture = new THREE.VideoTexture(video);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.generateMipmaps = false;
    const material = fogMaterial(texture, meta);
    material.uniforms.sRange.value.fromArray(FOG.meta.sRange || [1, 3]);
    const mesh = new THREE.Mesh(fogQuad, material);
    const [u0, v0, u1, v1] = meta.crop;
    mesh.position.set(u0 + u1 - 1, 1 - (v0 + v1), 0);
    mesh.scale.set((u1 - u0) * 2, (v1 - v0) * 2, 1);
    mesh.frustumCulled = false;
    const film = { key, name, level, video, texture, mesh, meta, failed: false };
    video.addEventListener('error', () => { film.failed = true; });
    fogFilms.set(key, film);
    /* the last few films stay, paused; older ones are let go */
    while (fogFilms.size > FOG.keep) {
      const [oldKey, old] = fogFilms.entries().next().value;
      if (fogActive.some((item) => item.film === old)) break;
      fogFilms.delete(oldKey);
      old.video.pause();
      old.video.removeAttribute('src');
      old.video.load();
      old.video.remove();
      old.texture.dispose();
      old.mesh.material.dispose();
    }
    return film;
  };
  const fogCentre = (film) => {
    const button = fogButtons[film.name];
    const [u0, v0, u1, v1] = film.meta.crop;
    if (!button) return [0.5, 0.5];
    return [Math.min(1, Math.max(0, (button[0] - u0) / (u1 - u0))), Math.min(1, Math.max(0, 1 - (button[1] - v0) / (v1 - v0)))];
  };
  const fogSelect = (level, name) => {
    const current = fogActive.find((item) => item.state === 'in');
    if (current && current.film.name === name && current.film.level === level) return;
    if (current) { current.state = 'out'; current.outSeconds = name ? FOG.swapSeconds : FOG.outSeconds; }
    if (!name) return;
    const film = fogFilmOf(level, name);
    /* only one room's fog: a room still thinning away from before goes at once (unless it is this one, coming back) */
    for (let i = fogActive.length - 1; i >= 0; i -= 1) {
      const item = fogActive[i];
      if (item.state === 'out' && item !== current && item.film !== film) { item.film.video.pause(); fogActive.splice(i, 1); }
    }
    if (!film || film.failed) return;
    const back = fogActive.find((item) => item.film === film);
    if (back) { back.state = 'in'; return; }
    film.mesh.material.uniforms.centre.value.fromArray(fogCentre(film));
    fogActive.push({ film, state: 'in', grow: 0, fade: 1 });
    const played = film.video.play();
    if (played && played.catch) played.catch(() => {});
  };

  /* GPU time of the fog's draws (EXT_disjoint_timer_query_webgl2 where the browser gives it), for Live3D.fogStats(). */
  const fogTimer = { ext: null, gl: null, pending: [], gpu: [], cpu: [], frames: 0 };
  const fogStats = (reset) => {
    const avg = (list) => (list.length ? list.reduce((a, b) => a + b, 0) / list.length : null);
    const sorted = fogTimer.gpu.slice().sort((a, b) => a - b);
    const out = { frames: fogTimer.frames, gpuTimer: !!fogTimer.ext, gpuMsAvg: avg(fogTimer.gpu), gpuMsP95: sorted.length ? sorted[Math.floor(sorted.length * 0.95)] : null, gpuMsMax: sorted.length ? sorted[sorted.length - 1] : null, cpuMsAvg: avg(fogTimer.cpu), active: fogActive.map((item) => item.film.name), canvas: [canvas.width, canvas.height] };
    if (reset) { fogTimer.gpu = []; fogTimer.cpu = []; fogTimer.frames = 0; }
    return out;
  };
  const timerStart = () => {
    if (!fogTimer.gl) {
      fogTimer.gl = renderer.getContext();
      fogTimer.ext = fogTimer.gl.getExtension('EXT_disjoint_timer_query_webgl2');
    }
    const { gl, ext } = fogTimer;
    fogTimer.pending = fogTimer.pending.filter((query) => {
      if (!gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) fogTimer.gpu.push(gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6);
      gl.deleteQuery(query);
      return false;
    });
    if (fogTimer.gpu.length > 600) fogTimer.gpu.splice(0, fogTimer.gpu.length - 600);
    if (!ext || fogTimer.pending.length > 8) return null;
    const query = gl.createQuery();
    gl.beginQuery(ext.TIME_ELAPSED_EXT, query);
    return query;
  };
  const timerEnd = (query) => {
    if (!query) return;
    fogTimer.gl.endQuery(fogTimer.ext.TIME_ELAPSED_EXT);
    fogTimer.pending.push(query);
  };

  let planLevel = null;
  let planRect = null;
  let mistOn = false;
  const showPlan = (level, rect, rooms) => {
    if (fogLevel !== null && fogLevel !== level) fogSelect(level, null);
    planLevel = level;
    planRect = rect;
    fogLevel = level;
    if (rooms) rooms.forEach((room) => { if (room.button) fogButtons[room.name] = room.button; });
    fogMeta();
  };
  /* want: room name -> weight (0.95 picked, 0.8 pointed at or named by the guide). Only the strongest gets fog. */
  let fogWant = null;
  const setRooms = (level, want) => {
    let best = null;
    Object.keys(want || {}).forEach((name) => { if (want[name] > 0 && (!best || want[name] > want[best])) best = name; });
    fogWant = { level, name: best };
    if (FOG.meta) fogSelect(level, best);
    else if (best) fogMeta().then(() => { if (fogWant && fogWant.name === best) fogSelect(level, best); });
  };
  let lastMist = 0;
  /* One frame of the plan's fog; false once nothing is selected or thinning away (the film is paused then). */
  const drawPlan = (now) => {
    if (!renderer || planLevel === null || !planRect) return false;
    const dt = Math.min((now - (lastMist || now)) / 1000, 0.1);
    lastMist = now;
    for (let i = fogActive.length - 1; i >= 0; i -= 1) {
      const item = fogActive[i];
      const { video } = item.film;
      if (item.film.failed || item.film.level !== planLevel) { video.pause(); fogActive.splice(i, 1); continue; }
      const ready = video.readyState >= 2;
      if (item.state === 'in') {
        if (ready) item.grow = Math.min(1, item.grow + dt / FOG.inSeconds);
        item.fade = Math.min(1, item.fade + dt / FOG.swapSeconds);
      } else {
        item.fade = Math.max(0, item.fade - dt / (item.outSeconds || FOG.outSeconds));
        if (item.fade <= 0 || !ready) { video.pause(); fogActive.splice(i, 1); continue; }
      }
      const u = item.film.mesh.material.uniforms;
      u.grow.value = item.grow;
      u.fade.value = item.fade;
    }
    const busy = fogActive.length > 0;
    const shown = fogActive.filter((item) => item.film.video.readyState >= 2);
    const t0 = performance.now();
    placeOver(planRect, Math.min(MIST_RATIO, 1400 / Math.max(1, planRect.w)));
    renderer.setRenderTarget(null);
    renderer.clear(true, true, true);
    if (!busy) { mistOn = false; return false; }
    mistOn = true;
    if (shown.length) {
      shown.forEach((item) => fogScene.add(item.film.mesh));
      const query = timerStart();
      renderer.render(fogScene, fogCamera);
      timerEnd(query);
      shown.forEach((item) => fogScene.remove(item.film.mesh));
      fogTimer.cpu.push(performance.now() - t0);
      if (fogTimer.cpu.length > 600) fogTimer.cpu.shift();
      fogTimer.frames += 1;
    }
    return true;
  };
  const hidePlan = () => {
    fogActive.splice(0).forEach((item) => item.film.video.pause());
    planLevel = null; planRect = null; mistOn = false; clearAll();
  };

  /* A stop's camera (walkthrough.js): standing at eye, looking along yaw/pitch (degrees, world: yaw from +z toward +x),
     fov (vertical) and aspect, as the panorama's view is shown. */
  const stopCamera = new THREE.PerspectiveCamera(56, 16 / 9, 0.05, 500);
  const look = new THREE.Vector3();
  const setStopCamera = (eye, yaw, pitch, fov, aspect) => {
    const y = THREE.MathUtils.degToRad(yaw);
    const p = THREE.MathUtils.degToRad(pitch);
    stopCamera.position.set(eye[0], eye[1], eye[2]);
    look.set(eye[0] + Math.sin(y) * Math.cos(p), eye[1] + Math.sin(p), eye[2] + Math.cos(y) * Math.cos(p));
    stopCamera.up.set(0, 1, 0);
    stopCamera.lookAt(look);
    stopCamera.fov = fov;
    stopCamera.aspect = aspect;
    stopCamera.updateProjectionMatrix();
    stopCamera.updateMatrixWorld();
    return stopCamera;
  };
  const inCamera = new THREE.Vector3();
  const spot = new THREE.Vector3();
  /* World points through the stop's camera: NDC (x, y), or null for one behind the camera (the live site's test). */
  const projectStop = (points) => {
    stopCamera.matrixWorldInverse.copy(stopCamera.matrixWorld).invert();
    if (points.some((p) => inCamera.set(p[0], p[1], p[2]).applyMatrix4(stopCamera.matrixWorldInverse).z > -0.05)) return null;
    return points.map((p) => { spot.set(p[0], p[1], p[2]).project(stopCamera); return [spot.x, spot.y]; });
  };

  window.Live3D = {
    load, prepare, canvas, bandCanvas, ok: () => !!renderer && !!table,
    drawOrbit, pickOrbit, tipOf, clear: clearAll,
    showPlan, setRooms, drawPlan, hidePlan, fitPlan, mistOn: () => mistOn, fogStats,
    setStopCamera, projectStop,
    debug: { scene, floors, orbitCamera, posePlan, planShift, GLOW, roomShapes },
  };
})();
