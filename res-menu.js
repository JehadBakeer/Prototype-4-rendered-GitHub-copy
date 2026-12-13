/* RESOLUTION MENU (2026-12-12, owner: "add a drop menu for the res to use 480,720,1080,4k ... when the site opens test the internet
   speed and select the version that gives the least lag while keeping the res as high as possible ... for now keep the menu and the
   function of the speed test placeholder so it does nothing but remind me of it when I do the final renders").
   PLACEHOLDER: the menu shows and remembers the choice (localStorage 'site-res'), but nothing loads at another size yet, and
   speedTest() below does nothing. When the final renders exist at 480/720/1080/4K: make speedTest() time a small download, pick the
   highest size that plays without stalling, and have the films and pictures load from that size's folder.
   One file in both sites (rendered: next to index.html; live: js/). English and Arabic here (data-no-translate). */
(() => {
  const nav = document.querySelector('.topbar .nav');
  if (!nav) return;
  const SIZES = [['auto', 'Auto', 'تلقائي'], ['480', '480p', '480p'], ['720', '720p', '720p'], ['1080', '1080p', '1080p'], ['2160', '4K', '4K']];
  let chosen = 'auto';
  try { chosen = localStorage.getItem('site-res') || 'auto'; } catch (error) { /* private window */ }
  if (!SIZES.some(([k]) => k === chosen)) chosen = 'auto';

  /* PLACEHOLDER (final renders): test the connection when the site opens and return the best size key ('480' ... '2160'). */
  async function speedTest() {
    return null;
  }

  const css = `
.res-menu { position: relative; }
.res-menu > button { display: inline-flex; align-items: center; gap: 6px; }
.res-menu > button::after { content: ""; width: 6px; height: 6px; border-right: 1px solid currentColor; border-bottom: 1px solid currentColor; transform: translateY(-2px) rotate(45deg); opacity: 0.8; }
.res-list { position: absolute; top: calc(100% + 8px); inset-inline-end: 0; min-width: 120px; margin: 0; padding: 6px; list-style: none; z-index: 30; border-radius: 14px; border: 1px solid var(--glass-edge, rgba(230, 189, 124, 0.55)); background: var(--glass-fill, rgba(31, 22, 15, 0.55)); box-shadow: var(--glass-rim, 0 10px 30px rgba(20, 14, 9, 0.3)); backdrop-filter: var(--glass-blur, blur(16px)); -webkit-backdrop-filter: var(--glass-blur, blur(16px)); }
.res-list[hidden] { display: none; }
.res-list button { display: block; width: 100%; text-align: start; border-radius: 10px !important; }
.res-list button[aria-checked="true"] { color: #e6bd7c; background: var(--glass-fill-gold, rgba(230, 189, 124, 0.2)); }
.res-list button:hover { color: #e6bd7c; }
/* On the landing (2026-12-12, owner: "I can't see the res button"): the menu sits in the landing's top corner while the site loads,
   then goes back to the top bar. Its own glass here, since the top bar's button styles don't reach it. */
/* LANGUAGE BUTTON ON THE LANDING (2026-12-12, owner: "add a button for language"): the language switch joins the menu in the
   landing's corner while the site loads, then both go back to the top bar. */
.landing-corner { position: absolute; top: 24px; inset-inline-end: 7%; z-index: 4; display: flex; align-items: center; gap: 12px; }
.res-menu.on-landing { position: relative; }
.landing-corner > .lang-toggle { font: 700 13px/1 "Almarai", "IBM Plex Sans Arabic", sans-serif; letter-spacing: 0; color: #f6e7c8; padding: 10px 20px; border-radius: 999px; border: 1px solid var(--glass-edge, rgba(230, 189, 124, 0.55)); background: var(--glass-fill, rgba(31, 22, 15, 0.38)); backdrop-filter: var(--glass-blur, blur(14px)); -webkit-backdrop-filter: var(--glass-blur, blur(14px)); cursor: pointer; }
.landing-corner > .lang-toggle[lang="en"] { font: 400 12px/1 "Readex Pro", "Segoe UI", system-ui, sans-serif; letter-spacing: 0.08em; }
.landing-corner > .lang-toggle:hover, .res-menu.on-landing > button:hover { color: #e6bd7c; }
.res-menu.on-landing button { font: 500 11px/1 var(--display, "Cinzel", serif); letter-spacing: 0.14em; text-transform: uppercase; color: #f6e7c8; padding: 10px 20px; border-radius: 999px; border: 1px solid var(--glass-edge, rgba(230, 189, 124, 0.55)); background: var(--glass-fill, rgba(31, 22, 15, 0.38)); backdrop-filter: var(--glass-blur, blur(14px)); -webkit-backdrop-filter: var(--glass-blur, blur(14px)); cursor: pointer; }
.res-menu.on-landing .res-list button { border-color: transparent; background: none; backdrop-filter: none; -webkit-backdrop-filter: none; }
.res-menu.on-landing .res-list button[aria-checked="true"] { color: #e6bd7c; background: var(--glass-fill-gold, rgba(230, 189, 124, 0.2)); }
html[lang="ar"] .res-menu.on-landing button { letter-spacing: 0; font-size: 13px; }
/* TOP BAR SPACING (2026-12-12, owner: "make the margins on the buttons bigger and fix the spacing"): roomier pills, even gaps. */
.topbar .nav { gap: 12px; }
.topbar .nav > button, .topbar .nav .res-menu > button { padding: 10px 20px; }
`;
  document.head.append(Object.assign(document.createElement('style'), { textContent: css }));

  const ar = () => document.documentElement.lang === 'ar';
  const wrap = Object.assign(document.createElement('div'), { className: 'res-menu' });
  wrap.dataset.noTranslate = '';
  const open = Object.assign(document.createElement('button'), { type: 'button', id: 'res-toggle' });
  open.setAttribute('aria-haspopup', 'menu');
  open.setAttribute('aria-expanded', 'false');
  const list = Object.assign(document.createElement('ul'), { className: 'res-list', hidden: true });
  list.setAttribute('role', 'menu');
  wrap.append(open, list);
  const toggle = document.getElementById('lang-toggle');
  const box = document.getElementById('loading');
  /* In the landing's corner while it is up (with the language switch), in the top bar after it. */
  const corner = Object.assign(document.createElement('div'), { className: 'landing-corner' });
  corner.addEventListener('click', (event) => event.stopPropagation()); /* a click here doesn't end the landing */
  const home = toggle && { parent: toggle.parentElement, next: toggle.nextSibling };
  const place = () => {
    const landing = box && !box.hidden && box.querySelector(':scope > .landing');
    if (landing) {
      if (corner.parentElement !== landing) landing.append(corner);
      if (toggle && toggle.parentElement !== corner) corner.append(toggle);
      if (wrap.parentElement !== corner) corner.append(wrap);
      wrap.classList.add('on-landing');
      return;
    }
    wrap.classList.remove('on-landing');
    if (toggle && toggle.parentElement === corner) home.parent.insertBefore(toggle, home.next && home.next.parentElement === home.parent ? home.next : home.parent.firstChild);
    corner.remove();
    if (toggle && toggle.parentElement === nav) { if (toggle.nextSibling !== wrap) toggle.after(wrap); } else if (wrap.parentElement !== nav) nav.prepend(wrap);
  };
  place();
  if (box) new MutationObserver(place).observe(box, { attributes: true, attributeFilter: ['hidden'], childList: true });

  const label = (key) => { const s = SIZES.find(([k]) => k === key); return s[ar() ? 2 : 1]; };
  const draw = () => {
    open.textContent = label(chosen);
    open.setAttribute('aria-label', ar() ? 'دقة العرض' : 'Resolution');
    open.title = ar() ? 'دقة العرض' : 'Resolution';
    list.replaceChildren(...SIZES.map(([key]) => {
      const li = document.createElement('li');
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: label(key) });
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('aria-checked', String(key === chosen));
      b.addEventListener('click', () => {
        chosen = key;
        try { localStorage.setItem('site-res', key); } catch (error) { /* private window */ }
        list.hidden = true;
        open.setAttribute('aria-expanded', 'false');
        draw();
      });
      li.append(b);
      return li;
    }));
  };
  wrap.addEventListener('click', (event) => event.stopPropagation());
  open.addEventListener('click', (event) => {
    event.stopPropagation();
    list.hidden = !list.hidden;
    open.setAttribute('aria-expanded', String(!list.hidden));
  });
  document.addEventListener('click', (event) => { if (!wrap.contains(event.target)) { list.hidden = true; open.setAttribute('aria-expanded', 'false'); } });
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !list.hidden) { list.hidden = true; open.setAttribute('aria-expanded', 'false'); event.stopPropagation(); } }, true);
  new MutationObserver(draw).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  draw();
  speedTest();

  window.SiteResolution = { get: () => chosen, speedTest };
})();
