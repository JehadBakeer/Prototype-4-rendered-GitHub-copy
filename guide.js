/* The guided tour (2026-12-11, owner): a Saudi guide's voice (guide\ar\*.mp3, the owner's own recordings) leads the visitor
   through the intro and the ground floor: the opening drop, a choice when the orbit starts (guided tour or explore alone),
   the flight into the ground floor, its plan, then Street, Entry, Majlis, Dining, Courtyard, Family living, Rear garden,
   Side path and Kitchen, ending at the way to the stairs (the path and the looks the owner approved). While it plays the
   visitor cannot steer the site; they can only pause, skip back or on, or end it. Exploring alone, each of those stops and
   the ground floor plan has a Play guide button for that part; at its end a Continue button plays the rest.
   Driven through app.js (window.SiteGuideHooks) and walkthrough.js (Walkthrough.look, face, travel). */
(() => {
  const VOICE = 'guide/ar/'; /* the owner's second set of recordings (12-11 owner: "switch to the new voice"); the first set is in guide/ar-older/ */
  const PICTURE_SECONDS = 2.4;
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = () => new Promise((done) => requestAnimationFrame(done));
  const H = () => window.SiteGuideHooks;
  const W = () => window.Walkthrough;
  const ar = () => document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';

  /* Each part: its recording, the stop it plays at (or the plan), how it gets there from the part before, and its steps.
     A step plays the recording from `from` to `to` (seconds; null = the end); `looks` turn the view at those times into
     the step; `pics` shows the stop's pictures one after another while the line plays (the step waits for both).
     The times are the pauses between the lines in the owner's recordings. */
  const PARTS = [
    /* The rooms light as he names them (owner 12-11): the times are where each name starts in the recording. */
    { id: 'plan', file: '04_ground_floor_plan.mp3', plan: 0, steps: [{ from: 0, to: null, facts: [[0.2, { en: '~150 m²|Ground floor', ar: 'حوالي ١٥٠ م²|الدور الأرضي' }], [13.05, null]], lights: [
      [3.77, ['Majlis']], [4.51, ['Majlis', 'Dining']], [6.19, []],
      [6.96, ['Courtyard']], [7.61, ['Family Living']], [8.4, ['Family Living', 'Kitchen']], [9.05, ['Family Living', 'Kitchen', 'Rear Garden']], [10.35, []],
      [10.6, ['Service Room']], [11.7, ['Service Room', 'Guard Room']], [13.05, []],
    ] }] },
    { id: 'street', file: '05_street.mp3', stop: 'outside', arrive: [-179.5, 7.92], steps: [
      { from: 0, to: 5.86, looks: [[0, -179.5, 12, 1.6], [5.2, -115, 1, 1.6]] },
      { from: 6.18, to: 8.28, looks: [[1.72, 115, 1, 2.2]] },
      { from: 8.56, to: 10.31 },
      { from: 10.67, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'entry', file: '06_entrance.mp3', stop: 'hall', from: 'outside', steps: [
      { from: 0, to: 1.9, looks: [[1.6, -112, -11, 1.3]] },
      { from: 2.31, to: 3.74, looks: [[1.3, 153.3, -5, 1.5]] },
      { from: 3.98, to: 6.72 },
      /* "And here are the guest WC and washbasins": the WC, then the basins, as he names them. */
      { from: 7.04, to: null, pics: [[0.74, 1], [2.09, 2]], afterLooks: true },
    ] },
    { id: 'majlis', file: '07_majlis.mp3', stop: 'majlis', from: 'hall', steps: [
      { from: 0, to: 4.86, looks: [[0, -49.79, -11, 1.2]] },
      { from: 5.28, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'dining', file: '08_dining_room.mp3', stop: 'dining', from: 'majlis', steps: [
      { from: 0, to: 4.05 },
      { from: 4.48, to: null, pics: true },
    ] },
    { id: 'courtyard', file: '09_courtyard.mp3', stop: 'courtyard', from: 'dining', steps: [
      { from: 0, to: 4.92, looks: [[2.6, -90, -17.4, 1.3]] },
      /* "And here is the side path, both ways": its two pictures, one each way. */
      { from: 5.26, to: null, pics: [[0.74, 1], [2.0, 2]], afterLooks: true },
    ] },
    { id: 'living', file: '10_family_lounge.mp3', stop: 'living', from: 'courtyard', steps: [
      { from: 0, to: 7.3, looks: [[3.4, 124.9, -4.4, 1.4]] },
      /* "Other angles, the stairs among them": the stairs picture on "the stairs". */
      { from: 7.8, to: null, pics: [[0, 0], [1.2, 1], [2.56, 2]], afterLooks: true },
    ] },
    { id: 'garden', file: '11_back_garden.mp3', stop: 'garden', from: 'living', steps: [
      { from: 0, to: 4.59, looks: [[2.8, 147.9, -16.8, 1.3]] },
      { from: 4.9, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'sidepath', file: '12_side_passage.mp3', stop: 'sidepath', from: 'garden', steps: [
      { from: 0, to: 3.82, looks: [[1.0, 0, -3, 1.6]] },
      { from: 4.14, to: null, pics: true, afterLooks: true },
    ] },
    /* Side path is a dead end: back through the garden and the living room to the kitchen, with "On to the kitchen". */
    { id: 'kitchen', file: '14_kitchen.mp3', stop: 'kitchen', from: 'sidepath', via: ['garden', 'living', 'kitchen'], walkLine: '13_kitchen_transition.mp3', steps: [
      { from: 0, to: 4.4, looks: [[0.7, 164.9, -16, 1.1], [2.3, 118.4, -5.2, 1.2]] },
      /* "And here are the family WC and the service room": each as he names it. */
      { from: 4.69, to: 7.9, pics: [[0.71, 2], [2.24, 3]], afterLooks: true },
      { from: 8.15, to: null, looks: [[0, -27.48, -5, 1.4]] },
    ] },
    /* ---- First floor and roof (owner 12-11: "continue the walkthrough along the whole home ... dont show me do everything
       now"). Path: kitchen -> first floor plan -> upper hall, bedrooms 02, 03, 04 (back through the hall), family lounge,
       primary suite -> roof plan -> roof majlis, service, side and front terraces. Times cut from the owner's recordings
       15_ ... 26_ (12-11 evening); a missing file runs silent on ESTIMATED timing (FakeVoice). ---- */
    { id: 'plan1', file: '15_first_floor_plan.mp3', plan: 1, steps: [
      { from: 0, to: 2.78, facts: [[0.2, { en: '~155 m²|First floor', ar: 'حوالي ١٥٥ م²|الدور الأول' }]] },
      { from: 3.13, to: 4.14, lights: [[0, ['Primary Suite', 'Bedroom 02', 'Bedroom 03', 'Bedroom 04']]] },
      { from: 4.43, to: 6.27, lights: [[0, ['Primary Suite']]] },
      { from: 6.68, to: 8.12, lights: [[0, ['Family Lounge']]] },
      { from: 8.68, to: null, lights: [[0, []]], facts: [[0, null]] },
    ] },
    { id: 'upperhall', file: '16_upper_hall.mp3', stop: 'upperhall', arrive: [23.94, -3.87], steps: [
      { from: 0, to: 2.96, looks: [[2.9, 132.3, -18, 1.4]] },
      { from: 3.46, to: 5.05 },
      { from: 5.29, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'bed02', file: '17_bedroom_02.mp3', stop: 'bed02', from: 'upperhall', steps: [
      { from: 0, to: 2.62, looks: [[0.9, -61.6, -15, 1.2]] },
      { from: 2.95, to: 4.04 },
      { from: 4.48, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'bed03', file: '18_bedroom_03.mp3', stop: 'bed03', from: 'bed02', via: ['upperhall', 'bed03'], steps: [
      { from: 0, to: 2.39, looks: [[1.2, 79.4, -15, 1.1], [2.1, 180, 0, 1.5]] },
      { from: 2.51, to: 3.68 },
      { from: 4.08, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'bed04', file: '19_bedroom_04.mp3', stop: 'bed04', from: 'bed03', via: ['upperhall', 'bed04'], steps: [
      { from: 0, to: 3.12, looks: [[0.3, 113.2, -18, 1.3]] },
      { from: 3.36, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'family', file: '20_family_lounge.mp3', stop: 'family', from: 'bed04', steps: [
      { from: 0, to: 2.39, looks: [[0.9, 42.5, -22, 1.2], [2.1, 78, -4, 1.2]] },
      { from: 2.6, to: 3.69 },
      { from: 4.07, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'primary', file: '21_primary_suite.mp3', stop: 'primary', from: 'family', steps: [
      { from: 0, to: 2.77, looks: [[0.4, -36.5, -10, 1.3], [2.7, -110.8, -16, 1.3]] },
      { from: 3.25, to: 4.29 },
      { from: 4.56, to: 7.32 },
      { from: 7.69, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'plan2', file: '22_roof_plan.mp3', plan: 2, steps: [
      { from: 0, to: 2.75, facts: [[0.4, { en: '~59 m²|Roof', ar: 'حوالي ٥٩ م²|السطح' }]] },
      { from: 3.18, to: 4.06, lights: [[0, ['Roof Majlis']]] },
      { from: 4.29, to: 5.7, lights: [[0, ['Roof Majlis', 'Front Terrace', 'Side Terrace', 'Service Terrace']]] },
      { from: 6.04, to: 6.9, lights: [[0, ['Laundry']]] },
      { from: 7.52, to: null, lights: [[0, ['Roof Majlis']]], facts: [[0, null]] },
    ] },
    { id: 'roofmajlis', file: '23_roof_majlis.mp3', stop: 'roofmajlis', arrive: [48.01, -6.08], steps: [
      { from: 0, to: 2.12, looks: [[0.6, 77.1, -14, 1.3], [1.9, 19.7, -3, 1.4]] },
      { from: 2.48, to: 4.58 },
      { from: 4.96, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'serviceterrace', file: '24_service_terrace.mp3', stop: 'serviceterrace', from: 'roofmajlis', steps: [
      { from: 0, to: 1.96 },
      { from: 2.29, to: null, pics: true },
    ] },
    { id: 'sideterrace', file: '25_side_terrace.mp3', stop: 'sideterrace', from: 'serviceterrace', via: ['roofmajlis', 'sideterrace'], steps: [
      { from: 0, to: 1.26, looks: [[1.0, -172.4, -14, 1.2]] },
      { from: 1.54, to: 2.67 },
      { from: 2.97, to: null, pics: true, afterLooks: true },
    ] },
    { id: 'roofterrace', file: '26_front_terrace.mp3', stop: 'roofterrace', from: 'sideterrace', via: ['roofmajlis', 'roofterrace'], steps: [
      { from: 0, to: 3.12, looks: [[1.0, -79.1, -12, 1.3], [2.8, -28.3, -10, 1.3]] },
      { from: 3.37, to: 4.71 },
      { from: 5.01, to: 6.26, pics: true, afterLooks: true },
      { from: 6.98, to: null, looks: [[0, -40.6, -6.5, 1.6]] },
    ] },
  ];
  const partAt = (stop) => PARTS.findIndex((p) => p.stop === stop);

  /* ---------- The voice ---------- */
  const voices = new Map();
  /* Lines not recorded yet: a silent stand-in that keeps time for the estimated length, so the tour still runs. */
  const ESTIMATED = {"15_first_floor_plan.mp3": 10.35, "16_upper_hall.mp3": 6.19, "17_bedroom_02.mp3": 5.35, "18_bedroom_03.mp3": 5.77, "19_bedroom_04.mp3": 4.11, "20_family_lounge.mp3": 4.93, "21_primary_suite.mp3": 8.69, "22_roof_plan.mp3": 8.25, "23_roof_majlis.mp3": 6.19, "24_service_terrace.mp3": 4.11, "25_side_terrace.mp3": 3.69, "26_front_terrace.mp3": 9.53};
  const missing = new Set();
  class FakeVoice {
    constructor(seconds) { this.length = seconds; this.at = 0; this.started = 0; this.paused = true; }
    get currentTime() { return this.paused ? this.at : Math.min(this.length, this.at + (performance.now() - this.started) / 1000); }
    set currentTime(t) { this.at = t; this.started = performance.now(); }
    get ended() { return this.currentTime >= this.length; }
    play() { if (this.paused) { this.started = performance.now(); this.paused = false; } return Promise.resolve(); }
    pause() { if (!this.paused) { this.at = this.currentTime; this.paused = true; } }
  }
  Object.keys(ESTIMATED).forEach((file) => {
    /* GET of the first byte only: the site's server answers HEAD with 404. */
    fetch(VOICE + file, { headers: { Range: 'bytes=0-0' }, cache: 'no-cache' }).then((r) => { if (!r.ok) missing.add(file); r.body && r.body.cancel && r.body.cancel(); }).catch(() => missing.add(file));
  });
  const voiceOf = (file) => {
    if (missing.has(file)) {
      if (!(voices.get(file) instanceof FakeVoice)) voices.set(file, new FakeVoice(ESTIMATED[file]));
      return voices.get(file);
    }
    if (!voices.has(file)) {
      const a = new Audio(VOICE + file);
      a.preload = 'auto';
      voices.set(file, a);
    }
    return voices.get(file);
  };
  /* The welcome and the orbit's question load first; the rest only once they are in (2026-12-15, owner on a slow phone:
     the question arrived late, after the choice was already on screen). */
  let preloading = false;
  const preloadVoices = () => {
    if (preloading) return;
    preloading = true;
    const first = ['01_opening.mp3', '02_orbit.mp3'].map(voiceOf);
    const rest = () => ['03_ground_floor_intro.mp3', '13_kitchen_transition.mp3', ...PARTS.map((p) => p.file)].forEach(voiceOf);
    Promise.all(first.map((a) => loaded(a))).then(rest, rest);
  };
  /* Phones (2026-12-14, owner: "the voice repeats itself"): a phone ignores a jump to a time in a recording that has not
     loaded yet, so it started again from its beginning and the guide said his earlier lines again. say() below waits for
     a recording to load before jumping into it, and checks the jump took. (Starting every recording silently on the first
     tap, to unlock them, played them all out loud on the owner's phone and was taken out the same day.) */
  const loaded = (a) => (a instanceof FakeVoice || a.readyState >= 1 ? Promise.resolve() : new Promise((done) => {
    a.addEventListener('loadedmetadata', done, { once: true });
    a.addEventListener('error', done, { once: true });
    if (a.preload !== 'auto') a.preload = 'auto';
    try { a.load(); } catch (error) { done(); }
    setTimeout(done, 6000);
  }));
  /* Phones and tablets (2026-12-15, owner: "at the end of the landing he doesn't say the options; when I go into the
     entrance he says the options"): an iPhone lets a recording start only from a tap, so the orbit's line waited for the
     next tap. There one player says every line: it is started (silent) on the visitor's first tap, which lets it play
     later lines without a tap; it never plays two at once. */
  const TOUCH_VOICE = !!(window.SiteTouch && SiteTouch.touch);
  const player = TOUCH_VOICE ? Object.assign(new Audio(), { preload: 'auto' }) : null;
  if (player) {
    const unlock = () => {
      ['pointerdown', 'touchend', 'click'].forEach((type) => document.removeEventListener(type, unlock, true));
      if (player.dataset.file) return;
      player.muted = true;
      player.src = VOICE + '02_orbit.mp3';
      const p = player.play();
      const after = () => { if (!player.dataset.file) player.pause(); player.muted = false; };
      if (p && p.then) p.then(after, after); else after();
    };
    ['pointerdown', 'touchend', 'click'].forEach((type) => document.addEventListener(type, unlock, true));
  }
  const voiceFor = (file) => {
    const a = voiceOf(file);
    if (!player || a instanceof FakeVoice) return a;
    if (player.dataset.file !== file) {
      player.pause();
      player.dataset.file = file;
      player.muted = false;
      player.src = a.src;
    }
    return player;
  };
  /* The recording's own clock: on a phone, the one player while it holds this file. */
  const clockOf = (file) => (player && player.dataset.file === file ? player : voiceOf(file));
  let speaking = null;
  const duck = (on) => { if (window.Sound && Sound.duck) Sound.duck(on); };
  const hush = () => { if (speaking) { speaking.pause(); speaking = null; } duck(false); const h = H(); if (h && h.lightRooms) h.lightRooms([]); if (h && h.lightFloors) h.lightFloors([]); if (typeof clearFacts === 'function') clearFacts(); };

  /* ---------- One run of the guide at a time; skipping or ending starts a new run, and the old one stops at its next wait. ---------- */
  let run = 0;
  let paused = false;
  const STOP = Symbol('stop');
  const alive = (token) => { if (token !== run) throw STOP; };
  const sleep = async (token, ms) => {
    let left = ms;
    let last = performance.now();
    while (left > 0) {
      alive(token);
      await frame();
      const now = performance.now();
      if (!paused) left -= now - last;
      last = now;
    }
    alive(token);
  };
  const untilFree = async (token) => {
    for (;;) {
      alive(token);
      const h = H();
      const w = W();
      if (!paused && h && !h.busy && !(w && w.busy)) return;
      await frame();
    }
  };
  /* Plays a recording from one time to another (null = to its end), pausing with the guide. */
  const say = async (token, file, from = 0, to = null) => {
    const a = voiceFor(file);
    speaking = a;
    await loaded(a);
    alive(token);
    a.muted = false;
    a.currentTime = from;
    duck(true);
    /* Soft entrance (owner 12-12: "starts too sudden, it startles me", then "starts late, make it start at the very
       beginning"): he starts at once, fading up over 0.5 s at the start of a recording (0.3 s for later lines). */
    const fade = from === 0 ? 0.5 : 0.3;
    if ('volume' in a) a.volume = 0;
    try {
      let heard = 0;
      let last = performance.now();
      for (;;) {
        alive(token);
        const now = performance.now();
        if (paused) { if (!a.paused) a.pause(); last = now; await frame(); continue; }
        if (a.paused && !a.ended) {
          await a.play().catch(() => {});
          last = performance.now();
          /* The jump did not take (a phone that dropped it): made again now the recording plays. */
          if (heard === 0 && Math.abs(a.currentTime - from) > 0.4) a.currentTime = from;
        }
        heard += (now - last) / 1000;
        last = now;
        if ('volume' in a) { const k = Math.min(1, heard / fade); a.volume = k * k * (3 - 2 * k); }
        if (a.ended || (to != null && a.currentTime >= to)) break;
        await frame();
      }
    } finally {
      if (speaking === a) { a.pause(); speaking = null; duck(false); }
    }
  };
  const showPictures = async (token) => {
    const h = H();
    const n = h.pictureCount;
    for (let i = 0; i < n; i += 1) {
      alive(token);
      h.openStill(i);
      await sleep(token, PICTURE_SECONDS * 1000);
    }
    h.closeStill();
  };
  /* Waits until the recording reaches time t (seconds in the file), or its line has ended. */
  const untilAudio = async (token, file, t, line) => {
    while (!line.done && clockOf(file).currentTime < t) { alive(token); await frame(); }
    alive(token);
  };
  /* Pictures shown at set words (owner 12-11: "align what he says with what is shown"): [time into the step, picture]. */
  const timedPictures = async (token, part, step, list, line) => {
    const h = H();
    let last = performance.now();
    for (const [at, index] of list) {
      await untilAudio(token, part.file, step.from + at, line);
      h.openStill(index);
      last = performance.now();
    }
    await sleep(token, Math.max(0, PICTURE_SECONDS * 1000 - (performance.now() - last)));
    h.closeStill();
  };
  /* A step plays its line; its turns are timed to the words and run one after another without holding the voice up (a
     turn may start before its own line, so the view arrives as he names what it shows). */
  const playStep = async (token, part, step, ctx) => {
    if (locked && window.dragHint && window.dragHint.hold) window.dragHint.hold(true);
    const line = { done: false };
    const jobs = [say(token, part.file, step.from, step.to).finally(() => { line.done = true; })];
    (step.looks || []).forEach(([at, yaw, pitch, seconds]) => {
      ctx.looks = ctx.looks.then(async () => { await untilAudio(token, part.file, step.from + at, line); await W().look(yaw, pitch, seconds); });
    });
    (step.lights || []).forEach(([at, names]) => {
      jobs.push((async () => { await untilAudio(token, part.file, step.from + at, line); H().lightRooms(names); })());
    });
    (step.facts || []).forEach(([at, fact]) => {
      jobs.push((async () => { await untilAudio(token, part.file, step.from + at, line); if (fact) showFact(fact, part.plan != null); else clearFacts(); })());
    });
    if (Array.isArray(step.pics)) jobs.push(timedPictures(token, part, step, step.pics, line));
    else if (step.pics) jobs.push(showPictures(token));
    try { await Promise.all(jobs); } catch (error) { await Promise.allSettled(jobs); throw error; }
  };
  const BREATH_MS = 800;
  const playPart = async (token, part) => {
    const ctx = { looks: Promise.resolve() };
    try {
      for (const [i, step] of part.steps.entries()) {
        if (step.afterLooks) await ctx.looks;
        /* A breath between sentences, on the plans and in every room (owner 12-12: "the voice seems too rushed on the
           floor plans", then "do it for the rooms also"): each step jumps straight to its line's start, which cut the
           pauses in the recording. */
        if (i > 0) await sleep(token, BREATH_MS);
        await playStep(token, part, step, ctx);
      }
    } finally {
      await ctx.looks.catch(() => {});
    }
    alive(token);
  };

  /* ---------- Getting to a part ---------- */
  /* Jumped to (a skip, or the first part played): straight to the part's place, its arrival view. */
  const placeAt = async (token, part) => {
    const h = H();
    await untilFree(token);
    if (part.plan !== undefined) {
      if (h.mode === 'floor' && h.planLevel === part.plan) return;
      if (h.mode === 'show') { await h.planFromStop(part.plan); }
      else if (h.mode === 'floor') { await h.goToOrbit(); await untilFree(token); await h.enterFloor(part.plan); }
      else await h.enterFloor(part.plan);
      await untilFree(token);
      return;
    }
    if (!(h.mode === 'show' && W().room === part.stop)) await h.enterTour(part.stop);
    await untilFree(token);
    alive(token);
    const view = arriveView(part);
    if (view) await W().look(view[0], view[1], 0.9);
  };
  /* A part's arrival view: the end of the film that brings the guide in (as the walk arrives), the street its own view. */
  const arriveView = (part) => {
    if (part.arrive) return part.arrive;
    const data = guideTour;
    if (!data) return null;
    const lastFrom = part.via ? part.via[part.via.length - 2] : part.from;
    const link = data.links.find((l) => l.from === lastFrom && l.to === part.stop);
    return link ? [link.end.yaw, link.end.pitch] : null;
  };
  let guideTour = null;
  fetch('tour.json', { cache: 'no-cache' }).then((r) => r.json()).then((t) => { guideTour = t; }).catch(() => { guideTour = window.TOUR_DATA || null; });

  /* Played on from the part before: the flight or the films that lead there, as a visitor would go. */
  const walkTo = async (token, part, prev) => {
    const h = H();
    await untilFree(token);
    if (prev && prev.plan !== undefined && part.stop) {
      await h.enterTour(part.stop);
      await untilFree(token);
      if (part.arrive) W().face(part.arrive[0], part.arrive[1]);
      return;
    }
    if (h.mode === 'show' && W().room === part.from) {
      const keys = part.via || [part.stop];
      const line = part.walkLine ? say(token, part.walkLine) : null;
      const went = await W().travel(keys);
      if (line) await line;
      alive(token);
      if (went) return;
    }
    await placeAt(token, part);
  };

  /* ---------- Running the guide ---------- */
  let current = -1;
  let single = false;
  const runFrom = async (index, { continuing = false, one = false } = {}) => {
    run += 1;
    const token = run;
    hush();
    paused = false;
    single = one;
    lock(true);
    controls.sync();
    try {
      for (let i = index; i < PARTS.length; i += 1) {
        current = i;
        controls.sync();
        const part = PARTS[i];
        if (i === index && !continuing) await placeAt(token, part);
        else await walkTo(token, part, PARTS[i - 1]);
        await playPart(token, part);
        if (one) {
          finish(token);
          if (i + 1 < PARTS.length) offerContinue(i + 1, part);
          return;
        }
      }
      finish(token);
    } catch (error) {
      if (error !== STOP) { console.warn(error); finish(token); }
    }
  };
  const finish = (token) => {
    if (token !== run) return;
    run += 1;
    hush();
    current = -1;
    paused = false;
    lock(false);
    controls.sync();
    const h = H();
    if (h) h.closeStill();
  };
  /* The whole guided tour, chosen at the orbit: "Come with me", the flight into the ground floor, then every part. */
  const startGuided = async () => {
    run += 1;
    const token = run;
    paused = false;
    single = false;
    lock(true);
    current = 0;
    controls.sync();
    try {
      await untilFree(token);
      const h = H();
      await Promise.all([say(token, '03_ground_floor_intro.mp3'), (async () => { await sleep(token, 600); await h.enterFloor(0); })()]);
      await untilFree(token);
      if (token !== run) return;
      runFrom(0, { continuing: true });
    } catch (error) {
      if (error !== STOP) { console.warn(error); finish(token); }
    }
  };

  /* ---------- No steering while it plays: a clear layer over the site takes every press and wheel; only the guide's own
     controls (and Space, the arrows and Esc for them) answer. ---------- */
  const layer = Object.assign(document.createElement('div'), { className: 'guide-lock', hidden: true });
  ['pointerdown', 'pointerup', 'click', 'dblclick', 'wheel', 'contextmenu'].forEach((type) => layer.addEventListener(type, (event) => { event.preventDefault(); event.stopPropagation(); }, { passive: false }));
  document.body.append(layer);
  let locked = false;
  const lock = (on) => {
    locked = on;
    layer.hidden = !on;
    document.documentElement.classList.toggle('guide-on', on);
    if (window.dragHint && window.dragHint.hold) window.dragHint.hold(on);
  };
  window.addEventListener('keydown', (event) => {
    if (!locked) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (event.key === ' ') controls.pause();
    else if (event.key === 'Escape') controls.end();
    else if (event.key === 'ArrowRight') controls.step(1);
    else if (event.key === 'ArrowLeft') controls.step(-1);
  }, true);
  window.addEventListener('wheel', (event) => { if (locked) { event.stopImmediatePropagation(); } }, { capture: true, passive: true });

  /* ---------- The guide's controls: previous part, pause, next part, end ---------- */
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICONS = {
    prev: icon('<path d="M18 6 10 12l8 6z"/><path d="M6 6v12"/>'),
    next: icon('<path d="M6 6l8 6-8 6z"/><path d="M18 6v12"/>'),
    pause: icon('<path d="M9 6v12M15 6v12"/>'),
    play: icon('<path d="M8 5.5v13l11-6.5z"/>'),
    end: icon('<path d="M6 6l12 12M18 6 6 18"/>'),
  };
  const bar = Object.assign(document.createElement('div'), { className: 'guide-bar', hidden: true });
  const mk = (cls, svg) => { const b = Object.assign(document.createElement('button'), { type: 'button', className: `guide-btn ${cls}` }); b.innerHTML = svg; bar.append(b); return b; };
  const bPrev = mk('is-prev', ICONS.prev);
  const bPause = mk('is-pause', ICONS.pause);
  const bNext = mk('is-next', ICONS.next);
  const bEnd = mk('is-end', ICONS.end);
  document.body.append(bar);
  const controls = {
    sync() {
      const on = run > 0 && current >= 0 && (locked || single);
      bar.hidden = !on;
      bPause.innerHTML = paused ? ICONS.play : ICONS.pause;
      const t = ar()
        ? { prev: 'الجزء السابق', next: 'الجزء التالي', pause: paused ? 'استئناف' : 'إيقاف مؤقت', end: 'إنهاء الجولة' }
        : { prev: 'Previous part', next: 'Next part', pause: paused ? 'Resume' : 'Pause', end: 'End guide' };
      bPrev.title = t.prev; bNext.title = t.next; bPause.title = t.pause; bEnd.title = t.end;
      bPrev.disabled = current <= 0;
      bNext.disabled = current < 0 || current >= PARTS.length - 1;
    },
    pause() {
      if (current < 0) return;
      paused = !paused;
      if (paused && speaking) speaking.pause();
      controls.sync();
    },
    step(by) {
      if (current < 0) return;
      const to = Math.max(0, Math.min(PARTS.length - 1, current + by));
      if (to === current && by > 0) return;
      runFrom(to, { one: single });
    },
    end() {
      if (current < 0 && !locked) return;
      finish(run);
    },
  };
  [bPrev, bPause, bNext, bEnd].forEach((b) => b.addEventListener('pointerdown', (event) => event.stopPropagation()));
  bPrev.addEventListener('click', () => controls.step(-1));
  bNext.addEventListener('click', () => controls.step(1));
  bPause.addEventListener('click', () => controls.pause());
  bEnd.addEventListener('click', () => controls.end());

  /* ---------- Figures on screen while he says them (owner 12-11: "when he mentions the area show it on the screen";
     12-12: the chips on the side "seem forced, keep it well integrated with him and the house"). One figure at a time,
     like a caption of his words, centred low over the house in the site's title style: the number, the gold star line,
     what it is. Fact text is "value|label" ("|label" for a title alone). ---------- */
  const factBox = Object.assign(document.createElement('div'), { className: 'guide-facts' });
  document.body.append(factBox);
  const showFact = (fact, onPlan = false) => {
    const [value, label] = (ar() ? fact.ar : fact.en).split('|');
    /* The last figure fades out first; the next comes in once it is gone, so two never show together (owner 12-12). */
    const before = [...factBox.children].filter((old) => !old.classList.contains('is-out'));
    before.forEach((old) => { old.classList.add('is-out'); setTimeout(() => old.remove(), 400); });
    factBox.classList.toggle('is-plan', onPlan); /* on a plan: at the top, clear of the rooms */
    const item = Object.assign(document.createElement('div'), { className: 'guide-fact' });
    if (before.length || factBox.querySelector('.is-out')) item.style.animationDelay = '0.3s';
    if (value) item.append(Object.assign(document.createElement('b'), { textContent: value }));
    item.append(Object.assign(document.createElement('span'), { textContent: label || '' }));
    factBox.append(item);
  };
  const clearFacts = () => {
    [...factBox.children].forEach((item) => { item.classList.add('is-out'); setTimeout(() => item.remove(), 400); });
    floorTags([]);
  };
  /* The floors' names pinned to the house as they light ("two floors and a roof annex"): a gold dot on each floor's
     front corner (where the hover tip points) and a fine line out to its name; they follow the orbit as it turns. */
  const FLOOR_NAMES = [{ en: 'Ground floor', ar: 'الدور الأرضي' }, { en: 'First floor', ar: 'الدور الأول' }, { en: 'Roof annex', ar: 'الملحق العلوي' }];
  const tagLayer = Object.assign(document.createElementNS('http://www.w3.org/2000/svg', 'svg'), {});
  tagLayer.setAttribute('class', 'guide-floor-lines');
  document.body.append(tagLayer);
  const tags = new Map();
  let tagLoop = 0;
  const placeTags = () => {
    const h = H();
    tags.forEach((tag, level) => {
      const spot = h && h.floorSpot ? h.floorSpot(level) : null;
      tag.el.classList.toggle('is-off', !spot);
      tag.line.style.opacity = spot ? '' : '0';
      if (!spot) return;
      const toLeft = false; /* always out to the right, as the hover tip */
      const x2 = spot.x + (toLeft ? -70 : 70);
      const y2 = spot.y - 26;
      tag.line.setAttribute('points', `${spot.x},${spot.y} ${x2},${y2} ${x2 + (toLeft ? -16 : 16)},${y2}`);
      tag.dot.setAttribute('cx', spot.x);
      tag.dot.setAttribute('cy', spot.y);
      tag.el.style.transform = `translate(${toLeft ? x2 - 22 : x2 + 22}px, ${y2}px) translate(${toLeft ? '-100%' : '0'}, -50%)`;
    });
    tagLoop = tags.size ? requestAnimationFrame(placeTags) : 0;
  };
  const floorTags = (levels) => {
    tags.forEach((tag, level) => {
      if (levels.includes(level)) return;
      tags.delete(level);
      tag.el.classList.add('is-out');
      tag.g.style.opacity = '0';
      setTimeout(() => { tag.el.remove(); tag.g.remove(); }, 600);
    });
    levels.forEach((level) => {
      if (tags.has(level)) return;
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('r', '4');
      g.append(line, dot);
      tagLayer.append(g);
      const el = Object.assign(document.createElement('div'), { className: 'guide-floor-tag', textContent: ar() ? FLOOR_NAMES[level].ar : FLOOR_NAMES[level].en });
      document.body.append(el);
      tags.set(level, { el, g, line, dot });
    });
    if (tags.size && !tagLoop) tagLoop = requestAnimationFrame(placeTags);
  };
  const lightFloors = (levels) => { const h = H(); if (h && h.lightFloors) h.lightFloors(levels); };
  /* Runs a recording's cues, each at its time in the file: { fact }, { clearFacts }, { floors: [levels] }. */
  const runCues = async (token, file, cues) => {
    for (const cue of cues) {
      while (clockOf(file).currentTime < cue.t && !clockOf(file).ended) { alive(token); await frame(); }
      alive(token);
      if (cue.fact) showFact(cue.fact);
      if (cue.clearFacts) clearFacts();
      if (cue.floors) { lightFloors(cue.floors); floorTags(cue.floors); }
    }
  };
  /* The welcome over the opening drop: each figure appears as he says it, and the floors light one after another on
     "two floors and a roof annex". Times are where the words start in 01_opening.mp3 (the owner's second recording). */
  const OPENING_CUES = [
    { t: 3.25, fact: { en: '300 m²|Plot', ar: '٣٠٠ م²|مساحة الأرض' } },
    { t: 6.1, fact: { en: '~364 m²|Built area', ar: 'حوالي ٣٦٤ م²|مساحة البناء' } },
    { t: 8.85, fact: { en: '4|Bedrooms', ar: '٤|غرف نوم' } },
    { t: 10.2, fact: { en: '8|Bathrooms', ar: '٨|دورات مياه' } },
    /* No caption here: the floor names pinned to the house say it, and the caption sat under them (owner 12-12: "text still overlaps"). */
    { t: 11.81, clearFacts: true, floors: [0] },
    { t: 12.3, floors: [0, 1] },
    { t: 12.84, floors: [0, 1, 2] },
    { t: 14.45, fact: { en: '|Inner courtyard', ar: '|فناء داخلي' }, floors: [] },
    { t: 15.6, clearFacts: true },
  ];

  /* ---------- The choice when the orbit starts ---------- */
  const choice = Object.assign(document.createElement('div'), { className: 'guide-choice', hidden: true });
  const cGuided = Object.assign(document.createElement('button'), { type: 'button', className: 'guide-pill is-main', textContent: 'Guided tour' });
  const cAlone = Object.assign(document.createElement('button'), { type: 'button', className: 'guide-pill', textContent: 'Explore on my own' });
  choice.append(cGuided, cAlone);
  document.body.append(choice);
  /* Once the choice is gone (picked, or the visitor moved on), its question is never asked: it cannot turn up late in
     another room (2026-12-15, owner: "when I go into the entrance he says the options"). */
  let asking = -1;
  const hideChoice = () => { choice.hidden = true; if (asking === run) { run += 1; hush(); } asking = -1; };
  cGuided.addEventListener('click', () => { hideChoice(); hush(); startGuided(); });
  cAlone.addEventListener('click', () => { hideChoice(); hush(); });

  /* ---------- Exploring alone: a Play guide button at each part's place, and Continue after a part ---------- */
  const playBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'guide-pill guide-play', textContent: 'Play guide', hidden: true });
  const contBtn = Object.assign(document.createElement('button'), { type: 'button', className: 'guide-pill guide-continue is-main', textContent: 'Continue', hidden: true });
  document.body.append(playBtn, contBtn);
  [playBtn, contBtn].forEach((b) => b.addEventListener('pointerdown', (event) => event.stopPropagation()));
  let continueTo = null;
  const placeNow = () => {
    const h = H();
    if (!h) return null;
    if (h.mode === 'floor') return `plan:${h.planLevel}`;
    if (h.mode === 'show' && W() && W().room) return `stop:${W().room}`;
    return null;
  };
  const partHere = () => {
    const h = H();
    if (!h) return -1;
    if (h.mode === 'floor') return PARTS.findIndex((p) => p.plan === h.planLevel);
    if (h.mode === 'show' && W() && W().room) return partAt(W().room);
    return -1;
  };
  const offerContinue = (next, part) => { continueTo = { next, at: part.plan !== undefined ? `plan:${part.plan}` : `stop:${part.stop}` }; };
  playBtn.addEventListener('click', () => {
    const i = partHere();
    if (i < 0) return;
    continueTo = null;
    runFrom(i, { one: true });
  });
  contBtn.addEventListener('click', () => {
    if (!continueTo) return;
    const { next } = continueTo;
    continueTo = null;
    runFrom(next, { continuing: true });
  });
  setInterval(() => {
    const h = H();
    const idle = !!h && !h.busy && !(W() && W().busy) && current < 0 && !locked;
    if (!choice.hidden && h && h.mode !== 'building') { hideChoice(); hush(); }
    const still = document.getElementById('tour-still');
    const free = idle && (!still || still.hidden) && choice.hidden;
    if (continueTo && placeNow() !== continueTo.at) continueTo = null;
    contBtn.hidden = !(free && continueTo);
    playBtn.hidden = !(free && !continueTo && partHere() >= 0);
    if (!bar.hidden && current < 0) controls.sync();
  }, 200);

  /* ---------- The opening and the orbit (app.js events) ---------- */
  let openingToken = 0;
  /* The recordings load with the page, so the welcome is ready the moment the opening starts. */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preloadVoices); else preloadVoices();
  window.addEventListener('site-opening', () => {
    preloadVoices();
    openingToken = ++run;
    say(openingToken, '01_opening.mp3').catch(() => {});
    runCues(openingToken, '01_opening.mp3', OPENING_CUES).catch(() => {}).finally(() => { if (openingToken !== run) { clearFacts(); lightFloors([]); } });
  });
  window.addEventListener('site-orbit', async (event) => {
    const skipped = event.detail && event.detail.skipped;
    if (skipped && openingToken === run) { run += 1; hush(); }
    else {
      /* The welcome finishes before the question is asked. */
      /* (Its own clock: on a phone the one shared player says it.) */
      const a = () => clockOf('01_opening.mp3');
      while (a() && !a().paused && !a().ended && openingToken === run) await frame();
    }
    preloadVoices();
    const h = H();
    if (h && h.mode !== 'building') return;
    choice.hidden = false;
    const token = ++run;
    asking = token;
    say(token, '02_orbit.mp3').catch(() => {});
  });
})();
