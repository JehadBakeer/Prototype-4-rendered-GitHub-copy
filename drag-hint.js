/* The drag hint (2026-12-06, owner: "make an animation telling the user to drag the screen if he goes into a node only for one time per site load incase he didnt get the idea"): the first time a visitor reaches a tour stop in a page load, a big white hand swipes across the middle of the view, right then left, pressing down with a ring and leaving a fading trail like a game's swipe tutorial (2026-12-07, owner: "make it more like the animation in the subway surfers"), over a glass pill with "Drag to look around"; dressed in the site's style (2026-12-07, owner: "make it fit the new style"): the title font (--display), gold 8-point stars for the press and beside the words, a gold trail; more see-through (2026-12-09, owner: "make it more seethrough and fit the style"): the hand is liquid glass with a light rim, the trail and stars fainter (Arabic in arabic.js). It plays a few seconds and fades; any press, scroll or key puts it away sooner. Never again until the page is loaded anew. The same file in Prototype 4 (live) and Prototype 4 (rendered). */
(() => {
  const css = `
.drag-hint { position: absolute; left: 50%; top: 54%; z-index: 5; width: 320px; height: 190px; margin: -95px 0 0 -160px; pointer-events: none; opacity: 0; transition: opacity 0.4s ease; direction: ltr; }
.drag-hint.on { opacity: 1; }
.drag-hint-trail { position: absolute; left: 50px; top: 66px; width: 220px; height: 12px; border-radius: 12px; opacity: 0; }
.drag-hint-trail.r { background: linear-gradient(90deg, rgba(255, 216, 143, 0), rgba(255, 216, 143, 0.55)); transform-origin: left center; box-shadow: 0 0 14px rgba(230, 189, 124, 0.3); animation: drag-hint-trail-r 2.8s ease-in-out infinite; }
.drag-hint-trail.l { background: linear-gradient(270deg, rgba(255, 216, 143, 0), rgba(255, 216, 143, 0.55)); transform-origin: right center; box-shadow: 0 0 14px rgba(230, 189, 124, 0.3); animation: drag-hint-trail-l 2.8s ease-in-out infinite; }
.drag-hint-ring { position: absolute; top: 50px; width: 44px; height: 44px; margin-left: -22px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-10 -10 20 20'%3E%3Cg fill='none' stroke='%23ffd88f' stroke-width='1.4'%3E%3Crect x='-6' y='-6' width='12' height='12'/%3E%3Crect x='-6' y='-6' width='12' height='12' transform='rotate(45)'/%3E%3C/g%3E%3Ccircle r='1.8' fill='%23ffd88f'/%3E%3C/svg%3E") center / contain no-repeat; opacity: 0; filter: drop-shadow(0 0 6px rgba(230, 189, 124, 0.5)); }
.drag-hint-ring.r { left: 50px; animation: drag-hint-ring-r 2.8s ease-out infinite; }
.drag-hint-ring.l { left: 270px; animation: drag-hint-ring-l 2.8s ease-out infinite; }
.drag-hint-hand { position: absolute; left: 160px; top: 66px; width: 76px; height: 76px; margin: -5px 0 0 -28px; animation: drag-hint-hand 2.8s ease-in-out infinite; }
/* The hand is liquid glass, as the page's boxes are: the room shows through it, blurred under the glass tint, with a thin light rim. */
.drag-hint-glass { position: absolute; inset: 0; background: var(--glass-fill, rgba(255, 255, 255, 0.12)); -webkit-backdrop-filter: var(--glass-blur, blur(14px)); backdrop-filter: var(--glass-blur, blur(14px)); -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='%23000' stroke='%23000' stroke-width='1.4' stroke-linejoin='round' d='M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15V4a2 2 0 0 1 4 0v5.5V9a2 2 0 0 1 4 0v1a2 2 0 0 1 3 1z'/%3E%3C/svg%3E") center / 100% 100% no-repeat; mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Cpath fill='%23000' stroke='%23000' stroke-width='1.4' stroke-linejoin='round' d='M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15V4a2 2 0 0 1 4 0v5.5V9a2 2 0 0 1 4 0v1a2 2 0 0 1 3 1z'/%3E%3C/svg%3E") center / 100% 100% no-repeat; }
.drag-hint-hand svg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; overflow: visible; fill: rgba(255, 248, 234, 0.12); stroke: rgba(255, 240, 214, 0.85); filter: drop-shadow(0 0 3px rgba(230, 189, 124, 0.45)) drop-shadow(0 2px 4px rgba(20, 14, 9, 0.35)); }
.drag-hint-text { position: absolute; left: 50%; bottom: 0; transform: translateX(-50%); display: flex; align-items: center; gap: 10px; padding: 9px 18px; border: 1px solid var(--glass-edge, rgba(230, 189, 124, 0.62)); border-radius: 999px; background: var(--glass-fill, rgba(31, 22, 15, 0.4)); -webkit-backdrop-filter: var(--glass-blur, blur(14px)); backdrop-filter: var(--glass-blur, blur(14px)); box-shadow: var(--glass-rim, 0 10px 30px rgba(20, 14, 9, 0.28)); color: #fff8ea; font-family: var(--display, serif); font-size: 15px; font-weight: 600; letter-spacing: 0.06em; text-shadow: var(--glass-halo, none); white-space: nowrap; }
.drag-hint-text::before, .drag-hint-text::after { content: ""; flex: none; width: 14px; height: 14px; background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='-10 -10 20 20'%3E%3Cg fill='none' stroke='%23ffd88f' stroke-width='1.4'%3E%3Crect x='-6' y='-6' width='12' height='12'/%3E%3Crect x='-6' y='-6' width='12' height='12' transform='rotate(45)'/%3E%3C/g%3E%3Ccircle r='1.8' fill='%23ffd88f'/%3E%3C/svg%3E") center / contain no-repeat; }
html[lang="ar"] .drag-hint-text { letter-spacing: 0; }
@keyframes drag-hint-hand {
  0% { transform: translateX(-110px) scale(1.18); opacity: 0; }
  6% { transform: translateX(-110px) scale(1); opacity: 1; }
  30% { transform: translateX(110px) scale(1); opacity: 1; }
  40% { transform: translateX(110px) scale(1.18); opacity: 0; }
  50% { transform: translateX(110px) scale(1.18); opacity: 0; }
  56% { transform: translateX(110px) scale(1); opacity: 1; }
  80% { transform: translateX(-110px) scale(1); opacity: 1; }
  90% { transform: translateX(-110px) scale(1.18); opacity: 0; }
  100% { transform: translateX(-110px) scale(1.18); opacity: 0; }
}
@keyframes drag-hint-trail-r { 0%, 6% { transform: scaleX(0); opacity: 1; } 30% { transform: scaleX(1); opacity: 1; } 42%, 100% { transform: scaleX(1); opacity: 0; } }
@keyframes drag-hint-trail-l { 0%, 56% { transform: scaleX(0); opacity: 0; } 56.1% { opacity: 1; } 80% { transform: scaleX(1); opacity: 1; } 92%, 100% { transform: scaleX(1); opacity: 0; } }
@keyframes drag-hint-ring-r { 0%, 4% { transform: scale(0.4) rotate(0deg); opacity: 0; } 7% { opacity: 0.75; } 22%, 100% { transform: scale(1.6) rotate(45deg); opacity: 0; } }
@keyframes drag-hint-ring-l { 0%, 54% { transform: scale(0.4) rotate(0deg); opacity: 0; } 57% { opacity: 0.75; } 72%, 100% { transform: scale(1.6) rotate(-45deg); opacity: 0; } }
`;
  /* A pointing hand, white with a dark outline; its fingertip sits at (8, 2) of the 24-unit box, on the trail. */
  const HAND = '<svg viewBox="0 0 24 24" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 11a2 2 0 1 1 4 0v3a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15V4a2 2 0 0 1 4 0v5.5V9a2 2 0 0 1 4 0v1a2 2 0 0 1 3 1z"/><path d="M11 9.5V13M14 10v3M18 11v2" fill="none"/></svg>';
  /* Only after 5 s with no movement at the stop (2026-12-07, owner: "make the swipe animation only appear after five
     secs of no movement"): any mouse move, press, scroll or key while waiting starts the 5 s again. */
  const SHOW_AFTER = 5000;
  const SHOW_FOR = 5600;    // ms on screen before it fades by itself: two swipes, right then left

  let used = false;
  let box = null;
  let timers = [];

  const put = () => {
    if (!box) return;
    box.classList.remove('on');
    const gone = box;
    box = null;
    timers.forEach(clearTimeout);
    timers = [];
    setTimeout(() => gone.remove(), 500);
    window.removeEventListener('pointerdown', put, true);
    window.removeEventListener('wheel', onWheel, true);
    window.removeEventListener('keydown', put, true);
    IDLE_EVENTS.forEach((type) => window.removeEventListener(type, restart, true));
  };
  const IDLE_EVENTS = ['pointermove', 'pointerdown', 'wheel', 'keydown'];
  let waitTimer = null;
  /* While a move or a minimap trip plays, the 5 s don't count (2026-12-09, owner: "when i move by minimap multiple rooms
     i get the animation tip"): hold(true) puts a showing hint away and stops the wait; hold(false) starts the 5 s again. */
  let held = false;
  const hold = (on) => {
    held = on;
    if (on) {
      clearTimeout(waitTimer);
      if (box && box.classList.contains('on')) put();
    } else restart();
  };
  /* Still waiting for the 5 s of stillness: start counting again. */
  const restart = () => {
    if (!box || held || box.classList.contains('on')) return;
    clearTimeout(waitTimer);
    waitTimer = setTimeout(appear, waitFor);
    timers.push(waitTimer);
  };
  const appear = () => {
    if (!box || held) return;
    IDLE_EVENTS.forEach((type) => window.removeEventListener(type, restart, true));
    box.classList.add('on');
    window.addEventListener('pointerdown', put, true);
    window.addEventListener('keydown', put, true);
    window.addEventListener('wheel', onWheel, true);
    timers.push(setTimeout(put, SHOW_FOR));
  };

  /* Only a scroll down (leaving the stop) puts it away: the scroll up that brought the visitor in may still be running out. */
  const onWheel = (event) => { if (event.deltaY > 0) put(); };

  /* show(text, wait): each text once per page load. The orbit's own hint on phones and tablets (2026-12-14, owner: "the
     user on the phone doesnt get the notion that they can drag round") uses its own words and a shorter wait. */
  const usedFor = new Set();
  let waitFor = SHOW_AFTER;
  const show = (text = 'Drag to look around', wait = SHOW_AFTER) => {
    if (usedFor.has(text)) return;
    usedFor.add(text);
    used = true;
    if (box) put();
    waitFor = wait;
    if (!document.getElementById('drag-hint-style')) {
      const style = Object.assign(document.createElement('style'), { id: 'drag-hint-style', textContent: css });
      document.head.append(style);
    }
    box = document.createElement('div');
    box.className = 'drag-hint';
    box.setAttribute('role', 'status');
    box.innerHTML = `<i class="drag-hint-ring r" aria-hidden="true"></i><i class="drag-hint-ring l" aria-hidden="true"></i><i class="drag-hint-trail r" aria-hidden="true"></i><i class="drag-hint-trail l" aria-hidden="true"></i><span class="drag-hint-hand" aria-hidden="true"><span class="drag-hint-glass"></span>${HAND}</span><span class="drag-hint-text">${text}</span>`;
    (document.getElementById('stage') || document.body).append(box);
    IDLE_EVENTS.forEach((type) => window.addEventListener(type, restart, true));
    restart();
  };

  window.dragHint = { show, hide: put, hold };
})();
