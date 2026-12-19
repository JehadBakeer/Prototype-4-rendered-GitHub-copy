/* One screen-frame wait shared by every script (PERFORMANCE PHASE 01): the guide, the interface, the walkthrough and
   app.js each awaited frames in loops of their own, up to ~630 frame callbacks a second on a plan (measured); now all
   the waiters of a frame share one callback. */
window.SiteFrame = (() => {
  let next = null;
  return () => next || (next = new Promise((done) => requestAnimationFrame((t) => { next = null; done(t); })));
})();
/* Phones and tablets (2026-12-13, owner: "i want to make a phone version of the site", "make sure it works for ios and
   android with tablets and ipads"). One site for every screen: on a touch screen this file
   - marks the page (html.touch, and html.small on a phone) so the interface can fit itself to a finger,
   - tells app.js (window.SiteTouch): a phone plays the small films only, and keeps less in memory,
   - stops the page zooming or scrolling under a pinch, a double tap or a long press,
   - turns the phone's own back gesture (Android) into the interface's back step (ui.js SiteUIHooks.back: closes a card or
     a sheet, else leaves the plan for the room it came from).
   2026-12-17: the old interface's tap texts, Back button, minimap taps and orbit drag hint left with that interface (owner's
   UI boards PDF: "remove and forget all the ui currently built"). */
(() => {
  /* Phone / tablet layout on a computer (owner 12-18: "at the landing page give me the option to use the phone/tablet
     layout on pc"): device.html shows the site in a phone- or tablet-sized frame with ?device=phone|tablet, and the site
     then takes itself for that device (touch layout, the phone's light films). */
  const forced = (() => { try { return new URLSearchParams(location.search).get('device'); } catch (error) { return null; } })();
  const coarse = matchMedia('(pointer: coarse)').matches;
  const noHover = !matchMedia('(hover: hover)').matches;
  const touch = forced === 'phone' || forced === 'tablet' || (forced !== 'pc' && (coarse || (navigator.maxTouchPoints > 0 && noHover)));
  const shortSide = Math.min(screen.width, screen.height);
  const small = forced === 'phone' || (forced !== 'tablet' && touch && shortSide < 600);
  window.SiteTouch = { touch, small, forced: forced === 'phone' || forced === 'tablet' ? forced : null };
  if (!touch) return;

  const html = document.documentElement;
  html.classList.add('touch');
  if (window.SiteTouch.forced) html.classList.add('framed');
  if (small) html.classList.add('small');
  const meta = document.querySelector('meta[name="viewport"]');
  if (meta) meta.content = 'width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover';
  /* iOS Safari ignores user-scalable: its own pinch events are stopped instead. */
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((type) => document.addEventListener(type, (event) => event.preventDefault(), { passive: false }));
  document.addEventListener('dblclick', (event) => event.preventDefault(), { passive: false });
  document.addEventListener('contextmenu', (event) => { if (!event.target.closest('input, textarea')) event.preventDefault(); });

  /* Android's back gesture (and a browser's back button): steps back inside the site while there is somewhere to go back
     to, and leaves the site otherwise. */
  try {
    history.replaceState({ site: 'base' }, '');
    history.pushState({ site: 'in' }, '');
    window.addEventListener('popstate', () => {
      const hooks = window.SiteUIHooks;
      if (hooks && hooks.back && hooks.back()) history.pushState({ site: 'in' }, '');
      else history.back();
    });
  } catch (error) { /* a page opened from a file may refuse history */ }
})();
