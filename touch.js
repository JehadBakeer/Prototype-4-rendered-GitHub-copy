/* Phones and tablets (2026-12-13, owner: "i want to make a phone version of the site", "make sure it works for ios and
   android with tablets and ipads"). One site for every screen: on a touch screen this file
   - marks the page (html.touch, and html.small on a phone) so app.css can fit the buttons and panels to it,
   - tells app.js (window.SiteTouch): a phone plays the 854 x 480 orbit film only, and keeps less in memory,
   - words the hints for a finger (tap, not click),
   - adds a Back button: the same as Esc on a computer (closes a card, a picture or the questions, else steps out:
     stop -> plan -> whole house), and the phone's own back gesture on Android does the same,
   - opens the minimap on a first tap (a mouse opens it by pointing at it), a second tap takes that way,
   - stops the page zooming or scrolling under a pinch, a double tap or a long press.
   Loaded before arabic.js, so the Arabic words are put on the new English ones. */
(() => {
  const coarse = matchMedia('(pointer: coarse)').matches;
  const noHover = !matchMedia('(hover: hover)').matches;
  const touch = coarse || (navigator.maxTouchPoints > 0 && noHover);
  const shortSide = Math.min(screen.width, screen.height);
  const small = touch && shortSide < 600;
  window.SiteTouch = { touch, small };
  if (!touch) return;

  const html = document.documentElement;
  html.classList.add('touch');
  if (small) html.classList.add('small');
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) meta.content = 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
  /* iOS Safari ignores user-scalable: its own pinch events are stopped instead. */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => document.addEventListener(type, (event) => event.preventDefault(), { passive: false }));
  document.addEventListener('dblclick', (event) => event.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (event) => { if (!event.target.closest('input, textarea')) event.preventDefault(); });

  const $ = (id) => document.getElementById(id);
  const words = (el, text) => { if (el) el.textContent = text; };
  words($('prompt'), 'Tap a floor to light it, tap again to go in');
  words($('unit-hint'), 'Tap a room for details. Double-tap to go in.');
  words(document.querySelector('.room-card-hint'), 'Tap anywhere to close');
  const cardEl = $('room-card');
  if (cardEl) cardEl.removeAttribute('title');

  /* ---------- Back: Esc for a finger ---------- */
  const app = $('app');
  const esc = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  const back = Object.assign(document.createElement('button'), { type: 'button', className: 'touch-back', textContent: 'Back' });
  back.setAttribute('aria-label', 'Back');
  back.hidden = true;
  back.addEventListener('pointerdown', (event) => event.stopPropagation());
  back.addEventListener('click', (event) => { event.stopPropagation(); esc(); });
  app.append(back);
  const open = (id) => { const el = $(id); return !!el && !el.hidden; };
  const somethingOpen = () => open('room-card') || open('tour-still') || open('answers-panel');
  const canGoBack = () => {
    const mode = app.dataset.mode;
    return somethingOpen() || (mode && mode !== 'building');
  };
  const sync = () => {
    const loading = $('loading');
    const show = canGoBack() && !(loading && !loading.hidden);
    if (back.hidden !== !show) back.hidden = !show;
  };
  new MutationObserver(sync).observe(app, { attributes: true, attributeFilter: ['data-mode', 'class'], subtree: true, childList: false });
  ['room-card', 'tour-still', 'answers-panel', 'loading'].forEach((id) => { const el = $(id); if (el) new MutationObserver(sync).observe(el, { attributes: true, attributeFilter: ['hidden'] }); });
  sync();

  /* Pinch (2026-12-14, owner: "make going out of the floor and room by unpinching"): two fingers drawn together steps
     out, like the mouse wheel down on a computer and the Back button: room -> floor plan -> whole house. One step per
     pinch; the fingers have to close to about two thirds of where they started. */
  let pinch = null;
  const gap = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  document.addEventListener('touchstart', (event) => {
    if (event.touches.length === 2) pinch = { from: gap(event.touches), done: false };
  }, { capture: true, passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!pinch || pinch.done || event.touches.length !== 2) return;
    if (gap(event.touches) < pinch.from * 0.65 && !back.hidden) { pinch.done = true; esc(); }
  }, { capture: true, passive: true });
  document.addEventListener('touchend', (event) => { if (event.touches.length < 2) pinch = null; }, { capture: true, passive: true });

  /* The orbit's drag hint (2026-12-14, owner: "when the guide stops speaking when entering the orbit the user on the
     phone doesnt get the notion that they can drag round"): once the orbit is free (no guided tour, no choice on
     screen), 2.5 s without a touch brings the swiping hand with "Drag to turn the house", once per visit. A drag of
     the orbit before then means it is not needed. */
  let orbitTurned = false;
  new MutationObserver(() => { if (app.classList.contains('dragging') && app.dataset.mode === 'building') orbitTurned = true; }).observe(app, { attributes: true, attributeFilter: ['class'] });
  window.addEventListener('site-orbit', () => {
    const ready = setInterval(() => {
      if (orbitTurned) { clearInterval(ready); return; }
      const choice = document.querySelector('.guide-choice');
      const free = app.dataset.mode === 'building' && !document.documentElement.classList.contains('guide-on') && !(choice && !choice.hidden);
      if (!free || !window.dragHint) return;
      clearInterval(ready);
      window.dragHint.show('Drag to turn the house', 2500);
    }, 300);
  });
  /* The orbit's hint goes when the visitor leaves the orbit. */
  new MutationObserver(() => { if (app.dataset.mode !== 'building' && window.dragHint) window.dragHint.hide(); }).observe(app, { attributes: true, attributeFilter: ['data-mode'] });

  /* Android's back gesture (and a browser's back button): steps back inside the site while there is somewhere to go back
     to, and leaves the site only from the whole house view. */
  try {
    history.replaceState({ site: 'base' }, '');
    history.pushState({ site: 'in' }, '');
    window.addEventListener('popstate', () => {
      if (canGoBack()) { esc(); history.pushState({ site: 'in' }, ''); }
      else history.back();
    });
  } catch (error) { /* a page opened from a file may refuse history: the Back button still works */ }

  /* ---------- Minimap: first tap opens it, a tap on a room takes that way, a tap elsewhere closes it ---------- */
  let mapOpen = false;
  const findMap = () => document.querySelector('.minimap');
  const setMap = (on) => {
    const map = findMap();
    mapOpen = on;
    if (map) map.classList.toggle('is-open', on);
  };
  document.addEventListener('click', (event) => {
    const map = findMap();
    if (!map) return;
    if (map.contains(event.target)) {
      if (!mapOpen) { event.stopPropagation(); event.preventDefault(); setMap(true); return; }
      /* A tap on a way: the minimap's own click takes it; then it shrinks back. */
      if (event.target.closest('.minimap-target')) setTimeout(() => setMap(false), 0);
      return;
    }
    if (mapOpen) setMap(false);
  }, true);
  /* The minimap's own pointerenter/leave open and close it for a mouse; for a finger the taps above decide. */
  const keepState = () => {
    const map = findMap();
    if (map && map.classList.contains('is-open') !== mapOpen) map.classList.toggle('is-open', mapOpen);
  };
  document.addEventListener('pointerup', () => setTimeout(keepState, 0), true);
  document.addEventListener('pointerdown', () => setTimeout(keepState, 0), true);
})();
