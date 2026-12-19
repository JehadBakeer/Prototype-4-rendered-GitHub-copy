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
  const frame = window.SiteFrame || (() => new Promise((done) => requestAnimationFrame(done)));
  const clamp = (v, a, b) => Math.min(Math.max(v, a), b);
  const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  /* The new interface (2026-12-17, owner's UI boards PDF: "remove and forget all the ui currently built"): ui.js draws
     every control and leads the visit; this file only plays the films, the orbit and the plans for it. The old controls
     (floor tips, room cards, the Play button, wheel steps) stay off while NEW_UI is on. */
  const NEW_UI = true;
  /* No orbit (owner 12-17: "remove the orbit and keep the landing then settling on top"): the opening's lift ends on the
     rest view and stays there; floors light up under the pointer (a finger: first tap lights, second goes in) and a
     click goes in. The orbit film is only still used, held on that same frame, for the floor films. */
  const REST = true;
  /* The orbit back on top of the rest view (owner 12-17: "reimplement the orbit but at 60fps", "no need to refilm"): the
     60 fps orbit films load once the house is on screen; from then a drag at the rest view turns the house (the orbit's
     frame at the opening's end time is the rest view). Until they are in, the rest view stays a still. */
  let orbitLive = false;
  window.SiteRest = REST;
  /* When the orbit films start: once the rooms are all kept, or at the first drag on the house, whichever comes first. */
  let wantOrbit;
  const orbitWanted = new Promise((go) => { wantOrbit = go; });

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
  /* Start walkthrough stays hidden until the opening film has ended and the orbit film has taken over (2026-12-09). */
  let openingOver = false;
  const setMode = (next) => {
    mode = next;
    app.dataset.mode = next;
    $('floor-index').hidden = $('prompt').hidden = $('legal').hidden = true;
    $('start-walk').hidden = next !== 'building' || !openingOver;
    $('orbit-scrub').hidden = next !== 'building';
    $('unit').hidden = next !== 'floor';
    markersBox.hidden = next !== 'floor';
    if (next !== 'building') setHover(null);
    /* only the scene on screen works (PERFORMANCE PHASE 01): the orbit is suspended while a plan, a stop or a flight is up */
    if (next === 'building') orbitRenderer.resume(); else if (next === 'floor' || next === 'show') orbitRenderer.suspend();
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
    /* Phones fill the screen whatever it crops (2026-12-19, owner picked "fill by cropping" over bars on an upright phone). */
    const phone = window.SiteTouch && SiteTouch.small;
    if (!phone && w * scale * 0.64 > box.width) scale = box.width / (w * 0.64);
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
  const basePlanPlace = () => {
    const box = stageBox();
    /* Never narrower than the screen (2026-12-07, owner: "why is there side bars"): on a wide screen the plan and its
       films are made wide enough to reach both sides, rather than leaving bars of blurred ground beside them. */
    let scale = Math.max((box.height * PLAN_ZOOM) / plans.height, box.width / plans.width);
    /* A screen standing upright (phones and tablets held upright, 2026-12-13): sized by its width instead, so the house's
       rooms (nearly the picture's whole width) reach across it rather than running off both sides. */
    if (box.height > box.width) scale = box.width / (plans.width * 0.92);
    /* A phone held sideways (2026-12-15, owner's iPhone screenshots: the top bar covered the plan's top rooms): the whole
       plan fits between the top bar and the floor buttons. */
    let top = 0;
    let room = box.height;
    if (window.SiteTouch && SiteTouch.small && box.width > box.height) {
      /* Fitted to the house itself, not the whole picture with its lawns (2026-12-15, owner's screenshots: the plan
         looked small): the rooms' outer edges on every floor sit within HOUSE of the picture. */
      const HOUSE = { x0: 0.018, x1: 0.988, y0: 0.21, y1: 0.84 };
      top = 84;
      room = box.height - top - 46;
      const hw = HOUSE.x1 - HOUSE.x0;
      const hh = HOUSE.y1 - HOUSE.y0;
      scale = Math.min((box.width - 16) / (plans.width * hw), room / (plans.height * hh));
      /* No side bars (2026-12-15, owner: "Remove the side bars"): never narrower than the screen. */
      scale = Math.max(scale, box.width / plans.width);
      const w = plans.width * scale;
      const h = plans.height * scale;
      const cx = (box.width - w) / 2;
      const cy = top + room / 2 - (HOUSE.y0 + hh / 2) * h;
      return { x: cx, y: cy, w, h };
    }
    const w = plans.width * scale;
    const h = plans.height * scale;
    return { x: (box.width - w) / 2, y: top + (room - h) / 2, w, h };
  };
  /* rot: the plan picture turned about its own centre (radians; the new interface's card turns the plan upright on a screen
     held upright, 2026-12-17). */
  const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, w: a.w + (b.w - a.w) * t, h: a.h + (b.h - a.h) * t, rot: (a.rot || 0) + ((b.rot || 0) - (a.rot || 0)) * t });
  /* The new interface's plan card (ui.js setPlanView): the plan drawn inside a box of the stage, fitted to the floor's
     rooms (bounds, 0..1 of the picture), zoomed and panned by the visitor, and eased in from the full-screen place the
     flight lands on (mix 0 -> 1). */
  let planView = null;
  const fullPlanPlace = basePlanPlace;
  const cardPlanPlace = () => {
    const v = planView;
    const b = v.bounds || { x0: 0, x1: 1, y0: 0, y1: 1 };
    const bw = (b.x1 - b.x0) * plans.width;
    const bh = (b.y1 - b.y0) * plans.height;
    /* turned a quarter (upright card): the floor's width runs down the card */
    const rot = v.rot || 0;
    const quarter = Math.abs(Math.sin(rot)) > 0.5;
    /* pad: the card's top and bottom strips under the floating tabs and buttons (desktop, 2026-12-17), kept clear of the plan */
    const pt = (v.pad && v.pad.t) || 0;
    const pb = (v.pad && v.pad.b) || 0;
    const fh = Math.max(60, v.box.h - pt - pb);
    const fit = quarter ? Math.min(v.box.w / bh, fh / bw) : Math.min(v.box.w / bw, fh / bh);
    const scale = fit * (v.zoom || 1);
    const w = plans.width * scale;
    const h = plans.height * scale;
    const cx = v.box.x + v.box.w / 2 + (v.panX || 0);
    const cy = v.box.y + pt + fh / 2 + (v.panY || 0);
    /* the floor's middle lands on (cx, cy): the picture's centre sits back from it by the turned offset */
    const dx = ((b.x0 + b.x1) / 2 - 0.5) * w;
    const dy = ((b.y0 + b.y1) / 2 - 0.5) * h;
    const c = Math.cos(rot);
    const sn = Math.sin(rot);
    const mx = cx - (dx * c - dy * sn);
    const my = cy - (dx * sn + dy * c);
    return { x: mx - w / 2, y: my - h / 2, w, h, rot };
  };
  const placedPlan = () => {
    if (!planView || !planView.box) return fullPlanPlace();
    /* The plan stays where the floor film lands (owner 12-18: "it settles then realigns"): the film ends on the card's
       place itself, and only the card's rounded frame eases in around it (mix, drawPlan's clip). */
    return cardPlanPlace();
  };
  const planPlace = placedPlan;

  /* The plan's own blurred ground fills the stage round the plan picture, as the live plan's ground reaches the screen's
     edges whatever its shape. */
  const planFill = Object.assign(document.createElement('div'), { className: 'plan-fill' });
  /* The plan's blurred ground: blurred once into a small picture (about 200 px wide) and shown scaled up, so the
     graphics card does not blur the whole screen again on every frame its fade changes (it was a CSS blur of 28 px). */
  const bakedFills = new Map();
  const bakeFill = (f, img) => {
    if (bakedFills.has(f.level) || !img || !img.naturalWidth) return;
    const w = 200;
    const h = Math.round((w * img.naturalHeight) / img.naturalWidth);
    const scale = w / Math.max(1, stageBox().width || 1530);
    const c = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const x = c.getContext('2d');
    x.filter = `blur(${(28 * scale).toFixed(2)}px) brightness(0.92)`;
    const pad = Math.ceil(28 * scale * 2);
    x.drawImage(img, -pad, -pad, w + pad * 2, h + pad * 2);
    /* Encoded off the page's thread (2026-12-10, smoothness: toDataURL here held the page ~130 ms as a plan loaded). */
    bakedFills.set(f.level, null);
    c.toBlob((blob) => { if (blob) bakedFills.set(f.level, URL.createObjectURL(blob)); else bakedFills.delete(f.level); }, 'image/jpeg', 0.9);
  };
  const setPlanFill = (f, opacity) => {
    if (f) {
      const baked = bakedFills.get(f.level);
      planFill.classList.toggle('baked', !!baked);
      planFill.style.backgroundImage = `url("${baked || f.image}")`;
    }
    const o = String(opacity);
    if (planFill.style.opacity !== o) planFill.style.opacity = o;
  };

  /* ---------- The orbit film (2026-12-05, owner: "I want the orbit to be a video that is rendered like the rest of the
     site ... Load that video when the site starts, fully"): one film, orbit.mp4, fetched whole before the orbit shows and
     played by the browser for the slow turn. Turning by hand is the scrub (owner, 2026-12-05: "make the scrub interactable
     from anywhere"): a drag anywhere on the orbit, or on the scrub bar, puts the film straight on the angle asked for.
     (orbit-reverse.mp4, the film backwards for a drag that played it in reverse, is no longer needed.) ---------- */
  const video = $('orbit-video');
  /* THE DRAG COPY (2026-12-13, owner: "we need a work around for this"): at 1600 x 900 every jump in the film costs about
     50 ms, so a drag showed only ~18 pictures a second. As YouTube shows small previews while its bar is dragged, a drag
     (and its coast, and the quick turn before a floor's flight) jumps through orbit-drag.mp4, the same frames at 854 x 480
     (~16 ms a jump), laid over the sharp film; once the turn stops the sharp film is put on the same frame and the copy
     goes as soon as that frame is on screen. The slow turn and anything still always show the sharp film. */
  const dragVideo = $('orbit-drag-video');
  let dragReady = false;
  let fast = false;
  const frameBox = $('orbit-frame');
  const placeVideo = () => {
    if (!orbit) return;
    const at = orbitPlace();
    Object.assign(frameBox.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
    [video, dragVideo].forEach((film) => Object.assign(film.style, { width: `${at.w}px`, height: `${at.h}px` }));
  };
  const duration = () => orbit.seconds;
  const wrapTime = (t) => ((t % duration()) + duration()) % duration();
  const RATE = { min: 1 / 16, max: 6 };
  const active = video;
  /* The film's time of the frame on screen (from the film itself, as each frame goes up). */
  let shownTime = 0;
  const filmTimeNow = () => shownTime;
  const forwardTime = (film, t) => wrapTime(t);
  const show = () => {};
  const pauseFilms = () => { if (!video.paused) video.pause(); };
  /* The forward film, still, on time t (for the flights, which start and end on known frames). */
  /* The drag copy taken off once the sharp film's frame is up (its own frame callback does it, or two screen frames after
     the seek if the sharp film was already on that frame). */
  /* The drag copy lies OVER the sharp film while the hand turns it (owner 12-18: "the small film on top when there is
     input, the big one otherwise"); the sharp film is never taken off, so if the copy has no picture for a moment the sharp
     one shows through, never the empty ground. The copy goes off (is-off) two screen frames after the sharp film's own
     frame is up, so that frame is surely on screen first. */
  let dragOffSoon = false;
  const hideDrag = () => {
    if (fast || dragVideo.classList.contains('is-off') || dragOffSoon) return;
    dragOffSoon = true;
    requestAnimationFrame(() => requestAnimationFrame(() => { dragOffSoon = false; if (!fast) dragVideo.classList.add('is-off'); }));
  };
  const holdAt = (t) => new Promise((done) => {
    pauseFilms();
    switching = null;
    fast = false;
    show(video);
    shownTime = wrapTime(t);
    /* The drag copy is taken off when the sharp film's frame is actually up (onFrame), not at 'seeked', which can come
       before it is painted: hidden then, the sharp film's old frame showed for a moment (owner 12-18: "the screen blinks
       between two orbit films"). A late fallback in case no new frame comes. */
    const ended = () => { setTimeout(hideDrag, 1200); done(); };
    if (Math.abs(video.currentTime - shownTime) < 0.25 / orbit.fps && !video.seeking) { ended(); return; }
    video.currentTime = shownTime + 0.25 / orbit.fps;
    let finished = false;
    const end = () => { if (finished) return; finished = true; ended(); };
    video.addEventListener('seeked', end, { once: true });
    setTimeout(end, 600);
  });
  let switching = null;
  /* Plays the slow turn at v film-seconds a second (still at 0). */
  const drive = (v) => {
    if (switching) return;
    if (v < RATE.min * 0.5) { pauseFilms(); return; }
    const rate = clamp(v, RATE.min, RATE.max);
    if (Math.abs(active.playbackRate - rate) > 0.01) active.playbackRate = rate;
    if (active.paused) active.play().catch(() => {});
  };

  /* ---------- The scrub bar (2026-12-05, owner: "add a scrub"): its handle stands at the film's angle and moves as the
     house turns; dragging it puts the forward film on that angle (a seek, one at a time, always to the latest place
     asked for). Letting go, the turn waits 4 s and picks up over 2 s, as after a drag on the house. ---------- */
  const scrubBox = $('orbit-scrub');
  const scrubRange = $('orbit-scrub-range');
  let scrubbing = false;
  let scrubSeek = { busy: false, want: null };
  const showScrub = () => {
    const at = (shownTime / duration()) * 100;
    scrubRange.style.setProperty('--at', `${at}%`);
    if (!scrubbing) scrubRange.value = String(Math.round(shownTime * orbit.fps));
  };
  const seekScrub = () => {
    if (scrubSeek.busy || scrubSeek.want === null) return;
    const target = scrubSeek.want;
    scrubSeek.want = null;
    scrubSeek.busy = true;
    pauseFilms();
    switching = null;
    show(video);
    const film = fast ? dragVideo : video;
    film.currentTime = target + 0.25 / orbit.fps;
    let finished = false;
    /* The film's time, the lit floor and the tip are taken only from the frame actually put on screen (onFrame), not
       from the seek's end (2026-12-13, owner: "the frame reverts when the masks apply"): the seek ended before its frame
       was up, so the glow went ahead to the new frame, then a late frame callback for the old one pulled it back. */
    const end = () => {
      if (finished) return;
      finished = true;
      scrubSeek.busy = false;
      seekScrub();
    };
    film.addEventListener('seeked', end, { once: true });
    setTimeout(end, 600);
  };
  let scrubLast = null;
  const scrubTo = (frameNumber) => {
    const want = wrapTime(Math.round(frameNumber) / orbit.fps);
    /* Already on (or on its way to) that frame: no new seek. */
    if (scrubLast !== null && Math.abs(want - scrubLast) < 0.5 / orbit.fps) return;
    scrubLast = want;
    scrubSeek.want = want;
    seekScrub();
  };
  /* ---------- The orbit renderer (PERFORMANCE PHASE 01; docs/ORBIT-RENDERER.md). Everything below this object (the
     hand, the easing, the coast, the floors, the guided 360) speaks to the house's picture only through it, in turn
     progress 0..1 (0 = the street side, frame 0 of the film; increasing = the film's own direction). A future renderer
     (the Gaussian splat, phase 02) replaces this object; the video specifics (two films, frame callbacks, seeks) stay
     inside it. Flights and the rest view still hold the film on exact frames (holdAt), video-only by nature. ---------- */
  let orbitSuspended = false;
  const orbitRenderer = {
    kind: 'video',
    /* resolves once the renderer can show any angle (the interaction film is in) */
    initialize: () => window.SiteOrbitReady || Promise.resolve(false),
    activate() { orbitSuspended = false; placeVideo(); },
    /* show the angle at progress p (0..1, wraps); coalesced: one seek at a time, always to the latest angle asked for */
    setProgress(p) { if (orbit) scrubTo(p * turnFrames()); },
    /* the angle on screen now, from the frame actually presented */
    get progress() { return orbit ? shownTime / duration() : 0; },
    /* the slow turn: rate in turns per second (0 = still) */
    play(turnsPerSecond) { if (!orbit || orbitSuspended) { pauseFilms(); return; } drive(turnsPerSecond * duration()); },
    resize() { placeVideo(); },
    suspend() { orbitSuspended = true; pauseFilms(); },
    resume() { orbitSuspended = false; },
    dispose() {
      pauseFilms();
      [video, dragVideo].forEach((film) => {
        const src = film.getAttribute('src');
        film.removeAttribute('src');
        film.load();
        if (src && src.startsWith('blob:')) URL.revokeObjectURL(src);
      });
      orbitLive = false;
    },
  };
  window.SiteOrbitRenderer = orbitRenderer;
  /* The frame count of a full turn, and how many frames a pixel of drag anywhere is: as the live site's OrbitControls,
     one stage height of drag is one whole turn (owner, 2026-12-05: "do one to four now", item 1; 0.46 deg a pixel at
     790 px). The scrub bar keeps its own: its width is the whole turn. */
  const turnFrames = () => Math.round(duration() * orbit.fps);
  const framesPerPixel = () => turnFrames() / Math.max(200, stageBox().height || 790);
  /* The most the film turns from one shown frame to the next (item 2): 5 degrees, so even a very fast flick moves in
     even steps. */
  const MAX_STEP_DEG = 5;
  /* The eased turn (owner, 2026-12-05: "add the easing"): the hand, on the bar or anywhere on the orbit, sets where the
     turn is going (goal, in frames, not wrapped); the film follows it as the live site's OrbitControls damping does,
     catching up 0.03 of what is left each 60th of a second while the hand drags (owner, 2026-12-05: "make it ease more"; the live site's is 0.05) and 0.05 in the coast after ("the coast isn't an issue"), and coasts to a stop after the hand lets go. The 1.5 s wait
     before the slow turn starts again is counted from when the coast ends. */
  const turn = { cur: 0, goal: 0, on: false, braking: true, movedAt: 0 };
  /* The coast after the hand lets go brakes harder (2026-12-10, owner: "make the glide ease at the end faster so that i
     can easily stop where i want"): it leaves at the speed the drag had, then takes up 0.12 of what is left each 60th of
     a second (was 0.05), and only 0.03 / 0.12 of the way still to go is kept, so it settles in about half a second, a
     quarter as far on from where the hand let go. The live site does the same (walk.js, ORBIT_COAST). The same brake
     when the hand stops but still holds the button (owner, 2026-12-11: "make it stop even if i didnt release the mouse"):
     no move for HAND_STILL_MS counts as letting go, and a move after it carries on from where the film stopped. */
  const COAST = 0.12;
  const HAND_STILL_MS = 80;
  const startTurn = () => {
    if (turn.on) return;
    pauseFilms();
    if (dragReady) fast = true;
    scrubLast = null;
    turn.cur = shownTime * orbit.fps;
    turn.goal = turn.cur;
    turn.braking = true;
    turn.on = true;
  };
  const scrubEnd = () => {
    if (!scrubbing) return;
    scrubbing = false;
  };
  scrubRange.addEventListener('pointerdown', () => {
    if (mode !== 'building' || busy) return;
    scrubbing = true;
    pending = 0;
    speed = 0;
    resumeAt = Infinity;
    setHover(null);
  });
  scrubRange.addEventListener('input', () => {
    if (mode !== 'building' || busy) return;
    pending = 0;
    speed = 0;
    resumeAt = Infinity;
    startTurn();
    /* The handle's place as an angle, taken the near way round from where the turn is going. */
    const at = Number(scrubRange.value);
    turn.goal = at + turnFrames() * Math.round((turn.goal - at) / turnFrames());
  });
  ['pointerup', 'pointercancel', 'lostpointercapture', 'change'].forEach((type) => scrubRange.addEventListener(type, scrubEnd));

  /* ---------- The floor pointed at: its glow, its tip and the leader line (tour.js setHoverFloor), drawn live ---------- */
  let live = window.Live3D || null; /* set once live3d.js is in (window.Live3DReady, loaded after the first screen) */
  let liveOk = false;
  let hoverLevel = null;
  const detailsOf = (level) => SITE.floors[level] || {};
  const glows = [0, 0, 0];
  const glowTargets = [0, 0, 0];
  function setHover(level) {
    if (hoverLevel === level) return;
    hoverLevel = level;
    glowTargets.fill(0);
    tip.hidden = level === null;
    leader.toggleAttribute('hidden', level === null);
    if (level === null) return;
    /* A soft click as the pointer lands on a floor or room (2026-12-10, owner: "slick cliking noises when hovering the floors or rooms"). */
    if (window.Sound) Sound.play('hover');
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
  function placeTip() {
    if (hoverLevel === null) return;
    let spot = liveOk ? live.tipOf(hoverLevel, filmTimeNow()) : null;
    if (!spot && orbit.tips && orbit.tips.length) {
      const n = orbit.tips.length;
      const sample = orbit.tips[Math.round((filmTimeNow() / duration()) * n) % n];
      spot = sample && sample[hoverLevel];
    }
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
  /* The floor under a point of the screen, in the frame on screen: a raycast at the live site's hit boxes round each floor. */
  const floorAt = (clientX, clientY) => {
    if (!orbit || !liveOk) return null;
    const box = stageBox();
    const at = orbitPlace();
    return live.pickOrbit((clientX - box.left - at.x) / at.w, (clientY - box.top - at.y) / at.h, filmTimeNow());
  };
  /* The lit floor drawn for the frame on screen (only while one glows or fades). */
  let glowDrawn = false;
  const drawGlow = () => {
    if (!liveOk) return;
    /* Not over another film (2026-12-12, owner: "the masks glitch when the guide highlights them"): during the opening
       drop, and any flight that is not the floor glide, the orbit film is held under the flight, so a glow drawn for the
       orbit's frame landed in the wrong place. It shows once the orbit is on screen again. */
    const on = (mode === 'building' || gliding) && !(busy && !gliding) && glows.some((g) => g > 0);
    if (!on) {
      if (glowDrawn) { live.clear(); glowDrawn = false; }
      return;
    }
    live.drawOrbit(filmTimeNow(), glows, orbitPlace());
    glowDrawn = true;
  };

  /* Every frame either film puts on screen: its time noted, the lit floor and the tip moved with it. */
  let pointer = null;
  let drag = null;
  let frameNo = 0;
  const onFrame = (film) => function frameUp(now, meta) {
    /* The sharp film's frames count unless the drag copy is in use; the copy's only while it is. */
    const counts = film === dragVideo ? fast : !fast;
    if (film === dragVideo && fast && dragVideo.classList.contains('is-off')) dragVideo.classList.remove('is-off');
    if (film === video && !fast) hideDrag();
    if (counts && !switching && (mode === 'building' || gliding)) {
      frameNo += 1;
      shownTime = forwardTime(film, meta.mediaTime);
      showScrub();
      if (pointer && !drag && !busy && frameNo % 4 === 0) setHover(floorAt(pointer.x, pointer.y));
      drawGlow();
      placeTip();
    }
    film.requestVideoFrameCallback(frameUp);
  };

  /* ---------- The turn, as the live orbit feels (ORBIT: 55 s round, waits 4 s after a drag, picks up over 2 s; the drag
     through OrbitControls' damping): the hand's movement is taken up a share at a time, and that becomes how fast the
     film plays, forward or in reverse ---------- */
  /* The wait after a drag or the coast before the slow turn starts again: 1.5 s (owner, 2026-12-05: "make the pause
     after gliding less 1-2 secs max"; the live site's is 4 s). */
  const RESUME_MS = 1500;
  const EASE_SECONDS = 2;
  let speed = 0;
  /* The slow turn by itself is back (owner 12-18: "bring back the auto orbit"), from the rest view once the orbit is in. */
  const AUTO_TURN = true;
  let pending = 0;
  let resumeAt = 0;
  let last = performance.now();
  let gliding = null;
  let autoAt = null;
  let autoTick = -1;
  let loopTick = 0;
  /* The new interface's 360° tour (owner's PDF, board 3): the orbit film plays by itself from where the opening hands
     over, once round to the street side (time 0, where every floor's flight starts). Pause holds it; a drag on the house
     pauses it (the visitor takes over); play carries on from wherever it stands, forward to the street side. */
  const orbitTour = { on: false, paused: false, rate: 1.5, to: 0, from: 0, last: null, progress: 0 };
  const endOrbitTour = () => {
    orbitTour.on = false;
    orbitTour.progress = 1;
    pauseFilms();
    holdAt(orbitTour.to).then(() => window.dispatchEvent(new CustomEvent('site-orbit-done')));
  };
  const orbitTourStep = () => {
    const D = duration();
    const total = wrapTime(orbitTour.to - orbitTour.from) || D;
    const left = wrapTime(orbitTour.to - shownTime);
    if (orbitTour.last !== null && (left < 1.5 / orbit.fps || left > orbitTour.last + D / 2)) { endOrbitTour(); return; }
    orbitTour.last = left;
    orbitTour.progress = clamp(1 - left / total, 0, 1);
  };
  /* A page out of sight (another tab, the window minimised; PERFORMANCE PHASE 01): the screen-frame loop stops by
     itself, but a film the browser plays kept decoding; the slow turn is paused and eases in again on return. */
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden || !orbit) return;
    if (mode === 'building' && !busy && !gliding) { pauseFilms(); speed = 0; resumeAt = performance.now() + RESUME_MS; }
  });
  /* Read-only state for measuring. */
  window.orbitState = () => ({ shownTime, pending, speed, active: 'forward', rate: active.playbackRate, paused: active.paused && autoAt === null, switching: !!switching });
  const loop = (now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (orbit && gliding) {
      /* The quick turn before a floor's flight: the film scrubbed along the eased path to the angle the flight starts
         from (the way the scrub bar moves it), then held on its exact frame. */
      const t = Math.min(1, (now - gliding.start) / gliding.ms);
      if (t >= 1) {
        if (!scrubSeek.busy) {
          const { to, done } = gliding;
          gliding = null;
          holdAt(to).then(done);
        }
      } else {
        pauseFilms();
        orbitRenderer.setProgress(((gliding.from + gliding.by * smoother(t)) * orbit.fps) / turnFrames());
      }
    } else if (mode === 'building' && orbit && !busy) {
      const held = (drag && drag.moved) || scrubbing;
      if (turn.on) {
        /* Scrubbing, on the bar or anywhere on the orbit: the film eased toward the hand, then coasting to a stop. */
        const maxStep = (MAX_STEP_DEG / 360) * turnFrames() * Math.max(1, dt * 60);
        /* Less ease both ways (2026-12-07, owner: "make the glide less floaty", then "more responsive, the ease in and
           out lower"): the film takes up 0.12 of what is left each 60th of a second while the hand drags (it was 0.03)
           and 0.15 in the coast after (it was 0.05). */
        const braking = !scrubbing && (!held || now - turn.movedAt > HAND_STILL_MS);
        if (braking && !turn.braking) {
          const cut = (turn.goal - turn.cur) * (1 - 0.03 / COAST);
          turn.goal -= cut;
          if (drag && drag.from !== null) drag.from -= cut;
        }
        turn.braking = braking;
        const step = clamp((turn.goal - turn.cur) * (1 - Math.pow(braking ? 1 - COAST : held ? 0.97 : 0.95, dt * 60)), -maxStep, maxStep);
        turn.cur += step;
        if (window.Sound && dt > 0) Sound.drift(((Math.abs(step) / turnFrames()) * 360) / dt / 240);
        if (!held && Math.abs(turn.goal - turn.cur) < 0.5) {
          turn.cur = turn.goal;
          turn.on = false;
          resumeAt = now + RESUME_MS;
        }
        if (turn.on) orbitRenderer.setProgress(turn.cur / turnFrames());
        /* Stopped: the sharp film put on the frame the turn ended on, and the drag copy taken off once it is up. */
        else holdAt(Math.round(turn.cur) / orbit.fps);
        speed = 0;
        autoAt = null;
        orbitRenderer.play(0);
      } else if (held) {
        speed = 0;
        autoAt = null;
        orbitRenderer.play(0);
      } else if (orbitTour.on && !orbitTour.paused) {
        speed = 0;
        autoAt = null;
        if (!scrubSeek.busy) { scrubLast = null; orbitRenderer.play(orbitTour.rate / duration()); }
        orbitTourStep();
      } else {
        /* The film by itself: still for 1.5 s after a drag, then picking up to full speed over 2 s. Stepped frame by frame
           (a seek each screen frame, as the scrub), not played: the 120 fps film (owner, 2026-12-05: "render the house
           orbit at 480p and twice the frame rate"), played, put up only about 30 pictures a second on a 60 Hz screen. */
        /* Held still while the browser window is not the one in front (2026-12-12, CPU check): the turn is a video seek
           every screen frame, about a third of this laptop's CPU, so it only runs while someone is looking; it eases back
           in when the window is focused again. */
        /* Played again, not stepped (2026-12-13, owner: "the orbit is lagging now" after it went back to 1600 x 900): at
           that size a seek took about 42 ms, so stepping showed only about 24 pictures a second. The film is 60 fps now
           and the browser plays it straight through, picking up speed by its playback rate. */
        /* At rest, as the live site (2026-12-16, owner: "replace the orbit with the resting position at the end"): the film
           no longer turns on its own after the opening or a drag; dragging still turns it. AUTO_TURN brings the turn back. */
        speed = !AUTO_TURN || now < resumeAt || !document.hasFocus() || (REST && (!orbitLive || !openingOver)) ? 0 : Math.min(1, speed + dt / EASE_SECONDS);
        if (speed > 0 && restOnFlight) leaveRestStill();
        autoAt = null;
        if (speed > 0 && !scrubSeek.busy) { scrubLast = null; orbitRenderer.play(speed / duration()); } else if (speed <= 0) orbitRenderer.play(0);
      }
    }
    loopTick += 1;
    if (orbit) {
      let moving = false;
      for (let i = 0; i < 3; i += 1) {
        if (glows[i] === glowTargets[i]) continue;
        glows[i] += (glowTargets[i] - glows[i]) * (1 - Math.pow(0.82, dt * 60));
        if (Math.abs(glows[i] - glowTargets[i]) < 0.01) glows[i] = glowTargets[i];
        moving = true;
      }
      /* The film still (no frames coming up): the fading glow drawn here instead. */
      if (moving && active.paused) drawGlow();
    }
    if (mode === 'floor' && liveOk && (live.mistOn() || mistWanted)) mistWanted = live.drawPlan(now);
    if (flightRun) flightRun(now);
    requestAnimationFrame(loop);
  };
  let mistWanted = false;

  /* iPhones (2026-12-17, owner: "the phone site dragging on the orbit doesn't work"): Safari on an iPhone, above all in
     Low Power Mode, will not start a film that was never started by a tap, and a film that never played shows no frame
     for a jump, so the turn by hand (jumps in a still film) did nothing. On touch screens each orbit film is started
     and stopped once inside a tap (the Play button, or the first touch on the orbit), which lets it play and jump from then on. */
  let filmsUnlocked = false;
  let flightUnlocked = false;
  const unlockFilms = () => {
    /* The flight player too (owner 12-18, phone: "the site doesn't play, it shows a still image and voice"): the opening
       is started after a few waits, outside the Start tap, which a phone in Low Power Mode refuses; started and stopped
       once inside the tap, it may play from then on. */
    if (!flightUnlocked && window.SiteTouch && SiteTouch.touch && flightVideo.getAttribute('src') && flightVideo.paused) {
      flightUnlocked = true;
      try { const p = flightVideo.play(); flightVideo.pause(); if (p && p.catch) p.catch(() => {}); } catch (error) { flightUnlocked = false; }
    }
    if (filmsUnlocked || !(window.SiteTouch && SiteTouch.touch)) return;
    filmsUnlocked = true;
    [video, dragVideo].forEach((film) => {
      if (!film.getAttribute('src') || !film.paused) return;
      const started = film.play();
      if (started) started.then(() => { if (!openingOver || turn.on || drag) film.pause(); }).catch(() => { filmsUnlocked = false; });
    });
  };
  view.addEventListener('touchend', () => { if (mode === 'building') unlockFilms(); }, { passive: true });
  view.addEventListener('pointerdown', (event) => {
    if (mode !== 'building' || busy) return;
    drag = { x: event.clientX, from: null, moved: false, id: event.pointerId };
    view.setPointerCapture(event.pointerId);
  });
  view.addEventListener('pointermove', (event) => {
    if (mode !== 'building' || !orbit) return;
    if (event.pointerType === 'mouse') pointer = { x: event.clientX, y: event.clientY };
    if (REST && !orbitLive) {
      if (drag && event.pointerId === drag.id && openingOver && Math.abs(event.clientX - drag.x) > 6) { drag.moved = true; wantOrbit(); if (!orbitLive) window.dispatchEvent(new CustomEvent('site-orbit-wanted')); }
      if (pointer && !busy && openingOver) setHover(floorAt(pointer.x, pointer.y));
      return;
    }
    if (REST && !openingOver) return;
    if (drag && event.pointerId === drag.id) {
      if (!drag.moved && Math.abs(event.clientX - drag.x) > 6) {
        drag.moved = true;
        /* From the rest still (the opening's or a way-out film's last frame) to the orbit film on that same frame. */
        if (restOnFlight) leaveRestStill();
        app.classList.add('dragging');
        setHover(null);
        if (orbitTour.on) orbitTour.paused = true;
        window.dispatchEvent(new CustomEvent('orbit-drag'));
      }
      /* A drag anywhere on the orbit is the scrub bar's handle dragged by the same distance (owner, 2026-12-05: "make the
         scrub interactable from anywhere so if i click and drag it works even if not on the scrub"). */
      if (drag.moved) {
        pending = 0;
        resumeAt = Infinity;
        startTurn();
        /* From where the turn was going when the hand took hold (mid-coast too). */
        if (drag.from === null) drag.from = turn.goal;
        turn.goal = drag.from + (event.clientX - drag.x) * framesPerPixel();
        turn.movedAt = performance.now();      }
      return;
    }
    if (pointer && !busy) setHover(floorAt(pointer.x, pointer.y));
  });
  const endDrag = (event) => {
    if (!drag) return;
    const press = drag;
    drag = null;
    app.classList.remove('dragging');
    if (!press.moved && event && event.type === 'pointerup') {
      const level = floorAt(event.clientX, event.clientY);
      /* The new interface (2026-12-17, owner: "in the orbit i cant chose a floor or highlight it"): pointing lights a
         floor as before and a click (a finger: a second tap on the lit floor) takes the interface into its plan (ui.js). */
      if (NEW_UI) {
        if (REST && !openingOver) return;
        const go = (lv) => window.dispatchEvent(new CustomEvent('orbit-floor', { detail: lv }));
        if (event.pointerType !== 'mouse') { if (level !== null && level === hoverLevel) go(level); else setHover(level); }
        else if (level !== null) go(level);
        return;
      }
      /* A finger has no hover (2026-12-14, owner: "the highlight is not usable on phone"): the first tap on a floor
         lights it and shows its box, as pointing at it does with a mouse; a second tap on the lit floor goes in, and a
         tap off the house puts the light out. */
      if (event.pointerType !== 'mouse') {
        if (level !== null && level === hoverLevel) enterFloor(level);
        else setHover(level);
        return;
      }
      if (level !== null) enterFloor(level);
      return;
    }
    /* The coast carries on; the wait before the slow turn starts when it ends (see loop). */
    if (!turn.on) resumeAt = performance.now() + RESUME_MS;
  };
  view.addEventListener('pointerup', endDrag);
  view.addEventListener('pointercancel', endDrag);
  view.addEventListener('pointerleave', (event) => { pointer = null; if (mode === 'building' && event.pointerType === 'mouse') setHover(null); });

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
  /* The films between the orbit and the plans, and between the plans, kept in memory once fetched (owner, 2026-12-05:
     "make the process of loading potential next steps in the meantime"), one at a time after the orbit is up. */
  const filmUrls = new Map();
  const filmJobs = new Map();
  const keepFilm = (src) => {
    if (!src || filmUrls.has(src)) return Promise.resolve();
    if (!filmJobs.has(src)) filmJobs.set(src, fetch(src).then((r) => (r.ok ? r.blob() : null)).then((blob) => { if (blob) filmUrls.set(src, URL.createObjectURL(blob)); }).catch(() => {}).finally(() => filmJobs.delete(src)));
    return filmJobs.get(src);
  };
  const keepFilms = async (list) => { for (const src of list) { await keepFilm(src); await frame(); } };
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
      flightVideo.src = filmUrls.get(src) || src;
      flightVideo.load();
    });
    flightLoading = { src, promise };
    return promise;
  };
  /* Readied only once the pointer has rested on the floor for 350 ms (2026-12-13, owner: "the orbit is lagging now"): with
     the pointer still over the turning house the floor under it changes every second or so, and each change loaded
     another 1600 x 900 flight film (12 in 9 s measured, with stalls up to 335 ms). */
  let preloadTimer = 0;
  function preloadFlight(level) {
    clearTimeout(preloadTimer);
    preloadTimer = setTimeout(() => {
      if (busy || mode !== 'building' || hoverLevel !== level) return;
      const near = nearestFlight(level);
      /* At the rest view the flight player IS the picture on screen (the opening's last frame): only fetch. */
      if (near && restOnFlight) keepFilms([near.item.in]);
      else if (near && flightVideo.dataset.src !== near.item.in) loadFlight(near.item.in);
    }, 350);
  }
  /* Placed by a transform on the graphics card (no layout each frame). */
  /* A film laid on a place { x, y, w, h, rot }: scaled to it, turned about its centre (the upright plan card). */
  const filmTransform = (at, w, h) => (at.rot
    ? `translate(${at.x + at.w / 2}px, ${at.y + at.h / 2}px) rotate(${at.rot}rad) translate(${-at.w / 2}px, ${-at.h / 2}px) scale(${at.w / w}, ${at.h / h})`
    : `translate(${at.x}px, ${at.y}px) scale(${at.w / w}, ${at.h / h})`);
  const placeFlight = (at) => {
    const w = flights.width || 1600;
    const h = flights.height || 900;
    Object.assign(flightVideo.style, { left: '0px', top: '0px', width: `${w}px`, height: `${h}px`, transformOrigin: '0 0', transform: filmTransform(at, w, h) });
  };
  /* Plays a flight: its picture slides from where the orbit sits on the screen to where the plan does (or back), as the
     camera flies, placed for each frame as that frame goes up (so the slide and the picture never drift apart). It is
     shown only from its first frame on, and onFirst runs then, so the hand-over never shows a gap or a black frame. */
  let flightToken = 0;
  /* No quiet loading (stop pictures readied for a plan) while a flight or floor switch plays (2026-12-10, smoothness). */
  const holdQuiet = (on) => { if (window.Walkthrough) Walkthrough.hold = on; };
  const playFlight = (src, opts) => { holdQuiet(true); return playFlightNow(src, opts).finally(() => holdQuiet(false)); };
  const playFlightNow = (src, { moveFrames = 1, toPlan, rate = 1, onFirst, from: fromAt, to: toAt, fill = true, dissolve = 0, startAt = 0 }) => new Promise(async (done) => {
    const token = (flightToken += 1);
    const loaded = await loadFlight(src);
    if (!loaded || token !== flightToken) { done(false); return; }
    /* startAt: carries on from where the pinch-to-leave peek left the film (peekOut) */
    if (Math.abs(flightVideo.currentTime - startAt) > 0.001) {
      flightVideo.currentTime = startAt;
      await new Promise((ok) => flightVideo.addEventListener('seeked', ok, { once: true }));
    }
    flightVideo.playbackRate = rate;
    const fps = flights.fps || 60;
    /* Where it starts and ends worked out again on every frame (2026-12-17, owner: "the drop now is cropped again"): on a
       phone the screen's size changes as the browser's bars come and go, and a place taken once at the start left the
       film cropped. A place may be given as a function for that. */
    const placeOf = (given, own) => (typeof given === 'function' ? given() : given || own());
    const from = () => placeOf(fromAt, toPlan ? orbitPlace : planPlace);
    const to = () => placeOf(toAt, toPlan ? planPlace : orbitPlace);
    placeFlight(from());
    flightBox.style.opacity = '0';
    flightBox.hidden = false;
    let first = true;
    const onVideoFrame = (now, meta) => {
      if (token !== flightToken) return;
      const t = smoother(clamp((meta.mediaTime * fps) / moveFrames, 0, 1));
      placeFlight(mix(from(), to(), t));
      if (fill) setPlanFill(null, toPlan ? clamp((t - 0.6) / 0.4, 0, 1) : clamp(1 - t / 0.4, 0, 1));
      if (first) {
        first = false;
        flightBox.style.opacity = '1';
        /* dissolve: ms over which the film fades in over the picture under it (the live site's releaseStill). */
        if (dissolve) flightBox.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dissolve, easing: 'linear' });
        if (onFirst) onFirst();
      }
      flightVideo.requestVideoFrameCallback(onVideoFrame);
    };
    flightVideo.requestVideoFrameCallback(onVideoFrame);
    flightVideo.onended = () => { flightVideo.onended = null; done(token === flightToken); };
    flightVideo.play().catch(() => done(false));
  });
  const PEEK_OUT = 0.6;
  const flightRunning = () => !flightVideo.paused;
  const hideFlight = () => { holdQuiet(false); flightToken += 1; flightBox.hidden = true; flightBox.style.opacity = ''; flightVideo.pause(); flightVideo.onended = null; };

  /* The floor switches play from video elements of their own, one per film, loaded once and kept on their first frame
     (2026-12-07, owner: "it still freezes then shows the destination"): they used to borrow the flights' video, so every
     click first reloaded the switch film into it (and a plan reloads the way-out flight into it as soon as it opens), and
     on a busy PC the plan sat still for that load, and again between the two films of Ground <-> Roof Annex. */
  const switchVideos = new Map();
  const switchVideo = (src) => {
    let el = switchVideos.get(src);
    if (el) return el;
    el = Object.assign(document.createElement('video'), { className: 'flight-video', muted: true, playsInline: true, preload: 'auto', disablePictureInPicture: true });
    el.setAttribute('aria-hidden', 'true');
    el.style.visibility = 'hidden';
    el.ready = new Promise((done) => {
      el.addEventListener('canplaythrough', () => done(true), { once: true });
      el.addEventListener('error', () => done(false), { once: true });
    });
    el.src = src;
    flightBox.append(el);
    switchVideos.set(src, el);
    return el;
  };
  const readySwitches = () => ((flights && flights.switches) || []).forEach((s) => switchVideo(s.file));
  const placeSwitch = (el, at) => {
    const w = flights.width || 1600;
    const h = flights.height || 900;
    Object.assign(el.style, { left: '0px', top: '0px', width: `${w}px`, height: `${h}px`, transformOrigin: '0 0', transform: filmTransform(at, w, h) });
  };
  const restSwitch = (el) => { el.onended = null; el.pause(); el.style.visibility = 'hidden'; if (el.currentTime !== 0) el.currentTime = 0; };
  /* Plays one switch film over the plan; shown from its first frame, when the film before it (prev) is put away. Resolves
     with its element once it has ended (left on its last frame), or null if it could not play. */
  const playSwitch = (film, prev, onFirst) => { holdQuiet(true); return playSwitchNow(film, prev, onFirst).finally(() => holdQuiet(false)); };
  const playSwitchNow = async (film, prev, onFirst) => {
    const el = switchVideo(film.file);
    /* Waited for with the current plan still up, never given up on after a few seconds (2026-12-09, owner: "the site fades
       out then show the new floor": a film not ready within 5 s fell back to the fade through the veil). Some browsers
       never fire canplaythrough on a film they have whole, so its ready state is watched too. */
    const ok = await new Promise((done) => {
      const t0 = performance.now();
      el.ready.then((value) => { if (!value) done(false); });
      const look = () => {
        if (el.readyState >= 3) done(true);
        else if (el.error || performance.now() - t0 > 20000) done(false);
        else setTimeout(look, 30);
      };
      look();
    });
    if (!ok) return null;
    if (el.currentTime !== 0) {
      el.currentTime = 0;
      await new Promise((done) => el.addEventListener('seeked', done, { once: true }));
    }
    placeSwitch(el, planPlace());
    flightVideo.style.visibility = 'hidden';
    flightBox.style.opacity = '1';
    flightBox.hidden = false;
    /* Shown from its first played frame (a film held on its first frame can still show the last frame it played for an
       instant, a flash); the labels go at once, on the click. */
    /* Made visible on its first played frame but uncovered (onFirst clears the plan over it) only on the second: on its
       first frame a film can still show, for an instant, the last frame it played before it was rewound. */
    let seen = 0;
    if (!prev) setMode('moving');
    return new Promise((done) => {
      const onFrame = () => {
        seen += 1;
        if (seen === 1) el.style.visibility = 'visible';
        if (seen === 2) {
          if (prev) restSwitch(prev);
          if (onFirst) onFirst();
        }
        if (!el.ended) el.requestVideoFrameCallback(onFrame);
      };
      el.requestVideoFrameCallback(onFrame);
      el.onended = () => { el.onended = null; done(el); };
      /* A play refused once (an interrupted play request) is tried again before giving up. */
      el.play().catch(() => frame().then(() => el.play()).catch(() => done(null)));
    });
  };
  const endSwitch = (el) => {
    holdQuiet(false);
    if (el) restSwitch(el);
    flightBox.hidden = true;
    flightBox.style.opacity = '';
    flightVideo.style.visibility = '';
  };

  /* Round the orbit, the short way, to the one angle every floor's flight starts from (2026-12-04, owner: "make the
     transition to the floor a two movment thing", "make it one angle"). The quick first turn (owner: "the first of the
     two movements should be fast"): about half a second (0.45 s for a few degrees, 0.7 s for half the way round), eased
     in and out, the film scrubbed along the way as the scrub bar moves it. */
  const glideMs = (by) => 450 + 250 * Math.min(1, Math.abs(by / duration()) * 2);
  const glideTo = (by) => new Promise((done) => {
    turn.on = false;
    scrubLast = null;
    const degrees = Math.abs(by / duration()) * 360;
    if (degrees < 0.05) { holdAt(wrapTime(shownTime + by)).then(done); return; }
    pauseFilms();
    if (dragReady) fast = true;
    gliding = { from: shownTime, to: wrapTime(shownTime + by), by, start: performance.now(), ms: glideMs(by), done };
  });

  /* ---------- Into a floor's plan from the orbit (tour.js enterFloor) ---------- */
  const IN_DISSOLVE_MS = 260;
  /* Where the way-out flights land against the orbit film (2026-12-09, owner: the house jumped going back to the orbit):
     measured, the last frame of out-0-00, out-1-00 and out-2-00 shows the house 1.5 px left of and 5.5 px below where the
     orbit film has it on the frame the hand-over shows (film pixels, 1600 x 900; the same time, the same size; the live
     orbit's centring slide was still easing in when they were filmed). So the flight's picture lands that much the other
     way, and its last frame and the orbit frame after it line up exactly. */
  const OUT_LAND_SHIFT = [1.5, -5.5];
  const outLanding = () => {
    const at = orbitPlace();
    const s = at.w / (flights.width || 1600);
    return { ...at, x: at.x + OUT_LAND_SHIFT[0] * s, y: at.y + OUT_LAND_SHIFT[1] * s };
  };
  async function enterFloor(level) {
    if (busy || mode !== 'building') return;
    const f = plans.floors.find((item) => item.level === level);
    if (!f) return;
    busy = true;
    await leaveRest();
    syncOrbitButton();
    setHover(null);
    drag = null;
    pending = 0;
    const near = nearestFlight(level);
    await Promise.all([planImage(f), near && loadFlight(near.item.in)]);
    if (near) {
      if (!REST || (orbitLive && !restOnFlight)) await glideTo(near.by);
      /* The lit floor off at once as the flight starts (no live glow drawn under the film). */
      glows.fill(0);
      glowTargets.fill(0);
      drawGlow();
      setPlanFill(f, 0);
      /* The flight's first frame is not the orbit frame it leaves (the live enterFloor drops the orbit's centring slide at
         once and hides that under a 260 ms dissolve from a still of the orbit, releaseStill): so here too the orbit frame
         stays up under the film while the film fades in over it for 260 ms, instead of cutting to the film (2026-12-09,
         the jump going into a floor). */
      const ok = await playFlight(near.item.in, {
        moveFrames: near.item.inFrames,
        toPlan: true,
        dissolve: IN_DISSOLVE_MS,
        onFirst: () => {
          setMode('moving');
          window.Sound && Sound.play('in');
          frameBox.style.visibility = 'visible';
          setTimeout(() => { frameBox.style.visibility = ''; }, IN_DISSOLVE_MS + 40);
        },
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
    await fadeThrough(async () => { pauseFilms(); openPlan(f); });
    busy = false;
    syncOrbitButton();
  }

  /* While a plan is open, the way back out is made ready: its flight loaded and on its first frame, and the hidden orbit
     film on the frame that flight ends on, so leaving starts at once with nothing to wait for. */
  const readyWayOut = (item) => {
    if (!item || !item.out) return;
    holdAt(item.endTime);
    loadFlight(item.out);
  };
  /* Back in the orbit: the lit floor and the tip as they are, the turn picking up as the live orbit does (startOrbit). */
  const backInOrbit = (pace) => {
    setMode('building');
    drawGlow();
    speed = pace;
    resumeAt = 0;
  };

  /* ---------- Out of a plan to the orbit (tour.js exitFloor): the flight back from the angle it came in by, else from the
     street side, as the live site's arc returns there when it has no angle to go back to ---------- */
  async function exitFloor(rate = 1, startAt = 0) {
    if (busy || mode !== 'floor') return;
    busy = true;
    const level = planFloor.level;
    const list = flightsOf(level);
    const item = entered && entered.level === level ? entered.k : list.find((x) => x.start === 0) || list[0];
    closeRoomCard();
    if (item && item.out) {
      /* The orbit waits, hidden, on the frame the flight ends on (put there when the plan opened). */
      const holding = holdAt(item.endTime);
      /* Hurried (the Orbit button, 1 / ORBIT_HURRY of the time): its own 60 fps copy, made of the frames a 60 Hz screen
         would show at that pace (tools\make-hurried.py), played at normal speed (2026-12-10, owner: the way out "drops
         frames": the 60 fps film played 1.67 times as fast showed about 3 of every 5 frames, unevenly). */
      const hurried = rate > 1.01 && item.outFast && item.outFastFrames;
      const ok = await playFlight(hurried ? item.outFast : item.out, {
        moveFrames: Math.max(1, hurried ? ((item.outFrames - 60) * (item.outFastFrames - 1)) / (item.outFrames - 1) : item.outFrames - 60),
        toPlan: false,
        to: outLanding(),
        rate: hurried ? 1 : rate,
        startAt: hurried ? 0 : startAt,
        onFirst: () => { setMode('moving'); clearPlan(); window.Sound && Sound.play('out', { seconds: hurried ? 0.9 : 1.4 }); },
      });
      if (ok) {
        await holding;
        planFloor = null;
        entered = null;
        backInOrbit(clamp((item.endSpeed || 0) / (item.fullSpeed || 1), 0, 1));
        await frame();
        hideFlight();
        setPlanFill(null, 0);
        busy = false;
        syncOrbitButton();
        return;
      }
      hideFlight();
    }
    busy = false;
    await fadeThrough(async () => { clearPlan(); planFloor = null; entered = null; setPlanFill(null, 0); backInOrbit(0); });
  }

  /* ---------- The opening (walk.js startOpening): the drop from the sky to the street, a hold, the lift into the orbit,
     filmed whole (flights\opening.mp4), with the live site's Skip to the house. It hands over to the orbit film on the
     frame it ends on, at full speed; skipped, the orbit starts from the lift's end, still, and picks up. ---------- */
  async function playOpening(onFirst) {
    const o = flights && flights.opening;
    if (!o || matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
    busy = true;
    syncOrbitButton();
    const holding = holdAt(o.endTime);
    const skip = $('flight-skip');
    let skipped = false;
    const played = playFlight(o.file, { from: orbitPlace, to: orbitPlace, fill: false, onFirst: () => { onFirst(); skip.textContent = 'Skip to the house'; skip.hidden = false; window.dispatchEvent(new CustomEvent('site-opening')); } });
    const skipping = new Promise((done) => { skip.onclick = () => { skipped = true; done(true); }; });
    const ok = await Promise.race([played, skipping]);
    skip.hidden = true;
    skip.onclick = null;
    window.SiteOpeningSkipped = skipped;
    if (!ok && !skipped) { hideFlight(); busy = false; syncOrbitButton(); return false; }
    await holding;
    /* No turn picks up now (AUTO_TURN), so a skip rests on the same frame as the end. */
    if (skipped) await holdAt(o.endTime);
    speed = skipped ? 0 : clamp((o.endSpeed || 0) / (o.fullSpeed || 1), 0, 1);
    await frame();
    hideFlight();
    resumeAt = 0;
    busy = false;
    syncOrbitButton();
    return true;
  }

  /* ---------- The opening in two halves for the new interface (owner's PDF, board 2): the descent plays to the street,
     where the camera rests on the front of the house (frame 395, the film's stillest moment) with no controls; the 360°
     tour button plays the rest (the rise to the orbit), which hands over to the orbit film as playOpening does. ---------- */
  const FACADE_TIME = 390 / 60;
  const opening = { held: false, rising: false, done: false };
  let restOnFlight = false;
  /* Leaving the rest view for something that needs the orbit film (the floor films start from its frame): wait for it,
     then swap the opening's last frame for the same frame of the orbit film. */
  /* From the rest still to the orbit film under it (a drag, or the auto turn): the still fades off over a quarter second
     rather than cutting, so the change of film does not blink (owner 12-18). */
  const leaveRestStill = () => {
    restOnFlight = false;
    if (flights && flights.opening) shownTime = flights.opening.endTime;
    const token = flightToken;
    const fade = flightBox.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-out', fill: 'forwards' });
    fade.onfinish = () => { fade.cancel(); if (token === flightToken && !restOnFlight) hideFlight(); };
  };
  const leaveRest = async () => {
    if (!restOnFlight) return;
    if (!REST && window.SiteOrbitReady) await window.SiteOrbitReady;
    restOnFlight = false;
    const o = flights && flights.opening;
    if (o && !REST) await holdAt(o.endTime);
    hideFlight();
  };
  /* The opening fills the whole screen while it comes down to the street (2026-12-19, owner: "the phone version still has
     the brown bars in the landing"): on a screen standing upright the orbit's place keeps most of the house's width and
     leaves bars above and below; the film covers the screen until the rise, then eases into the rest view's place as it
     rises, so the rest view is where it always was. */
  const fullPlace = () => {
    const box = stageBox();
    const w = orbit.width;
    const h = orbit.height;
    const scale = Math.max(box.width / w, box.height / h);
    return { x: (box.width - w * scale) / 2, y: (box.height - h * scale) / 2, w: w * scale, h: h * scale };
  };
  const placeOpening = () => {
    const k = opening.done ? 1 : opening.rising ? smoother(clamp(opening.progress || 0, 0, 1)) : 0;
    placeFlight(k >= 1 ? orbitPlace() : mix(fullPlace(), orbitPlace(), k));
  };
  const seekFlight = (t) => new Promise((done) => {
    if (Math.abs(flightVideo.currentTime - t) < 0.01) { done(); return; }
    flightVideo.addEventListener('seeked', () => done(), { once: true });
    flightVideo.currentTime = t;
    setTimeout(done, 1500);
  });
  /* instant: no descent (reduced motion, a returning visitor, or a phone that refuses to play a film by itself). */
  async function openingToFacade({ instant = false } = {}) {
    const o = flights && flights.opening;
    if (!o) return false;
    busy = true;
    holdAt(o.endTime);
    const ok = await loadFlight(o.file);
    if (!ok) { busy = false; return false; }
    holdQuiet(true);
    flightVideo.playbackRate = 1;
    placeOpening();
    if (instant) {
      await seekFlight(FACADE_TIME);
      placeOpening();
      flightBox.hidden = false;
      flightBox.style.opacity = '1';
      opening.held = true;
      return true;
    }
    await seekFlight(0);
    /* Skipped (the intro's Skip, 2026-12-19) before the film began. */
    if (opening.done) return true;
    flightBox.style.opacity = '0';
    flightBox.hidden = false;
    return new Promise((finish) => {
      let first = true;
      let over = false;
      let watch = 0;
      const done = (v) => { if (over) return; over = true; clearInterval(watch); finish(v); };
      const shown = () => { if (!first) return; first = false; flightBox.style.opacity = '1'; window.dispatchEvent(new CustomEvent('site-opening')); };
      /* Not allowed to play by itself (an iPhone in Low Power Mode), or stuck: straight to the front of the house. */
      const refused = async () => {
        if (over) return;
        flightVideo.pause();
        await seekFlight(FACADE_TIME);
        placeOpening();
        flightBox.style.opacity = '1';
        if (!opening.done) opening.held = true;
        done(true);
      };
      const onVideoFrame = (now, meta) => {
        if (over) return;
        placeOpening();
        shown();
        if (meta.mediaTime >= FACADE_TIME - 0.5 / 60) { flightVideo.pause(); if (!opening.done) opening.held = true; done(true); return; }
        flightVideo.requestVideoFrameCallback(onVideoFrame);
      };
      flightVideo.requestVideoFrameCallback(onVideoFrame);
      /* A safety net (owner 12-18, iPhone Safari: "freezes after I press Start"): the film's own clock is checked as well,
         in case its frame calls never come; a film that has not moved after 2.5 s counts as refused. */
      const began = performance.now();
      watch = setInterval(() => {
        if (over) return;
        const t = flightVideo.currentTime;
        if (t > 0.05) { placeOpening(); shown(); }
        if (t >= FACADE_TIME - 0.5 / 60) { flightVideo.pause(); if (!opening.done) opening.held = true; done(true); return; }
        if (t < 0.05 && performance.now() - began > 2500) refused();
        else if (performance.now() - began > (FACADE_TIME + 4) * 1000) refused();
      }, 120);
      const p = flightVideo.play();
      if (p && p.catch) p.catch(refused);
    });
  }
  /* The rise from the street to the orbit's view; the orbit film takes over on the frame it ends on. */
  async function openingRise() {
    if (!REST && window.SiteOrbitReady) await window.SiteOrbitReady;
    const o = flights && flights.opening;
    if (!o || !opening.held) return false;
    opening.held = false;
    opening.rising = true;
    const holding = holdAt(o.endTime);
    await new Promise((finish) => {
      let over = false;
      let watch = 0;
      const end = o.frames / 60;
      const done = () => { if (over) return; over = true; clearInterval(watch); flightVideo.onended = null; finish(); };
      /* Refused or stuck (iPhone Safari, owner 12-18): the rest view's frame put up straight away. */
      const refused = async () => {
        if (over) return;
        flightVideo.pause();
        await seekFlight(Math.max(0, end - 0.5 / 60));
        opening.progress = 1;
        placeOpening();
        done();
      };
      const onVideoFrame = (now, meta) => {
        opening.progress = clamp((meta.mediaTime - FACADE_TIME) / Math.max(0.1, end - FACADE_TIME), 0, 1);
        placeOpening();
        if (!flightVideo.ended && opening.rising && !over) flightVideo.requestVideoFrameCallback(onVideoFrame);
      };
      flightVideo.requestVideoFrameCallback(onVideoFrame);
      flightVideo.onended = done;
      const from = flightVideo.currentTime;
      const began = performance.now();
      watch = setInterval(() => {
        if (over) return;
        const t = flightVideo.currentTime;
        opening.progress = clamp((t - FACADE_TIME) / Math.max(0.1, end - FACADE_TIME), 0, 1);
        placeOpening();
        if (flightVideo.ended || t >= end - 1 / 60) { done(); return; }
        if (t - from < 0.05 && performance.now() - began > 2500) refused();
        else if (performance.now() - began > (end - FACADE_TIME + 4) * 1000) refused();
      }, 120);
      const p = flightVideo.play();
      if (p && p.catch) p.catch(refused);
    });
    if (!REST) await holding;
    opening.rising = false;
    opening.done = true;
    /* The rest view stays on the opening's last frame (REST): the quiet loading (every room, walkthrough.js keepAll) is let
       go here, not at hideFlight, which never comes (owner 12-18: "the transitions still load, they didn't before"). */
    holdQuiet(false);
    speed = 0;
    await frame();
    if (REST) { restOnFlight = true; shownTime = o.endTime; } else hideFlight();
    resumeAt = performance.now() + RESUME_MS;
    busy = false;
    openingOver = true;
    syncOrbitButton();
    return true;
  }
  /* Straight to the orbit's view (a returning visitor going on from where they were). */
  async function openingSkip() {
    if (!REST && window.SiteOrbitReady) await window.SiteOrbitReady;
    const o = flights && flights.opening;
    opening.held = false;
    opening.rising = false;
    opening.done = true;
    /* The rest view stays on the opening's last frame (REST): the quiet loading (every room, walkthrough.js keepAll) is let
       go here, not at hideFlight, which never comes (owner 12-18: "the transitions still load, they didn't before"). */
    holdQuiet(false);
    if (REST && o) {
      /* The rest view is the opening film's last frame. */
      busy = true;
      if (await loadFlight(o.file)) {
        flightVideo.pause();
        await seekFlight(Math.max(0, o.frames / 60 - 0.5 / 60));
        placeOpening();
        flightBox.hidden = false;
        flightBox.style.opacity = '1';
      }
      restOnFlight = true;
      shownTime = o.endTime;
    } else {
      if (o) await holdAt(o.endTime);
      hideFlight();
    }
    busy = false;
    openingOver = true;
    syncOrbitButton();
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
      /* Decoded off the page's thread before anything draws it (2026-12-10, smoothness). */
      planImages.set(f.level, new Promise((done) => { img.onload = () => { img.decode().catch(() => {}).then(() => { bakeFill(f, img); done(img); }); }; img.onerror = () => done(img); }));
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
    if (liveOk) live.hidePlan();
    mistWanted = false;
  };
  const drawPlan = async () => {
    if (mode !== 'floor' || !planFloor) return;
    const img = await planImage(planFloor);
    const at = planPlace();
    const ratio = view.width / stageBox().width;
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.clearRect(0, 0, view.width, view.height);
    pen.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (planView && planView.box) {
      /* Inside the card: clipped to its rounded box, eased from the whole stage as the plan settles into it. */
      const t = smoother(clamp(planView.mix == null ? 1 : planView.mix, 0, 1));
      const full = { x: 0, y: 0, w: stageBox().width, h: stageBox().height };
      const b = mix(full, planView.box, t);
      const r = (planView.box.r || 0) * t;
      pen.save();
      pen.beginPath();
      if (pen.roundRect) pen.roundRect(b.x, b.y, b.w, b.h, r); else pen.rect(b.x, b.y, b.w, b.h);
      pen.clip();
      if (at.rot) {
        pen.translate(at.x + at.w / 2, at.y + at.h / 2);
        pen.rotate(at.rot);
        pen.drawImage(img, -at.w / 2, -at.h / 2, at.w, at.h);
      } else pen.drawImage(img, at.x, at.y, at.w, at.h);
      pen.restore();
      shapes.style.clipPath = `inset(${b.y}px ${stageBox().width - b.x - b.w}px ${stageBox().height - b.y - b.h}px ${b.x}px round ${r}px)`;
      /* a floor switch film plays inside the card too */
      flightBox.style.clipPath = shapes.style.clipPath;
      if (live && live.canvas) live.canvas.style.clipPath = shapes.style.clipPath;
    } else {
      pen.drawImage(img, at.x, at.y, at.w, at.h);
      shapes.style.clipPath = '';
    }
    placePlan();
    window.dispatchEvent(new CustomEvent('site-plan-drawn'));
  };
  const toStage = ([u, v], at = planPlace()) => {
    const x = at.x + u * at.w;
    const y = at.y + v * at.h;
    if (!at.rot) return [x, y];
    const cx = at.x + at.w / 2;
    const cy = at.y + at.h / 2;
    const c = Math.cos(at.rot);
    const sn = Math.sin(at.rot);
    return [cx + (x - cx) * c - (y - cy) * sn, cy + (x - cx) * sn + (y - cy) * c];
  };
  const fromStage = ([x, y], at = planPlace()) => {
    let px = x;
    let py = y;
    if (at.rot) {
      const cx = at.x + at.w / 2;
      const cy = at.y + at.h / 2;
      const c = Math.cos(-at.rot);
      const sn = Math.sin(-at.rot);
      px = cx + (x - cx) * c - (y - cy) * sn;
      py = cy + (x - cx) * sn + (y - cy) * c;
    }
    return [(px - at.x) / at.w, (py - at.y) / at.h];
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
  /* The rooms the guide names while he talks over the plan (guide.js), lit like a pointed-at room. */
  let guideLit = [];
  /* The lit room fills with fog (live3d.js: the room's pre-rendered fog film; 0.8 pointed at, 0.95 picked; only the
     strongest room gets fog, one room at a time, 2026-12-19). */
  const paintRooms = () => {
    const want = {};
    planRooms.forEach((entry) => {
      const lit = entry === hoverRoom || guideLit.includes(entry.room.name);
      entry.shape.classList.toggle('hot', lit);
      entry.shape.classList.toggle('picked', entry === pickedRoom);
      entry.marker.classList.toggle('active', lit);
      want[entry.room.name] = entry === pickedRoom ? 0.95 : lit ? 0.8 : 0;
    });
    guideLit.forEach((name) => { if (!(name in want)) want[name] = 0.8; }); /* the guard room has no shape on the plan, only its mist */
    if (liveOk && planFloor && mistFits()) { showMist(); live.setRooms(planFloor.level, want); mistWanted = true; }
  };
  /* The new interface (2026-12-17, owner: "keep the floor plan fog over rooms when i hover"): the mist over the card's
     plan, clipped to the card; the mist is drawn unturned, so a plan turned upright (phones) has only the shape's light. */
  const mistFits = () => !planView || !planView.box || Math.abs(Math.sin(planPlace().rot || 0)) < 0.01;
  const showMist = () => {
    if (!liveOk || mode !== 'floor' || !planFloor) return;
    document.documentElement.classList.toggle('wx-mist', mistFits());
    if (!mistFits()) { live.hidePlan(); mistWanted = false; return; }
    live.showPlan(planFloor.level, planPlace(), planFloor.rooms);
    live.canvas.style.clipPath = shapes.style.clipPath;
    mistWanted = true;
  };
  /* The room under a point of the screen (the card's pointer, ui.js), lit as the old plan lit it; its stop, or null. */
  const roomAtPoint = (cx, cy) => {
    const box = stageBox();
    const x = cx - box.left;
    const y = cy - box.top;
    return planRooms.find((entry) => {
      const pts = entry.room.outline.map((p) => toStage(p));
      let inside = false;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
        const [xi, yi] = pts[i];
        const [xj, yj] = pts[j];
        if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      return inside;
    }) || null;
  };
  const setHoverRoom = (entry) => { if (entry && entry !== hoverRoom && window.Sound) Sound.play('hover'); hoverRoom = entry; paintRooms(); if (entry && entry.walkable && planFloor && mode === 'floor') planAhead(planFloor, entry.room.stop); };
  /* On a floor's plan, what it can lead to, loaded quietly once the plan is up: the films to the other floors (kept in
     memory) and the floor's stop pictures (the files; the stop Walk through this floor starts at, and a room pointed at,
     also made ready to show). */
  const planAhead = (f, pointed = null) => {
    if (!tour || !window.Walkthrough || !Walkthrough.preload) return;
    const stops = f.rooms.map((r) => r.stop).filter((key) => key && tour.rooms[key]);
    const start = f.level === 1 ? 'upperhall' : 'living';
    const ready = [pointed, stops.includes(start) ? start : tourStopOn(f.level)].filter(Boolean);
    Walkthrough.preload([...new Set(stops)], [...new Set(ready)]);
  };
  /* The card opens on the click itself, with no wait for a possible second click (2026-12-09); a second click on the same
     room within DOUBLE_CLICK (on the room or on its card) still goes straight in. With a card open, a click on another
     room closes it and opens that room's card in the same click; on the same room it only closes it. */
  let lastPick = null;
  const pickedAgain = (entry) => !!lastPick && lastPick.entry === entry && performance.now() - lastPick.at < DOUBLE_CLICK;
  const pick = (entry) => {
    const closed = cardClosedByPress ? cardClosedTarget : null;
    cardClosedByPress = false;
    if (pickedAgain(entry)) { lastPick = null; closeRoomCard(); goInto(entry); return; }
    if (closed === entry) { lastPick = null; return; }
    lastPick = { entry, at: performance.now() };
    closeRoomCard();
    openRoomCard(entry);
  };
  const spacesOf = (level) => [...(SITE.floors[level].rooms || []), ...(SITE.floors[level].spaces || [])];
  const buildPlan = (f) => {
    shapes.replaceChildren();
    markersBox.replaceChildren();
    hoverRoom = null;
    pickedRoom = null;
    const spaces = spacesOf(f.level);
    /* The live plan has no dot or shape for the guard's rooms or the parking court (checked side by side, 2026-12-04). */
    const NOT_ON_LIVE_PLAN = NEW_UI ? ['Guard Room', 'Guard Bath'] : ['Guard Room', 'Guard Bath', 'Parking Court'];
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
    if (liveOk && (!NEW_UI || mistFits())) live.showPlan(f.level, planPlace(), f.rooms);
    planAhead(f);
    window.dispatchEvent(new CustomEvent('site-plan', { detail: f.level }));
    readySwitches();
    plans.floors.forEach(planImage);
  }
  /* Another floor's plan from the panel's floor buttons: the live site's glide, filmed (owner, 2026-12-07: "we agreed
     on two floor switch animations"). flights\switch-0-1.mp4 and switch-1-2.mp4 are filmed; switch-1-0 and switch-2-1 are
     the same films backwards. Ground to roof plays 0-1 then 1-2, roof to ground 2-1 then 1-0; between them the first
     floor's plan is laid under the film's last frame, so the second starts with no gap. If a film is missing or cannot
     play, the old plan dissolves straight into the new one (never the fade to blank). */
  async function switchFloor(level) {
    if (busy || mode !== 'floor' || planFloor.level === level) return;
    const f = plans.floors.find((item) => item.level === level);
    busy = true;
    const step = level > planFloor.level ? 1 : -1;
    const legs = [];
    for (let at = planFloor.level; at !== level; at += step) {
      legs.push({ film: ((flights && flights.switches) || []).find((s) => s.from === at && s.to === at + step), floor: plans.floors.find((item) => item.level === at + step) });
    }
    /* The plans are not waited for before the film (they are loaded when a plan opens), only before each is laid under it. */
    const images = legs.map((leg) => planImage(leg.floor));
    entered = null;
    let shown = null;
    if (legs.every((leg) => leg.film)) {
      closeRoomCard();
      let ok = true;
      for (let i = 0; i < legs.length; i += 1) {
        /* The plan is cleared off the canvas as the film goes up: the canvas sits over the films, so the film played
           unseen under the old plan and the new plan appeared at its end (owner: "it still freezes then shows the
           destination"). The way out (exitFloor) clears it the same way. */
        const el = await playSwitch(legs[i].film, shown, () => { setMode('moving'); clearPlan(); window.Sound && Sound.play('glide'); });
        if (!el) { ok = false; break; }
        shown = el;
        await images[i];
        /* The film's last frame and the plan picture differ by a pixel or two (the live switch lands a hair off the
           flight's landing the plan picture was taken from), so a straight cut jumped (owner: "there is a glitch at the end
           of every switch"): the last plan is drawn unseen on the canvas over the film's last frame and faded in. */
        if (i === legs.length - 1) view.style.opacity = '0';
        openPlan(legs[i].floor);
        if (i < legs.length - 1) setMode('moving');
      }
      if (ok) {
        await frame();
        await frame();
        await view.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
        view.style.opacity = '';
        view.getAnimations().forEach((a) => a.cancel());
        endSwitch(shown);
        busy = false;
        readyWayOut(flightsOf(level).find((x) => x.start === 0) || flightsOf(level)[0]);
        return;
      }
      view.style.opacity = '';
    }
    /* No film (missing or unplayable): the plan on screen dissolves straight into the new one, never out to blank through
       the veil (2026-12-09, owner: "the site fades out then show the new floor"). */
    await Promise.all(images);
    const still = view.cloneNode(false);
    still.getContext('2d').drawImage(view, 0, 0);
    Object.assign(still.style, { position: 'absolute', inset: '0', width: '100%', height: '100%', display: 'block', pointerEvents: 'none' });
    still.removeAttribute('id');
    view.after(still);
    openPlan(f);
    endSwitch(shown);
    await frame();
    await still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, easing: 'ease-in-out', fill: 'forwards' }).finished.catch(() => {});
    still.remove();
    busy = false;
    readyWayOut(flightsOf(level).find((x) => x.start === 0) || flightsOf(level)[0]);
  }
  /* Down from a stop to its floor's plan: a plain fade. */
  async function planFromStop(level) {
    const f = plans.floors.find((item) => item.level === level);
    if (!f) return;
    busy = true;
    window.Sound && Sound.play('leave');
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

  /* ---------- The room card, floating over its room (tour.js openRoomCard, placeRoomCard) ---------- */
  const card = { el: $('room-card'), target: null };
  const ROOM_CARD_WIDE = { grow: 1.4, minWidth: 420, maxWidth: 0.6, maxHeight: 0.7, edge: 16, top: 76, bottom: 76 };
  /* On a phone (2026-12-13, touch.js) the card is narrower and may use nearly the whole screen's height (app.css lets its
     words scroll); held upright it takes the screen's width. */
  const ROOM_CARD_PHONE = { grow: 1.4, minWidth: 300, maxWidth: 0.62, maxHeight: 0.9, edge: 10, top: 54, bottom: 10 };
  let ROOM_CARD = ROOM_CARD_WIDE;
  const roomCardSize = () => {
    const phone = window.SiteTouch && SiteTouch.small;
    ROOM_CARD = !phone ? ROOM_CARD_WIDE : window.innerHeight > window.innerWidth ? { ...ROOM_CARD_PHONE, minWidth: 9999, maxWidth: 1, top: 64 } : ROOM_CARD_PHONE;
  };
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
    placeRoomCard();
    popRoomCard(card.el);
    window.Sound && Sound.play('card');
    paintRooms();
  }
  /* The card pops up (2026-12-10, owner: "the cards on the floor plan should pop up with an animation"): from the click's
     own frame, 200 ms, from 0.92 with a slight overshoot as it fades in; again on each new room picked (as live). */
  function popRoomCard(el) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (el.popping) el.popping.cancel();
    el.popping = el.animate([
      { opacity: 0, transform: 'scale(0.92)' },
      { opacity: 1, transform: 'scale(1.015)', offset: 0.7 },
      { opacity: 1, transform: 'scale(1)' },
    ], { duration: 200, easing: 'cubic-bezier(0.25, 0.8, 0.35, 1)' });
  }
  function placeRoomCard() {
    if (card.el.hidden || !card.target) return;
    roomCardSize();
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
    window.Sound && Sound.play('card-close');
    fadeRoomCard(card.el);
    card.el.hidden = true;
    card.target = null;
    pickedRoom = null;
    paintRooms();
  }
  /* The card goes at once (2026-12-10, owner: "make the clicking to remove the card faster and more responsive"): a copy
     of it, which takes no clicks, fades and shrinks away over 100 ms from the same frame (as live). */
  function fadeRoomCard(el) {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ghost = el.cloneNode(true);
    ghost.removeAttribute('id');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.style.pointerEvents = 'none';
    el.after(ghost);
    ghost.animate([{ opacity: 1, transform: 'scale(1)' }, { opacity: 0, transform: 'scale(0.96)' }], { duration: 100, easing: 'ease-in', fill: 'forwards' }).finished.then(() => ghost.remove(), () => ghost.remove());
  }
  /* A press on the card closes it at once (2026-12-10; it used to wait 450 ms for a possible second click); a second press
     within DOUBLE_CLICK still goes inside, like "Go inside", and is taken by nothing under it (as live). */
  let cardTap = null;
  let swallowClick = false;
  window.addEventListener('pointerdown', (event) => {
    swallowClick = false;
    if (cardTap && performance.now() - cardTap.at < DOUBLE_CLICK && card.el.hidden && mode === 'floor') {
      const t = cardTap.target;
      cardTap = null;
      swallowClick = true;
      event.stopImmediatePropagation();
      goInto(t);
      return;
    }
    cardTap = null;
    if (card.el.hidden || !card.el.contains(event.target) || event.target.closest('button')) return;
    const t = card.target;
    /* The second click of a double click on a room lands on its card, now open at once: still straight in. */
    if (t && pickedAgain(t)) {
      lastPick = null;
      closeRoomCard();
      swallowClick = true;
      goInto(t);
      return;
    }
    closeRoomCard();
    if (t) cardTap = { target: t, at: performance.now() };
  }, true);
  window.addEventListener('click', (event) => {
    if (!swallowClick) return;
    swallowClick = false;
    event.stopPropagation();
    event.preventDefault();
  }, true);
  $('room-card-go').addEventListener('click', () => { const t = card.target; closeRoomCard(); if (t) goInto(t); });
  /* A click anywhere closes the card, not only on the card (2026-12-06, owner, as the live site); the ×, Esc and a click on the card do too. A click on the plan that closes the card does only that. */
  let cardClosedByPress = false;
  let cardClosedTarget = null;
  window.addEventListener('pointerdown', (event) => {
    cardClosedByPress = false;
    if (card.el.hidden || card.el.contains(event.target)) return;
    cardClosedTarget = card.target;
    closeRoomCard();
    cardClosedByPress = true;
  }, true);
  window.addEventListener('click', () => { setTimeout(() => { cardClosedByPress = false; }, 0); }, true);
  $('room-card-close').addEventListener('click', closeRoomCard);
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
  /* Gold sand (owner 12-11: "a golden sand animation when going into images from right to left, into and between images,
     with a sound effect"): the picture comes in from the right behind a wave of gold mist, over the room when
     a picture opens and over the last picture when moving between them, with the card whoosh. */
  const stillImage = $('tour-still-image');
  const stillUnder = Object.assign(document.createElement('img'), { className: 'tour-still-under', alt: '' });
  const sand = Object.assign(document.createElement('canvas'), { className: 'tour-still-sand' });
  stillImage.before(stillUnder);
  stillImage.after(sand);
  stillUnder.style.visibility = 'hidden';
  const SAND_MS = 850;
  let sandId = 0;
  /* Owner 12-11: "make it similar to the fog in the floor plan". The wave is the plan's gold mist (live3d.js roomSwirl: the
     same warped drifting noise, its deep-to-bright gold), drawn over the whole screen at half size. */
  let fog = null;
  const fogGl = () => {
    if (fog !== null) return fog;
    fog = false;
    const gl = sand.getContext('webgl', { premultipliedAlpha: true, alpha: true });
    if (!gl) return fog;
    const shader = (type, text) => { const sh = gl.createShader(type); gl.shaderSource(sh, text); gl.compileShader(sh); return sh; };
    const prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, 'attribute vec2 at; varying vec2 uv; void main() { uv = at * 0.5 + 0.5; gl_Position = vec4(at, 0.0, 1.0); }'));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, `precision highp float;
      uniform float time; uniform float lead; uniform float tail; uniform float aspect; uniform float flip; varying vec2 uv;
      float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float noise(vec3 x) {
        vec3 i = floor(x); vec3 f = fract(x); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
                   mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
      }
      float fbm(vec3 p) { float v = 0.0; float a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.1); a *= 0.5; } return v; }
      void main() {
        float t = time;
        vec2 q = vec2(flip > 0.5 ? 1.0 - uv.x : uv.x, uv.y); /* back a picture: the same wave from the left */
        vec3 p = vec3(q.x * aspect * 2.6 + t * 1.1, q.y * 2.6, t * 0.35);
        vec3 warp = vec3(fbm(p + vec3(0.0, 0.0, t * 0.4)), fbm(p + vec3(5.2, 1.3, 2.1) - t * 0.3), 0.0);
        float d = fbm(p + 1.8 * warp);
        float billow = smoothstep(0.3, 0.75, d);
        float wisp = (fbm(vec3(q * vec2(aspect, 1.0) * 5.0, t * 0.9)) - 0.5) * 0.18;
        float x = q.x + wisp;
        float cover = smoothstep(lead - 0.12, lead + 0.06, x) * (1.0 - smoothstep(tail - 0.06, tail + 0.12, x));
        float density = clamp(0.84 + 0.3 * billow, 0.0, 0.97);
        vec3 deep = vec3(0.30, 0.19, 0.07);
        vec3 bright = vec3(0.93, 0.72, 0.42);
        vec3 colour = mix(deep, bright, clamp(0.25 + billow * 0.75, 0.0, 1.0));
        float a = cover * density;
        gl_FragColor = vec4(colour * a, a);
      }`));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return fog;
    gl.useProgram(prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const at = gl.getAttribLocation(prog, 'at');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    fog = { gl, time: gl.getUniformLocation(prog, 'time'), lead: gl.getUniformLocation(prog, 'lead'), tail: gl.getUniformLocation(prog, 'tail'), aspect: gl.getUniformLocation(prog, 'aspect'), flip: gl.getUniformLocation(prog, 'flip') };
    return fog;
  };
  const sandDone = () => {
    if (fog) { fog.gl.clearColor(0, 0, 0, 0); fog.gl.clear(fog.gl.COLOR_BUFFER_BIT); }
    stillImage.style.clipPath = '';
    stillBox.style.background = '';
    stillUnder.style.visibility = 'hidden';
  };
  /* The gold mist rolls in from the right until it fills nearly the whole screen, then drifts off to the left, the new
     picture standing where it has passed. */
  const sandSweep = (opening, back = false) => {
    const id = ++sandId;
    const w = stillBox.clientWidth;
    const h = stillBox.clientHeight;
    sand.width = Math.max(2, Math.round(w / 2));
    sand.height = Math.max(2, Math.round(h / 2));
    const f = fogGl();
    if (!f) { sandDone(); return; }
    f.gl.viewport(0, 0, sand.width, sand.height);
    stillBox.style.background = opening ? 'transparent' : '';
    stillUnder.style.visibility = opening ? 'hidden' : 'visible';
    stillImage.style.clipPath = back ? `inset(0 ${w}px 0 0)` : `inset(0 0 0 ${w}px)`;
    const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
    const seed = Math.random() * 50;
    const start = performance.now();
    const step = (now) => {
      if (id !== sandId) return;
      const t = Math.min(1, (now - start) / SAND_MS);
      /* Owner 12-11: "dont cover the whole screen, do less a little": a band about 70% of the screen wide crossing it. */
      const mid = 1.48 - 2.96 * (0.5 - 0.5 * Math.cos(Math.PI * t));
      const lead = mid - 0.35;
      const tail = mid + 0.35;
      const cut = Math.max(0, Math.min(w, (tail - 0.08) * w));
      stillImage.style.clipPath = back ? `inset(0 ${cut}px 0 0)` : `inset(0 0 0 ${cut}px)`;
      f.gl.uniform1f(f.time, seed + (now - start) / 1000);
      f.gl.uniform1f(f.lead, lead);
      f.gl.uniform1f(f.tail, tail);
      f.gl.uniform1f(f.aspect, w / h);
      f.gl.uniform1f(f.flip, back ? 1 : 0);
      f.gl.drawArrays(f.gl.TRIANGLE_STRIP, 0, 4);
      if (t < 1) requestAnimationFrame(step);
      else sandDone();
    };
    requestAnimationFrame(step);
  };
  /* by: -1 when stepping back a picture (owner 12-11: "reverse the animation when moving to the left image"). */
  function openStill(i, by) {
    const item = stripList[i];
    if (!item) return;
    const opening = stillBox.hidden;
    const back = !opening && (by !== undefined ? by < 0 : i < showing);
    if (!opening) stillUnder.src = stillImage.src;
    stillImage.src = item.file;
    $('tour-still-title').textContent = item.title || '';
    $('tour-still-title').hidden = !item.title;
    stillBox.hidden = false;
    sandSweep(opening, back);
    if (window.Sound) Sound.play('card');
    showing = i;
    strip.querySelectorAll('button').forEach((b, k) => b.classList.toggle('is-on', k === i));
  }
  function closeStill() {
    sandId += 1;
    sandDone();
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
    if (NEW_UI) return;
    if (event.key === 'Escape' && !stillBox.hidden) { event.stopImmediatePropagation(); closeStill(); return; }
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return;
    if (event.altKey || event.ctrlKey || event.metaKey || (event.target.closest && event.target.closest('input, textarea, select, dialog'))) return;
    if (!stripList.length || (stillBox.hidden && strip.hidden)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const by = event.key === 'ArrowRight' ? 1 : -1;
    const from = stillBox.hidden || showing < 0 ? (by > 0 ? -1 : 0) : showing;
    openStill((from + by + stripList.length) % stripList.length, by);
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
  async function enterTour(key) { return enterTourAt(key, null); }
  async function enterTourAt(key, end) {
    if (busy) return;
    busy = true;
    syncOrbitButton();
    const fromOrbit = mode === 'building';
    window.Sound && Sound.play('enter');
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
      await W.enter(key, end);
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
    window.Sound && Sound.play('leave');
    await fadeThrough(async () => {
      leaveTour();
      backInOrbit(0);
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

  /* The films, plans and memory work the new interface starts once the visitor is in front of the house. */
  let restKept = false;
  const keepRest = () => {
    if (restKept || fromFile || !flights) return;
    restKept = true;
    /* The floor switches are not fetched here as well (PERFORMANCE PHASE 01: they were downloaded twice); their own
       players (readySwitches) load them once. */
    keepFilms([...Object.values(flights.levels || {}).flat().flatMap((item) => [item.in, item.out, item.outFast])])
      .then(() => (window.Walkthrough && Walkthrough.keepAll ? Walkthrough.keepAll() : null))
      .catch(() => {})
      .then(() => wantOrbit());
    readySwitches();
  };
  /* What the guided tour (guide.js, 2026-12-11) and the new interface (ui.js, 2026-12-17) drive. */
  window.SiteGuideHooks = {
    enterFloor,
    exitFloor,
    switchFloor,
    get hoverLevel() { return hoverLevel; },
    /* Pinch to leave (2026-12-17, owner: "give an indication that if i keep pinching it will leave the house, just like
       Instagram's pull to refresh ... use the first bit of the animation out of the house"): k 0..1 shows the way-out
       film's first PEEK_OUT seconds, still, following the fingers; leave(k) carries the film on from there. */
    peekOut(k) {
      if (mode !== 'floor' || busy || !planFloor) return;
      const level = planFloor.level;
      const list = flightsOf(level);
      const item = entered && entered.level === level ? entered.k : list.find((x) => x.start === 0) || list[0];
      if (!item || !item.out) return;
      if (!(k > 0.001)) { if (!flightBox.hidden && !flightRunning()) { flightBox.hidden = true; flightBox.style.opacity = ''; } return; }
      loadFlight(item.out).then((ok) => {
        if (!ok || mode !== 'floor' || busy) return;
        const fps = flights.fps || 60;
        const time = k * PEEK_OUT;
        flightVideo.pause();
        if (Math.abs(flightVideo.currentTime - time) > 0.004) flightVideo.currentTime = time;
        const t = smoother(clamp((time * fps) / Math.max(1, item.outFrames - 60), 0, 1));
        placeFlight(mix(planPlace(), outLanding(), t));
        flightBox.style.opacity = '1';
        flightBox.hidden = false;
      });
    },
    leaveFrom(k) { return exitFloor(1, clamp(k, 0, 1) * PEEK_OUT); },
    enterTour: (key, end) => enterTourAt(key, end),
    planFromStop,
    goToOrbit,
    openStill,
    closeStill,
    unlockFilms,
    keepRest,
    /* Back at the house after a floor: the orbit film held on the rest view's frame (until the floor films are re-made
       to end there themselves). */
    holdRest: () => { if (REST && orbitLive && !restOnFlight) return Promise.resolve(); if (REST) { shownTime = flights && flights.opening ? flights.opening.endTime : 0; return Promise.resolve(); } if (restOnFlight || !flights || !flights.opening) return Promise.resolve(); shownTime = flights.opening.endTime; return holdAt(flights.opening.endTime); },
    opening: {
      toFacade: openingToFacade,
      rise: openingRise,
      skip: openingSkip,
      get held() { return opening.held; },
      get rising() { return opening.rising; },
      get done() { return opening.done; },
      get progress() { return opening.progress || 0; },
      pause(on) { if (opening.rising) { if (on) flightVideo.pause(); else flightVideo.play().catch(() => {}); } },
    },
    orbitTour: {
      start(rate = 1.5) {
        if (!orbit) return;
        orbitTour.on = true;
        orbitTour.paused = false;
        orbitTour.rate = rate;
        orbitTour.from = shownTime;
        orbitTour.to = 0;
        orbitTour.last = null;
        orbitTour.progress = 0;
        resumeAt = 0;
      },
      pause(on) { if (!orbitTour.on) return; orbitTour.paused = !!on; orbitTour.last = null; if (on) pauseFilms(); },
      stop() { orbitTour.on = false; orbitTour.paused = false; pauseFilms(); },
      /* Reduced motion: still views round the house instead of the turn (a seek to each angle). */
      showAngle: (t) => holdAt(wrapTime(t)),
      get on() { return orbitTour.on; },
      get paused() { return orbitTour.paused; },
      get progress() { return orbitTour.progress; },
      get seconds() { return orbit ? duration() : 54; },
    },
    /* The plan inside the interface's card: { box: {x, y, w, h, r}, bounds, zoom, panX, panY, mix } or null. */
    setPlanView(v) {
      planView = v;
      if (!v) { shapes.style.clipPath = ''; flightBox.style.clipPath = ''; if (live && live.canvas) live.canvas.style.clipPath = ''; }
      if (mode === 'floor' && planFloor) { drawPlan(); showMist(); }
    },
    /* The card's pointer (ui.js): lights the room under it with its mist; returns its stop (null off a room). */
    hoverPlanAt(cx, cy) {
      if (mode !== 'floor' || !planFloor) return null;
      const entry = cx == null ? null : roomAtPoint(cx, cy);
      if (entry !== hoverRoom) setHoverRoom(entry);
      return entry && entry.walkable ? entry.room.stop : null;
    },
    get planView() { return planView; },
    /* Plan picture (0..1) to the stage and back, through the plan as it is placed now. */
    planToStage: (p) => toStage(p),
    stageToPlan: (p) => fromStage(p),
    /* The plan's place now: { x, y, w, h, rot } on the stage (rot about the picture's centre). */
    planPlaceNow: () => planPlace(),
    planImageSize: () => (plans ? { w: plans.width, h: plans.height } : { w: 1600, h: 900 }),
    get plans() { return plans; },
    get tour() { return tour; },
    get orbitTime() { return shownTime; },
    levelOfStop: (key) => levelOfStop(key),
    get mode() { return mode; },
    get busy() { return busy; },
    get planLevel() { return planFloor ? planFloor.level : null; },
    get pictureCount() { return stripList.length; },
    lightRooms(names) { guideLit = names || []; paintRooms(); },
    /* The floors the guide names over the orbit ("two floors and a roof annex"), lit as a pointed-at floor, no tip or click. */
    lightFloors(levels) { if (hoverLevel !== null) return; glowTargets.fill(0); (levels || []).forEach((level) => { glowTargets[level] = 1; }); },
    /* Where a floor's front corner is on screen (the hover tip's dot), for the guide's floor names; null off the orbit. */
    floorSpot(level) {
      if (!orbit || mode !== 'building' || gliding || busy) return null;
      let spot = liveOk ? live.tipOf(level, filmTimeNow()) : null;
      if (!spot && orbit.tips && orbit.tips.length) { const n = orbit.tips.length; const sample = orbit.tips[Math.round((filmTimeNow() / duration()) * n) % n]; spot = sample && sample[level]; }
      if (!spot) return null;
      const at = orbitPlace();
      const box = stageBox();
      return { x: box.left + at.x + spot[0] * at.w, y: box.top + at.y + spot[1] * at.h };
    },
  };

  /* ---------- Wheel and keys (tour.js step; owner: wheel up steps in, down steps out, everywhere) ---------- */
  const step = (direction) => {
    if (busy) return;
    if (mode === 'building') {
      if (direction > 0) enterFloor(hoverLevel ?? 0);
    } else if (mode === 'floor') {
      if (direction < 0) { exitFloor(); return; }
      const entry = hoverRoom || pickedRoom || planRooms.find((r) => r.walkable) || planRooms[0];
      if (!entry) return;
      lastPick = null;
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
    if (NEW_UI) return;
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
    if (NEW_UI) return;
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
  const onResize = () => {
    sizeView();
    orbitRenderer.resize();
    if (mode === 'building') { drawGlow(); placeTip(); } else { drawPlan(); if (mode === 'floor' && liveOk && !NEW_UI) { live.showPlan(planFloor.level, planPlace()); mistWanted = true; } else if (NEW_UI) showMist(); }
    if (opening.held || opening.rising || restOnFlight) placeOpening();
  };
  window.addEventListener('resize', onResize);
  /* Phones (2026-12-15, owner's iPhone screenshots: the orbit film filled only the bottom-left of the screen while the
     floor names sat in the right place): a phone browser can change the page's size (its bars sliding, a turn) with no
     resize event, so the stage's size is checked every frame and everything placed again when it changes. */
  /* PERFORMANCE PHASE 01: watched by a ResizeObserver (and the phone's visual viewport) instead of reading the stage's
     box every frame, which forced a layout each frame whenever something had changed on the page. */
  let placedFor = '';
  const keepPlaced = () => {
    const box = stageBox();
    const size = `${Math.round(box.width)}x${Math.round(box.height)}`;
    if (size !== placedFor) {
      const first = !placedFor;
      placedFor = size;
      if (!first) onResize();
    }
  };
  let placeQueued = false;
  const queuePlaced = () => { if (placeQueued) return; placeQueued = true; requestAnimationFrame(() => { placeQueued = false; keepPlaced(); }); };
  if (window.ResizeObserver) new ResizeObserver(queuePlaced).observe(stage);
  else window.addEventListener('resize', queuePlaced);
  if (window.visualViewport) visualViewport.addEventListener('resize', queuePlaced);
  window.addEventListener('orientationchange', queuePlaced);
  queuePlaced();

  /* The live site's ring cursor: it grows over a floor, a room or a button. */
  if (!NEW_UI && matchMedia('(hover: hover) and (pointer: fine)').matches) {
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

  /* ---------- Start: the whole orbit film and its reverse fetched before the orbit shows (owner: "Load that video when
     the site starts, fully"), with the live site's model for the lit floors and the rooms' mist, the loading bar showing
     how much of all of it is in ---------- */
  /* A film too big for the web host (GitHub Pages takes files up to 100 MB) goes up in pieces: <film>.parts holds how
     many, <film>.part1, .part2 ... are its bytes in order. When the whole film is not there, the pieces are fetched
     together and joined back into the same film. */
  /* calm (the orbit films behind the rest view, owner 12-18: "selecting the floor worked for a moment then stopped"): the
     pieces come one after another on one connection, and reading stops while calm() says so (the visitor is inside),
     so a floor or a room never waits behind 162 MB. */
  const fetchWhole = async (url, onBytes, calm = null) => {
    if (calm) {
      const hold = async () => { while (calm()) await wait(300); };
      await hold();
      let first = await fetch(url);
      let urls = [url];
      if (!first.ok) {
        const count = await fetch(`${url}.parts`).then((r) => (r.ok ? r.text() : '0')).then((t) => parseInt(t, 10) || 0);
        if (!count) throw new Error(`${url}: ${first.status}`);
        urls = Array.from({ length: count }, (_, i) => `${url}.part${i + 1}`);
        first = null;
      }
      const sizes = urls.map(() => 0);
      const pieces = [];
      let got = 0;
      for (let i = 0; i < urls.length; i += 1) {
        await hold();
        const response = first || await fetch(urls[i]);
        first = null;
        if (!response.ok) throw new Error(`${url}: a piece is missing`);
        sizes[i] = Number(response.headers.get('Content-Length')) || 0;
        const guess = sizes[i] * urls.length;
        const reader = response.body.getReader();
        for (;;) {
          if (calm()) await hold();
          const { done, value } = await reader.read();
          if (done) break;
          pieces.push(value);
          got += value.length;
          onBytes(got, Math.max(guess, got));
        }
      }
      return URL.createObjectURL(new Blob(pieces, { type: 'video/mp4' }));
    }
    let responses = [await fetch(url)];
    if (!responses[0].ok) {
      const count = await fetch(`${url}.parts`).then((r) => (r.ok ? r.text() : '0')).then((t) => parseInt(t, 10) || 0);
      if (!count) throw new Error(`${url}: ${responses[0].status}`);
      responses = await Promise.all(Array.from({ length: count }, (_, i) => fetch(`${url}.part${i + 1}`)));
      if (responses.some((r) => !r.ok)) throw new Error(`${url}: a piece is missing`);
    }
    const total = responses.reduce((s, r) => s + (Number(r.headers.get('Content-Length')) || 0), 0);
    const pieces = responses.map(() => []);
    let got = 0;
    await Promise.all(responses.map(async (response, i) => {
      const reader = response.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        pieces[i].push(value);
        got += value.length;
        onBytes(got, total);
      }
    }));
    return URL.createObjectURL(new Blob(pieces.flat(), { type: 'video/mp4' }));
  };
  const filmReady = (film) => new Promise((done) => {
    if (film.readyState >= 3) { done(); return; }
    film.addEventListener('canplaythrough', done, { once: true });
    film.addEventListener('error', done, { once: true });
    setTimeout(done, 8000);
  });
  (async () => {
    try {
      [orbit, plans, photos, tour, flights] = await Promise.all([loadData('orbit'), loadData('plans'), loadData('photos'), W.ready, loadData('flights')]);
      photos = photos || {};
      frameBox.after(planFill);
      setPlanFill(null, 0);
      sizeView();
      placeVideo();
      /* Loading (2026-12-17, owner: "takes way too long to load"): the first screen waited for both whole orbit films
         (162 MB on a computer). Now only the opening film (8 MB; 1.5 MB on a phone) is waited for; the orbit films keep
         loading behind the descent and the front of the house, and the 360° tour waits for them (window.SiteOrbitReady). */
      /* PERFORMANCE PHASE 01 (owner 12-19, "Follow the new brief": Start waits only for what the first view needs): the
         start screen's bar is the opening film (first third) then the 3D model the floor lights need; the orbit films
         load after Start, behind the visit (SiteOrbitProgress, shown on the rest view's hint while a drag waits for them). */
      const parts = { forward: [0, 0], model: [0, 0] };
      const tell = (key) => (got, total) => {
        parts[key] = [got, total];
        if (key === 'forward' && total) { window.SiteOrbitProgress = Math.min(1, got / total); window.dispatchEvent(new CustomEvent('site-orbit-load', { detail: window.SiteOrbitProgress })); }
        if (REST && key === 'model' && total) { window.SiteLoadProgress = Math.min(0.99, 0.3 + 0.7 * Math.min(1, got / total)); window.dispatchEvent(new CustomEvent('site-load', { detail: window.SiteLoadProgress })); }
      };
      const tellOpening = (got, total) => {
        if (!total) return;
        window.SiteLoadProgress = Math.min(1, got / total) * (REST ? 0.3 : 1);
        window.dispatchEvent(new CustomEvent('site-load', { detail: window.SiteLoadProgress }));
      };
      let dragSrc = orbit.drag || 'orbit-drag.mp4';
      /* A phone (2026-12-13, touch.js): its screen is about as wide as the 854 x 480 drag copy, so that copy is its one orbit
         film (47 MB instead of 162 MB over mobile data); it turns, scrubs and drags on it alone. */
      if (window.SiteTouch && SiteTouch.small) { orbit.video = dragSrc; dragSrc = null; }
      /* Phones on a slow connection (2026-12-15, owner: "reduce the loading time so that i can test it on a phone with a
         bad connection"): a phone gets light copies made for its screen: the orbit at 640 x 360 (7 MB instead of 47 MB)
         and every flight at 854 x 480 in flights/phone/ (6 MB instead of 31 MB); the films' frames and timing are the same. */
      if (window.SiteTouch && SiteTouch.small) {
        orbit.video = 'orbit-phone.mp4';
        if (flights) flights = JSON.parse(JSON.stringify(flights).replace(/"flights\/(?!phone\/)/g, '"flights/phone/'));
      }
      let startFilms;
      const filmsGo = new Promise((go) => { startFilms = go; });
      /* PERFORMANCE PHASE 01: the orbit is no longer downloaded whole before Start (it was 162 MB on a computer, ~75 s at
         20 Mbps). The interaction copy (orbit-drag.mp4, 47 MB; a phone's orbit-phone.mp4, 7 MB) comes first, one piece
         at a time, reading held while a room, a floor film or the rooms ahead are loading (orbitCalm); the house turns on
         it alone. The sharp film (orbit.mp4, 115 MB) follows the same way later and is swapped in where it cannot be seen
         (sharpenLater). Never both films at once. */
      const sharpSrc = dragSrc ? orbit.video : null;
      const firstSrc = dragSrc || orbit.video;
      /* At the house the orbit comes first; inside, the rooms ahead do (owner 12-19, iPhone on 3G: "sometimes the orbit
         doesn't work": it waited behind the floor films and the rooms ahead, so a drag at the rest view did nothing). */
      const orbitCalm = () => mode !== 'building' && !!(window.Walkthrough && Walkthrough.prefetching);
      const films = filmsGo.then(() => fetchWhole(firstSrc, tell('forward'), orbitCalm)
        .catch(() => (firstSrc === 'orbit-phone.mp4' ? fetchWhole('orbit-drag.mp4', tell('forward'), orbitCalm).catch(() => 'orbit-drag.mp4') : firstSrc)));
      /* The opening film first, alone on the connection (owner 12-17: "there should be no change to how fast the site
         loads"): the orbit films and the 3D model only start once it is in. */
      const openingFile = flights && flights.opening && flights.opening.file;
      if (openingFile) {
        const url = await fetchWhole(openingFile, tellOpening).catch(() => null);
        if (url) filmUrls.set(openingFile, url);
        await loadFlight(openingFile);
      }
      /* No orbit turn (REST): the orbit films (162 MB) are never fetched; the rest view is a still under everything. */
      if (REST) video.poster = window.SiteTouch && SiteTouch.small ? 'ui/rest-phone.jpg' : 'ui/rest.jpg';
      else startFilms();
      const model = (window.Live3DReady || Promise.resolve(window.Live3D || null)).then((got) => {
        live = got;
        if (!live) return;
        view.after(live.bandCanvas);
        view.after(live.canvas);
        return live.load(tell('model')).then(() => { liveOk = live.ok(); }).catch(() => { liveOk = false; });
      }).catch(() => { liveOk = false; });
      /* The floors' outlines ready on their own, for the floor lights at the rest view (not tied to the orbit film). */
      window.SiteLiveReady = model.then(async () => { if (liveOk) await live.prepare(); }).catch(() => { liveOk = false; });
      /* The floor tip laid out once with each floor's words, unseen: its first layout (the fonts' letters) took a second on
         this laptop, stopping the film the first time a floor was pointed at. */
      tip.style.visibility = 'hidden';
      tip.hidden = false;
      Object.keys(SITE.floors).forEach((level) => {
        const d = detailsOf(level);
        $('tip-number').textContent = d.number;
        $('tip-name').textContent = d.name;
        $('tip-meta').textContent = `${d.beds} bed · ${d.baths} bath · ${d.area} m²`;
        $('tip-status').textContent = d.status;
        void tip.offsetWidth;
      });
      tip.hidden = true;
      tip.style.visibility = '';
      /* The room card shown once, all but invisible, under the loading screen (2026-12-10, smoothness): the first card
         opened on a plan stopped the page for 350-550 ms (its glass, words and glow put together the first time); after
         that it opens in a frame. */
      {
        const el = card.el;
        Object.assign(el.style, { opacity: '0.01', pointerEvents: 'none', left: '0px', top: '0px', width: '420px' });
        $('room-card-tag').textContent = detailsOf(1).name || 'First floor';
        $('room-card-name').textContent = 'Family Living';
        $('room-card-size').textContent = 'About 5.0 × 4.0 m · 20 m²';
        $('room-card-note').textContent = 'A bright room with a view over the courtyard.';
        $('room-card-finish').replaceChildren(...['Floor', 'Porcelain', 'Walls', 'Paint'].map((text, i) => Object.assign(document.createElement(i % 2 ? 'dd' : 'dt'), { textContent: text })));
        el.hidden = false;
        void el.offsetHeight;
        await frame();
        await frame();
        el.hidden = true;
        Object.assign(el.style, { opacity: '', pointerEvents: '' });
      }
      setMode('building');
      requestAnimationFrame(loop);
      /* The new interface leads from here (ui.js): it plays the descent, the 360° tour and the rest through
         window.SiteGuideHooks. The old loading screen and its Play button are gone. */
      $('loading').hidden = true;
      window.SiteReady = true;
      window.dispatchEvent(new CustomEvent('site-ready'));
      plans.floors.forEach(planImage);
      /* REST: the orbit film starts downloading once the rooms ahead are in (keepRest -> wantOrbit) or at the first drag
         on the house, whichever comes first. */
      /* Started as soon as Start is pressed (the opening film is already in memory, so the intro leaves the line free),
         or at the first drag, whichever comes first. */
      if (REST) {
        orbitWanted.then(startFilms);
        if (window.SiteStarted) wantOrbit(); else window.addEventListener('site-start', () => wantOrbit(), { once: true });
      }
      /* The sharp orbit film (PERFORMANCE PHASE 01): fetched after the interaction copy, once nothing nearer is loading,
         then swapped in under cover: while the visitor is inside (the orbit is behind a plan or a room), or while the
         house stands perfectly still. From then on it is the film the house rests and turns slowly on, and the copy goes
         back to being the drag layer (the 12-13 drag copy, unchanged). */
      const sharpenLater = async (src, dragUrl) => {
        await window.SiteOrbitReady.catch(() => {});
        while (orbitCalm() || !(window.Walkthrough && Walkthrough.kept && Walkthrough.kept.done)) await wait(1000);
        const url = await fetchWhole(src, () => {}, orbitCalm).catch(() => null);
        if (!url) return;
        const hidden = () => mode !== 'building' && !gliding;
        const still = () => mode === 'building' && !busy && !gliding && !turn.on && !drag && !scrubbing && !orbitTour.on && speed === 0 && video.paused;
        while (!(hidden() || still() || document.hidden)) await wait(400);
        const at = shownTime;
        switching = { sharpen: true };
        dragVideo.src = dragUrl;
        video.pause();
        video.src = url;
        await Promise.all([filmReady(video), filmReady(dragVideo)]);
        dragReady = dragVideo.readyState >= 2;
        if (dragReady) dragVideo.requestVideoFrameCallback(onFrame(dragVideo));
        switching = null;
        await holdAt(at);
        window.SiteOrbitSharp = true;
      };
      window.SiteOrbitReady = (async () => {
        const firstUrl = await films;
        video.src = firstUrl;
        await filmReady(video);
        dragReady = false;
        if (sharpSrc) sharpenLater(sharpSrc, firstUrl);
        await window.SiteLiveReady;
        scrubRange.max = String(Math.round(duration() * orbit.fps) - 1);
        await holdAt(flights && flights.opening ? flights.opening.endTime : 0);
        shownTime = video.currentTime;
        speed = 0;
        resumeAt = 0;
        video.requestVideoFrameCallback(onFrame(video));
        if (REST) {
          /* Up only when the rest view shows the opening's or a way-out film's last frame (the swap is at a drag). */
          shownTime = flights && flights.opening ? flights.opening.endTime : shownTime;
          orbitLive = true;
          window.SiteOrbitLive = true;
        }
        window.SiteOrbitProgress = 1;
        window.dispatchEvent(new CustomEvent('site-orbit-load', { detail: 1 }));
        window.dispatchEvent(new CustomEvent('site-orbit-live'));
        return true;
      })();
    } catch (error) {
      $('loading').querySelector('p').textContent = `Could not start: ${error.message}`;
    }
  })();
})();
