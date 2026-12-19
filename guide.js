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
  /* Settings (owner 12-18: a settings button with "skip images and the speed the guide talks"): kept for the next visit. */
  const pref = (key, fallback) => { try { const v = localStorage.getItem(key); return v == null ? fallback : v; } catch (error) { return fallback; } };
  const keepPref = (key, value) => { try { localStorage.setItem(key, String(value)); } catch (error) { /* private window */ } };
  let skipPictures = pref('wareef-pictures', 'on') === 'off';
  let speed = Math.min(1.5, Math.max(0.75, Number(pref('wareef-speed', '1')) || 1));
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = window.SiteFrame || (() => new Promise((done) => requestAnimationFrame(done)));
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
      const a = new Audio(); /* its source is the whole downloaded copy, set by fetchWhole/ready below */
      a.preload = 'auto';
      voices.set(file, a);
    }
    return voices.get(file);
  };
  /* The welcome and the orbit's question load first; the rest only once they are in (2026-12-15, owner on a slow phone:
     the question arrived late, after the choice was already on screen). */
  /* Every recording is downloaded WHOLE, one after another, before it is played (2026-12-18, owner: "a lot of the time
     the voice is broken, make sure it always loads then it moves on"): a line streamed while it played stuttered or
     stalled on a slow connection. say() waits for its file; the guide holds there and goes on once the line is in. */
  const whole = new Map();
  const fetchWhole = (file) => {
    if (!whole.has(file)) {
      whole.set(file, (async () => {
        for (let tryNo = 0; tryNo < 4; tryNo += 1) {
          try {
            const r = await fetch(VOICE + file);
            if (r.ok) {
              const url = URL.createObjectURL(await r.blob());
              const a = voices.get(file);
              if (a && !(a instanceof FakeVoice) && a.paused) a.src = url;
              return url;
            }
          } catch (error) { /* try again */ }
          await new Promise((done) => setTimeout(done, 1500 * (tryNo + 1)));
        }
        return null;
      })());
    }
    return whole.get(file);
  };
  let preloading = false;
  const preloadVoices = () => {
    if (preloading) return;
    preloading = true;
    const order = ['01_opening.mp3', '02_orbit.mp3', '03_ground_floor_intro.mp3', ...PARTS.map((p) => p.file), '13_kitchen_transition.mp3'];
    /* The first two lines at once; the rest once the site is up (owner 12-18: "the voice started but the animation froze"). */
    /* (PERFORMANCE PHASE 01: and only once Start is pressed, so the other lines never compete with what the start
       screen waits for) */
    const quiet = async () => {
      while (!window.SiteReady || !window.SiteStarted) await new Promise((done) => setTimeout(done, 400));
    };
    (async () => { let n = 0; for (const file of [...new Set(order)]) { if (n++ >= 2) await quiet(); voiceOf(file); await fetchWhole(file); } })();
  };
  /* Waits until a line's file is fully downloaded (a minute at most) and its player points at that copy. */
  const ready = async (file) => {
    if (missing.has(file)) return;
    /* At most a moment's wait: a line whose download is not in yet plays streamed, so the guide never holds a move for it. */
    const url = await Promise.race([fetchWhole(file), new Promise((done) => setTimeout(() => done(null), 800))]);
    const a = voiceOf(file);
    if (!(a instanceof FakeVoice) && a.src !== (url || VOICE + file)) a.src = url || VOICE + file;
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
      player.muted = voiceMuted;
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
    await ready(file);
    alive(token);
    const a = voiceFor(file);
    speaking = a;
    await loaded(a);
    alive(token);
    a.muted = voiceMuted;
    a.currentTime = from;
    a.playbackRate = speed;
    a.defaultPlaybackRate = speed;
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
      await sleep(token, (PICTURE_SECONDS * 1000) / speed);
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
    await sleep(token, Math.max(0, (PICTURE_SECONDS * 1000) / speed - (performance.now() - last)));
    h.closeStill();
  };
  /* A step plays its line; its turns are timed to the words and run one after another without holding the voice up (a
     turn may start before its own line, so the view arrives as he names what it shows). */
  const playStep = async (token, part, step, ctx) => {
    if (locked && window.dragHint && window.dragHint.hold) window.dragHint.hold(true);
    const line = { done: false };
    const jobs = [say(token, part.file, step.from, step.to).finally(() => { line.done = true; })];
    (step.looks || []).forEach(([at, yaw, pitch, seconds]) => {
      ctx.looks = ctx.looks.then(async () => {
        await untilAudio(token, part.file, step.from + at, line);
        looking += 1;
        try { await W().look(yaw, pitch, seconds); } finally { looking -= 1; }
      });
    });
    (step.lights || []).forEach(([at, names]) => {
      jobs.push((async () => { await untilAudio(token, part.file, step.from + at, line); H().lightRooms(names); })());
    });
    (step.facts || []).forEach(([at, fact]) => {
      jobs.push((async () => { await untilAudio(token, part.file, step.from + at, line); if (fact) showFact(fact, part.plan != null); else clearFacts(); })());
    });
    if (skipPictures) { /* the visitor turned pictures off in Settings */ }
    else if (Array.isArray(step.pics)) jobs.push(timedPictures(token, part, step, step.pics, line));
    else if (step.pics) jobs.push(showPictures(token));
    try { await Promise.all(jobs); } catch (error) { await Promise.allSettled(jobs); throw error; }
  };
  const BREATH_MS = 800;
  /* The step the guide is on in its part (the interface keeps it, to carry on from the same sentence later). */
  let stepNow = 0;
  const playPart = async (token, part, fromStep = 0) => {
    const ctx = { looks: Promise.resolve() };
    try {
      for (const [i, step] of part.steps.entries()) {
        if (i < fromStep) continue;
        stepNow = i;
        if (step.afterLooks) await ctx.looks;
        /* A breath between sentences, on the plans and in every room (owner 12-12: "the voice seems too rushed on the
           floor plans", then "do it for the rooms also"): each step jumps straight to its line's start, which cut the
           pauses in the recording. */
        if (i > fromStep) await sleep(token, BREATH_MS);
        await playStep(token, part, step, ctx);
      }
    } finally {
      await ctx.looks.catch(() => {});
    }
    alive(token);
  };

  /* ---------- Getting to a part ---------- */
  /* Jumped to (a skip, or the first part played): straight to the part's place, its arrival view. */
  const placeAt = async (token, part, keepView = false) => {
    const h = H();
    await untilFree(token);
    if (part.plan !== undefined) {
      if (h.mode === 'floor' && h.planLevel === part.plan) return;
      if (h.mode === 'show') {
        /* From the last room of a floor, out to that floor's plan first, then up to the next floor's (owner 12-18:
           "when the guide finishes the kitchen for example he zooms out to the floor plan"). */
        const w = W();
        const here = w && w.room && h.levelOfStop ? h.levelOfStop(w.room) : null;
        if (here != null && here !== part.plan && h.switchFloor) {
          const ui = window.SiteUIHooks;
          if (ui && ui.guideZoomFrom) ui.guideZoomFrom(w.room);
          await h.planFromStop(here);
          await untilFree(token);
          if (ui && ui.guideZoomOut) await ui.guideZoomOut(); else await sleep(token, 1000);
          alive(token);
          await h.switchFloor(part.plan);
        } else await h.planFromStop(part.plan);
      }
      else if (h.mode === 'floor') { await h.goToOrbit(); await untilFree(token); await h.enterFloor(part.plan); }
      else await h.enterFloor(part.plan);
      await untilFree(token);
      return;
    }
    if (!(h.mode === 'show' && W().room === part.stop)) {
      if (h.mode === 'floor' && UI().beforeEnterFromPlan) await UI().beforeEnterFromPlan(part.stop);
      alive(token);
      await h.enterTour(part.stop);
    }
    await untilFree(token);
    alive(token);
    if (keepView) return;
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
  /* the walkthrough's own copy (PERFORMANCE PHASE 01: tour.json was fetched twice) */
  (window.Walkthrough && Walkthrough.ready ? Walkthrough.ready : fetch('tour.json', { cache: 'no-cache' }).then((r) => r.json()))
    .then((t) => { guideTour = t || window.TOUR_DATA || null; }).catch(() => { guideTour = window.TOUR_DATA || null; });

  /* Played on from the part before: the flight or the films that lead there, as a visitor would go. */
  const walkTo = async (token, part, prev) => {
    const h = H();
    await untilFree(token);
    if (prev && prev.plan !== undefined && part.stop) {
      /* From the plan to the door (owner's PDF, board 4): the interface draws the camera in on the plan first. */
      if (UI().beforeEnterFromPlan) await UI().beforeEnterFromPlan(part.stop);
      alive(token);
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
  /* The new interface (2026-12-17, owner's UI boards PDF): the guide is the player. ui.js draws its controls and asks
     for what happens through window.SiteGuide; the guide tells it what is going on with 'guide' events. */
  const emit = (type, detail = {}) => window.dispatchEvent(new CustomEvent('guide', { detail: { type, ...detail } }));
  const UI = () => window.SiteUIHooks || {};
  let current = -1;
  let single = false;
  let looking = 0;
  let resuming = null;
  let pausedView = null;
  let ended = false;
  /* fromStep: carry on from that sentence of the first part; keepView: the visitor's own view is kept on arrival (a return
     to where they left the tour, owner's PDF boards 7 and 12). */
  const runFrom = async (index, { continuing = false, one = false, fromStep = 0, keepView = false } = {}) => {
    run += 1;
    const token = run;
    hush();
    paused = false;
    resuming = null;
    if (W()) W().paused = false;
    single = one;
    ended = false;
    lock(true);
    sync();
    try {
      for (let i = index; i < PARTS.length; i += 1) {
        current = i;
        emit('part', { index: i, part: PARTS[i] });
        sync();
        const part = PARTS[i];
        if (i === index && !continuing) await placeAt(token, part, keepView);
        else await walkTo(token, part, PARTS[i - 1]);
        emit('arrived', { index: i, part });
        await playPart(token, part, i === index ? Math.max(0, Math.min(part.steps.length - 1, fromStep | 0)) : 0);
        emit('part-done', { index: i, part });
        if (one) { finish(token); return; }
      }
      finish(token, true);
    } catch (error) {
      if (error !== STOP) { console.warn(error); finish(token); }
    }
  };
  const finish = (token, natural = false) => {
    if (token !== run) return;
    run += 1;
    hush();
    const last = current;
    current = -1;
    paused = false;
    if (W()) W().paused = false;
    lock(false);
    sync();
    const h = H();
    if (h) h.closeStill();
    if (natural) { ended = true; emit('end', { index: last }); }
  };

  /* No layer over the site any more: the visitor may drag at any time (that pauses the guide, ui.js). */
  let locked = false;
  const lock = (on) => {
    locked = on;
    document.documentElement.classList.toggle('guide-on', on);
  };
  const sync = () => emit('state', { index: current, paused, running: current >= 0 });

  /* ---------- Figures he names: handed to the interface's caption ---------- */
  const showFact = (fact) => {
    const [value, label] = (ar() ? fact.ar : fact.en).split('|');
    emit('fact', { value: value || '', label: label || '', text: [label, value].filter(Boolean).join(' ') });
  };
  const clearFacts = () => emit('fact', { value: '', label: '', text: '' });
  const lightFloors = (levels) => { const h = H(); if (h && h.lightFloors) h.lightFloors(levels); };
  /* Runs a recording's cues, each at its time in the file: { fact }, { clearFacts }, { floors: [levels] }. */
  const runCues = async (token, file, cues) => {
    for (const cue of cues) {
      while (clockOf(file).currentTime < cue.t && !clockOf(file).ended) { alive(token); await frame(); }
      alive(token);
      /* A floor lit only once the house is on screen still (2026-12-19, owner: "fix the timing on the highlights in the
         landing"): a glow is not drawn over a moving film, so one lit during the rise was never seen. */
      if (cue.floors && cue.floors.length) {
        const h = H();
        const until = performance.now() + 2500;
        while (h && h.busy && performance.now() < until) { alive(token); await frame(); }
        alive(token);
      }
      if (cue.fact) showFact(cue.fact);
      if (cue.clearFacts) clearFacts();
      if (cue.floors) lightFloors(cue.floors);
    }
  };
  /* The welcome, said over the 360° tour: each figure appears as he says it, and the floors light one after another on
     "two floors and a roof annex". Times are where the words start in 01_opening.mp3 (the owner's second recording). */
  /* Times measured again 2026-12-19 from the recording's pauses (each cue where its phrase starts). */
  const OPENING_CUES = [
    { t: 2.85, fact: { en: '300 m²|Plot', ar: '٣٠٠ م²|مساحة الأرض' } },
    { t: 4.9, fact: { en: '~364 m²|Built area', ar: 'نحو ٣٦٤ م²|مساحة البناء' } },
    { t: 8.5, fact: { en: '4|Bedrooms', ar: '٤|غرف نوم' } },
    { t: 10.05, fact: { en: '8|Bathrooms', ar: '٨|دورات مياه' } },
    /* One floor at a time, each passing to the next (owner 12-18: "make each floor light up sequentially"):
       "on two floors" (ground, then first) and "a roof annex". */
    { t: 11.85, clearFacts: true, floors: [0] },
    { t: 12.25, floors: [1] },
    { t: 12.85, floors: [2] },
    { t: 14.15, fact: { en: '|Inner courtyard', ar: '|فناء داخلي' }, floors: [] },
    { t: 15.6, clearFacts: true },
  ];
  /* A line said on its own (the welcome, "come with me"), pausing with the guide. */
  const sayAlone = async (file, cues = null) => {
    run += 1;
    const token = run;
    paused = false;
    try {
      const jobs = [say(token, file)];
      if (cues) jobs.push(runCues(token, file, cues));
      await Promise.all(jobs);
    } catch (error) { if (error !== STOP) console.warn(error); }
    finally { if (token === run) { clearFacts(); lightFloors([]); } }
  };

  /* ---------- Pause and resume (owner's PDF, board 6): the camera, the voice and the progress stop together; the
     visitor may look round; on resume the view goes back to the guide's way smoothly and carries on from the same
     moment of the room, without starting it again. ---------- */
  /* Pressing pause while a resume is still turning the view back cancels that resume (owner 12-18: "using the play and
     pause buttons multiple times breaks the voice": the pause was ignored and the voice went on under a paused screen). */
  let resumeCancelled = false;
  const pause = () => {
    if (paused && !resuming) return;
    if (resuming) resumeCancelled = true;
    paused = true;
    if (speaking) speaking.pause();
    const w = W();
    if (w) { w.paused = true; pausedView = H() && H().mode === 'show' ? w.view : null; }
    sync();
  };
  const resume = async () => {
    if (!paused) return resuming;
    if (resuming) { resumeCancelled = false; const w0 = W(); if (w0) w0.paused = false; return resuming; }
    resuming = (async () => {
      /* Let `resuming` be set before this ends: a resume with no turn to make ended at once, cleared `resuming` before it
         was assigned, and left it set for good, so every later pause/play went wrong (owner 12-18). */
      await Promise.resolve();
      const w = W();
      const h = H();
      if (w) w.paused = false;
      /* No turn of his under way to carry the view back: it is taken back to where it was when paused. */
      if (w && pausedView && h && h.mode === 'show' && !looking) {
        const v = w.view;
        const off = Math.abs(((v.yaw - pausedView.yaw + 540) % 360) - 180) + Math.abs(v.pitch - pausedView.pitch);
        if (off > 1.5) await Promise.race([w.look(pausedView.yaw, pausedView.pitch, Math.min(1.2, 0.6 + off / 120)), new Promise((done) => setTimeout(done, 1600))]);
      }
      if (resumeCancelled) {
        resumeCancelled = false;
        if (w) w.paused = true;
        resuming = null;
        sync();
        return;
      }
      pausedView = null;
      paused = false;
      resuming = null;
      sync();
    })();
    return resuming;
  };

  /* ---------- What the interface drives ---------- */
  const levelOfPart = (part) => (part.plan !== undefined ? part.plan : (H() && H().levelOfStop ? H().levelOfStop(part.stop) : 0));
  const partProgress = () => {
    if (current < 0) return 0;
    const part = PARTS[current];
    const a = clockOf(part.file);
    const start = part.steps[0].from;
    const last = part.steps[part.steps.length - 1];
    const end = last.to != null ? last.to : (a && Number.isFinite(a.duration) ? a.duration : (a && a.length) || start + 1);
    const t = a ? a.currentTime : start;
    return Math.max(0, Math.min(1, (t - start) / Math.max(0.1, end - start)));
  };
  window.SiteGuide = {
    PARTS,
    get index() { return current; },
    get part() { return current >= 0 ? PARTS[current] : null; },
    get paused() { return paused; },
    get resuming() { return !!resuming && !resumeCancelled; },
    get running() { return current >= 0; },
    get skipPictures() { return skipPictures; },
    set skipPictures(value) { skipPictures = !!value; keepPref('wareef-pictures', skipPictures ? 'off' : 'on'); },
    get speed() { return speed; },
    set speed(value) { speed = Math.min(1.5, Math.max(0.75, Number(value) || 1)); keepPref('wareef-speed', speed); if (speaking) { speaking.playbackRate = speed; speaking.defaultPlaybackRate = speed; } },
    get stops() { return PARTS.map((p) => p.stop).filter(Boolean); },
    get ended() { return ended; },
    get step() { return current >= 0 ? stepNow : 0; },
    levelOf: levelOfPart,
    /* The parts of one floor, in order (its plan first). */
    floorParts: (level) => PARTS.map((p, i) => i).filter((i) => levelOfPart(PARTS[i]) === level),
    firstOfFloor: (level, { skipPlan = false } = {}) => PARTS.findIndex((p) => levelOfPart(p) === level && (!skipPlan || p.plan === undefined)),
    partOfStop: (stop) => partAt(stop),
    start: (index, opts = {}) => { runFrom(index, opts); },
    pause,
    resume,
    toggle: () => (paused ? resume() : pause()),
    step(by) {
      if (current < 0) return;
      const to = Math.max(0, Math.min(PARTS.length - 1, current + by));
      if (to === current) return;
      runFrom(to, { continuing: by > 0 && Math.abs(by) === 1 && PARTS[current] && PARTS[to].from === PARTS[current].stop });
    },
    stop: () => finish(run),
    progress: partProgress,
    /* Progress through the floor the guide is on: parts done plus the share of this one. */
    floorProgress() {
      if (current < 0) return 0;
      const list = window.SiteGuide.floorParts(levelOfPart(PARTS[current]));
      const k = list.indexOf(current);
      return k < 0 ? 0 : (k + partProgress()) / list.length;
    },
    welcome: () => sayAlone('01_opening.mp3', OPENING_CUES),
    comeWithMe: () => sayAlone('03_ground_floor_intro.mp3'),
    hush: () => { run += 1; hush(); },
    preload: preloadVoices,
    /* Mute: every voice player silenced (the music is sound.js's). */
    set muted(on) { voices.forEach((a) => { if ('muted' in a) a.muted = !!on; }); if (player) player.muted = !!on; voiceMuted = !!on; },
    get muted() { return voiceMuted; },
  };
  let voiceMuted = false;
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', preloadVoices); else preloadVoices();
})();
