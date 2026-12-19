/* The site's sound (2026-12-10, owner: "the site up til now is silent i want it to be alive ... add sound that fits the theme
   of the site make it profisional and slick somthing cinematic but not too in the face"): a soft warm ambient bed under
   everything, a quiet air that follows the orbit's turn, a whoosh for the flights into and out of a floor and between
   floors, a soft swell going into a room and out of it, a glass chime when a room card opens, and a wooden tap on the
   buttons. All made from scratch for this site (sounds\, ~0.65 MB, Ogg Opus); nothing plays until the visitor's first
   click or key (browsers allow no sound before that). A speaker button in the top bar turns it all off and on (kept for
   next time). The same file in Prototype 4 (live) and Prototype 4 (rendered); the sites call Sound.play(name) and
   Sound.drift(amount).
   2026-12-10 later, owner: the made-up bed "sounds like a terminal and a lagging machine", get a real one: the bed is now
   "Ambient Cinematic" by leberch (https://pixabay.com/music/ambient-ambient-cinematic-628167/), free for commercial use
   under the Pixabay Content License (https://pixabay.com/service/license-summary/), no credit needed. Kept as the
   artist's mp3 (sounds/bed.mp3, 2:48), streamed by two players that hand over with a slow 8 s crossfade at the end, so
   it loops without a seam and never sits whole in memory.
   Same day, owner: the made-up swooshes were "too loud and rough", and add "slick clicking noises when hovering the
   floors or rooms": the flights now use real recorded whooshes, much quieter, and hovering a floor, a plan room or a
   minimap room gives a soft click. All from Pixabay under the Pixabay Content License (commercial use, no credit):
   whoosh-slow.mp3 = "Slow Swoosh" by Universfield (pixabay.com/sound-effects/film-special-effects-slow-swoosh-567191/),
   whoosh.mp3 = "Smooth Whoosh Sound Effect" by biww (pixabay.com/sound-effects/film-special-effects-smooth-whoosh-sound-effect-561939/),
   (the first hover click, a soft pop, was replaced the same day by the wheel tick below).
   2026-12-11, owner picked from a samples page (styles A Apple-like, B car screen, C property film): "a mix of a and
   c": A1 hover (ONE tap of it), A2 button click, C3 room card, C4 every move (floor in/out, floor to floor, between
   stops, room in/out), A5 site opening. All Pixabay, Pixabay Content License (commercial use, no credit):
   ui-hover-tap.mp3 = "Smartphone Touchscreen tap Sound Effect" by Desastar (sound-effects ...-585926),
   ui-tap.mp3 = "iPhone taps" by freesound_community (...-33963), card-whoosh.mp3 = "Soft luxury air whoosh #8" by
   Sdanezis (...-592506), move-whoosh.mp3 = "Soft luxury air whoosh #5" by Sdanezis (...-592509),
   glass-knock.mp3 = "Glass Knock 1" by floraphonic (...-189096). Earlier sets are in the Recycle Bin.
   Music, 2026-12-11: owner picked K4 from the samples page (chosen with Saudi clients and the Arabic voice-over in
   mind): bed.mp3 = "Luxury" by AtlasAudio (pixabay.com/music/religious-theme-luxury-luxury-music-576645/, Pixabay
   Content License). It dips to a third while the guide speaks (Sound.duck). */
(() => {
  const FILES = ['in', 'out', 'glide', 'move', 'enter', 'leave', 'card', 'card-close', 'tick', 'hover', 'open'];
  /* Which file each sound comes from (the rest are sounds/<name>.ogg). */
  const SRC = { in: 'move-whoosh.mp3', out: 'move-whoosh.mp3', move: 'move-whoosh.mp3', glide: 'move-whoosh.mp3', enter: 'move-whoosh.mp3', leave: 'move-whoosh.mp3', card: 'card-whoosh.mp3', 'card-close': 'card-whoosh.mp3', tick: 'ui-tap.mp3', hover: 'ui-hover-tap.mp3', open: 'glass-knock.mp3' };
  /* A slice of a file (start, length in s): the hover is ONE tap of A1 (owner: "just one click not all of them"), the
     button click one tap of A2. */
  const SLICE = { hover: [0.03, 0.08], tick: [0.36, 0.12], in: [0.12, null], out: [0.12, null], glide: [0.12, null], move: [0.12, null], enter: [0.12, null], leave: [0.12, null] };
  /* How loud each is (the ambient and the air are loops; the rest one-shots). Kept low: under the picture, not over it. */
  /* 12-11 owner: "the sound effects clear and crisp while the music faint": effects up ~1.8x, music down. */
  const LEVEL = { ambient: 0.07, in: 0.42, out: 0.36, glide: 0.36, move: 0.32, enter: 0.4, leave: 0.32, card: 0.36, 'card-close': 0.24, tick: 2.4, hover: 0.62, open: 0.6 };
  /* The length each one-shot was made for (s): played for another length, it is sped up or slowed to fit (a little). */
  const MADE_FOR = {}; /* tonal sounds keep their pitch: never sped up or slowed */
  const MASTER = 0.8;
  const KEY = 'site-sound';
  let on = localStorage.getItem(KEY) !== 'off';
  let ctx = null;
  let master = null;
  let bed = null;
  let bedBus = null;
  let ducked = false;
  const BED_FILE = 'sounds/bed.mp3';
  const CROSS = 8;
  let air = null;
  let started = false;
  let opened = false;
  const buffers = {};
  const lastAt = {};
  let loading = null;

  const context = () => {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = on ? MASTER : 0;
      master.connect(ctx.destination);
    }
    return ctx;
  };
  const load = () => {
    if (loading) return loading;
    if (!context()) return (loading = Promise.resolve());
    /* each file fetched and decoded once, shared by the sounds that use it (PERFORMANCE PHASE 01: move-whoosh.mp3 was
       downloaded and decoded six times, once per name) */
    const decoded = new Map();
    const decode = (file) => {
      if (!decoded.has(file)) decoded.set(file, fetch(`sounds/${file}`)
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(file))))
        .then((data) => new Promise((done, fail) => ctx.decodeAudioData(data, done, fail))));
      return decoded.get(file);
    };
    loading = Promise.all(FILES.map((name) => decode(SRC[name] || `${name}.ogg`)
      .then((buffer) => { buffers[name] = buffer; })
      .catch(() => {})));
    return loading;
  };
  const loop = (name) => {
    const source = ctx.createBufferSource();
    source.buffer = buffers[name];
    source.loop = true;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(gain).connect(master);
    source.start();
    return { source, gain };
  };
  /* The bed: two players of the same track; near the end of one the other starts and they cross over CROSS seconds. */
  const startBed = () => {
    if (bed) return;
    bedBus = ctx.createGain();
    bedBus.gain.value = ducked ? 0.33 : 1;
    /* Owner, 2026-12-11: "make it lowkey so that it's very far back": quiet, and its highs rolled off so it sounds
       distant, like music in another room. */
    const far = ctx.createBiquadFilter();
    far.type = 'lowpass';
    far.frequency.value = 2600; /* 12-11 owner "make it louder": twice the level, a little less muffled */
    far.Q.value = 0.5;
    bedBus.connect(far).connect(master);
    const players = [0, 1].map((i) => {
      const el = new Audio(BED_FILE);
      el.preload = i ? 'none' : 'auto';
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain).connect(bedBus);
      return { el, gain };
    });
    bed = { players, now: 0, crossing: false };
    const fade = (p, to, tau) => { const t = ctx.currentTime; p.gain.gain.cancelScheduledValues(t); p.gain.gain.setTargetAtTime(to, t, tau); };
    players.forEach((p, i) => p.el.addEventListener('timeupdate', () => {
      if (i !== bed.now || bed.crossing || !p.el.duration) return;
      if (p.el.duration - p.el.currentTime > CROSS) return;
      bed.crossing = true;
      const next = players[1 - i];
      next.el.currentTime = 0;
      next.el.play().catch(() => {});
      fade(next, LEVEL.ambient, CROSS / 4);
      fade(p, 0, CROSS / 4);
      setTimeout(() => { p.el.pause(); bed.now = 1 - i; bed.crossing = false; }, CROSS * 1000);
    }));
    const first = players[0];
    first.el.play().catch(() => {});
    first.gain.gain.setTargetAtTime(LEVEL.ambient, ctx.currentTime + 0.3, 1.3);
  };
  /* The music dips to a third while the guide speaks (2026-12-11, owner: choose the music with the voice-over in mind):
     the guided tour calls Sound.duck(true) as a line starts and Sound.duck(false) when it ends. */
  const duck = (yes) => {
    ducked = !!yes;
    if (!bedBus) return;
    const t = ctx.currentTime;
    bedBus.gain.cancelScheduledValues(t);
    bedBus.gain.setTargetAtTime(ducked ? 0.33 : 1, t, ducked ? 0.15 : 0.6);
  };
  /* Off or hidden, the bed's player pauses too (the laptop's CPU); back on, it carries on where it was. */
  const bedPlaying = (yes) => {
    if (!bed) return;
    const p = bed.players[bed.now];
    if (yes) p.el.play().catch(() => {}); else bed.players.forEach((q) => q.el.pause());
  };
  /* The bed and the air begin with the first click or key, the bed rising over 4 s. */
  const begin = async () => {
    if (started) return;
    started = true;
    if (!context()) return;
    if (on && !document.hidden) ctx.resume().catch(() => {});
    await load();
    /* One soft whoosh opens the site's sound as the music rises (2026-12-10, owner: the opening "has no noise"). If the
       browser is still holding the sound back, it plays on the first click instead (unlock). */
    if (ctx.state === 'running') { opened = true; play('open'); }
    startBed();
    if (buffers.air) air = loop('air');
  };
  const play = (name, { seconds = null, level = 1 } = {}) => {
    if (!on || !ctx || ctx.state !== 'running' || !buffers[name]) return;
    const now = performance.now();
    if (lastAt[name] && now - lastAt[name] < 70) return;
    lastAt[name] = now;
    const source = ctx.createBufferSource();
    source.buffer = buffers[name];
    if (seconds && MADE_FOR[name]) source.playbackRate.value = Math.min(1.3, Math.max(0.75, MADE_FOR[name] / seconds));
    const gain = ctx.createGain();
    gain.gain.value = (LEVEL[name] || 0.3) * level;
    source.connect(gain).connect(master);
    const slice = SLICE[name];
    if (slice && slice[1]) {
      const t = ctx.currentTime;
      gain.gain.setValueAtTime(gain.gain.value, t + slice[1] - 0.012);
      gain.gain.linearRampToValueAtTime(0, t + slice[1]);
      source.start(t, slice[0], slice[1]);
    } else if (slice) source.start(ctx.currentTime, slice[0]);
    else source.start();
  };
  /* The orbit's air: amount 0..1, how fast the house is being turned; it sinks back by itself when the calls stop. */
  const drift = (amount) => {
    if (!on || !air || ctx.state !== 'running') return;
    const t = ctx.currentTime;
    const g = air.gain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(LEVEL.air * Math.min(1, Math.max(0, amount)), t, 0.08);
    g.setTargetAtTime(0, t + 0.12, 0.35);
  };
  const look = () => {
    toggle.setAttribute('aria-pressed', String(on));
    toggle.classList.toggle('is-off', !on);
    toggle.title = on ? 'Sound off' : 'Sound on';
    toggle.setAttribute('aria-label', toggle.title);
  };
  const set = (value) => {
    on = value;
    localStorage.setItem(KEY, on ? 'on' : 'off');
    look();
    if (!context()) return;
    const t = ctx.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setTargetAtTime(on ? MASTER : 0, t, on ? 0.4 : 0.08);
    /* Off, the sound card rests (the laptop's CPU), a moment after the fade. */
    if (on) { if (!document.hidden) { ctx.resume().catch(() => {}); bedPlaying(true); } begin(); }
    else setTimeout(() => { if (!on) { bedPlaying(false); if (ctx.state === 'running') ctx.suspend().catch(() => {}); } }, 400);
  };

  /* The speaker in the top bar, a glass pill like its neighbours. */
  const css = `
.sound-gate { position: fixed; inset: 0; z-index: 2147483000; display: grid; place-items: center; background: rgba(20, 14, 9, 0.28); opacity: 0; transition: opacity 0.55s ease; cursor: pointer; }
.sound-gate.is-on { opacity: 1; }
.sound-gate-enter { font-family: var(--display, "Cinzel", serif); font-size: 17px; letter-spacing: 0.32em; text-transform: uppercase; color: #f6e7c8; padding: 14px 34px 14px calc(34px + 0.32em); border-radius: 999px; border: 1px solid var(--glass-edge, rgba(230, 189, 124, 0.62)); background: var(--glass-fill, rgba(31, 22, 15, 0.35)); box-shadow: var(--glass-rim, 0 10px 30px rgba(20, 14, 9, 0.28)); backdrop-filter: var(--glass-blur, blur(14px)); -webkit-backdrop-filter: var(--glass-blur, blur(14px)); text-shadow: var(--glass-halo, none); cursor: pointer; transition: background 0.3s ease, box-shadow 0.3s ease, transform 0.3s ease; }
.sound-gate-enter:hover, .sound-gate-enter:focus-visible { background: var(--glass-fill-gold, rgba(230, 189, 124, 0.3)); box-shadow: var(--glass-glow, 0 0 18px rgba(230, 189, 124, 0.35)); transform: scale(1.03); outline: none; }
.nav .sound-toggle { display: inline-flex; align-items: center; justify-content: center; min-width: 0; padding-left: 11px; padding-right: 11px; }
.nav .sound-toggle svg { width: 17px; height: 17px; display: block; }
.nav .sound-toggle .wave { transition: opacity 0.25s ease; }
.nav .sound-toggle .slash { opacity: 0; transition: opacity 0.25s ease; }
.nav .sound-toggle.is-off .wave { opacity: 0; }
.nav .sound-toggle.is-off .slash { opacity: 1; }
.nav .sound-toggle.is-off { opacity: 0.72; }
`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));
  const toggle = Object.assign(document.createElement('button'), { type: 'button', className: 'sound-toggle', id: 'sound-toggle' });
  toggle.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z"/><path class="wave" d="M15 9.2a4 4 0 0 1 0 5.6"/><path class="wave" d="M17.6 6.8a7.5 7.5 0 0 1 0 10.4"/><path class="slash" d="m15.5 9.5 5 5m0-5-5 5"/></svg>';
  const nav = document.querySelector('.topbar .nav');
  if (nav) nav.append(toggle);
  look();
  toggle.addEventListener('click', () => set(!on));

  /* The site starts with sound (2026-12-10 late, owner: "the site starts silent it should start with sound"): it begins as
     soon as the page has loaded. Most browsers hold a new site's sound back until the visitor's first click or key; then
     that first click or key lets it out (music, and the opening whoosh). Every button gives its tap. */
  const unlock = () => {
    if (!on || !ctx) return;
    ctx.resume().then(() => {
      bedPlaying(true);
      if (!opened && buffers.open) { opened = true; play('open'); }
    }).catch(() => {});
  };
  /* Held back, the opening shows one small gold glass Enter button (2026-12-10 late, owner picked "Enter button when
     blocked"): a click on it (or anywhere, or a key) lets the sound out and the button fades away. */
  let gate = null;
  const showGate = () => {
    /* A site with its own start button (the guided tour's Play, 2026-12-10) sets window.SiteStartGate = true before
       this runs; then that button's press starts the sound (any first click does) and this gate never shows. */
    if (gate || !Sound.blocked || window.SiteStartGate) return;
    const ar = document.documentElement.lang === 'ar' || document.documentElement.dir === 'rtl';
    gate = Object.assign(document.createElement('div'), { className: 'sound-gate' });
    gate.innerHTML = `<button type="button" class="sound-gate-enter">${ar ? 'دخول' : 'Enter'}</button>`;
    gate.addEventListener('click', (event) => { event.stopPropagation(); event.preventDefault(); hideGate(); });
    document.body.append(gate);
    requestAnimationFrame(() => gate && gate.classList.add('is-on'));
  };
  const hideGate = () => {
    if (!gate) return;
    const g = gate;
    gate = null;
    g.classList.remove('is-on');
    setTimeout(() => g.remove(), 600);
  };
  const first = (event) => {
    begin();
    unlock();
    /* A press on the Enter button itself is left to its click, so that click never lands on the site beneath. */
    if (!(gate && event && gate.contains(event.target))) hideGate();
    window.removeEventListener('pointerdown', first, true);
    window.removeEventListener('keydown', first, true);
  };
  window.addEventListener('pointerdown', first, true);
  window.addEventListener('keydown', first, true);
  window.addEventListener('click', (event) => {
    const button = event.target.closest && event.target.closest('button');
    if (button && !button.disabled && button !== toggle && !button.closest('.sound-gate')) play('tick');
  }, true);
  /* A hidden tab is silent and its sound card rests. */
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) { bedPlaying(false); ctx.suspend().catch(() => {}); }
    else if (on && started) { ctx.resume().catch(() => {}); bedPlaying(true); }
  });
  /* The files fetched once the page is quiet, so the first sounds are ready. */
  const early = () => { if (on) begin().then(() => setTimeout(showGate, 250)); else (window.requestIdleCallback ? requestIdleCallback(load, { timeout: 4000 }) : setTimeout(load, 2000)); };
  if (document.readyState === 'complete') early(); else window.addEventListener('load', early, { once: true });

  window.Sound = { play, drift, unlock, duck, get on() { return on; }, get blocked() { return !!ctx && on && ctx.state !== 'running'; } };
})();
