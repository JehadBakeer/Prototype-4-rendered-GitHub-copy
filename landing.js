/* LANDING (2026-12-11, owner: "a more interesting landing page instead of the flat color ... something that would take time to
   digest from the user so the site can load things upfront in the background"). 2026-12-12, owner: "do the A version instead":
   the photoreal renders (the street front, the dining room, the roof terrace; flat views cut from photoreal\*.jpg into landing\)
   drift slowly and crossfade, under the house's name, one fact per scene and a thin gold loading line. The site keeps loading
   underneath; the percentage is read off the existing loading bar (#load-fill), so the loading code is unchanged.
   One file in both sites (rendered: next to index.html; live: js/), its pictures in landing\ next to index.html, its styles below.
   English and Arabic are both here (it swaps when the language does); arabic.js leaves it alone (data-no-translate).
   Rendered: the Play button takes the loading line's place once loaded. Live: window.SiteLanding.done resolves after one pass of
   the three scenes (a click on the landing ends it at once) and the site then starts. */
(() => {
  const box = document.getElementById('loading');
  if (!box) return;

  const T = {
    en: { kicker: 'Wareef · Courtyard villa', name: 'Wareef A28', preparing: 'Preparing your tour',
      sub: 'Four bedrooms over two floors and a roof annex with its own majlis, around a central courtyard.' },
    ar: { kicker: 'وريف · فيلا بفناء داخلي', name: 'وريف A28', preparing: 'جارٍ تجهيز جولتك',
      sub: 'أربع غرف نوم على دورين وملحق علوي بمجلسه الخاص، حول فناء داخلي في قلب المنزل.' },
  };
  /* [picture, scene EN, scene AR, big figure, line EN, line AR] */
  const SCENES = [
    ['street', 'The street front', 'واجهة الشارع', '364', 'm² built over two floors and a roof annex', 'م² مسطح بناء على دورين وملحق علوي'],
    ['dining', 'The dining room', 'غرفة الطعام', '10', 'seats beside tall glass onto the courtyard', 'مقاعد بجوار زجاج طويل يطل على الفناء'],
    ['roof', 'The roof terrace', 'التراس العلوي', '4', 'bedrooms, plus a roof majlis with its terrace', 'غرف نوم، ومجلس علوي مع تراسه'],
  ];
  const SCENE_MS = 4800;
  /* 2026-12-12, owner: "the facts on the landing page still feel cramped": more room around the text and inside the fact card. */

  const css = `
.loading.landing-on { background: #1a120c; display: block; overflow: hidden; }
.loading.landing-on > p:not(.landing-error), .loading.landing-on > .load-track { position: absolute; opacity: 0; pointer-events: none; }
.loading.landing-on > p.landing-error { position: absolute; left: 50%; bottom: 140px; transform: translateX(-50%); opacity: 1; z-index: 3; }
.landing { position: absolute; inset: 0; color: #f6e7c8; }
.landing-bg { position: absolute; inset: 0; background: center / cover no-repeat; opacity: 0; transition: opacity 1.8s ease; will-change: opacity, transform; }
.landing-bg.on, .landing-bg.out { animation: landing-drift ${SCENE_MS + 2000}ms linear both; }
.landing-bg.on { opacity: 1; }
html[lang="ar"] .landing-bg.on, html[lang="ar"] .landing-bg.out { animation-name: landing-drift-ar; }
@keyframes landing-drift { from { transform: scale(1.02); } to { transform: scale(1.11) translateX(-1.5%); } }
@keyframes landing-drift-ar { from { transform: scale(1.02); } to { transform: scale(1.11) translateX(1.5%); } }
.landing-shade { position: absolute; inset: 0; background: linear-gradient(to right, rgba(31, 22, 15, 0.9), rgba(31, 22, 15, 0.55) 38%, rgba(31, 22, 15, 0) 65%), linear-gradient(to top, rgba(31, 22, 15, 0.8), transparent 30%); }
html[lang="ar"] .landing-shade { background: linear-gradient(to left, rgba(31, 22, 15, 0.9), rgba(31, 22, 15, 0.55) 38%, rgba(31, 22, 15, 0) 65%), linear-gradient(to top, rgba(31, 22, 15, 0.8), transparent 30%); }
.landing-copy { position: absolute; inset-inline-start: 7%; top: 22%; max-width: 560px; }
.landing .landing-kicker { font-family: var(--display, "Cinzel", serif); font-size: 13px; letter-spacing: 0.22em; text-transform: uppercase; opacity: 0.8; margin: 0 0 12px; }
.landing .landing-name { font-family: var(--display, "Cinzel", serif); font-size: clamp(40px, 5vw, 64px); line-height: 1.05; letter-spacing: 0.22em; text-transform: uppercase; font-weight: 600; margin: 0 0 14px; }
html[lang="ar"] .landing .landing-name, html[lang="ar"] .landing .landing-kicker, html[lang="ar"] .landing-scene, html[lang="ar"] .landing-bar { letter-spacing: 0; }
.landing-stars { display: flex; align-items: center; gap: 10px; color: #e6bd7c; font-size: 12px; }
.landing-stars i { height: 1px; width: 70px; background: linear-gradient(90deg, transparent, #e6bd7c); }
.landing-stars i:last-child { transform: scaleX(-1); }
.landing .landing-sub { font-size: 17px; line-height: 1.75; font-weight: 300; opacity: 0.85; margin: 24px 0 40px; max-width: 480px; }
.landing-fact { display: inline-flex; align-items: center; gap: 22px; padding: 22px 30px; border-radius: 20px; border: 1px solid var(--glass-edge, rgba(230, 189, 124, 0.55)); background: var(--glass-fill, rgba(31, 22, 15, 0.38)); box-shadow: var(--glass-rim, 0 10px 30px rgba(20, 14, 9, 0.3)); backdrop-filter: var(--glass-blur, blur(16px)); -webkit-backdrop-filter: var(--glass-blur, blur(16px)); animation: landing-rise 0.9s ease both; }
.landing-fact b { font-family: var(--display, "Cinzel", serif); font-size: 34px; line-height: 1; font-weight: 600; color: #e6bd7c; padding-inline-end: 22px; border-inline-end: 1px solid rgba(230, 189, 124, 0.35); }
.landing-fact span { font-size: 15px; line-height: 1.6; opacity: 0.9; max-width: 300px; }
@keyframes landing-rise { from { opacity: 0; transform: translateY(14px); } to { opacity: 1; transform: none; } }
.landing-scene { position: absolute; top: 84px; inset-inline-end: 7%; font-size: 12px; letter-spacing: 0.3em; text-transform: uppercase; opacity: 0.75; }
.landing-dots { position: absolute; inset-inline-start: 7%; bottom: 118px; display: flex; gap: 8px; }
.landing-dots i { width: 26px; height: 2px; background: rgba(246, 231, 200, 0.3); transition: background 0.6s ease; }
.landing-dots i.on { background: #e6bd7c; }
.landing-bar { position: absolute; inset-inline: 7%; bottom: 58px; min-height: 52px; display: flex; align-items: center; gap: 18px; font-size: 12px; letter-spacing: 0.2em; text-transform: uppercase; }
.landing-line { flex: 1; height: 1px; background: rgba(246, 231, 200, 0.22); position: relative; }
.landing-line b { position: absolute; inset-inline-start: 0; top: -1px; height: 3px; width: 0; background: linear-gradient(to right, transparent, #e6bd7c); box-shadow: 0 0 10px #e6bd7c; transition: width 0.3s linear; }
html[lang="ar"] .landing-line b { background: linear-gradient(to left, transparent, #e6bd7c); }
.loading.landing-on > .site-play { position: absolute; bottom: 58px; inset-inline-start: 7%; z-index: 2; }
/* The live site's sound Enter button (sound.js) sits where the rendered site's Play does while the landing is up. */
body:has(.loading.landing-on:not([hidden])) .sound-gate { background: transparent; place-items: end start; padding-bottom: 58px; padding-inline-start: 7%; }
.loading.landing-on[hidden], .landing [hidden] { display: none !important; }
@media (prefers-reduced-motion: reduce) { .landing-bg.on, .landing-bg.out { animation: none; } }
`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  const lang = () => (document.documentElement.lang === 'ar' ? 'ar' : 'en');
  const el = (tag, cls, text) => Object.assign(document.createElement(tag), cls ? { className: cls } : {}, text != null ? { textContent: text } : {});
  /* The pictures sit in landing\ next to the page (live: the page is index.html, this file is js\landing.js). */
  const here = document.currentScript ? document.currentScript.src.replace(/[^/]*$/, '') : '';
  const base = /\/js\/$/.test(here) ? here.replace(/js\/$/, '') : here;

  /* The page */
  const root = el('div', 'landing');
  root.dataset.noTranslate = '';
  const bgs = SCENES.map(([pic]) => { const b = el('div', 'landing-bg'); b.style.backgroundImage = `url("${base}landing/${pic}.jpg")`; return b; });
  const shade = el('div', 'landing-shade');
  const scene = el('div', 'landing-scene');
  const copy = el('div', 'landing-copy');
  const kicker = el('p', 'landing-kicker');
  const name = el('h2', 'landing-name');
  const stars = el('div', 'landing-stars');
  stars.innerHTML = '<i></i>✦<i></i>';
  const sub = el('p', 'landing-sub');
  const fact = el('div', 'landing-fact');
  copy.append(kicker, name, stars, sub, fact);
  const dots = el('div', 'landing-dots');
  dots.innerHTML = SCENES.map(() => '<i></i>').join('');
  const bar = el('div', 'landing-bar');
  const barText = el('span');
  const line = el('div', 'landing-line');
  const lineFill = el('b');
  line.append(lineFill);
  const pct = el('span');
  bar.append(barText, line, pct);
  root.append(...bgs, shade, scene, copy, dots, bar);
  box.append(root);
  box.classList.add('landing-on');

  /* Words, in the page's language; called again when the language changes. */
  let at = 0, part = 0;
  const sayFact = (again) => {
    const ar = lang() === 'ar';
    const s = SCENES[at];
    scene.textContent = `${s[ar ? 2 : 1]} · ${at + 1} / ${SCENES.length}`;
    fact.replaceChildren(el('b', '', s[3]), el('span', '', s[ar ? 5 : 4]));
    if (again) { fact.style.animation = 'none'; void fact.offsetWidth; fact.style.animation = ''; }
  };
  const showPct = () => {
    pct.textContent = `${Math.round(part * 100)}%`;
    lineFill.style.width = `${part * 100}%`;
    /* Once all is in, the line goes; the Play button (rendered) or the sound's Enter button (live) takes its place. */
    bar.hidden = part >= 1 || !!box.querySelector(':scope > .site-play');
  };
  const say = () => {
    const L = T[lang()];
    kicker.textContent = L.kicker;
    name.textContent = L.name;
    sub.textContent = L.sub;
    barText.textContent = L.preparing;
    sayFact(false);
    showPct();
  };
  new MutationObserver(say).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });

  /* The loading bar's progress, read as the loading code sets it. */
  const fill = document.getElementById('load-fill');
  if (fill) new MutationObserver(() => {
    const m = /scaleX\(([\d.]+)\)/.exec(fill.style.transform);
    if (m) { part = Math.min(1, Number(m[1])); showPct(); }
  }).observe(fill, { attributes: true, attributeFilter: ['style'] });
  /* The Play button (rendered) takes the loading line's place. */
  new MutationObserver(showPct).observe(box, { childList: true });
  /* The page's own words in the loading box: shown again if the loading code writes an error there. */
  const message = box.querySelector(':scope > p');
  if (message) {
    const first = message.textContent;
    new MutationObserver(() => message.classList.toggle('landing-error', message.textContent !== first && !message.hidden && /\S/.test(message.textContent)))
      .observe(message, { childList: true, characterData: true, subtree: true });
  }

  /* The scenes */
  const show = (i) => {
    at = i;
    /* The picture going out keeps drifting while it fades (2026-12-12, owner: "landing page images revert their zoom before
       cutting"): it moves from on to out, so its drift is not cut short; the one coming in starts its drift afresh. */
    bgs.forEach((b, j) => {
      if (j === i) { b.classList.remove('on', 'out'); void b.offsetWidth; b.classList.add('on'); }
      else if (b.classList.contains('on')) { b.classList.remove('on'); b.classList.add('out'); }
      else b.classList.remove('out');
    });
    [...dots.children].forEach((d, j) => d.classList.toggle('on', j === i));
    sayFact(true);
  };
  let finish, ended = false;
  const done = new Promise((resolve) => { finish = resolve; });
  const end = () => { if (!ended) { ended = true; finish(); } };
  /* The first picture shows once it is in (no half-drawn picture); the rest are fetched meanwhile. */
  const first = new Image();
  first.onload = first.onerror = () => {
    show(0);
    const turn = setInterval(() => {
      if (box.hidden) { clearInterval(turn); return; }
      show((at + 1) % SCENES.length);
    }, SCENE_MS);
    setTimeout(end, SCENE_MS * SCENES.length);
  };
  first.src = `${base}landing/${SCENES[0][0]}.jpg`;
  SCENES.slice(1).forEach(([pic]) => { new Image().src = `${base}landing/${pic}.jpg`; });
  root.addEventListener('click', end);
  say();

  window.SiteLanding = { done, finish: end };
})();
