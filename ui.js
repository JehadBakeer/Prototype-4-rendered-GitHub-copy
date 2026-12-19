/* The new interface (2026-12-17), built from the owner's "Wareef UI Boards" PDF: one guided player instead of the old
   menus, cards and buttons (owner: "remove and forget all the ui currently built and make the things that you see in the
   pdf"). The tour starts with one choice, the guide moves the visitor from scene to scene, and the visitor can take
   control at any moment:
     board 2   the descent with no controls, the front of the house held, one button: a tour round the villa,
     board 3   the 360 tour (pause, resume on the same path), back at the front the preview starts by itself,
     board 4   the floor's plan in a card (floor tabs, zoom, whole plan, the tour starts by itself), plan -> front door,
     board 5   the guided rooms (floor picker, details, room name, caption, progress, next | pause | previous | plan),
     board 6   pause or a drag hands the camera to the visitor; play takes it back to the guide's way, same moment,
     board 7   the plan from a room: a dot and a view cone, "back to <room>" at the same angle; the floor list,
     board 8   another floor: its plan first, its start, the camera goes down to it,
     board 9   the end, a visit request, a welcome back on the next visit,
     board 10  a computer: the same, with the details beside the scene and full screen,
     board 12  the motion rules: saved places per floor, pause holds, failures keep the last picture, reduced motion.
   The films, the stops and the voice are the site's own (app.js, walkthrough.js, guide.js); this file only draws the
   controls and asks them for what happens (window.SiteGuideHooks, window.SiteGuide, window.Walkthrough). */
(() => {
  'use strict';
  const root = document.getElementById('wx');
  if (!root) return;
  const html = document.documentElement;
  const H = () => window.SiteGuideHooks || null;
  const G = () => window.SiteGuide || null;
  const W = () => window.Walkthrough || null;
  const ar = () => html.lang !== 'en';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = !!(window.SiteTouch && window.SiteTouch.touch);
  const wait = (ms) => new Promise((done) => setTimeout(done, ms));
  const frame = window.SiteFrame || (() => new Promise((done) => requestAnimationFrame(done)));
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const easeOut = (t) => 1 - (1 - t) * (1 - t) * (1 - t);
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const DIGITS = '٠١٢٣٤٥٦٧٨٩';
  /* Numbers in Arabic-Indic digits in Arabic (board 10: "٤ × ٤٫٢ م", "نحو ١٧ م²"). */
  const num = (value) => (ar() ? String(value).replace(/\d/g, (d) => DIGITS[d]).replace(/\./g, '٫') : String(value));
  const store = {
    get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch (error) { return null; } },
    set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (error) { /* private window */ } },
    drop(key) { try { localStorage.removeItem(key); } catch (error) { /* private window */ } },
  };

  /* The guide's hints show once per visitor, ever (owner 12-18: "make the hint for playing the guide show once on the site"). */
  const hintsSeen = store.get('wareef-hints-seen') || {};
  const seenHint = (key) => { hintsSeen[key] = true; store.set('wareef-hints-seen', hintsSeen); };
  let planAutoNow = !hintsSeen.planAuto; /* shown through the first guided plan only */
  /* "Press play to continue the tour" by the play button: the first pause only, ever (owner 12-18). */
  /* No hint tooltips (owner 12-19: "remove the one tooltip, there's no need"); the guide's facts stay. */
  const pausedTip = () => {};

  /* ---------- Words (the boards' own, in Arabic; English beside them) ---------- */
  const TEXT = {
    brand: ['وريف', 'Wareef'],
    loading: ['جاري تجهيز الجولة', 'Getting the tour ready'],
    startTour: ['ابدأ الجولة', 'Start the tour'],
    guided: ['ابدأ الجولة المرشدة', 'Start the guided tour'],
    restHint: ['مرّر على أي دور لتراه، واضغط لتدخله', 'Point at a floor to see it, click to go in'],
    restHintTouch: ['اضغط على دور لتراه، واضغط مرة أخرى لتدخله', 'Tap a floor to see it, tap again to go in'],
    restHintOrbit: ['اسحب لتدوير المنزل، ومرّر على أي دور لتراه، واضغط لتدخله', 'Drag to turn the house, point at a floor to see it, click to go in'],
    orbitLoading: ['جارٍ تحميل تدوير المنزل', 'Loading the turn'],
    restHintOrbitTouch: ['اسحب لتدوير المنزل، واضغط على دور لتراه، ثم اضغط مرة أخرى لتدخله', 'Drag to turn the house, tap a floor to see it, tap again to go in'],
    freeNote: ['اختر غرفة لتدخلها، أو ابدأ جولة الدور', 'Pick a room to go in, or start the floor tour'],
    landFacts: [['فيلا وريف A28 في الرياض', 'Wareef A28 villa, Riyadh'], ['٤ غرف نوم، بناء نحو ٣٦٤ م²', '4 bedrooms, about 364 m² built'], ['مجلس، صالة عائلة وسطح بإطلالة', 'Majlis, family living and a roof terrace']],
    mute: ['بدون صوت', 'Mute'],
    unmute: ['تشغيل الصوت', 'Turn sound on'],
    lang: ['English', 'العربية'],
    full: ['ملء الشاشة', 'Full screen'],
    fullOff: ['إنهاء ملء الشاشة', 'Exit full screen'],
    tour360: ['جولة حول الفيلا 360°', 'Tour around the villa 360°'],
    hintPause: [touch ? 'اضغط هنا لإيقاف الحركة' : 'اضغط هنا لإيقاف الحركة', touch ? 'Tap here to stop the movement' : 'Click here to stop the movement'],
    bar360: ['360°', '360°'],
    barTurn: ['دوران', 'Turning'],
    barStill: ['متوقف', 'Stopped'],
    previewAuto: ['المعاينة تبدأ تلقائيا', 'The preview starts by itself'],
    previewBtn: ['معاينة الدور الأرضي', 'Preview the ground floor'],
    rising: ['ترتفع الكاميرا وينكشف الدور', 'The camera rises and the floor opens up'],
    planAuto: ['الجولة تبدأ تلقائيا', 'The tour starts by itself'],
    planTouched: ['توقف التشغيل أثناء التكبير', 'Paused while you look at the plan'],
    planStart: ['بدء الجولة', 'Start the tour'],
    startFloor: (level) => [`بدء جولة ${FLOORS[level][0]}`, `Start the ${FLOORS[level][2].toLowerCase()} tour`],
    zoomIn: ['تكبير', 'Zoom in'],
    zoomOut: ['تصغير', 'Zoom out'],
    whole: ['كامل المخطط', 'Whole plan'],
    floorMat: ['الأرضية', 'Floor'],
    wallMat: ['الجدران', 'Walls'],
    aboutRoom: ['عن الغرفة', 'About the room'],
    houseView: ['خارج المنزل', 'House view'],
    planOf: (level) => [`مخطط ${FLOORS[level][1]}`, `${FLOORS[level][2]} plan`],
    startDoor: ['نبدأ من باب الفيلا', 'We start at the front door'],
    drag: ['اسحب لتشوف المكان بنفسك', 'Drag to look around'],
    nextHint: ['انتقل للغرفة التالية', 'Go to the next room'],
    pausedCaption: ['اضغط تشغيل لمتابعة الجولة', 'Press play to continue the tour'],
    pausedPill: ['توقف مؤقت', 'Paused'],
    plan: ['المخطط', 'Plan'],
    next: ['الغرفة التالية', 'Next room'],
    prev: ['الغرفة السابقة', 'Previous room'],
    pause: ['إيقاف مؤقت', 'Pause'],
    play: ['تشغيل', 'Play'],
    floorPick: ['اختيار الدور', 'Choose a floor'],
    details: ['تفاصيل المكان', 'Details'],
    youAreIn: (room) => [`أنت في ${room}`, `You are in: ${room}`],
    backTo: (room) => [`العودة إلى ${room}`, `Back to ${room}`],
    startMark: ['البداية', 'Start'],
    startFrom: (level) => [['البداية من باب الفيلا', 'البداية من أعلى الدرج', 'البداية من مجلس السطح'][level], ['Starts at the front door', 'Starts at the top of the stairs', 'Starts in the roof majlis'][level]],
    lastHere: (room) => [`آخر مكان زرته: ${room}`, `Where you left off: ${room}`],
    continueFrom: (room) => [`تابع من ${room}`, `Continue from ${room}`],
    restartFloor: ['ابدأ هذا الدور من البداية', 'Start this floor from the beginning'],
    dims: ['الأبعاد', 'Size'],
    area: ['المساحة', 'Area'],
    about: (n) => [`نحو ${n} م²`, `About ${n} m²`],
    metres: (a, b) => [`${a} × ${b} م`, `${a} × ${b} m`],
    finishes: ['التشطيبات', 'Finishes'],
    locate: (room) => [`موقع ${room} في المخطط`, `Show ${room} on the plan`],
    close: ['إغلاق', 'Close'],
    endTitle: ['انتهت جولة وريف', 'That was the Wareef tour'],
    endFacts: ['٤ غرف نوم، بناء نحو ٣٦٤ م²', '4 bedrooms · about 364 m² built'],
    visitBtn: ['طلب زيارة ميدانية', 'Request a site visit'],
    backToPlan: ['العودة للمخطط', 'Back to the plan'],
    visitTitle: ['طلب زيارة', 'Request a visit'],
    visitSub: ['نتواصل معك لتنسيق الموعد', 'We will contact you to arrange a time'],
    name: ['الاسم', 'Name'],
    phone: ['رقم الجوال', 'Mobile number'],
    send: ['إرسال الطلب', 'Send request'],
    cancel: ['إلغاء', 'Cancel'],
    sending: ['جاري الإرسال…', 'Sending…'],
    sent: ['وصل طلبك. سنتواصل معك لتنسيق الموعد.', 'Your request arrived. We will contact you to arrange a time.'],
    failed: ['تعذر إرسال الطلب حاليا. بياناتك محفوظة هنا، حاول مرة أخرى بعد قليل.', 'We could not send your request just now. Your details are kept here; please try again shortly.'],
    failedContact: ['تعذر إرسال الطلب حاليا. تواصل معنا مباشرة:', 'We could not send your request just now. Reach us directly:'],
    retry: ['إعادة المحاولة', 'Try again'],
    needName: ['اكتب اسمك', 'Please enter your name'],
    needPhone: ['اكتب رقم جوال صحيح', 'Please enter a valid mobile number'],
    done: ['تم', 'Done'],
    welcome: ['أهلا بعودتك', 'Welcome back'],
    fromStart: ['شاهد الجولة من البداية', 'Watch the tour from the start'],
    trouble: ['تعذر تحميل هذا المشهد', 'This scene could not load'],
    nextShort: ['التالي', 'Next'],
    prevShort: ['السابق', 'Back'],
    skip: ['تخطي', 'Skip'],
    skipIntro: ['تخطي المقدمة إلى المنزل', 'Skip the intro to the house view'],
    skipLabel: ['تخطي إلى مخطط الدور الأرضي', 'Skip to the ground floor plan'],
    goRoom: (room) => [`الذهاب إلى ${room}`, `Go to ${room}`],
    call: ['اتصال', 'Call'],
    whatsapp: ['واتساب', 'WhatsApp'],
  };
  /* [short Arabic, Arabic title, English] for each floor */
  /* Direct contact for visit requests (owner to fill in): shown when a request cannot be sent, and on the end sheet. */
  const CONTACT = { whatsapp: '', phone: '' };
  const FLOORS = [['الأرضي', 'الدور الأرضي', 'Ground floor'], ['الأول', 'الدور الأول', 'First floor'], ['الملحق', 'الملحق العلوي', 'Roof annex']];
  const t = (key, ...args) => { const v = TEXT[key]; const pair = typeof v === 'function' ? v(...args) : v; return ar() ? pair[0] : pair[1]; };
  const floorShort = (level) => (ar() ? FLOORS[level][0] : FLOORS[level][2].split(' ')[0]);
  const floorTitle = (level) => (ar() ? FLOORS[level][1] : FLOORS[level][2]);
  const ROOMS = {
    outside: ['أمام الفيلا', 'In front of the villa'],
    hall: ['المدخل الرئيسي', 'Main entrance'],
    majlis: ['المجلس', 'Majlis'],
    dining: ['غرفة الطعام', 'Dining room'],
    courtyard: ['الفناء الداخلي', 'Inner courtyard'],
    living: ['صالة العائلة', 'Family living'],
    kitchen: ['المطبخ', 'Kitchen'],
    garden: ['الحديقة الخلفية', 'Rear garden'],
    sidepath: ['الممر الجانبي', 'Side path'],
    upperhall: ['البهو العلوي', 'Upper hall'],
    family: ['صالة العائلة العلوية', 'Family lounge'],
    primary: ['الجناح الرئيسي', 'Primary suite'],
    bed02: ['غرفة النوم ٢', 'Bedroom 2'],
    bed03: ['غرفة النوم ٣', 'Bedroom 3'],
    bed04: ['غرفة النوم ٤', 'Bedroom 4'],
    roofmajlis: ['مجلس السطح', 'Roof majlis'],
    roofterrace: ['التراس الأمامي', 'Front terrace'],
    sideterrace: ['التراس الجانبي', 'Side terrace'],
    serviceterrace: ['تراس الخدمة', 'Service terrace'],
  };
  const roomName = (key) => (ROOMS[key] ? ROOMS[key][ar() ? 0 : 1] : (key || ''));

  /* ---------- Icons ---------- */
  const ICON = {
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6.4" y="5" width="3.7" height="14" rx="1.3" fill="currentColor"/><rect x="13.9" y="5" width="3.7" height="14" rx="1.3" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.2 5.3v13.4c0 .8.9 1.3 1.6.9l10.4-6.7c.6-.4.6-1.3 0-1.7L9.8 4.4c-.7-.4-1.6.1-1.6.9z" fill="currentColor"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 5.6v12.8c0 .8.9 1.2 1.5.8l8.6-6.4c.5-.4.5-1.2 0-1.6L7.1 4.8c-.6-.4-1.5 0-1.5.8z" fill="currentColor"/><rect x="16.9" y="5" width="2.5" height="14" rx="1.2" fill="currentColor"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18.4 5.6v12.8c0 .8-.9 1.2-1.5.8l-8.6-6.4c-.5-.4-.5-1.2 0-1.6l8.6-6.4c.6-.4 1.5 0 1.5.8z" fill="currentColor"/><rect x="4.6" y="5" width="2.5" height="14" rx="1.2" fill="currentColor"/></svg>',
    plan: '<svg viewBox="0 0 26 26" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="20" height="20" rx="1.6"/><path d="M3 12.5h7.5M10.5 3v6.5M16 12.5h7M16 12.5V23"/></svg>',
    map: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14.1 5.55a2 2 0 0 0 1.8 0l3.65-1.83A1 1 0 0 1 21 4.62v12.76a1 1 0 0 1-.55.9l-4.55 2.27a2 2 0 0 1-1.8 0l-4.2-2.1a2 2 0 0 0-1.8 0l-3.65 1.83A1 1 0 0 1 3 19.38V6.62a1 1 0 0 1 .55-.9l4.55-2.27a2 2 0 0 1 1.8 0z"/><path d="M15 5.76v15M9 3.24v15"/></svg>',
    chevron: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg>',
    close: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" aria-hidden="true"><path d="m5.5 5.5 9 9m0-9-9 9"/></svg>',
    plus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M10 4v12M4 10h12"/></svg>',
    minus: '<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M4 10h12"/></svg>',
    soundOn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z" fill="currentColor"/><path d="M15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.5 7.5 0 0 1 0 10.4"/></svg>',
    soundOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9.5h3.2L11.5 6v12l-4.3-3.5H4z" fill="currentColor"/><path d="m15.5 9.5 5 5m0-5-5 5"/></svg>',
    full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  };

  /* ---------- The pieces ---------- */
  root.innerHTML = `
    <div class="wx-load" data-el="load">
      <div class="wx-load-shows" data-el="loadShows" aria-hidden="true"></div>
      <div class="wx-load-brand"><b data-t="brand"></b><span>A28</span></div>
      <button class="wx-pill wx-load-lang" type="button" data-el="lang0"></button>
      <div class="wx-load-device" data-el="deviceRow" role="group"></div>
      <div class="wx-load-track"><span class="wx-load-fill" data-el="loadFill"></span></div>
      <p data-el="loadText" role="status" aria-live="polite"></p>
      <p class="wx-load-fact" data-el="loadFact"></p>
      <button class="wx-cta wx-load-play" type="button" data-el="playBtn" data-t="startTour" hidden></button>
    </div>
    <div class="wx-fader" data-el="fader"></div>
    <button class="wx-pill wx-intro-skip" type="button" data-el="introSkip"></button>
    <header class="wx-top" data-el="top">
      <div class="wx-brand"><b data-t="brand"></b><span>A28</span></div>
      <div class="wx-tools">
        <button class="wx-iconbtn wx-langbtn" type="button" data-el="lang"></button>
        <button class="wx-iconbtn" type="button" data-el="full" hidden></button>
        <button class="wx-iconbtn" type="button" data-el="mute"></button>
        <button class="wx-iconbtn wx-gear" type="button" data-el="setBtn" aria-haspopup="true" aria-expanded="false"></button>
      </div>
    </header>
    <div class="wx-settings" data-el="settings" role="dialog" hidden></div>
    <div class="wx-rise-title" data-el="riseTitle" aria-live="polite"></div>
    <div class="wx-roomtop" data-el="roomTop">
      <div class="wx-roomtop-row">
        <button class="wx-pill wx-floorbtn" type="button" data-el="floorBtn" aria-haspopup="true" aria-expanded="false"><span data-el="floorBtnText"></span>${ICON.chevron}</button>
        <div style="display:flex;gap:8px;align-items:center;pointer-events:auto">
          <button class="wx-iconbtn" type="button" data-el="infoBtn">i</button>
          <button class="wx-iconbtn" type="button" data-el="full2" hidden></button>
          <button class="wx-iconbtn" type="button" data-el="muteRoom"></button>
          <button class="wx-iconbtn wx-gear" type="button" data-el="setBtn2" aria-haspopup="true" aria-expanded="false"></button>
        </div>
      </div>
      <h1 class="wx-roomname" data-el="roomName" aria-live="polite"></h1>
      <button class="wx-sizechip" type="button" data-el="sizeChip" hidden></button>
      <div class="wx-pausedpill" data-el="pausedPill" hidden></div>
      <div class="wx-menu" data-el="menu" role="menu" hidden></div>
    </div>
    <div class="wx-bottom" data-el="bottom">
      <div class="wx-caption" data-el="caption" role="status" aria-live="polite" hidden></div>
      <div class="wx-progress" data-el="progress" aria-hidden="true"><i data-el="progFill"></i></div>
      <div class="wx-bar wx-bar-orbit" data-el="barOrbit">
        <span class="wx-bar-label" data-t="bar360" aria-hidden="true"></span>
        <button class="wx-mid" type="button" data-el="midOrbit"></button>
        <button class="wx-bar-label wx-skip" type="button" data-el="skipBtn"></button>
      </div>
      <div class="wx-bar wx-bar-room" data-el="barRoom">
        <button class="wx-planbtn" type="button" data-el="planBtn">${ICON.plan}<span data-t="plan"></span></button>
        <span class="wx-sep" aria-hidden="true"></span>
        <div class="wx-room-ctrls">
          <button class="wx-step wx-flip" type="button" data-el="prevBtn">${ICON.prev}<span data-t="prevShort"></span></button>
          <button class="wx-mid" type="button" data-el="midRoom"></button>
          <button class="wx-step wx-flip" type="button" data-el="nextBtn">${ICON.next}<span data-t="nextShort"></span></button>
        </div>
        <span class="wx-sep wx-phone-only" aria-hidden="true"></span>
        <button class="wx-planbtn wx-planfull wx-phone-only" type="button" data-el="planFull">${ICON.map}<span data-t="whole"></span></button>
      </div>
      <button class="wx-cta wx-cta-360" type="button" data-el="cta" data-t="tour360"></button>
      <div class="wx-rest" data-el="rest">
        <p class="wx-rest-hint" data-el="restHint"></p>
        <div class="wx-rest-floors" data-el="restFloors"></div>
        <button class="wx-main wx-rest-go" type="button" data-el="guidedBtn" data-t="guided"></button>
      </div>
      <div class="wx-preview" data-el="preview">
        <p data-t="previewAuto"></p>
        <div class="wx-preview-track" aria-hidden="true"><i data-el="previewFill"></i></div>
        <button class="wx-cta" type="button" data-el="previewBtn" data-t="previewBtn"></button>
      </div>
    </div>
    <div class="wx-hintline" data-el="hintLine"></div>
    <section class="wx-plan" data-el="plan" aria-labelledby="wx-plan-label">
      <h2 class="wx-sr" id="wx-plan-label" data-el="planLabel"></h2>
      <button class="wx-pill wx-housebtn" type="button" data-el="houseBtn" data-t="houseView"></button>
      <div class="wx-plan-head" data-el="planHead"><div class="wx-tabs" role="tablist" data-el="tabs"></div></div>
      <div class="wx-card" data-el="card"></div>
      <div class="wx-hit" data-el="hit" aria-hidden="true"></div>
      <svg class="wx-marks" data-el="marks" aria-hidden="true">
        <path data-el="cone" fill="#8fb3c4" fill-opacity="0.78" stroke="#4a7a91" stroke-width="1.2"></path>
        <circle data-el="ring" r="15" fill="rgba(36,52,60,0.18)" stroke="#24343c" stroke-width="2.5"></circle>
        <circle data-el="dot" r="8" fill="#24343c" stroke="#fff" stroke-width="3"></circle>
      </svg>
      <div class="wx-labels" data-el="labels"></div>
      <div class="wx-pill" data-el="markLabel" style="position:absolute;pointer-events:none;background:rgba(36,52,60,.9);min-height:32px;font-size:13px;padding:0 12px" hidden></div>
      <div class="wx-card-ui" data-el="cardUi">
        <div class="wx-here" data-el="here" hidden></div>
        <button class="wx-whole" type="button" data-el="whole" data-t="whole"></button>
        <div class="wx-zoom"><button type="button" data-el="zoomIn">${ICON.plus}</button><button type="button" data-el="zoomOut">${ICON.minus}</button></div>
      </div>
      <div class="wx-plan-foot" data-el="foot">
        <h2 class="wx-sheet-title" data-el="footTitle"></h2>
        <p class="wx-plan-note" data-el="footNote" role="status" aria-live="polite"></p>
        <button class="wx-main" type="button" data-el="footMain"></button>
        <button class="wx-text" type="button" data-el="footAlt" hidden></button>
      </div>
    </section>
    <div data-el="layer"></div>
    <div class="wx-trouble" data-el="trouble" hidden>
      <p data-t="trouble"></p>
      <div><button class="wx-retry" type="button" data-el="retry" data-t="retry"></button><button class="wx-retry" type="button" data-el="troublePlan" data-t="plan"></button></div>
    </div>
  `;
  const $ = {};
  root.querySelectorAll('[data-el]').forEach((node) => { $[node.dataset.el] = node; });

  /* ---------- Language, sound, full screen ---------- */
  const paint = () => {
    root.querySelectorAll('[data-t]').forEach((node) => { node.textContent = t(node.dataset.t); });
    try { paintOrbitWait(); } catch (error) { /* not set up yet */ }
    if (window.__paintDevice) window.__paintDevice();
    /* a circle like the other top buttons (owner 12-18: "same size of the circle and the icon inside") */
    $.lang.textContent = ar() ? 'EN' : 'ع';
    $.lang.title = t('lang');
    $.lang.setAttribute('aria-label', t('lang'));
    $.lang.lang = ar() ? 'en' : 'ar';
    $.lang0.textContent = t('lang');
    $.lang0.lang = ar() ? 'en' : 'ar';
    $.skipBtn.innerHTML = `<span>${t('skip')}</span>`;
    $.introSkip.textContent = t('skip');
    $.introSkip.setAttribute('aria-label', t('skipIntro'));
    $.skipBtn.setAttribute('aria-label', t('skipLabel'));
    labelsLevel = -1;
    $.infoBtn.setAttribute('aria-label', t('details'));
    $.floorBtn.setAttribute('aria-label', t('floorPick'));
    $.prevBtn.setAttribute('aria-label', t('prev'));
    $.nextBtn.setAttribute('aria-label', t('next'));
    $.planBtn.setAttribute('aria-label', t('plan'));
    $.zoomIn.setAttribute('aria-label', t('zoomIn'));
    $.zoomOut.setAttribute('aria-label', t('zoomOut'));
    $.tabs.setAttribute('aria-label', t('floorPick'));
    paintSound();
    paintFull();
    paintTabs();
    paintMid();
    paintRoom();
    if (screen === 'plan') renderFoot();
    if (sheet && sheet.paint) sheet.paint();
    if (detailsOpen) fillDetails();
    $.loadText.textContent = `${t('loading')} ${num(Math.round((window.SiteLoadProgress || 0) * 100))}٪`.replace('٪', ar() ? '٪' : '%');
  };
  $.lang.addEventListener('click', () => switchLanguage());
  $.lang0.addEventListener('click', () => switchLanguage());
  const switchLanguage = () => {
    if (window.siteLanguage) window.siteLanguage.set(ar() ? 'en' : 'ar');
    paint();
    paintMoves();
  };

  const soundKey = 'site-sound';
  const muted = () => { try { return localStorage.getItem(soundKey) === 'off'; } catch (error) { return false; } };
  const paintSound = () => {
    const off = muted();
    /* Icons only, the same in every top row (owner 12-18: "remove the words, keep only the icons"; "the order of the top
       buttons changes from the outside and in"). */
    $.mute.innerHTML = off ? ICON.soundOff : ICON.soundOn;
    $.mute.setAttribute('aria-label', off ? t('unmute') : t('mute'));
    $.mute.title = off ? t('unmute') : t('mute');
    $.muteRoom.title = off ? t('unmute') : t('mute');
    $.mute.setAttribute('aria-pressed', String(off));
    $.muteRoom.innerHTML = off ? ICON.soundOff : ICON.soundOn;
    $.muteRoom.setAttribute('aria-label', off ? t('unmute') : t('mute'));
    $.muteRoom.setAttribute('aria-pressed', String(off));
  };
  const applyMute = () => { if (G()) G().muted = muted(); };
  const toggleSound = () => {
    const toggle = document.getElementById('sound-toggle');
    if (toggle) toggle.click();
    else store.set(soundKey, muted() ? 'on' : 'off');
    applyMute();
    paintSound();
  };
  $.mute.addEventListener('click', toggleSound);
  $.muteRoom.addEventListener('click', toggleSound);
  /* The moves between rooms on or off (2026-12-17, owner: "chose whether to skip the transitions and end up at the next
     stop or go through them, make that a switch"); kept for the next visit (walkthrough.js skipMoves). */
  /* Settings (owner 12-18: "a settings button, put in it the skip transitions and skip images and the speed the guide
     talks"): one gear in the top corner and in the room's top row; the moves switch moved in here. Kept for the next visit. */
  const GEAR = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>';
  const SPEEDS = [0.75, 1, 1.25, 1.5];
  const switchRow = (key, label, on) => `<button type="button" class="wx-set-row" role="switch" aria-checked="${on}" data-set="${key}"><span>${label}</span><i class="wx-switch${on ? ' is-on' : ''}"><b></b></i></button>`;
  const paintMoves = () => {
    [$.setBtn, $.setBtn2].forEach((b) => { b.innerHTML = GEAR; b.title = ar() ? 'الإعدادات' : 'Settings'; b.setAttribute('aria-label', b.title); });
    if ($.settings.hidden) return;
    const g = G();
    const w = W();
    const sp = g ? g.speed : 1;
    $.settings.innerHTML = `<h3>${ar() ? 'الإعدادات' : 'Settings'}</h3>`
      + switchRow('moves', ar() ? 'الانتقال بين الغرف' : 'Moves between rooms', !(w && w.skipMoves))
      + switchRow('pics', ar() ? 'صور الغرف أثناء الجولة' : 'Pictures in the tour', !(g && g.skipPictures))
      + `<div class="wx-set-speed"><span>${ar() ? 'سرعة المرشد' : 'Guide speed'}</span><div>${SPEEDS.map((v) => `<button type="button" data-speed="${v}" class="${Math.abs(v - sp) < 0.01 ? 'is-on' : ''}" aria-pressed="${Math.abs(v - sp) < 0.01}">${ar() ? num(v) : v}×</button>`).join('')}</div></div>`;
  };
  let setFrom = null;
  const closeSettings = () => { if ($.settings.hidden) return; $.settings.hidden = true; [$.setBtn, $.setBtn2].forEach((b) => b.setAttribute('aria-expanded', 'false')); };
  const openSettings = (from) => {
    if (!$.settings.hidden && setFrom === from) { closeSettings(); return; }
    setFrom = from;
    $.settings.hidden = false;
    from.setAttribute('aria-expanded', 'true');
    const r = from.getBoundingClientRect();
    const rtl = document.documentElement.dir === 'rtl';
    $.settings.style.top = `${Math.round(r.bottom + 8)}px`;
    $.settings.style.left = rtl ? `${Math.round(Math.max(8, r.left))}px` : '';
    $.settings.style.right = rtl ? '' : `${Math.round(Math.max(8, innerWidth - r.right))}px`;
    paintMoves();
  };
  $.setBtn.addEventListener('click', (e) => { e.stopPropagation(); openSettings($.setBtn); });
  $.setBtn2.addEventListener('click', (e) => { e.stopPropagation(); openSettings($.setBtn2); });
  $.settings.addEventListener('click', (e) => {
    e.stopPropagation();
    const row = e.target.closest('[data-set]');
    const sp = e.target.closest('[data-speed]');
    const g = G();
    const w = W();
    if (row && row.dataset.set === 'moves' && w) w.skipMoves = !w.skipMoves;
    if (row && row.dataset.set === 'pics' && g) g.skipPictures = !g.skipPictures;
    if (sp && g) g.speed = Number(sp.dataset.speed);
    paintMoves();
  });
  $.settings.addEventListener('pointerdown', (e) => e.stopPropagation());
  $.settings.addEventListener('wheel', (e) => e.stopPropagation());
  document.addEventListener('pointerdown', (e) => { if (!$.settings.hidden && !e.target.closest('.wx-gear, .wx-settings')) closeSettings(); }, true);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$.settings.hidden) { closeSettings(); e.stopPropagation(); } }, true);
  paintMoves();

  const canFull = !!(document.fullscreenEnabled || document.webkitFullscreenEnabled) && !touch;
  const isFull = () => !!(document.fullscreenElement || document.webkitFullscreenElement);
  const paintFull = () => {
    [$.full, $.full2].forEach((b) => {
      b.hidden = !canFull;
      b.innerHTML = ICON.full;
      b.title = isFull() ? t('fullOff') : t('full');
      b.setAttribute('aria-label', b.title);
    });
  };
  const toggleFull = () => {
    if (isFull()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else { const el = document.documentElement; (el.requestFullscreen || el.webkitRequestFullscreen).call(el); }
  };
  $.full.addEventListener('click', toggleFull);
  $.full2.addEventListener('click', toggleFull);
  document.addEventListener('fullscreenchange', () => { paintFull(); relayout(); });

  /* ---------- Screens ---------- */
  let screen = 'loading';
  const setScreen = (name) => {
    if (screen === name) return;
    if (screen === 'plan' && hintsSeen.planAuto) planAutoNow = false;
    screen = name;
    root.dataset.screen = name;
    try { paintPlanBar(); } catch (error) { /* set up below */ }
    html.classList.toggle('wx-plan-on', name === 'plan' || name === 'rise-plan');
    if (name !== 'room') { closeMenu(); }
    if (W()) W().waysOff = name !== 'room';
    if (name !== 'room' && name !== 'orbit') clearCaption();
    if (name === 'plan') { relayout(); renderFoot(); }
    paintMid();
    paintRoom();
    if (usingKeys) setTimeout(keepFocus, 420);
  };
  /* Keyboard users (visitor tests): when a screen changes, focus would be left on a hidden button; move it to the
     new screen's main control. Mouse and touch users are left alone (no rings appearing on their screen). */
  let usingKeys = false;
  addEventListener('keydown', (e) => { if (e.key === 'Tab') usingKeys = true; }, true);
  addEventListener('pointerdown', () => { usingKeys = false; }, true);
  const visible = (el) => !!el && el.isConnected && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const keepFocus = () => {
    const now = document.activeElement;
    if (now && now !== document.body && root.contains(now) && visible(now)) return;
    if (now && now !== document.body && !root.contains(now)) return;
    const pick = {
      facade: [$.cta], orbit: [$.midOrbit], preview: [$.previewBtn], room: [$.midRoom],
      plan: [$.foot && $.foot.querySelector('.wx-main'), $.tabs && $.tabs.querySelector('[aria-selected="true"]')],
    }[screen] || [];
    const el = pick.find(visible);
    if (el) el.focus({ preventScroll: true });
  };
  root.dataset.screen = 'loading';
  const setBar = (on) => { root.dataset.bar = on ? 'on' : 'off'; };
  setBar(true);

  /* ---------- Caption and the hint's yellow line ---------- */
  let capTimer = 0;
  let capKind = '';
  let capTarget = null;
  const clearCaption = (kind = null) => {
    if (kind && capKind !== kind) return;
    clearTimeout(capTimer);
    capKind = '';
    $.caption.hidden = true;
    $.hintLine.classList.remove('is-on');
    if (capTarget) capTarget.classList.remove('is-call');
    capTarget = null;
    paintMid();
  };
  /* kind: hint | fact | paused | rise | intro; a fact is never covered by a hint. */
  const caption = (htmlText, { ms = 0, kind = 'hint', target = null } = {}) => {
    if (kind === 'hint' && capKind === 'fact') return;
    clearTimeout(capTimer);
    if (capTarget && capTarget !== target) capTarget.classList.remove('is-call');
    capKind = kind;
    capTarget = target;
    $.caption.setAttribute('aria-live', kind === 'fact' ? 'off' : 'polite');
    $.caption.innerHTML = htmlText;
    $.caption.hidden = false;
    if (target) { target.classList.add('is-call'); requestAnimationFrame(placeLine); } else $.hintLine.classList.remove('is-on');
    if (ms) capTimer = setTimeout(() => clearCaption(kind), ms);
    paintMid();
  };
  const placeLine = () => {
    if (!capTarget || $.caption.hidden) { $.hintLine.classList.remove('is-on'); return; }
    const a = $.caption.getBoundingClientRect();
    const b = capTarget.getBoundingClientRect();
    if (!a.width || !b.width) { $.hintLine.classList.remove('is-on'); return; }
    const x1 = a.left + a.width / 2 + (b.left + b.width / 2 - (a.left + a.width / 2)) * 0.35;
    const y1 = a.bottom;
    const x2 = b.left + b.width / 2;
    const y2 = b.top + 4;
    const len = Math.hypot(x2 - x1, y2 - y1);
    const angle = Math.atan2(x1 - x2, y2 - y1);
    Object.assign($.hintLine.style, { left: `${x1 - 1}px`, top: `${y1}px`, height: `${len}px`, transform: `rotate(${angle}rad)` });
    $.hintLine.classList.add('is-on');
  };

  /* ---------- Landing page (owner 12-17: "the site starts at a landing page like before, this time with the new
     style"): the photoreal views drift and cross-fade with one fact each while the opening film loads; the Start button
     comes up once it is in. ---------- */
  $.load.style.backgroundImage = 'none';
  /* Try the phone or tablet layout on a computer (owner 12-18): opens device.html, which frames the site at that size. */
  (() => {
    const inFrame = window.SiteTouch && SiteTouch.forced;
    const now = inFrame || 'pc';
    const NAMES = { pc: ['حاسوب', 'Computer'], tablet: ['جهاز لوحي', 'Tablet'], phone: ['جوال', 'Phone'] };
    const paint = () => {
      $.deviceRow.innerHTML = ['pc', 'tablet', 'phone'].map((d) => `<button type="button" data-device="${d}" class="${d === now ? 'is-on' : ''}" aria-pressed="${d === now}">${NAMES[d][ar() ? 0 : 1]}</button>`).join('');
    };
    paint();
    window.__paintDevice = paint;
    $.deviceRow.addEventListener('click', (e) => {
      const b = e.target.closest('[data-device]');
      if (!b || b.dataset.device === now) return;
      const target = b.dataset.device === 'pc' ? 'index.html' : `device.html?d=${b.dataset.device}`;
      (window.top || window).location.href = new URL(target, location.href).href;
    });
  })();
  const SHOWS = ['landing/street.jpg', 'landing/dining.jpg', 'landing/roof.jpg'];
  const showEls = SHOWS.map((src) => { const el = document.createElement('i'); el.style.backgroundImage = `url("${src}")`; $.loadShows.append(el); return el; });
  let showAt = -1;
  let showTimer = 0;
  const nextShow = () => {
    showAt = (showAt + 1) % showEls.length;
    showEls.forEach((el, i) => el.classList.toggle('is-on', i === showAt));
    const facts = TEXT.landFacts;
    $.loadFact.textContent = facts[showAt % facts.length][ar() ? 0 : 1];
    if (!reduce) showTimer = setTimeout(nextShow, 4800);
  };
  nextShow();
  const stopShows = () => clearTimeout(showTimer);
  /* ---------- Loading ---------- */
  const paintLoad = () => {
    const p = clamp(window.SiteLoadProgress || 0, 0, 1);
    $.loadFill.style.width = `${Math.round(p * 100)}%`;
    $.loadText.textContent = ar() ? `${t('loading')} ${num(Math.round(p * 100))}٪` : `${t('loading')} ${Math.round(p * 100)}%`;
  };
  window.addEventListener('site-load', paintLoad);

  /* ---------- Where the visitor is, kept for later (board 7: room, view, the guide's moment; board 12: per floor) ---------- */
  const savedPos = {};
  const snapshot = () => {
    const w = W();
    const g = G();
    const h = H();
    if (!w || !w.room || !h) return null;
    const part = g && g.running ? g.index : (g ? g.partOfStop(w.room) : -1);
    return { stop: w.room, view: w.view, part, step: g && g.running ? g.step : 0, level: h.levelOfStop(w.room), wasRunning: !!(g && g.running), wasPaused: !!(g && g.running && g.paused), at: Date.now() };
  };
  const remember = () => {
    const s = snapshot();
    if (!s || s.level == null) return;
    savedPos[s.level] = s;
    store.set('wareef-last', { ...s, ended: false });
  };
  let tourEnded = false;
  window.addEventListener('pagehide', () => { if (screen === 'room' && !tourEnded) remember(); });

  /* ---------- The control bar's middle button ---------- */
  const orbitPaused = () => {
    const h = H();
    if (!h) return false;
    if (stillsTour.on) return stillsTour.paused;
    if (h.opening.rising) return !!openingHeld;
    return !!(h.orbitTour.on && h.orbitTour.paused);
  };
  const roomPaused = () => { const g = G(); return !g || !g.running || (g.paused && !g.resuming); };
  const paintMid = () => {
    const pausedO = orbitPaused();
    $.midOrbit.innerHTML = pausedO ? ICON.play : ICON.pause;
    $.midOrbit.setAttribute('aria-label', pausedO ? t('play') : t('pause'));
    $.midOrbit.classList.toggle('is-call', capTarget === $.midOrbit || (pausedO && capKind === 'paused'));
    const pausedR = roomPaused();
    $.midRoom.innerHTML = pausedR ? ICON.play : ICON.pause;
    $.midRoom.setAttribute('aria-label', pausedR ? t('play') : t('pause'));
    $.midRoom.classList.toggle('is-call', capTarget === $.midRoom || (pausedR && capKind === 'paused'));
    $.pausedPill.hidden = !(screen === 'room' && pausedR && capKind !== 'paused' && G() && G().running);
    $.pausedPill.textContent = t('pausedPill');
  };
  /* On a floor's plan, once its tour is running, the start button gives way to the tour's own bar (back | play/pause |
     next), as in the rooms; back on the plan with no tour running, the start button is there again (owner 12-18). */
  const paintPlanBar = () => {
    const g = G();
    const on = screen === 'plan' && !!(g && g.running) && !sheet;
    if (root.classList.contains('wx-plan-tour') !== on) { root.classList.toggle('wx-plan-tour', on); if (screen === 'plan') { try { relayout(); } catch (error) { /* not set up yet */ } } }
  };
  window.addEventListener('guide', (event) => {
    const d = event.detail || {};
    if (d.type === 'state') { paintMid(); paintPlanBar(); }
    if (d.type === 'fact') {
      if (d.text) caption(d.value ? `<b>${d.value}</b> ${d.label}` : d.label, { kind: 'fact' });
      else clearCaption('fact');
    }
    if (d.type === 'part') onPart(d.index, d.part);
    if (d.type === 'arrived') onArrived(d.index, d.part);
    if (d.type === 'part-done') onPartDone(d.index, d.part);
    if (d.type === 'end') showEnd();
  });

  /* ---------- Start: loading, the descent, the front of the house ---------- */
  let started = false;
  /* Owner 12-17: landing page first; Start plays the landing film while the guide talks, it settles, then the lift
     stops at the rest view, where the floors light under the pointer and the choices show. No orbit. */
  const begin = () => {
    if (started) return;
    started = true;
    applyMute();
    window.SiteLoadProgress = 1;
    paintLoad();
    $.load.classList.add('is-ready');
    $.playBtn.hidden = false;
  };
  let siteGo = false;
  const startSite = async () => {
    if (siteGo) return;
    siteGo = true;
    window.SiteStarted = true;
    window.dispatchEvent(new CustomEvent('site-start'));
    stopShows();
    unlockAll();
    applyMute();
    const h = H();
    const g = G();
    /* No "continue where you left off" (2026-12-17, owner: "remove the memory feature ... keep it on the side"): switched
       off, not deleted: every visit starts fresh. To bring it back, restore the two lines below (git 2017fb4) and the two
       "const saved = null" lines (savedPos[level]). */
    store.drop('wareef-last');
    const last = null;
    const fresh = false;
    if (fresh || reduce) {
      await h.opening.skip();
      toRest();
      if (fresh) welcomeBack(last);
      return;
    }
    setScreen('descent');
    const began = performance.now();
    /* The welcome starts 2.5 s into the landing film, so "on two floors and a roof annex" comes once the house is on
       screen still and its floors can light (2026-12-19, owner: "fix the timing on the highlights in the landing"). */
    let welcomed = false;
    const welcome = () => { if (welcomed || introSkipped || !g) return; welcomed = true; g.welcome(); };
    window.addEventListener('site-opening', () => setTimeout(welcome, 2500), { once: true });
    const ok = await h.opening.toFacade();
    if (introSkipped) return;
    welcome();
    if (!ok) { await h.opening.skip(); toRest(); return; }
    setScreen('facade');
    afterFacade();
    /* A brief stop at the street, then the lift (owner 12-17: "no pause at the ground, just a brief stop then rise"). */
    void began;
    await wait(600);
    if (screen !== 'facade' || introSkipped) return;
    await h.opening.rise();
    if (introSkipped) return;
    toRest();
  };
  $.playBtn.addEventListener('click', () => startSite());
  /* Skip the whole intro (owner 12-19: "add a skip to the whole intro sequence"): the landing film, the street stop and the
     rise, straight to the rest view. */
  let introSkipped = false;
  $.introSkip.addEventListener('click', async () => {
    if (introSkipped || (screen !== 'descent' && screen !== 'facade')) return;
    introSkipped = true;
    /* The guide's welcome stops with it (owner 12-19: "it doesn't skip the voice"). */
    const g = G();
    if (g && g.hush) g.hush();
    const h = H();
    await h.opening.skip();
    toRest();
  });
  /* A drag before the orbit films are in starts their download: the hint shows how far it has come. */
  window.addEventListener('site-orbit-load', (e) => {
    if (screen !== 'rest' || window.SiteOrbitLive || !window.SiteRest) return;
    const p = Math.round(clamp(e.detail || 0, 0, 0.99) * 100);
    $.restHint.textContent = ar() ? `${t('orbitLoading')} ${num(p)}٪` : `${t('orbitLoading')} ${p}%`;
  });
  /* A drag on the house before the orbit is in: the hint comes back with how far it has come (owner 12-19). */
  window.addEventListener('site-orbit-wanted', () => {
    if (screen !== 'rest' || window.SiteOrbitLive) return;
    const p = Math.round(clamp(window.SiteOrbitProgress || 0, 0, 0.99) * 100);
    $.restHint.textContent = ar() ? `${t('orbitLoading')} ${num(p)}٪` : `${t('orbitLoading')} ${p}%`;
    flashHint();
  });
  window.addEventListener('site-orbit-live', () => { if (screen === 'rest') $.restHint.textContent = t(touch ? 'restHintOrbitTouch' : 'restHintOrbit'); });
  /* Fewer things on the rest view (owner 12-18: "too many UI elements"): the hint shows for a few seconds, then fades;
     the floors are picked on the house itself (the floor buttons stay in the page for keyboards and screen readers). */
  let hintTimer = 0;
  const flashHint = () => {
    $.restHint.classList.remove('is-gone');
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => $.restHint.classList.add('is-gone'), 5000);
  };
  const paintRest = () => {
    flashHint();
    $.restHint.textContent = t(window.SiteOrbitLive ? (touch ? 'restHintOrbitTouch' : 'restHintOrbit') : (touch ? 'restHintTouch' : 'restHint'));
    $.restFloors.innerHTML = '';
    [0, 1, 2].forEach((level) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'wx-pill wx-rest-floor';
      b.textContent = floorTitle(level);
      b.addEventListener('click', () => goFloor(level));
      $.restFloors.append(b);
    });
  };
  const toRest = () => {
    if (screen === 'rest') return;
    paintRest();
    const h = H();
    if (h && h.holdRest) h.holdRest();
    setScreen('rest');
    setBar(true);
    afterFacade();
  };
  /* A floor picked at the rest view: into its plan, free (the guided tour is offered there, not started). */
  const goFloor = async (level) => {
    const h = H();
    if (!h || h.busy || h.mode !== 'building') return;
    freeFrom = true;
    /* The card laid out before the film, so the film lands exactly where the plan will sit (owner 12-18). */
    planCtx = { reason: 'free', level, touched: true, back: null };
    renderFoot();
    pv = makeView(level, relayout(true));
    pv.mix = 0;
    applyPlan();
    await h.enterFloor(level);
  };
  let freeFrom = false;
  $.guidedBtn.addEventListener('click', () => { unlockAll(); goGround(); });
  const afterFacade = () => {
    const h = H();
    /* The rest of the house (every film and picture, ~150 MB) only once the orbit film is in: started together they
       shared the connection and the wait for the 360° tour grew (owner 12-17: "the loading was shorter before"). */
    const rest = () => setTimeout(() => { try { h.keepRest(); } catch (error) { /* loading later is fine */ } }, 600);
    /* With the rest view (no orbit turn at the start) the rooms load at once; the orbit films come in behind them and
       pause while the visitor is inside (app.js), so a room never waits for the orbit. */
    if (window.SiteRest) rest();
    else if (window.SiteOrbitReady) window.SiteOrbitReady.then(rest, rest); else rest();
  };
  /* With the rest view, Start waits for the orbit film as well (owner 12-18: "make sure I wait until it's done loading at
     the start of the site"). No time limit, as the old site (owner 12-18, phone: "the site started loading the orbit when
     I'm in the resting spot, didn't we agree on making it load at the start"): the two-minute limit let Start show on a
     slow connection with the orbit still coming in behind the rest view. Only if the orbit's loading itself fails does
     Start show without it. */
  /* PERFORMANCE PHASE 01 (owner 12-19 chose "Follow the new brief"): Start waits only for what the first view needs,
     the opening film and the 3D model the floor lights use (window.SiteLiveReady), not the orbit films, which load
     behind the visit (app.js films / sharpenLater). The rule above is kept in git history (35d33ec, cb430e8). */
  const beginWhenAll = () => {
    if (!window.SiteRest || window.SiteOrbitLive) { begin(); return; }
    Promise.resolve(window.SiteLiveReady).then(begin, begin);
  };
  if (window.SiteReady) beginWhenAll(); else window.addEventListener('site-ready', beginWhenAll, { once: true });

  /* ---------- The 360 tour round the villa (boards 2 and 3) ---------- */
  let openingHeld = false;
  const stillsTour = { on: false, paused: false, progress: 0 };
  let hintedPause = false;
  const unlockAll = () => {
    const h = H();
    try { if (window.Sound && Sound.unlock) Sound.unlock(); } catch (error) { /* no sound card */ }
    try { if (h && h.unlockFilms) h.unlockFilms(); } catch (error) { /* films play anyway */ }
  };
  $.cta.addEventListener('click', () => start360());
  /* The orbit film keeps loading behind the front of the house (app.js, SiteOrbitReady); pressed before it is here, the
     button shows how far it has come and the tour starts by itself once it is ready. */
  let orbitHere = false;
  const paintOrbitWait = () => {
    if (orbitHere || !$.cta.classList.contains('is-wait')) return;
    const p = Math.round(clamp(window.SiteOrbitProgress || 0, 0, 0.99) * 100);
    $.cta.textContent = ar() ? `${t('loading')} ${num(p)}٪` : `${t('loading')} ${p}%`;
  };
  window.addEventListener('site-orbit-load', paintOrbitWait);
  const orbitWait = async () => {
    if (orbitHere || !window.SiteOrbitReady) { orbitHere = true; return; }
    if (window.SiteOrbitProgress >= 1) { orbitHere = true; return; }
    $.cta.classList.add('is-wait');
    $.cta.setAttribute('aria-busy', 'true');
    paintOrbitWait();
    await window.SiteOrbitReady.catch(() => {});
    orbitHere = true;
    $.cta.classList.remove('is-wait');
    $.cta.removeAttribute('aria-busy');
    $.cta.textContent = t('tour360');
  };
  let ctaWaiting = false;
  const start360 = async () => {
    if (screen !== 'facade' || ctaWaiting) return;
    unlockAll();
    if (!orbitHere) { ctaWaiting = true; await orbitWait(); ctaWaiting = false; if (screen !== 'facade') return; }
    applyMute();
    setScreen('orbit');
    setBar(true);
    const h = H();
    const g = G();
    if (g) g.welcome();
    if (!hintedPause) {
      hintedPause = true;
      setTimeout(() => { if (screen === 'orbit' && !orbitPaused()) void 0; }, 700);
    }
    if (reduce) { await runStills(); return; }
    await h.opening.rise();
    if (screen !== 'orbit') return;
    h.orbitTour.start(1.5);
    if (openingHeld) h.orbitTour.pause(true);
    openingHeld = false;
  };
  /* Reduced motion (board 12): still views round the house, each faded in, instead of the long turn. */
  const runStills = async () => {
    const h = H();
    stillsTour.on = true;
    await h.opening.skip();
    const angles = [5.4, 14, 22.5, 31, 39.5, 48];
    for (let i = 0; i < angles.length; i += 1) {
      while (stillsTour.paused) await wait(120);
      if (screen !== 'orbit') { stillsTour.on = false; return; }
      $.fader.classList.add('is-on');
      await wait(260);
      h.orbitTour.showAngle(angles[i]);
      await wait(200);
      $.fader.classList.remove('is-on');
      stillsTour.progress = (i + 1) / (angles.length + 1);
      await wait(2600);
    }
    $.fader.classList.add('is-on');
    await wait(260);
    h.orbitTour.showAngle(0);
    await wait(200);
    $.fader.classList.remove('is-on');
    stillsTour.on = false;
    stillsTour.progress = 1;
    showPreview();
  };
  const toggleOrbit = () => {
    const h = H();
    const g = G();
    const pause = !orbitPaused();
    if (stillsTour.on) stillsTour.paused = pause;
    else if (h.opening.rising) { openingHeld = pause; h.opening.pause(pause); }
    else if (h.orbitTour.on) h.orbitTour.pause(pause);
    else return;
    if (g) { if (pause) g.pause(); else g.resume(); }
    if (pause) pausedTip( { ms: 4000, kind: 'paused', target: $.midOrbit });
    else clearCaption('paused');
    if (capKind === 'hint' && capTarget === $.midOrbit) clearCaption('hint');
    paintMid();
  };
  $.midOrbit.addEventListener('click', toggleOrbit);
  /* Skip (visitor tests, 2026-12-17: the 35 s tour could only be paused): straight to the ground floor's plan. */
  const skipToPlan = async () => {
    if (screen !== 'orbit' && screen !== 'preview') return;
    const h = H();
    stillsTour.on = false;
    if (h.opening.rising) await h.opening.skip();
    else if (h.orbitTour.on) h.orbitTour.stop();
    openingHeld = false;
    clearCaption();
    goGround();
  };
  $.skipBtn.addEventListener('click', () => { unlockAll(); skipToPlan(); });
  window.addEventListener('orbit-drag', () => {
    if (screen !== 'orbit') return;
    const g = G();
    if (g && !g.paused) g.pause();
    if (capKind !== 'paused') pausedTip( { ms: 4000, kind: 'paused', target: $.midOrbit });
    paintMid();
  });
  window.addEventListener('site-orbit-done', () => { if (screen === 'orbit') showPreview(); });

  /* Back at the front: the ground floor preview starts by itself (board 3). */
  let previewTimer = 0;
  const PREVIEW_MS = 6000;
  const showPreview = () => {
    setScreen('preview');
    const t0 = performance.now();
    cancelAnimationFrame(previewTimer);
    const step = () => {
      if (screen !== 'preview') return;
      const k = (performance.now() - t0) / PREVIEW_MS;
      $.previewFill.style.width = `${Math.min(100, k * 100)}%`;
      if (k >= 1) { goGround(); return; }
      previewTimer = requestAnimationFrame(step);
    };
    previewTimer = requestAnimationFrame(step);
  };
  $.previewBtn.addEventListener('click', () => { unlockAll(); goGround(); });

  /* The camera rises over the ground floor and the plan settles into its card (boards 3 and 4). */
  let rising = false;
  /* A floor picked on the orbit (app.js 'orbit-floor'): the same rise into that floor's plan. */
  window.addEventListener('orbit-floor', (event) => { if (screen === 'rest') { unlockAll(); goFloor(event.detail || 0); return; } if (screen === 'orbit' || screen === 'facade' || screen === 'preview') { unlockAll(); goGround(event.detail || 0); } });
  const goGround = async (level = 0) => {
    if (rising || screen === 'rise' || screen === 'plan') return;
    rising = true;
    cancelAnimationFrame(previewTimer);
    const h = H();
    const g = G();
    h.orbitTour.stop();
    setScreen('rise');
    $.riseTitle.textContent = floorTitle(level);
    setBar(false);
    /* no caption here (owner 12-18: remove the line that says what the camera does) */
    planCtx = { reason: 'guide', level, touched: false, back: null };
    userPlan = true;
    renderFoot();
    const box = relayout(true);
    pv = makeView(level, box);
    pv.mix = 0;
    applyPlan();
    const line = g ? g.comeWithMe() : null;
    for (let i = 0; i < 40 && (h.busy || h.mode !== 'building'); i += 1) await wait(100);
    await h.enterFloor(level);
    userPlan = false;
    if (h.mode !== 'floor') { rising = false; setBar(true); clearCaption('rise'); return; }
    clearCaption('rise');
    setScreen('plan');
    setBar(true);
    await tweenView({ mix: 1 }, reduce ? 0 : 950, easeInOut);
    rising = false;
    if (line) await Promise.race([line, wait(3500)]);
    if (screen === 'plan' && planCtx.reason === 'guide' && !planCtx.touched && g && !g.running) g.start(level ? Math.max(0, g.firstOfFloor(level)) : 0);
  };

  /* ---------- The plan card (boards 4, 7, 8) ---------- */
  let pv = null;
  let planCtx = { reason: 'guide', level: 0, touched: false, back: null };
  let userPlan = false;
  let switching = false;
  let focusStop = null;
  const planSize = () => (H() && H().planImageSize ? H().planImageSize() : { w: 1600, h: 900 });
  const boundsCache = {};
  const boundsOf = (level) => {
    if (boundsCache[level]) return boundsCache[level];
    const plans = H() && H().plans;
    const f = plans && plans.floors.find((x) => x.level === level);
    let x0 = 1; let y0 = 1; let x1 = 0; let y1 = 0;
    ((f && f.rooms) || []).forEach((room) => (room.outline || []).forEach(([u, v]) => { x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); }));
    if (x1 <= x0 || y1 <= y0) { x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
    const px = 0.012;
    const py = 0.02;
    boundsCache[level] = { x0: Math.max(0, x0 - px), y0: Math.max(0, y0 - py), x1: Math.min(1, x1 + px), y1: Math.min(1, y1 + py) };
    return boundsCache[level];
  };
  const stageRect = () => { const s = document.getElementById('stage'); return s ? s.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight }; };
  /* The card's box on the screen, the tabs above it and the buttons below (beside it on a short wide screen). */
  let cardBox = null;
  let lastPad = null;
  /* the middle of the part of the card the plan is fitted into (the card less the floating tabs and buttons) */
  const fitMid = (v) => { const pt = (v.pad && v.pad.t) || 0; const pb = (v.pad && v.pad.b) || 0; return [v.box.x + v.box.w / 2, v.box.y + pt + (v.box.h - pt - pb) / 2, Math.max(60, v.box.h - pt - pb)]; };
  let sideLayout = false;
  let planRot = 0;
  const relayout = (force = false) => {
    if (screen !== 'plan' && screen !== 'rise' && !force) return cardBox;
    const vw = innerWidth;
    const vh = innerHeight;
    const cs = getComputedStyle(root);
    const safeT = parseFloat(cs.getPropertyValue('--safe-t')) || 0;
    const safeB = parseFloat(cs.getPropertyValue('--safe-b')) || 0;
    const safeL = parseFloat(cs.getPropertyValue('--safe-l')) || 0;
    const safeR = parseFloat(cs.getPropertyValue('--safe-r')) || 0;
    /* A computer (2026-12-17, owner: "make them fill the screen more, i dont want all that side bar on the desktop"):
       the card fills the screen and the tabs and buttons float over its top and bottom. */
    const fill = !touch && matchMedia('(hover: hover) and (pointer: fine)').matches && vw >= 820;
    sideLayout = !fill && vw >= vh * 1.3 && vh < 620;
    $.plan.classList.toggle('is-side', sideLayout);
    $.plan.classList.toggle('is-fill', fill);
    let pad = null;
    const gap = sideLayout ? 12 : 14;
    let box;
    let refH = 0;
    const head = $.planHead;
    const foot = $.foot;
    if (sideLayout) {
      const colW = Math.min(320, Math.max(250, vw * 0.3));
      const start = ar() ? vw - safeR - 12 - colW : safeL + 12;
      Object.assign(head.style, { left: `${start}px`, right: 'auto', width: `${colW}px`, insetInline: 'auto' });
      Object.assign(foot.style, { left: `${start}px`, right: 'auto', width: `${colW}px`, insetInline: 'auto', bottom: '0px' });
      const x = ar() ? safeL + 12 : start + colW + 12;
      box = { x, y: safeT + 12, w: vw - colW - safeL - safeR - 36, h: vh - safeT - safeB - 24 };
    } else if (fill) {
      ['left', 'right', 'width', 'insetInline', 'bottom'].forEach((k) => { head.style[k] = ''; foot.style[k] = ''; });
      box = { x: safeL + 10, y: safeT + 10, w: vw - safeL - safeR - 20, h: vh - safeT - safeB - 20 };
      const footTop = foot.getBoundingClientRect().top || (vh - 120);
      pad = { t: Math.max(0, head.getBoundingClientRect().bottom - box.y + 6), b: Math.max(0, box.y + box.h - footTop + 4) };
      refH = Math.max(120, box.h - pad.t - pad.b);
    } else {
      ['left', 'right', 'width', 'insetInline', 'bottom'].forEach((k) => { head.style[k] = ''; foot.style[k] = ''; });
      const top = head.getBoundingClientRect().bottom + gap;
      let footH = foot.getBoundingClientRect().height || 120;
      /* the guide's bar and its captions sit under the card while the floor's tour runs (owner 12-19 "ui overlap") */
      if (root.classList.contains('wx-plan-tour')) footH = Math.max(footH, 178);
      const bottom = vh - footH - gap;
      const maxW = Math.min(vw - safeL - safeR - 24, 1400);
      const w = maxW;
      box = { x: (vw - w) / 2, y: top, w, h: Math.max(120, bottom - top) };
      /* The turn is chosen with a fixed foot height, so it does not flip when the foot grows into a sheet
         (tablet test: the first floor lay sideways on an upright tablet because its foot was taller). */
      refH = Math.max(120, vh - 150 - gap - top);
    }
    box.r = 28;
    /* Phones and tablets (owner 12-19: "the ui overlaps and i cant see the whole floor"): the card keeps a top strip for
       Outside the house and where you are, and a bottom strip for Whole plan and the zoom, so nothing sits on the plan. */
    const hb = $.houseBtn;
    if (!fill) {
      pad = { t: 54, b: 54 };
      Object.assign(hb.style, { top: `${box.y + 8}px`, bottom: 'auto', left: ar() ? 'auto' : `${box.x + 10}px`, right: ar() ? `${vw - box.x - box.w + 10}px` : 'auto' });
    } else ['top', 'bottom', 'left', 'right'].forEach((k) => { hb.style[k] = ''; });
    root.classList.toggle('wx-cardpad', !fill);
    root.classList.toggle('wx-side', sideLayout);
    if (sideLayout) {
      const colW = Math.min(320, Math.max(250, vw * 0.3));
      root.style.setProperty('--col-l', `${ar() ? vw - safeR - 12 - colW : safeL + 12}px`);
      root.style.setProperty('--col-w', `${colW}px`);
    }
    cardBox = box;
    lastPad = pad;
    [$.card, $.hit, $.cardUi].forEach((node) => Object.assign(node.style, { left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }));
    /* The plan turned upright when that shows it larger (a screen held upright). */
    const b = boundsOf(0);
    const S = planSize();
    const bw = (b.x1 - b.x0) * S.w;
    const bh = (b.y1 - b.y0) * S.h;
    const boxH = refH || box.h;
    const flat = Math.min(box.w / bw, boxH / bh);
    const turned = Math.min(box.w / bh, boxH / bw);
    planRot = turned > flat * 1.08 ? Math.PI / 2 : 0;
    if (pv) {
      const st = stageRect();
      pv.box = { x: box.x - st.left, y: box.y - st.top, w: box.w, h: box.h, r: box.r };
      pv.rot = planRot;
      pv.pad = pad;
      clampPan(pv);
      applyPlan();
    }
    $.marks.style.clipPath = `inset(${box.y}px ${vw - box.x - box.w}px ${vh - box.y - box.h}px ${box.x}px round ${box.r}px)`;
    return box;
  };
  const cardPad = () => (lastPad ? { ...lastPad } : null);
  const makeView = (level, box = cardBox || relayout(true)) => {
    const st = stageRect();
    const v = { level, box: { x: box.x - st.left, y: box.y - st.top, w: box.w, h: box.h, r: box.r || 28 }, bounds: { ...boundsOf(level) }, zoom: 1, panX: 0, panY: 0, mix: 1, rot: planRot, pad: cardPad() };
    v.zoom = baseZoom(v);
    return v;
  };
  /* A phone held upright (owner 12-18: "look again at the reference PDF, notice the use of the side bars"): the boards'
     plan fills the card's width with no bars beside it, so the plan opens zoomed to the card's width (the tall floor
     can be dragged up and down); "Whole plan" still shows all of it. */
  const baseZoom = (v) => {
    /* Owner 12-18 after trying it: "I want to see the whole plan on one screen": the plan opens whole again. */
    if (true) return 1;
    try { const at = placeOf({ ...v, zoom: 1, panX: 0, panY: 0 }); const k = (v.box.w * 0.98) / Math.max(1, at.ew); return Number.isFinite(k) ? clamp(k, 1, 1.5) : 1; } catch (error) { return 1; }
  };
  const homeZoom = () => (pv ? baseZoom(pv) : 1);
  const applyPlan = () => { const h = H(); if (h && pv) h.setPlanView({ ...pv, box: { ...pv.box }, bounds: { ...pv.bounds } }); };
  /* The engine's own placing (app.js cardPlanPlace), repeated here to aim the zoom. */
  const placeOf = (v) => {
    const S = planSize();
    const b = v.bounds;
    const bw = (b.x1 - b.x0) * S.w;
    const bh = (b.y1 - b.y0) * S.h;
    const rot = v.rot || 0;
    const quarter = Math.abs(Math.sin(rot)) > 0.5;
    const [mx0, my0, fh] = fitMid(v);
    const fit = quarter ? Math.min(v.box.w / bh, fh / bw) : Math.min(v.box.w / bw, fh / bh);
    const scale = fit * (v.zoom || 1);
    const w = S.w * scale;
    const h = S.h * scale;
    const cx = mx0 + (v.panX || 0);
    const cy = my0 + (v.panY || 0);
    const dx = ((b.x0 + b.x1) / 2 - 0.5) * w;
    const dy = ((b.y0 + b.y1) / 2 - 0.5) * h;
    const c = Math.cos(rot);
    const s = Math.sin(rot);
    const mx = cx - (dx * c - dy * s);
    const my = cy - (dx * s + dy * c);
    return { x: mx - w / 2, y: my - h / 2, w, h, rot, scale, fit, ew: (quarter ? bh : bw) * scale, eh: (quarter ? bw : bh) * scale };
  };
  const uvToStage = (v, [u, p]) => {
    const at = placeOf(v);
    const x = at.x + u * at.w;
    const y = at.y + p * at.h;
    if (!at.rot) return [x, y];
    const cx = at.x + at.w / 2;
    const cy = at.y + at.h / 2;
    const c = Math.cos(at.rot);
    const s = Math.sin(at.rot);
    return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c];
  };
  const ZOOM_MAX = 3.2;
  const clampPan = (v) => {
    v.zoom = clamp(v.zoom, 1, ZOOM_MAX);
    const at = placeOf(v);
    const mx = at.ew > v.box.w ? (at.ew - v.box.w) / 2 + 18 : 0;
    const my = at.eh > v.box.h ? (at.eh - v.box.h) / 2 + 18 : 0;
    v.panX = clamp(v.panX, -mx, mx);
    v.panY = clamp(v.panY, -my, my);
  };
  /* Zoom about a point of the stage (a pinch's middle, the mouse, or the card's centre). */
  const zoomAt = (v, factor, fx, fy) => {
    const z0 = v.zoom;
    const z1 = clamp(z0 * factor, 1, ZOOM_MAX);
    const [cx, cy] = fitMid(v);
    const qx = fx - cx - v.panX;
    const qy = fy - cy - v.panY;
    v.panX = fx - cx - qx * (z1 / z0);
    v.panY = fy - cy - qy * (z1 / z0);
    v.zoom = z1;
    clampPan(v);
  };
  /* A view that puts a plan point in the middle of the card at a zoom. */
  const centredOn = (v, uv, zoom) => {
    const probe = { ...v, zoom, panX: 0, panY: 0 };
    const [x, y] = uvToStage(probe, uv);
    const [mx, my] = fitMid(v);
    probe.panX = mx - x;
    probe.panY = my - y;
    clampPan(probe);
    return probe;
  };
  let tweenId = 0;
  const tweenView = (target, ms, ease = easeInOut) => new Promise((done) => {
    if (!pv) { done(); return; }
    const id = (tweenId += 1);
    const from = { zoom: pv.zoom, panX: pv.panX, panY: pv.panY, mix: pv.mix == null ? 1 : pv.mix, bounds: { ...pv.bounds } };
    const to = { zoom: target.zoom ?? from.zoom, panX: target.panX ?? from.panX, panY: target.panY ?? from.panY, mix: target.mix ?? from.mix, bounds: target.bounds || from.bounds };
    if (!ms) { Object.assign(pv, to, { bounds: { ...to.bounds } }); applyPlan(); done(); return; }
    const t0 = performance.now();
    const step = () => {
      if (id !== tweenId || !pv) { done(); return; }
      const k = clamp((performance.now() - t0) / ms, 0, 1);
      const e = ease(k);
      pv.zoom = from.zoom + (to.zoom - from.zoom) * e;
      pv.panX = from.panX + (to.panX - from.panX) * e;
      pv.panY = from.panY + (to.panY - from.panY) * e;
      pv.mix = from.mix + (to.mix - from.mix) * e;
      ['x0', 'y0', 'x1', 'y1'].forEach((key) => { pv.bounds[key] = from.bounds[key] + (to.bounds[key] - from.bounds[key]) * e; });
      applyPlan();
      if (k < 1) requestAnimationFrame(step); else done();
    };
    requestAnimationFrame(step);
  });

  /* World place of a stop on its floor's plan picture (fitted from content.js rooms against plans.json outlines). */
  const PLAN_MAP = { 0: [0.03225, 0.5019, -0.0573, 0.5568], 1: [0.03692, 0.573, -0.0656, 0.5642], 2: [0.0398, 0.5384, -0.0708, 0.5694] };
  const stopUV = (key) => {
    const h = H();
    const stop = h && h.tour && h.tour.rooms[key];
    const level = h ? h.levelOfStop(key) : null;
    if (!stop || level == null) return null;
    const m = PLAN_MAP[level];
    const [x, , z] = stop.eye || [0, 0, 0];
    let uv = [m[0] * z + m[1], m[2] * x + m[3]];
    if (!(uv[0] > 0.02 && uv[0] < 0.98 && uv[1] > 0.02 && uv[1] < 0.98)) {
      const f = h.plans.floors.find((item) => item.level === level);
      const room = f && f.rooms.find((r) => r.stop === key || (key === 'outside' && r.name === 'Parking Court'));
      if (room && room.button) uv = room.button.slice();
      else uv = [clamp(uv[0], 0.04, 0.96), clamp(uv[1], 0.04, 0.96)];
    }
    return { uv, level, m };
  };
  /* The dot and its view cone (board 7), or the start ring (board 8). */
  const paintMarks = () => {
    const h = H();
    /* The room buttons come in WITH the plan (owner 12-18: "fix the timing on the icons in the plans"): the plan no
       longer moves while the card settles, so they fade in as it settles instead of popping in after it. */
    const show = screen === 'plan' && pv && h && h.mode === 'floor';
    /* style written only when it changes (PERFORMANCE PHASE 01: rewritten every frame, each forcing the layout read below) */
    const put = (el, prop, v) => { if (el.style[prop] !== v) el.style[prop] = v; };
    if (!show) { put($.marks, 'display', 'none'); if (!$.markLabel.hidden) $.markLabel.hidden = true; put($.labels, 'display', 'none'); return; }
    const fadeIn = pv.mix == null ? 1 : clamp(pv.mix / 0.6, 0, 1);
    put($.marks, 'display', '');
    put($.labels, 'display', '');
    put($.marks, 'opacity', fadeIn >= 1 ? '' : String(fadeIn));
    put($.labels, 'opacity', fadeIn >= 1 ? '' : String(fadeIn));
    const level = h.planLevel;
    const st = stageRect();
    paintLabels(level, st);
    let dotKey = null;
    let ringKey = null;
    let label = '';
    if (focusStop && h.levelOfStop(focusStop) === level) ringKey = focusStop;
    else if (planCtx.back && planCtx.back.level === level && planCtx.reason === 'where') dotKey = planCtx.back.stop;
    else {
      const saved = null; /* no remembered place (owner 12-17) */
      const g = G();
      const first = g ? g.PARTS[g.firstOfFloor(level, { skipPlan: true })] : null;
      ringKey = saved ? saved.stop : first && first.stop;
      label = saved ? roomName(saved.stop) : t('startMark');
    }
    const at = (key) => { const s = stopUV(key); if (!s) return null; const [x, y] = h.planToStage(s.uv); return { x: x + st.left, y: y + st.top, s }; };
    if (dotKey) {
      const p = at(dotKey);
      if (!p) { $.marks.style.display = 'none'; return; }
      const view = planCtx.back.view || { yaw: 0, fov: 62 };
      const yaw = (view.yaw * Math.PI) / 180;
      const { m } = p.s;
      const ahead = [p.s.uv[0] + m[0] * Math.cos(yaw) * 2, p.s.uv[1] + m[2] * Math.sin(yaw) * 2];
      const [ax, ay] = h.planToStage(ahead);
      const dir = Math.atan2(ay + st.top - p.y, ax + st.left - p.x);
      const aspect = planCtx.back.aspect || innerWidth / innerHeight;
      const half = Math.min(1.1, Math.atan(Math.tan(((view.fov || 62) * Math.PI) / 360) * aspect));
      const len = clamp(46 * Math.sqrt(pv.zoom || 1) + 26, 60, 120);
      const a1 = dir - half;
      const a2 = dir + half;
      $.cone.setAttribute('d', `M${p.x},${p.y} L${p.x + Math.cos(a1) * len},${p.y + Math.sin(a1) * len} A${len},${len} 0 0 1 ${p.x + Math.cos(a2) * len},${p.y + Math.sin(a2) * len} Z`);
      $.cone.style.display = '';
      $.dot.setAttribute('cx', p.x); $.dot.setAttribute('cy', p.y); $.dot.style.display = '';
      $.ring.style.display = 'none';
      $.markLabel.hidden = true;
    } else if (ringKey) {
      const p = at(ringKey);
      if (!p) { $.marks.style.display = 'none'; return; }
      $.cone.style.display = 'none';
      $.dot.setAttribute('cx', p.x); $.dot.setAttribute('cy', p.y); $.dot.style.display = '';
      $.ring.setAttribute('cx', p.x); $.ring.setAttribute('cy', p.y); $.ring.style.display = '';
      const showLabel = !!label && !focusStop;
      $.markLabel.hidden = !showLabel;
      if (showLabel) {
        $.markLabel.textContent = label;
        const r = $.markLabel.getBoundingClientRect();
        const lx = clamp(p.x - r.width / 2, cardBox.x + 8, cardBox.x + cardBox.w - r.width - 8);
        const ly = p.y - 22 - r.height < cardBox.y + 8 ? p.y + 22 : p.y - 22 - r.height;
        Object.assign($.markLabel.style, { left: `${lx}px`, top: `${ly}px` });
      }
    } else {
      $.marks.style.display = 'none';
      $.markLabel.hidden = true;
    }
  };

  /* Room names on the plan (visitor tests, 2026-12-17: "no room names, I can't find the kitchen"): every room with a
     stop is a button that takes the tour there; the other rooms are named when the plan is large or zoomed in. */
  let labelsLevel = -1;
  let labelItems = [];
  let labelsWidth = 0;
  /* the front court is the 'outside' stop: named and reachable from the ground floor plan (owner 12-17) */
  const NOT_LABELLED = ['Guard Room', 'Guard Bath'];
  const buildLabels = (level) => {
    labelsLevel = level;
    labelItems.forEach((i) => { i.w = 0; });
    $.labels.innerHTML = '';
    const h = H();
    const f = h && h.plans && h.plans.floors.find((x) => x.level === level);
    const tr = (text) => (ar() && window.siteLanguage ? window.siteLanguage.tr(text) : text);
    labelItems = ((f && f.rooms) || []).filter((r) => r.button && r.stop && ROOMS[r.stop] && !NOT_LABELLED.includes(r.name)).map((room) => {
      const go = !!(room.stop && ROOMS[room.stop]);
      const el = document.createElement(go ? 'button' : 'span');
      el.className = `wx-label${go ? ' is-go' : ''}`;
      el.textContent = go ? roomName(room.stop) : num(tr(room.name));
      const item = { el, uv: room.button, go, stop: room.stop };
      if (go) {
        el.type = 'button';
        el.setAttribute('aria-label', t('goRoom', roomName(room.stop)));
        /* phones: a dot; the first tap opens its little window, the second (or the window) goes in */
        el.addEventListener('click', () => { if (popItem !== item) openPop(item); else goToRoom(room.stop); });
      } else el.setAttribute('aria-hidden', 'true');
      $.labels.append(el);
      return item;
    });
    closePop();
  };
  /* Phones (owner 12-18: "too cramped, make them dots with the pop up windows like before"): the plan's room buttons are
     dots; a tapped dot opens a small window with the room's name and "Go in" over it. */
  const dotLabels = () => document.documentElement.classList.contains('small');
  let popItem = null;
  const pop = document.createElement('div');
  pop.className = 'wx-dotpop';
  pop.hidden = true;
  pop.addEventListener('click', (e) => { e.stopPropagation(); if (popItem) { const stop = popItem.stop; closePop(); goToRoom(stop); } });
  const openPop = (item) => {
    popItem = item;
    labelItems.forEach((i) => i.el.classList.toggle('is-picked', i === item));
    const size = sizeOf(item.stop);
    const sizeLine = size ? `${t('metres', fmt(size.small), fmt(size.big))}${ar() ? '، ' : ' · '}${t('about', num(size.area))}` : '';
    pop.innerHTML = `<b>${roomName(item.stop)}</b>${sizeLine ? `<small>${sizeLine}</small>` : ''}<span class="wx-dotpop-go">${ar() ? 'ادخل الغرفة' : 'Go in'}</span>`;
    pop.style.visibility = 'hidden';
    pop.hidden = false;
    if (!pop.parentNode) $.labels.append(pop);
    const h = H();
    if (h) paintLabels(h.planLevel, stageRect());
    pop.style.visibility = '';
    pop.style.animation = 'none'; void pop.offsetWidth; pop.style.animation = '';
  };
  const closePop = () => { popItem = null; pop.hidden = true; labelItems.forEach((i) => i.el.classList.remove('is-picked')); };
  document.addEventListener('pointerdown', (e) => { if (popItem && !e.target.closest('.wx-dotpop, .wx-label') && e.target !== $.hit) closePop(); }, true);
  /* Outside the house sits in the card's empty space (owner 12-19): sideways, at the top of the side column; upright,
     in the wider margin beside the plan; in the card's top strip only when neither has room. */
  const placeHouse = (st) => {
    const hb = $.houseBtn;
    if (!cardBox || !pv || !root.classList.contains('wx-cardpad')) { hb.classList.remove('is-gutter'); return; }
    let spot = null;
    if (sideLayout) {
      const hr = $.planHead.getBoundingClientRect();
      spot = { x: hr.left + hr.width / 2, y: hr.bottom + 14, w: hr.width - 16, top: true };
    } else {
      const at = placeOf(pv);
      const mid = fitMid(pv)[0] + (pv.panX || 0) + st.left;
      const gR = cardBox.x + cardBox.w - (mid + at.ew / 2);
      const gL = (mid - at.ew / 2) - cardBox.x;
      const g = Math.max(gR, gL);
      const pt = (pv.pad && pv.pad.t) || 0;
      if (g >= 62 && (pv.zoom || 1) <= 1.01) spot = { x: gR >= gL ? cardBox.x + cardBox.w - gR / 2 : cardBox.x + gL / 2, y: cardBox.y + pt + 4, w: g - 10 };
    }
    hb.classList.toggle('is-gutter', !!spot && !sideLayout);
    hb.classList.toggle('is-col', !!spot && sideLayout);
    if (!spot) {
      Object.assign(hb.style, { top: `${cardBox.y + 8}px`, bottom: 'auto', left: ar() ? 'auto' : `${cardBox.x + 10}px`, right: ar() ? `${innerWidth - cardBox.x - cardBox.w + 10}px` : 'auto', maxWidth: '' });
      return;
    }
    Object.assign(hb.style, { left: `${spot.x}px`, right: 'auto', top: `${spot.y}px`, bottom: 'auto', maxWidth: `${Math.max(56, spot.w)}px` });
  };
  const paintLabels = (level, st) => {
    const h = H();
    placeHouse(st);
    if (labelsLevel !== level) buildLabels(level);
    if (labelsWidth !== innerWidth) { labelsWidth = innerWidth; labelItems.forEach((i) => { i.w = 0; }); }
    /* Names never sit on each other: rooms the tour stops in are placed first, and a name that would cover one
       already placed moves a little up or down, or is left out if there is no room for it. */
    /* The dot, the start ring with its label and the "you are here" pill keep their place too. */
    const placed = [$.markLabel, $.here, $.ring, $.dot, $.foot.classList.contains('is-sheet') ? $.foot : $.footMain, $.tabs].filter((el) => el && !el.hidden && el.getClientRects().length).map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height };
    }).filter((r) => r.w > 0);
    const dot = planCtx.back && planCtx.back.level === level ? planCtx.back.stop : null;
    labelItems.slice().sort((a, b) => b.go - a.go).forEach((item) => {
      const [x, y] = h.planToStage(item.uv);
      const px = x + st.left;
      let py = y + st.top;
      const inside = cardBox && px > cardBox.x + 10 && px < cardBox.x + cardBox.w - 10 && py > cardBox.y + 10 && py < cardBox.y + cardBox.h - 10;
      let on = inside && !focusStop && dot !== item.stop;
      if (on) {
        if (!item.w) { item.el.style.display = ''; item.w = item.el.offsetWidth; item.h = item.el.offsetHeight; }
        const gap = 4;
        const hits = (cy) => placed.some((r) => Math.abs(r.x - px) * 2 < r.w + item.w + gap && Math.abs(r.y - cy) * 2 < r.h + item.h + gap);
        const tries = [0, item.h * 0.6, -item.h * 0.6, item.h * 1.1, -item.h * 1.1].map((d) => py + d);
        const free = tries.find((cy) => !hits(cy) && cy > cardBox.y + item.h / 2 && cy < cardBox.y + cardBox.h - item.h / 2);
        if (free === undefined) on = false;
        else { py = free; placed.push({ x: px, y: py, w: item.w, h: item.h }); }
      }
      item.el.style.display = on ? '' : 'none';
      if (on) item.el.style.transform = `translate(${px}px, ${py}px) translate(-50%, -50%)`;
      if (item === popItem) {
        if (!on) closePop();
        else {
          /* In the card's empty space beside the plan when there is room for it, the right side first (owner 12-19:
             "make the window appear in the dead area on the right"); otherwise just above the room. */
          let side = null;
          if (sideLayout) {
            /* sideways phone: the empty side column between the floor tabs and the start button */
            const hr = $.planHead.getBoundingClientRect();
            const fr = ([$.footNote, $.footMain].map((el) => el && el.getBoundingClientRect()).find((r) => r && r.height > 0)) || { top: innerHeight, height: 1 };
            const hbr = $.houseBtn.classList.contains('is-col') ? $.houseBtn.getBoundingClientRect() : null;
            const top = (hbr && hbr.height ? hbr.bottom : hr.bottom) + 8;
            const bottom = (fr.height ? fr.top : innerHeight) - 8;
            if (bottom - top > 80) side = { x: hr.left + hr.width / 2, w: hr.width - 16, top, bottom };
          }
          if (!side && cardBox && pv) {
            const at = placeOf(pv);
            const mid = fitMid(pv)[0] + (pv.panX || 0) + st.left;
            const left = mid - at.ew / 2;
            const right = mid + at.ew / 2;
            const gR = cardBox.x + cardBox.w - right;
            const gL = left - cardBox.x;
            if (gR >= 132) side = { x: right + gR / 2, w: gR - 16 };
            else if (gL >= 132) side = { x: cardBox.x + gL / 2, w: gL - 16 };
          }
          pop.style.maxWidth = side ? `${Math.min(220, side.w)}px` : '';
          pop.style.minWidth = side ? `${Math.min(170, side.w)}px` : '';
          pop.classList.toggle('is-side', !!side);
          const pw = pop.offsetWidth || 160;
          const ph = pop.offsetHeight || 90;
          if (side) {
            const pad = (pv && pv.pad) || { t: 0, b: 0 };
            const y = side.top != null ? (side.top + side.bottom) / 2 : clamp(py, cardBox.y + (pad.t || 0) + ph / 2 + 6, cardBox.y + cardBox.h - (pad.b || 0) - ph / 2 - 6);
            pop.style.transform = `translate(${side.x}px, ${y}px) translate(-50%, -50%)`;
          } else {
            const x = clamp(px, (cardBox ? cardBox.x : 0) + pw / 2 + 6, (cardBox ? cardBox.x + cardBox.w : innerWidth) - pw / 2 - 6);
            pop.style.transform = `translate(${x}px, ${py - 22}px) translate(-50%, -100%)`;
          }
        }
      }
    });
  };
  /* A room picked on the plan: straight in, the guide stays quiet (owner 12-18: "make the guide only autostart during
     the guided walkthrough"); during a guided run on its own plan, the guide takes the tour there as before. */
  const goToRoom = (stop) => act(async () => {
    const g = G();
    const h = H();
    if (!g || !h) return;
    closeAll();
    const guided = planCtx.reason === 'guide' && g.running;
    planCtx.back = null;
    if (guided) {
      const index = g.partOfStop(stop);
      if (index < 0) return;
      g.start(index);
      await wait(50);
      return;
    }
    if (g.running) g.stop();
    await untilFree();
    await drawIn(stop);
    await h.enterTour(stop);
    focusStop = null;
    paintMid();
  });

  /* Tabs */
  const paintTabs = () => {
    const h = H();
    const level = h && h.planLevel != null ? h.planLevel : (pv ? pv.level : 0);
    if (!$.tabs.children.length) {
      [0, 1, 2].forEach((lv) => {
        const b = Object.assign(document.createElement('button'), { type: 'button' });
        b.setAttribute('role', 'tab');
        b.dataset.level = lv;
        b.addEventListener('click', () => pickTab(lv));
        $.tabs.append(b);
      });
    }
    [...$.tabs.children].forEach((b) => {
      const lv = Number(b.dataset.level);
      b.textContent = floorShort(lv);
      b.setAttribute('aria-selected', String(lv === level));
      b.tabIndex = lv === level ? 0 : -1;
    });
    $.planLabel.textContent = t('planOf', level);
  };
  $.tabs.addEventListener('keydown', (event) => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const h = H();
    const by = (event.key === 'ArrowLeft') === ar() ? 1 : -1;
    const level = clamp((h.planLevel || 0) + by, 0, 2);
    pickTab(level).then(() => { const b = $.tabs.querySelector(`[data-level="${level}"]`); if (b) b.focus(); });
    event.preventDefault();
  });
  const touchedPlan = () => {
    if (planCtx.touched) return;
    planCtx.touched = true;
    const g = G();
    if (planCtx.reason === 'guide' && g && g.running && !g.paused) g.pause();
    renderFoot();
  };
  const pickTab = async (level) => {
    const h = H();
    if (!h || h.busy || switching || h.mode !== 'floor' || h.planLevel === level) return;
    touchedPlan();
    switching = true;
    focusStop = null;
    await tweenView({ zoom: homeZoom(), panX: 0, panY: 0 }, 250);
    await h.switchFloor(level);
    switching = false;
    if (pv && pv.level !== h.planLevel) { pv.level = h.planLevel; await tweenView({ bounds: boundsOf(h.planLevel), zoom: homeZoom(), panX: 0, panY: 0 }, reduce ? 0 : 420); }
    paintTabs();
    renderFoot();
  };
  let zoomFromStop = null;
  window.addEventListener('site-plan', (event) => {
    const level = event.detail;
    if (!['plan', 'rise', 'room'].includes(screen)) return;
    if (!pv) { pv = makeView(level); applyPlan(); }
    else if (pv.level !== level) {
      if (switching) { pv.level = level; }
      else { const keep = pv.mix; pv = makeView(level); pv.mix = keep == null ? 1 : keep; applyPlan(); }
    }
    if (zoomFromStop && pv) {
      const s = stopUV(zoomFromStop);
      if (s && s.level === level) { const target = centredOn(pv, s.uv, 2.5); Object.assign(pv, { zoom: target.zoom, panX: target.panX, panY: target.panY }); applyPlan(); }
      zoomFromStop = null;
    }
    if (!userPlan && !switching) planCtx = { reason: 'guide', level, touched: false, back: null };
    paintTabs();
    renderFoot();
  });

  /* Gestures on the card: drag pans, pinch and wheel zoom, all within the floor (board 4); the first stops the tour. */
  const pointers = new Map();
  let gesture = null;
  const stagePoint = (event) => { const st = stageRect(); return [event.clientX - st.left, event.clientY - st.top]; };
  $.hit.addEventListener('pointerdown', (event) => {
    if (!pv || screen !== 'plan') return;
    $.hit.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, stagePoint(event));
    tweenId += 1;
    gesture = { moved: false, start: stagePoint(event), pan: [pv.panX, pv.panY], pinch: null };
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      gesture.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), zoom: pv.zoom, mid: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], pan: [pv.panX, pv.panY] };
    }
  });
  $.hit.addEventListener('pointermove', (event) => {
    if (!gesture || !pointers.has(event.pointerId) || !pv) return;
    pointers.set(event.pointerId, stagePoint(event));
    if (pointers.size >= 2 && gesture.pinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      if (gesture.pinch.zoom <= 1.01 && (d < gesture.pinch.d || pull > 0) && d / Math.max(10, gesture.pinch.d) < 1.02) {
        gesture.moved = true;
        gesture.pulling = true;
        pullSet((gesture.pinch.d - d) * 0.9);
        return;
      }
      pv.zoom = gesture.pinch.zoom;
      pv.panX = gesture.pinch.pan[0] + (mid[0] - gesture.pinch.mid[0]);
      pv.panY = gesture.pinch.pan[1] + (mid[1] - gesture.pinch.mid[1]);
      zoomAt(pv, d / Math.max(10, gesture.pinch.d), mid[0], mid[1]);
      gesture.moved = true;
      touchedPlan();
      applyPlan();
      return;
    }
    const p = stagePoint(event);
    const dx = p[0] - gesture.start[0];
    const dy = p[1] - gesture.start[1];
    if (!gesture.moved && Math.hypot(dx, dy) < 6) return;
    if (!gesture.moved) { gesture.moved = true; $.hit.classList.add('is-dragging'); }
    pv.panX = gesture.pan[0] + dx;
    pv.panY = gesture.pan[1] + dy;
    clampPan(pv);
    if (pv.zoom > 1.01 || Math.hypot(dx, dy) > 12) touchedPlan();
    applyPlan();
  });
  const endPointer = (event) => {
    pointers.delete(event.pointerId);
    if (gesture && gesture.pulling) { gesture.pulling = false; pullRelease(); }
    if (pointers.size === 1 && gesture) {
      const [p] = [...pointers.values()];
      gesture = { moved: true, start: p, pan: [pv.panX, pv.panY], pinch: null };
    } else if (!pointers.size) { gesture = null; $.hit.classList.remove('is-dragging'); }
  };
  /* Pointing at a room lights it with the old plan's gold mist, and a click on a room with a stop goes in
     (2026-12-17, owner: "keep the floor plan fog over rooms when i hover"; the old plan's free moving). */
  let hoverStop = null;
  $.hit.addEventListener('pointermove', (event) => {
    if (screen !== 'plan' || gesture || event.pointerType !== 'mouse' || !H() || !H().hoverPlanAt) return;
    hoverStop = H().hoverPlanAt(event.clientX, event.clientY);
    $.hit.style.cursor = hoverStop ? 'pointer' : '';
    labelItems.forEach((i) => i.el.classList.toggle('is-hot', !!hoverStop && i.stop === hoverStop));
  });
  $.hit.addEventListener('pointerleave', () => { labelItems.forEach((i) => i.el.classList.remove('is-hot')); hoverStop = null; $.hit.style.cursor = ''; if (H() && H().hoverPlanAt) H().hoverPlanAt(null); });
  $.hit.addEventListener('pointerup', (event) => {
    if (screen !== 'plan' || !gesture || gesture.moved || pointers.size > 1 || !H() || !H().hoverPlanAt) return;
    const stop = H().hoverPlanAt(event.clientX, event.clientY);
    if (event.pointerType !== 'mouse') setTimeout(() => H() && H().hoverPlanAt(null), 700);
    /* A room pressed anywhere opens its window (owner 12-18: "when I press the room, anywhere in the room, open a window
       similar to the one before the UI revamp"); a second press on it, a double click, or the window's button goes in. */
    if (!stop) { closePop(); return; }
    unlockAll();
    const item = labelItems.find((i) => i.stop === stop);
    if (!item || (popItem && popItem.stop === stop)) { closePop(); goToRoom(stop); return; }
    openPop(item);
  });
  $.hit.addEventListener('dblclick', (event) => {
    if (screen !== 'plan' || !H() || !H().hoverPlanAt) return;
    const stop = H().hoverPlanAt(event.clientX, event.clientY);
    if (stop && !(acting)) { closePop(); goToRoom(stop); }
  });
  $.hit.addEventListener('pointerup', endPointer);
  $.hit.addEventListener('pointercancel', endPointer);
  /* The card's own wheel zoom is off: wheel and pinch step in and out like everywhere else (owner 12-17); the + and -
     buttons and two fingers on a touch screen still zoom. */
  $.hit.addEventListener('wheel', (event) => {
    /* a trackpad pinch (ctrl + wheel) zooms the plan, strongly: its steps are small (owner 12-17: "pinch doesnt work ... the floor plan") */
    if (!pv || screen !== 'plan' || !event.ctrlKey) return;
    event.preventDefault();
    tweenId += 1;
    const [x, y] = stagePoint(event);
    zoomAt(pv, Math.exp(-event.deltaY * (event.deltaMode === 1 ? 0.3 : 0.025)), x, y);
    touchedPlan();
    applyPlan();
  }, { passive: false });
  const zoomBy = (factor) => {
    if (!pv) return;
    touchedPlan();
    const probe = { ...pv, box: { ...pv.box }, bounds: { ...pv.bounds } };
    zoomAt(probe, factor, pv.box.x + pv.box.w / 2, pv.box.y + pv.box.h / 2);
    tweenView({ zoom: probe.zoom, panX: probe.panX, panY: probe.panY }, 260, easeOut);
  };
  $.zoomIn.addEventListener('click', () => zoomBy(1.6));
  $.zoomOut.addEventListener('click', () => zoomBy(1 / 1.6));
  /* Back outside, to the house (2026-12-17, owner: "cant go back outside from the floor plan"). */
  $.houseBtn.addEventListener('click', () => {
    const h = H();
    if (!h || h.busy || h.mode !== 'floor' || acting) return;
    unlockAll();
    const g = G();
    if (g && g.running) g.stop();
    planCtx.back = null;
    h.exitFloor();
  });
  /* The minimap's own "outside the house" (owner 12-19: in its empty area, not a separate button): from a room, out to
     the floor's plan and on out to the house. */
  window.addEventListener('mini-house', () => {
    const h = H();
    if (!h || h.busy || acting || screen !== 'room') return;
    miniOn(false);
    const g = G();
    if (g && g.running) g.stop();
    planCtx.back = null;
    openPlanFromRoom();
    const until = performance.now() + 8000;
    const wait = () => {
      const k = H();
      if (screen === 'plan' && k && !k.busy && k.mode === 'floor' && !acting) { planCtx.back = null; k.exitFloor(); return; }
      if (performance.now() < until) setTimeout(wait, 120);
    };
    setTimeout(wait, 200);
  });
  $.whole.addEventListener('click', () => { touchedPlan(); tweenView({ zoom: 1, panX: 0, panY: 0 }, 320, easeOut); });

  /* What the plan offers below the card. */
  let footAction = null;
  let footAltAction = null;
  const renderFoot = () => {
    const h = H();
    const g = G();
    if (!h) return;
    const level = h.planLevel != null ? h.planLevel : (pv ? pv.level : 0);
    const back = planCtx.back;
    let sheetStyle = false;
    let title = '';
    let note = '';
    let main = '';
    let alt = '';
    footAction = null;
    footAltAction = null;
    $.here.hidden = true;
    if (planCtx.reason === 'free' && level === planCtx.level) {
      note = t('freeNote');
      main = t('startFloor', level);
      footAction = () => startFloor(level);
    } else if (planCtx.reason === 'guide' && level === planCtx.level) {
      note = planCtx.touched ? t('planTouched') : (planAutoNow ? t('planAuto') : '');
      if (planAutoNow) seenHint('planAuto');
      main = planCtx.touched ? t('planStart') : t('startFloor', level);
      footAction = () => startFloor(level);
    } else if (back && level === back.level) {
      $.here.hidden = false;
      $.here.textContent = t('youAreIn', roomName(back.stop));
      main = t('backTo', roomName(back.stop));
      footAction = () => returnBack();
    } else {
      sheetStyle = true;
      title = floorTitle(level);
      const saved = null; /* no "continue from" (owner 12-17: "remove the memory feature") */
      note = saved ? t('lastHere', roomName(saved.stop)) : t('startFrom', level);
      main = saved ? t('continueFrom', roomName(saved.stop)) : t('startFloor', level);
      footAction = saved ? () => continueFloor(level) : () => startFloor(level);
      if (saved) { alt = t('restartFloor'); footAltAction = () => startFloor(level); }
      else if (back) { alt = t('backTo', roomName(back.stop)); footAltAction = () => returnBack(); }
    }
    $.foot.classList.toggle('is-sheet', sheetStyle);
    $.footTitle.textContent = title;
    $.footNote.textContent = note;
    $.footNote.hidden = !note;
    $.footMain.textContent = main;
    $.footAlt.textContent = alt;
    $.footAlt.hidden = !alt;
    paintTabs();
    if (screen === 'plan') requestAnimationFrame(() => relayout());
  };
  $.footMain.addEventListener('click', () => { unlockAll(); if (footAction) footAction(); });
  $.footAlt.addEventListener('click', () => { unlockAll(); if (footAltAction) footAltAction(); });

  /* From the plan to the door: the camera is drawn in over the plan before the scene opens (board 4, board 8). */
  const drawIn = async (stop) => {
    const h = H();
    if (!pv || screen !== 'plan' || !h || h.mode !== 'floor') return;
    const s = stopUV(stop);
    if (!s || s.level !== h.planLevel) return;
    focusStop = stop;
    const target = centredOn(pv, s.uv, 2.7);
    await tweenView({ zoom: target.zoom, panX: target.panX, panY: target.panY }, reduce ? 0 : 900, (k) => k * k * (3 - 2 * k));
    await wait(reduce ? 0 : 120);
  };
  const untilFree = async (ms = 15000) => {
    const t0 = performance.now();
    for (;;) {
      const h = H();
      const w = W();
      if (h && !h.busy && !(w && w.busy) && h.mode !== 'moving') return true;
      if (performance.now() - t0 > ms) return false;
      await wait(60);
    }
  };
  let acting = false;
  const act = async (job) => {
    if (acting) return;
    acting = true;
    try { await job(); } finally { acting = false; }
  };
  const startFloor = (level) => act(async () => {
    const g = G();
    if (!g) return;
    closeAll();
    /* The floor's tour starts with its plan talk, on the plan (owner 12-18: "the bottom middle button should start with
       the floor plan guide, not into the first room"). */
    const index = g.firstOfFloor(level);
    if (index < 0) return;
    const onPlan = g.PARTS[index].plan !== undefined;
    planCtx = onPlan ? { reason: 'guide', level, touched: false, back: null } : { ...planCtx, back: null };
    if (onPlan) renderFoot();
    g.start(index);
    await wait(50);
  });
  const continueFloor = (level) => act(async () => {
    const saved = savedPos[level];
    const h = H();
    const g = G();
    if (!saved || !h || !g) return;
    closeAll();
    await untilFree();
    await drawIn(saved.stop);
    await h.enterTour(saved.stop, saved.view);
    focusStop = null;
    planCtx.back = null;
    g.start(saved.part >= 0 ? saved.part : g.partOfStop(saved.stop), { fromStep: saved.step, keepView: true });
    if (saved.wasPaused) setTimeout(() => G() && G().pause(), 30);
  });
  const returnBack = () => act(async () => {
    const back = planCtx.back;
    const h = H();
    const g = G();
    if (!back || !h || !g) return;
    closeAll();
    await untilFree();
    await drawIn(back.stop);
    await h.enterTour(back.stop, back.view);
    focusStop = null;
    planCtx = { reason: 'guide', level: back.level, touched: false, back: null };
    if (g.running && g.index === back.part) { if (!back.wasPaused) g.resume(); }
    else if (back.part >= 0 && back.wasRunning) {
      g.start(back.part, { fromStep: back.step, keepView: true });
      if (back.wasPaused) setTimeout(() => G() && G().pause(), 30);
    }
    paintMid();
  });

  /* The plan from a room (board 7), or another floor's plan from the floor list (boards 7 and 8). */
  const openPlanFromRoom = (level = null) => act(async () => {
    const h = H();
    const g = G();
    if (!h || screen !== 'room') return;
    closeAll();
    if (!(await untilFree(8000))) return;
    const back = snapshot();
    if (!back) return;
    back.aspect = innerWidth / innerHeight;
    if (g && g.running && !g.paused) g.pause();
    savedPos[back.level] = back;
    store.set('wareef-last', { ...back, ended: false });
    const lv = level == null ? back.level : level;
    planCtx = { reason: 'where', level: lv, touched: false, back };
    userPlan = true;
    focusStop = null;
    renderFoot();
    setScreen('plan');
    pv = makeView(lv, relayout(true));
    const s = lv === back.level ? stopUV(back.stop) : null;
    if (s && !reduce) { const target = centredOn(pv, s.uv, 2.5); Object.assign(pv, { zoom: target.zoom, panX: target.panX, panY: target.panY }); }
    applyPlan();
    renderFoot();
    await h.planFromStop(lv);
    userPlan = false;
    renderFoot();
    if (s && !reduce) await tweenView({ zoom: homeZoom(), panX: 0, panY: 0 }, 1000, easeInOut);
  });
  /* Phones (owner 12-19): the bar's plan button shows / hides the minimap; the button at the
     bar's free end opens the whole plan. Computers and tablets: the plan button opens the plan. */
  /* Owner 12-19: the minimap opens in the middle of the screen, its long side along the phone's long side; choosing a
     room in it (or tapping anywhere else) hides it again. */
  const sizeMini = () => {
    const m = document.querySelector('.minimap');
    if (!m || !document.documentElement.classList.contains('mini-on')) return;
    const wide = innerWidth > innerHeight;
    const w = m.offsetWidth || 1;
    const hgt = m.offsetHeight || 1;
    const [bw, bh] = wide ? [hgt, w] : [w, hgt];
    const k = Math.max(1, Math.min((innerWidth * 0.86) / bw, (innerHeight * (wide ? 0.58 : 0.6)) / bh));
    m.style.setProperty('--mm-k', k.toFixed(3));
  };
  const miniOn = (on) => {
    document.documentElement.classList.toggle('mini-on', on);
    $.planBtn.classList.toggle('is-on', on);
    $.planBtn.setAttribute('aria-pressed', on ? 'true' : 'false');
    if (on) requestAnimationFrame(sizeMini);
  };
  addEventListener('resize', () => requestAnimationFrame(sizeMini));
  window.addEventListener('walk-door', () => { if (document.documentElement.classList.contains('mini-on')) miniOn(false); });
  document.addEventListener('pointerdown', (e) => {
    if (!document.documentElement.classList.contains('mini-on')) return;
    if (e.target.closest && e.target.closest('.minimap, [data-el="planBtn"]')) return;
    miniOn(false);
  }, true);
  $.planBtn.addEventListener('click', () => {
    if (document.documentElement.classList.contains('small')) miniOn(!document.documentElement.classList.contains('mini-on'));
    else openPlanFromRoom();
  });
  $.planFull.addEventListener('click', () => { miniOn(false); openPlanFromRoom(); });
  window.addEventListener('mini-plan', () => { miniOn(false); if (screen === 'room') openPlanFromRoom(); });
  $.troublePlan.addEventListener('click', () => { $.trouble.hidden = true; openPlanFromRoom(); });
  $.retry.addEventListener('click', () => { remember(); location.reload(); });

  /* ---------- Rooms (boards 5 and 6) ---------- */
  let firstRoomShown = false;
  let dragHinted = false;
  let nextHinted = !!hintsSeen.next;
  const currentLevel = () => { const h = H(); const w = W(); return h && w && w.room ? h.levelOfStop(w.room) : (pv ? pv.level : 0); };
  const shownRoom = () => {
    const w = W();
    const g = G();
    if (g && g.running && g.part && g.part.stop) return g.part.stop;
    return w && w.room;
  };
  const sizeOf = (key) => {
    if (!key || !H()) return null;
    const { space } = roomFacts(key);
    if (!space || !space.rect || space.noSize) return null;
    const a = Math.abs(space.rect[2] - space.rect[0]);
    const b = Math.abs(space.rect[3] - space.rect[1]);
    return { small: Math.min(a, b), big: Math.max(a, b), area: Math.round(a * b * 2) / 2 };
  };
  const paintRoom = () => {
    const room = shownRoom();
    $.roomName.textContent = room ? roomName(room) : '';
    const level = room && H() ? H().levelOfStop(room) : currentLevel();
    $.floorBtnText.textContent = floorShort(level || 0);
    const size = screen === 'room' ? sizeOf(room) : null;
    $.sizeChip.hidden = true; /* one info button only, the "i" (owner 12-18: "there are two infographic buttons, make only one, the icon") */
    if (size) $.sizeChip.textContent = `${t('metres', fmt(size.small), fmt(size.big))}${ar() ? '، ' : ' · '}${t('about', num(size.area))}`;
    $.sizeChip.setAttribute('aria-label', `${t('details')}: ${$.sizeChip.textContent}`);
  };
  /* Outside the guided walkthrough the guide waits: the play button glows for a few moments to offer him, and keeps
     its own colour until the visitor first presses it (owner 12-18). */
  let invitedAt = 0;
  const invitePlay = () => {
    const g = G();
    $.midRoom.classList.toggle('is-first', !store.get('wareef-played'));
    if (g && g.running) return;
    $.midRoom.classList.remove('is-invite');
    void $.midRoom.offsetWidth;
    $.midRoom.classList.add('is-invite');
    invitedAt = performance.now();
    setTimeout(() => { if (performance.now() - invitedAt >= 4400) $.midRoom.classList.remove('is-invite'); }, 4500);
  };
  $.midRoom.addEventListener('click', () => { store.set('wareef-played', true); $.midRoom.classList.remove('is-first', 'is-invite'); });
  const enterRoomScreen = () => {
    setScreen('room');
    paintRoom();
    setTimeout(invitePlay, 600);
    const w = W();
    /* No "we start at the front door" tooltip outside (owner 12-19: "in the outside remove the tooltip"). */
    if (false && !firstRoomShown && w && w.room === 'outside') {
      firstRoomShown = true;
      setBar(false);
      caption(t('startDoor'), { kind: 'intro', ms: 3200 });
      setTimeout(() => {
        setBar(true);
        if (!dragHinted && screen === 'room') { dragHinted = true; void 0 /* drag hint removed (owner 12-19: it covered a doorway button) */; }
      }, 3300);
    } else {
      firstRoomShown = true;
      setBar(true);
      if (!dragHinted) { dragHinted = true; setTimeout(() => { if (screen === 'room') void 0 /* drag hint removed (owner 12-19: it covered a doorway button) */; }, 900); }
    }
  };
  const onPart = () => { paintMid(); paintRoom(); };
  const onArrived = (index, part) => {
    tourEnded = false;
    paintRoom();
    if (part && part.stop) remember();
  };
  const onPartDone = (index, part) => {
    const g = G();
    if (!part || !part.stop || nextHinted || screen !== 'room') return;
    if (g && index === g.firstOfFloor(0, { skipPlan: true })) {
      nextHinted = true;
      seenHint('next');
      void 0; /* next hint removed (owner 12-19) */
    }
  };
  const toggleRoom = () => {
    const g = G();
    const w = W();
    if (!g) return;
    if (!g.running) {
      const index = g.partOfStop(w && w.room);
      if (index >= 0) g.start(index, { keepView: true });
      clearCaption('paused');
      return;
    }
    if (g.paused && !g.resuming) { g.resume(); clearCaption('paused'); }
    else { g.pause(); remember(); pausedTip( { kind: 'paused', ms: 4000, target: $.midRoom }); }
    paintMid();
  };
  $.midRoom.addEventListener('click', toggleRoom);
  const stepRoom = (by) => {
    const g = G();
    const w = W();
    if (!g) return;
    if (capTarget === $.nextBtn) clearCaption('hint');
    if (g.running) {
      if (by > 0 && g.index >= g.PARTS.length - 1) { showEnd(); return; }
      g.step(by);
      return;
    }
    const at = g.partOfStop(w && w.room);
    const to = clamp((at < 0 ? 0 : at) + by, 0, g.PARTS.length - 1);
    if (by > 0 && at >= g.PARTS.length - 1) { showEnd(); return; }
    g.start(to, { continuing: by === 1 && g.PARTS[to].from === (w && w.room) });
  };
  $.nextBtn.addEventListener('click', () => stepRoom(1));
  $.prevBtn.addEventListener('click', () => stepRoom(-1));
  window.addEventListener('walk-drag', () => {
    if (screen !== 'room') return;
    const g = G();
    if (g && g.running && !g.paused) {
      g.pause();
      remember();
      pausedTip( { kind: 'paused', ms: 4000, target: $.midRoom });
    }
    if (capKind === 'hint' && !capTarget) clearCaption('hint');
    paintMid();
  });

  /* The floor list from the floor's name (board 7). */
  let menuOpen = false;
  const openMenu = () => {
    menuOpen = true;
    const level = currentLevel();
    $.menu.innerHTML = '';
    [0, 1, 2].forEach((lv) => {
      const b = Object.assign(document.createElement('button'), { type: 'button', textContent: floorShort(lv) });
      b.setAttribute('role', 'menuitem');
      b.setAttribute('aria-current', String(lv === level));
      b.addEventListener('click', () => { closeMenu(); openPlanFromRoom(lv); });
      $.menu.append(b);
    });
    $.menu.hidden = false;
    $.floorBtn.setAttribute('aria-expanded', 'true');
    const current = $.menu.querySelector('[aria-current="true"]') || $.menu.firstChild;
    if (current) current.focus({ preventScroll: true });
  };
  const closeMenu = (focusBack = false) => {
    if (!menuOpen) return;
    menuOpen = false;
    $.menu.hidden = true;
    $.floorBtn.setAttribute('aria-expanded', 'false');
    if (focusBack) $.floorBtn.focus({ preventScroll: true });
  };
  $.floorBtn.addEventListener('click', (event) => { event.stopPropagation(); if (menuOpen) closeMenu(); else openMenu(); });
  $.menu.addEventListener('keydown', (event) => {
    const items = [...$.menu.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    if (event.key === 'ArrowDown') { items[(i + 1) % items.length].focus(); event.preventDefault(); }
    if (event.key === 'ArrowUp') { items[(i - 1 + items.length) % items.length].focus(); event.preventDefault(); }
  });
  document.addEventListener('pointerdown', (event) => { if (menuOpen && !$.menu.contains(event.target) && !$.floorBtn.contains(event.target)) closeMenu(); }, true);

  /* ---------- Details of the place (board 10: a side card on a computer, a closable card from the bottom on a phone) ---------- */
  let detailsOpen = false;
  let detailsResume = false;
  let detailsEl = null;
  const roomFacts = (key) => {
    const h = H();
    const level = h.levelOfStop(key);
    const f = h.plans.floors.find((item) => item.level === level);
    const planRoom = f && f.rooms.find((r) => r.stop === key);
    const site = window.SITE || (typeof SITE !== 'undefined' ? SITE : null);
    const floor = site && site.floors && site.floors[level];
    const spaces = floor ? [...(floor.rooms || []), ...(floor.spaces || [])] : [];
    const space = planRoom ? spaces.find((s) => s.name === planRoom.name) : null;
    return { level, space };
  };
  const fmt = (v) => num((Math.round(v * 10) / 10).toString());
  const desk = () => !touch && matchMedia('(hover: hover) and (pointer: fine)').matches && innerWidth >= 1000 && innerHeight >= 520;
  const fillDetails = () => {
    if (!detailsEl) return;
    const w = W();
    const key = w && w.room;
    const { level, space } = roomFacts(key);
    const tr = (text) => (ar() && window.siteLanguage ? window.siteLanguage.tr(text) : text);
    let dims = '';
    if (space && space.rect && !space.noSize) {
      const a = Math.abs(space.rect[2] - space.rect[0]);
      const b = Math.abs(space.rect[3] - space.rect[1]);
      const big = Math.max(a, b);
      const small = Math.min(a, b);
      dims = `<div class="wx-dims"><div><span>${t('dims')}</span><b>${t('metres', fmt(small), fmt(big))}</b></div><div><span>${t('area')}</span><b>${t('about', num(Math.round(a * b * 2) / 2))}</b></div></div><div class="wx-rule"></div>`;
    }
    /* A computer (2026-12-17, owner: "the infographic on the desktop ... suits a phone"): a panel docked at the side, the
       room's facts as tiles (size, area, floor, walls), its note, and the actions side by side. */
    if (desk()) {
      let tiles = '';
      if (space && space.rect && !space.noSize) {
        const a = Math.abs(space.rect[2] - space.rect[0]);
        const b = Math.abs(space.rect[3] - space.rect[1]);
        tiles += `<div class="wx-tile"><span>${t('dims')}</span><b>${t('metres', fmt(Math.min(a, b)), fmt(Math.max(a, b)))}</b></div><div class="wx-tile"><span>${t('area')}</span><b>${t('about', num(Math.round(a * b * 2) / 2))}</b></div>`;
      }
      if (space && typeof space.floor === 'string') tiles += `<div class="wx-tile"><span>${t('floorMat')}</span><b>${tr(space.floor)}</b></div>`;
      if (space && typeof space.walls === 'string') tiles += `<div class="wx-tile"><span>${t('wallMat')}</span><b>${tr(space.walls)}</b></div>`;
      const about = space && space.note ? num(tr(space.note)) : '';
      detailsEl.classList.add('is-desk');
      detailsEl.innerHTML = `
        <div class="wx-details-head"><span class="wx-details-floor">${floorTitle(level || 0)}</span><button class="wx-close" type="button" data-x="close" aria-label="${t('close')}">${ICON.close}</button></div>
        <h2 id="wx-details-title">${roomName(key)}</h2>
        ${tiles ? `<div class="wx-tiles">${tiles}</div>` : ''}
        ${about ? `<h3>${t('aboutRoom')}</h3><p class="wx-details-text">${about}</p>` : ''}
        <div class="wx-details-acts"><button class="wx-main" type="button" data-x="locate">${t('locate', roomName(key))}</button><button class="wx-second" type="button" data-x="visit">${t('visitBtn')}</button></div>
        <div class="wx-details-lang"><span class="wx-details-brand">${t('brand')} A28</span><button class="wx-text" type="button" data-x="lang" lang="${ar() ? 'en' : 'ar'}">${t('lang')}</button></div>`;
      detailsEl.querySelector('[data-x="visit"]').addEventListener('click', () => { closeDetails(false); showVisit(); });
      detailsEl.querySelector('[data-x="close"]').addEventListener('click', () => closeDetails(true));
      detailsEl.querySelector('[data-x="locate"]').addEventListener('click', () => { closeDetails(false); openPlanFromRoom(); });
      detailsEl.querySelector('[data-x="lang"]').addEventListener('click', () => { switchLanguage(); const btn = detailsEl && detailsEl.querySelector('[data-x="lang"]'); if (btn) btn.focus(); });
      return;
    }
    detailsEl.classList.remove('is-desk');
    const finishes = space ? [space.floor, space.walls].filter((v) => typeof v === 'string').map(tr) : [];
    const note = space && space.note ? tr(space.note) : '';
    const text = num([finishes.join(ar() ? '، ' : ', '), note].filter(Boolean).join('. '));
    detailsEl.innerHTML = `
      <div class="wx-details-head"><span class="wx-details-brand">${t('brand')} A28</span><button class="wx-close" type="button" data-x="close" aria-label="${t('close')}">${ICON.close}</button></div>
      <h2 id="wx-details-title">${roomName(key)}</h2>
      <p class="wx-details-floor">${floorTitle(level || 0)}</p>
      <div class="wx-rule"></div>
      ${dims}
      ${text ? `<h3>${t('finishes')}</h3><p class="wx-details-text">${text}</p>` : ''}
      <button class="wx-main" type="button" data-x="locate">${t('locate', roomName(key))}</button>
      <div class="wx-details-lang"><button class="wx-text" type="button" data-x="visit">${t('visitBtn')}</button><button class="wx-text" type="button" data-x="lang" lang="${ar() ? 'en' : 'ar'}">${t('lang')}</button></div>`;
    detailsEl.querySelector('[data-x="visit"]').addEventListener('click', () => { closeDetails(false); showVisit(); });
    detailsEl.querySelector('[data-x="close"]').addEventListener('click', () => closeDetails(true));
    detailsEl.querySelector('[data-x="locate"]').addEventListener('click', () => { closeDetails(false); openPlanFromRoom(); });
    detailsEl.querySelector('[data-x="lang"]').addEventListener('click', () => { switchLanguage(); const b = detailsEl && detailsEl.querySelector('[data-x="lang"]'); if (b) b.focus(); });
  };
  const openDetails = () => {
    if (screen !== 'room' || detailsOpen) return;
    closeMenu();
    const g = G();
    detailsResume = !!(g && g.running && !g.paused);
    if (detailsResume) g.pause();
    detailsOpen = true;
    root.classList.add('wx-details-open');
    detailsEl = Object.assign(document.createElement('section'), { className: 'wx-details' });
    detailsEl.setAttribute('role', 'dialog');
    detailsEl.setAttribute('aria-labelledby', 'wx-details-title');
    $.layer.append(detailsEl);
    fillDetails();
    detailsEl.querySelector('[data-x="close"]').focus({ preventScroll: true });
    paintMid();
  };
  const closeDetails = (focusBack = true) => {
    if (!detailsOpen) return;
    detailsOpen = false;
    root.classList.remove('wx-details-open');
    if (detailsEl) detailsEl.remove();
    detailsEl = null;
    const g = G();
    if (detailsResume && g && g.running && g.paused && screen === 'room') g.resume();
    detailsResume = false;
    if (focusBack) $.infoBtn.focus({ preventScroll: true });
    paintMid();
  };
  $.infoBtn.addEventListener('click', () => (detailsOpen ? closeDetails(true) : openDetails()));
  $.sizeChip.addEventListener('click', () => (detailsOpen ? closeDetails(true) : openDetails()));

  /* ---------- Sheets: the end, the visit request, the welcome back (board 9) ---------- */
  let sheet = null;
  const openSheet = (build, { scrim = true } = {}) => {
    closeSheet(false);
    const wrap = document.createElement('div');
    if (scrim) { const s = Object.assign(document.createElement('div'), { className: 'wx-scrim' }); wrap.append(s); }
    const el = Object.assign(document.createElement('section'), { className: 'wx-sheet' });
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    wrap.append(el);
    $.layer.append(wrap);
    sheet = { wrap, el, paint: () => build(el) };
    build(el);
    /* Keyboard users land on the first control; others on the sheet itself (no ring, no phone keyboard popping up). */
    const first = usingKeys ? el.querySelector('input, .wx-main') : null;
    if (!first) { el.tabIndex = -1; el.style.outline = 'none'; }
    setTimeout(() => (first || el).focus({ preventScroll: true }), 60);
    return sheet;
  };
  const closeSheet = () => { if (!sheet) return; sheet.wrap.remove(); sheet = null; };
  const showEnd = () => {
    const g = G();
    if (g && g.running) g.pause();
    tourEnded = true;
    store.set('wareef-last', { ...(snapshot() || {}), ended: true, at: Date.now() });
    openSheet((el) => {
      el.setAttribute('aria-labelledby', 'wx-end-title');
      el.innerHTML = `<h2 id="wx-end-title">${t('endTitle')}</h2><p>${t('endFacts')}</p>
        <button class="wx-main" type="button" data-x="visit">${t('visitBtn')}</button>
        <button class="wx-text" type="button" data-x="plan">${t('backToPlan')}</button>`;
      el.querySelector('[data-x="visit"]').addEventListener('click', () => showVisit());
      el.querySelector('[data-x="plan"]').addEventListener('click', () => { closeSheet(); openPlanFromRoom(); });
    });
  };
  let visitSent = false;
  const hasContact = () => !!(CONTACT.whatsapp || CONTACT.phone);
  const contactLinks = (state) => {
    if (!hasContact()) return '';
    const text = encodeURIComponent(`${t('visitTitle')} – ${t('brand')} A28${state && state.name ? ` – ${state.name} ${state.phone}` : ''}`);
    return `<div style="display:flex;gap:10px">${CONTACT.whatsapp ? `<a class="wx-main" style="flex:1;text-decoration:none" href="https://wa.me/${CONTACT.whatsapp}?text=${text}" target="_blank" rel="noopener">${t('whatsapp')}</a>` : ''}${CONTACT.phone ? `<a class="wx-main" style="flex:1;text-decoration:none;background:#dce6e9;color:#1c2a31" href="tel:${CONTACT.phone}">${t('call')}</a>` : ''}</div>`;
  };
  const showVisit = () => {
    const state = { name: '', phone: '', status: visitSent ? 'sent' : '', error: '' };
    openSheet((el) => {
      el.setAttribute('aria-labelledby', 'wx-visit-title');
      if (state.status === 'sent') {
        el.innerHTML = `<h2 id="wx-visit-title">${t('visitTitle')}</h2><p class="wx-msg is-good" role="status">${t('sent')}</p>
          <button class="wx-main" type="button" data-x="done">${t('done')}</button>`;
        el.querySelector('[data-x="done"]').addEventListener('click', () => { closeSheet(); showEnd(); });
        return;
      }
      el.innerHTML = `<h2 id="wx-visit-title">${t('visitTitle')}</h2><p>${t('visitSub')}</p>
        <form data-x="form" novalidate style="display:flex;flex-direction:column;gap:12px">
          <label class="wx-field">${t('name')}<input name="name" autocomplete="name" required maxlength="80" value=""></label>
          <label class="wx-field">${t('phone')}<input name="phone" type="tel" inputmode="tel" autocomplete="tel" required maxlength="20" dir="ltr" value=""></label>
          <p class="wx-msg${state.status === 'failed' || state.error ? ' is-bad' : ''}" data-x="msg" role="status" aria-live="polite" tabindex="-1">${state.error || (state.status === 'failed' ? (hasContact() ? t('failedContact') : t('failed')) : '')}</p>
          ${state.status === 'failed' ? contactLinks(state) : ''}
          <button class="wx-main" type="submit" data-x="send">${state.status === 'failed' ? t('retry') : t('send')}</button>
          <button class="wx-text" type="button" data-x="cancel">${t('cancel')}</button>
        </form>`;
      const form = el.querySelector('[data-x="form"]');
      form.elements.name.value = state.name;
      form.elements.phone.value = state.phone;
      if (state.status === 'failed') setTimeout(() => { const m = el.querySelector('[data-x="msg"]'); if (m) m.focus({ preventScroll: true }); }, 80);
      el.querySelector('[data-x="cancel"]').addEventListener('click', () => { closeSheet(); showEnd(); });
      form.addEventListener('submit', async (event) => {
        event.preventDefault();
        state.name = form.elements.name.value.trim();
        state.phone = form.elements.phone.value.trim();
        const digits = state.phone.replace(/[^\d٠-٩+]/g, '');
        form.elements.name.setAttribute('aria-invalid', String(!state.name));
        form.elements.phone.setAttribute('aria-invalid', String(digits.length < 8));
        const msg = el.querySelector('[data-x="msg"]');
        if (!state.name) { msg.textContent = t('needName'); msg.className = 'wx-msg is-bad'; form.elements.name.focus(); return; }
        if (digits.length < 8) { msg.textContent = t('needPhone'); msg.className = 'wx-msg is-bad'; form.elements.phone.focus(); return; }
        const send = el.querySelector('[data-x="send"]');
        send.disabled = true;
        send.textContent = t('sending');
        msg.textContent = '';
        let ok = false;
        try {
          const site = window.SITE || (typeof SITE !== 'undefined' ? SITE : null);
          const response = await fetch(window.SiteVisitEndpoint || '/api/visits', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: state.name, phone: state.phone, homes: [site ? site.name : 'Wareef A28'], room: W() && W().room, lang: ar() ? 'ar' : 'en', at: new Date().toISOString() }) });
          ok = response.ok;
        } catch (error) { ok = false; }
        state.status = ok ? 'sent' : 'failed';
        if (ok) visitSent = true;
        sheet.paint();
      });
    });
  };
  const welcomeBack = (last) => {
    openSheet((el) => {
      el.setAttribute('aria-labelledby', 'wx-welcome-title');
      el.innerHTML = `<h2 id="wx-welcome-title">${t('welcome')}</h2>
        <button class="wx-main" type="button" data-x="go">${t('continueFrom', roomName(last.stop))}</button>
        <button class="wx-text" type="button" data-x="start">${t('fromStart')}</button>`;
      el.querySelector('[data-x="go"]').addEventListener('click', () => { closeSheet(); resumeVisit(last); });
      el.querySelector('[data-x="start"]').addEventListener('click', () => { closeSheet(); store.drop('wareef-last'); if (!touch) $.cta.focus(); });
    }, { scrim: false });
  };
  const resumeVisit = async (last) => {
    const h = H();
    const g = G();
    unlockAll();
    applyMute();
    setScreen('rise');
    $.riseTitle.textContent = floorTitle(last.level || 0);
    firstRoomShown = true;
    dragHinted = true;
    await h.opening.skip();
    await h.enterTour(last.stop, last.view);
    enterRoomScreen();
    if (g) {
      const index = last.part >= 0 ? last.part : g.partOfStop(last.stop);
      if (index >= 0) g.start(index, { fromStep: last.step || 0, keepView: true });
    }
  };
  const closeAll = () => { closeMenu(); closeDetails(false); closeSheet(); };

  /* ---------- Following the films: the screen matches where the camera is ---------- */
  let lastMode = '';
  let busySince = 0;
  const tick = () => {
    requestAnimationFrame(tick);
    const h = H();
    if (!h) return;
    const mode = h.mode;
    const inside = ['rise', 'plan', 'room'].includes(screen);
    /* From the rest view into a floor (a floor clicked on the house, or a floor button): its plan, free. */
    if (screen === 'rest' && mode === 'floor' && !rising) {
      const lv = h.planLevel != null ? h.planLevel : 0;
      planCtx = { reason: 'free', level: lv, touched: true, back: null };
      freeFrom = false;
      /* the buttons below are written first, so the card's size is final before the plan eases into it (owner 12-17:
         "starts somewhere then clips to normal place") */
      renderFoot();
      const box = relayout(true);
      pv = makeView(lv, box);
      pv.mix = 0;
      applyPlan();
      setScreen('plan');
      tweenView({ mix: 1 }, reduce ? 0 : 950, easeInOut);
      paintTabs();
      renderFoot();
    }
    /* Back out to the house (wheel down, Esc, the floor menu): the rest view. */
    if (inside && !rising && mode === 'building' && !h.busy) { closeAll(); toRest(); }
    if (inside && !rising) {
      if (mode === 'show' && screen !== 'room') enterRoomScreen();
      else if (mode === 'floor' && screen !== 'plan') { setScreen('plan'); }
    }
    if (mode !== lastMode) { lastMode = mode; if (mode === 'floor') { paintTabs(); renderFoot(); } }
    /* progress */
    let p = 0;
    if (screen === 'orbit') {
      if (stillsTour.on || stillsTour.progress) p = stillsTour.progress;
      else if (h.opening.rising) p = 0.12 * h.opening.progress;
      else p = 0.12 + 0.88 * (h.orbitTour.progress || 0);
    } else if (screen === 'room') { const g = G(); p = g && g.running ? g.floorProgress() : p; }
    /* written only when changed (PERFORMANCE PHASE 01: the same values were written every frame) */
    const width = `${(clamp(p, 0, 1) * 100).toFixed(2)}%`;
    if (width !== lastProg) { lastProg = width; $.progFill.style.width = width; }
    if (screen === 'plan') paintMarksIfChanged();
    else { if ($.marks.style.display !== 'none') $.marks.style.display = 'none'; if (!$.markLabel.hidden) $.markLabel.hidden = true; }
    if (capTarget && !$.caption.hidden) placeLine();
    if (screen === 'room') {
      const w = W();
      const key = shownRoom();
      const name = key ? roomName(key) : '';
      if ($.roomName.textContent !== name) paintRoom();
    }
    /* A scene that does not come (board 12): the last picture stays, with a way to try again or go to the plan. */
    const stuck = (h.busy || (W() && W().busy)) && ['room', 'plan', 'rise'].includes(screen);
    if (stuck) { if (!busySince) busySince = performance.now(); } else busySince = 0;
    const troubleOff = !(busySince && performance.now() - busySince > 25000);
    if ($.trouble.hidden !== troubleOff) $.trouble.hidden = troubleOff;
  };
  let lastProg = '';
  /* The plan's marks and room names laid out only when something they depend on changes (PERFORMANCE PHASE 01: the
     names' overlap check measured ~10 boxes every frame on a still plan, ~74 layouts a second), and at least every
     half second in case of a change not listed here. */
  let marksSig = '';
  let marksAt = 0;
  const paintMarksIfChanged = () => {
    const h = H();
    const r = (v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v);
    const b = pv && pv.box;
    const sig = [h && h.mode, h && h.planLevel, pv && [r(pv.mix), r(pv.zoom), r(pv.panX), r(pv.panY), r(pv.rot)], b && [r(b.x), r(b.y), r(b.w), r(b.h)],
      cardBox && [r(cardBox.x), r(cardBox.y), r(cardBox.w), r(cardBox.h)], focusStop, planCtx && planCtx.reason, planCtx && planCtx.back && planCtx.back.stop,
      popItem && popItem.stop, innerWidth, innerHeight, document.documentElement.lang, $.foot.className, $.tabs && $.tabs.className].map((v) => JSON.stringify(v ?? null)).join('|');
    const now = performance.now();
    if (sig === marksSig && now - marksAt < 500) return;
    marksSig = sig;
    marksAt = now;
    paintMarks();
  };
  requestAnimationFrame(tick);
  window.addEventListener('resize', () => relayout());
  /* Safari's toolbar shows and hides as you scroll or tap (owner 12-19 "ui overlap"): lay the plan out again when the
     visible area changes, and once more after the toolbar's slide has settled. */
  let vvTimer = 0;
  const onViewport = () => { relayout(); clearTimeout(vvTimer); vvTimer = setTimeout(() => relayout(), 380); };
  if (window.visualViewport) visualViewport.addEventListener('resize', onViewport);
  addEventListener('orientationchange', onViewport);
  window.addEventListener('orientationchange', () => setTimeout(() => relayout(), 300));

  /* ---------- Keys (board 10): Space pauses, Esc closes or goes back, the arrows step through the rooms ---------- */
  const back = () => {
    if (menuOpen) { closeMenu(true); return true; }
    if (detailsOpen) { closeDetails(true); return true; }
    if (sheet) { closeSheet(); return true; }
    if (screen === 'plan' && planCtx.back) { returnBack(); return true; }
    /* Out of a floor's plan to the house at the rest view. */
    if (screen === 'plan' && !rising) { const h = H(); if (h && !h.busy && h.mode === 'floor') { const g = G(); if (g && g.running) g.stop(); h.exitFloor(); return true; } }
    return false;
  };
  window.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const typing = event.target && event.target.closest && event.target.closest('input, textarea, select');
    if (event.key === 'Escape') { if (back()) event.preventDefault(); return; }
    if (typing || sheet) return;
    if (event.key === ' ' || event.code === 'Space') {
      const onButton = event.target && event.target.closest && event.target.closest('button');
      if (onButton && onButton !== $.midRoom && onButton !== $.midOrbit) return;
      if (screen === 'orbit') { toggleOrbit(); event.preventDefault(); }
      else if (screen === 'room' && !detailsOpen) { toggleRoom(); event.preventDefault(); }
      return;
    }
    if (screen === 'room' && !detailsOpen && !menuOpen && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      const forward = (event.key === 'ArrowLeft') === ar();
      stepRoom(forward ? 1 : -1);
      event.preventDefault();
    }
  });

  /* The mouse wheel steps in and out, everywhere (owner, 2026-12-17: "bring back the scroll in and out functions"; wheel
     up = in, down = out): on the plan, up goes into the room pointed at (or starts the floor), down goes back to the room
     the visitor came from; in a room, down opens this floor's plan.  A trackpad's pinch does the same (no plan zoom by wheel or pinch since 12-17). */
  let wheelSum = 0;
  let wheelUntil = 0;
  let pinchSum = 0;
  /* Pinch to leave the plan (2026-12-17, owner: "make sure the second pinch is at maximum zoom out and that it is a big
     one; give an indication that if I keep pinching it will leave the house, just like Instagram when I refresh chats;
     use the first bit of the animation out of the house"): with the plan at its smallest, pinching closed draws the way-out
     film's first moments along with the fingers; a big pinch (PULL) leaves, letting go before that springs back. */
  /* 12-18 owner ("the pull out by scroll or pinching isn't good: first, it should work only when the zoom is completely
     out; then it should make you feel that a big pinch/scroll will take you out; if it's small it doesn't complete"): a
     longer pull (PULL), the film follows with growing resistance, a gesture that began zoomed in never pulls, and the
     wheel pulls the same way as the pinch. */
  /* 12-19 owner ("it looks like a glitch, not something intentional; add a vibration and/or a sound", with a video of
     Instagram's pull-to-turn-on): the plan gives a little under the pull, a ring fills with "keep going to leave the
     house"; once full it turns yellow, the phone ticks (vibration + tap sound) and reads "let go to leave"; letting go
     then leaves the floor the normal way, letting go early springs back. The wheel and the trackpad "let go" when they
     stop for a moment. */
  const PULL = 120;
  let pull = 0;
  let pullTimer = 0;
  let pullAnim = 0;
  let pullArmed = false;
  const pullEl = document.createElement('div');
  pullEl.className = 'wx-pullout';
  pullEl.hidden = true;
  pullEl.innerHTML = '<svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="16" class="wx-pull-track"/><circle cx="20" cy="20" r="16" class="wx-pull-fill" pathLength="100"/><path d="M14 20h12M20 14l-6 6 6 6" class="wx-pull-arrow"/></svg><span></span>';
  $.plan.append(pullEl);
  const paintPull = () => {
    const k = Math.min(1, pull / PULL);
    if (pull <= 0.5) { pullEl.hidden = true; if (pv && pv.zoom < 1) { pv.zoom = 1; applyPlan(); } return; }
    pullEl.hidden = false;
    if (cardBox) {
      const pb = (pv && pv.pad && pv.pad.b) || 0;
      pullEl.style.left = `${cardBox.x + cardBox.w / 2}px`;
      pullEl.style.top = `${cardBox.y + cardBox.h - pb - 16}px`;
    }
    pullEl.style.setProperty('--k', k.toFixed(3));
    const armed = k >= 1;
    if (armed !== pullArmed) {
      pullArmed = armed;
      pullEl.classList.toggle('is-armed', armed);
      if (armed) {
        try { if (navigator.vibrate) navigator.vibrate(14); } catch (error) { /* not on this device */ }
        if (window.Sound) Sound.play('tick');
      }
    }
    pullEl.querySelector('span').textContent = armed ? (ar() ? 'اترك للخروج من المنزل' : 'Let go to leave the house') : (ar() ? 'واصل للخروج من المنزل' : 'Keep going to leave the house');
    /* the plan gives a little, more slowly the further it goes */
    if (pv) { pv.zoom = 1 - 0.06 * k * (2 - k); applyPlan(); }
  };
  const pullRelease = () => {
    clearTimeout(pullTimer);
    cancelAnimationFrame(pullAnim);
    const h = H();
    if (pullArmed && h && !h.busy && h.mode === 'floor') {
      pull = 0;
      pullArmed = false;
      pullEl.classList.remove('is-armed');
      paintPull();
      const g = G();
      if (g && g.running) g.stop();
      planCtx.back = null;
      wheelUntil = performance.now() + 100000;
      unlockAll();
      if (window.Sound) Sound.play('leave');
      h.exitFloor();
      return;
    }
    const from = pull;
    const t0 = performance.now();
    const back = () => {
      const k = Math.min(1, (performance.now() - t0) / 240);
      pull = from * (1 - easeOut(k));
      paintPull();
      if (k < 1) pullAnim = requestAnimationFrame(back); else { pull = 0; paintPull(); }
    };
    pullAnim = requestAnimationFrame(back);
  };
  const pullSet = (v) => {
    const h = H();
    if (!h || h.busy || h.mode !== 'floor') return;
    cancelAnimationFrame(pullAnim);
    pull = clamp(v, 0, PULL * 1.1);
    paintPull();
  };
  const pullBy = (dy) => {
    pullSet(pull + dy);
    clearTimeout(pullTimer);
    pullTimer = setTimeout(pullRelease, 280);
  };
  let gestureZoom = 1;
  const wheelStep = (into) => {
    const h = H();
    if (!h) return;
    /* Going in by pinch or scroll is off (owner 12-19: "remove pinch or scroll to go in"): only out remains. */
    if (into) return;
    unlockAll();
    if (screen === 'rest') {
      if (into && !h.busy) goFloor(h.hoverLevel != null ? h.hoverLevel : 0);
    } else if (screen === 'plan') {
      if (h.busy || h.mode !== 'floor') return;
      if (into) { if (hoverStop) goToRoom(hoverStop); else if (footAction) footAction(); }
      /* out of a plan is always out to the house (owner 12-17: "pinching moves the user from the room to the plan, another
         pinch should take me outside"); the way back to the room is the plan's own button */
      else { const g = G(); if (g && g.running) g.stop(); planCtx.back = null; h.exitFloor(); }
    } else if (screen === 'room') {
      if (into) { if (W() && W().takeHot) W().takeHot(); }
      else openPlanFromRoom();
    }
  };
  /* Two-finger scroll on a trackpad sends many small steps and then a long glide: each step in or out needs a clear push
     (36 px), and nothing more counts until the glide has stopped for 250 ms (owner 12-17: "the scroll/pinch (mouse pad)
     doesn't work"). A trackpad pinch comes as ctrl + wheel: pinch open = in, pinch closed = out, everywhere (the plan's own zoom is its + and - buttons). Was: on the plan it zoomed until the plan was at its
     smallest, then a further pinch closed steps out; anywhere else, pinch open = in, pinch closed = out. The browser's own
     page zoom is kept off. */
  let lastWheel = 0;
  window.addEventListener('wheel', (event) => {
    if (event.ctrlKey) event.preventDefault();
    if (sheet || detailsOpen || menuOpen) return;
    if (event.target.closest && event.target.closest('.wx-sheet, .wx-details, .wx-menu, .minimap')) return;
    const now = performance.now();
    const gap = now - lastWheel;
    lastWheel = now;
    const dy = event.deltaY * (event.deltaMode === 1 ? 33 : 1);
    if (gap > 250) gestureZoom = pv && screen === 'plan' ? pv.zoom : 1;
    if (acting || now < wheelUntil) { if (gap > 250) wheelUntil = 0; else { wheelSum = 0; pinchSum = 0; return; } }
    if (event.ctrlKey) {
      /* a trackpad pinch is small in wheel terms (a gentle pinch is under 10), so a little is enough (owner 12-17: "pinch
         doesnt work" in a room and on the plan) */
      /* on the plan the pinch zooms it (the card's wheel handler); pinched closed at the smallest, it pulls the way out */
      if (screen === 'plan' && pv) {
        if (gestureZoom > 1.01 || pv.zoom > 1.01 || (dy < 0 && pull <= 0)) { pinchSum = 0; return; }
        pullBy(dy);
        return;
      }
      pinchSum += dy;
      if (Math.abs(pinchSum) < 4) return;
      const into = pinchSum < 0;
      pinchSum = 0;
      wheelUntil = now + 100000;
      wheelStep(into);
      return;
    }
    /* the wheel down on the plan pulls the way out like the pinch (only with the plan fully zoomed out) */
    if (screen === 'plan' && pv && (dy > 0 || pull > 0)) {
      if (gestureZoom > 1.01 || pv.zoom > 1.01) { wheelSum = 0; return; }
      pullBy(dy * 0.8);
      return;
    }
    wheelSum += dy;
    if (Math.abs(wheelSum) < 36) return;
    const into = wheelSum < 0;
    wheelSum = 0;
    wheelUntil = now + 100000;
    wheelStep(into);
  }, { passive: false });
  /* Two fingers drawn together in a room step out to the floor's plan, as the wheel down (the old site's pinch). */
  let pinchFrom = null;
  const fingerGap = (list) => Math.hypot(list[0].clientX - list[1].clientX, list[0].clientY - list[1].clientY);
  document.addEventListener('touchstart', (event) => { pinchFrom = event.touches.length === 2 && screen === 'room' ? fingerGap(event.touches) : null; }, { capture: true, passive: true });
  document.addEventListener('touchmove', (event) => {
    if (pinchFrom === null || event.touches.length !== 2 || screen !== 'room') return;
    if (fingerGap(event.touches) < pinchFrom * 0.65) { pinchFrom = null; openPlanFromRoom(); }
  }, { capture: true, passive: true });
  document.addEventListener('touchend', (event) => { if (event.touches.length < 2) pinchFrom = null; }, { capture: true, passive: true });

  /* The doorways between stops are back (2026-12-17, owner: "keep the way i could move in the site"): in a room the
     visitor can go through any doorway; doing so ends the guide's run, and Next picks it up from the room reached. */
  window.addEventListener('walk-door', () => {
    const g = G();
    if (g && g.running) g.stop();
    /* a paused guide holds the move films (walkthrough paused): the visitor's own move always plays */
    if (W()) W().paused = false;
    clearCaption();
    paintMid();
  });

  /* The guide's way to the next floor (owner 12-18: "from the kitchen to the other floor it didn't zoom out fully first"):
     the plan comes in close on the room he leaves, then zooms out to the whole floor before the switch. */
  const guideZoomFrom = (stop) => { zoomFromStop = stop; };
  const guideZoomOut = async () => {
    if (!pv || screen !== 'plan') return;
    await tweenView({ zoom: homeZoom(), panX: 0, panY: 0 }, reduce ? 0 : 1700, (k) => k * k * (3 - 2 * k));
    await wait(reduce ? 0 : 500);
  };
  window.SiteUIHooks = { beforeEnterFromPlan: (stop) => drawIn(stop), back, guideZoomFrom, guideZoomOut };
  paint();
})();
