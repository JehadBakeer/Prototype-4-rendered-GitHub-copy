// Stress test of Prototype 4 (rendered): fast, unpredictable input in quick succession for a few minutes.
// Run: node --experimental-websocket stress.js <label> [minutes=4] [seed=1]
// ONE separate visible Brave (own profile, port 9335), closed at the end. Logs freezes (>100 ms frames, with their causes),
// console errors, stuck states (a mode or a move that never ends), and video / listener / memory growth.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const label = process.argv[2] || 'stress';
const minutes = Number(process.argv[3] || 4);
let seed = Number(process.argv[4] || 1);
const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const PORT = 9335;
const BRAVE = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const DIR = path.join(__dirname, 'brave-measure');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const t00 = Date.now();
const log = (...a) => console.log(((Date.now() - t00) / 1000).toFixed(1).padStart(6), ...a);

(async () => {
  const brave = spawn(BRAVE, [`--user-data-dir=${DIR}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--no-default-browser-check',
    '--window-position=0,0', '--window-size=1550,880', '--new-window', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 200; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch (e) {} await sleep(300); }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const wait = new Map();
  const errors = [];
  ws.addEventListener('message', (e) => {
    const m = JSON.parse(e.data);
    if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') { const d = m.params.exceptionDetails; errors.push(((d.exception && d.exception.description) || d.text).split('\n').slice(0, 2).join(' ')); log('EXCEPTION', errors[errors.length - 1]); }
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') { const s = m.params.args.map((a) => a.value || a.description || '').join(' ').slice(0, 200); errors.push(s); log('CONSOLE ERROR', s); }
  });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return m.result && m.result.result && m.result.result.value; };
  const until = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(100); } return false; };
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: extra.down ? 1 : 0, clickCount: extra.count || (type === 'mouseMoved' ? 0 : 1), ...extra });
  const click = async (x, y, count = 1) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, { count }); await sleep(20); await mouse('mouseReleased', x, y, { count }); };
  const dbl = async (x, y) => { await click(x, y, 1); await sleep(60); await click(x, y, 2); };
  const wheel = (x, y, dy) => send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY: dy });
  const key = async (k, code) => { await send('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, windowsVirtualKeyCode: code }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code, windowsVirtualKeyCode: code }); };
  const drag = async (x0, y0, dx, ms) => {
    await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0); const t = Date.now();
    while (Date.now() - t < ms) { const k = (Date.now() - t) / ms; await mouse('mouseMoved', x0 + dx * Math.sin(k * Math.PI * (1 + Math.floor(rnd() * 3))), y0, { down: 1 }); await sleep(8); }
    await mouse('mouseReleased', x0 + dx, y0);
  };
  const spots = async (sel) => js(`[...document.querySelectorAll(${JSON.stringify(sel)})].filter((e) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[hidden]'); }).map((e) => { const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; })`);

  await send('Page.enable'); await send('Runtime.enable'); await send('Performance.enable'); await send('Network.enable'); await send('Network.clearBrowserCache');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(__dirname, 'probe.js'), 'utf8') });
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: 'http://localhost:4193/' });
  await until("document.readyState === 'complete'", 30000);
  await until("document.getElementById('start-walk') && !document.getElementById('start-walk').hidden", 60000);
  const [W, H] = await js('[innerWidth, innerHeight]');
  const mode = () => js("document.getElementById('app').dataset.mode");
  const stateExpr = `({ mode: document.getElementById('app').dataset.mode, wbusy: !!(window.Walkthrough && Walkthrough.busy), room: window.Walkthrough && Walkthrough.room,
    videos: document.querySelectorAll('video').length, playing: [...document.querySelectorAll('video')].filter((v) => !v.paused && !v.ended).length,
    flying: document.getElementById('app').classList.contains('flying'), card: !document.getElementById('room-card').hidden,
    loading: !document.getElementById('loading').hidden })`;
  const t0 = await js('performance.now()');
  const heap0 = (await send('Performance.getMetrics')).result.metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  const stuck = [];
  let lastChange = Date.now(); let lastKey = '';
  const counts = {};
  const actions = {
    any: [
      async () => { await key('Escape', 27); },
      async () => { await wheel(W / 2 + (rnd() - 0.5) * 400, H / 2 + (rnd() - 0.5) * 300, rnd() < 0.5 ? -120 : 120); },
      async () => { for (let i = 0; i < 4; i++) { await wheel(W / 2, H / 2, rnd() < 0.5 ? -120 : 120); await sleep(30); } },
      async () => { await click(W * (0.2 + rnd() * 0.6), H * (0.2 + rnd() * 0.6)); },
      async () => { await dbl(W * (0.25 + rnd() * 0.5), H * (0.25 + rnd() * 0.5)); },
      async () => { const s = await spots('#unit-floors button, #to-orbit, #start-walk, .orbit-button, #orbit-button'); if (s && s.length) await click(...pick(s)); },
    ],
    building: [
      async () => { await drag(W * (0.3 + rnd() * 0.4), H * 0.55, (rnd() - 0.5) * 900, 150 + rnd() * 700); },
      async () => { await drag(W * 0.5, H * 0.55, (rnd() - 0.5) * 1400, 80 + rnd() * 200); },
      async () => { await click(W * (0.35 + rnd() * 0.3), H * (0.35 + rnd() * 0.35)); },
    ],
    floor: [
      async () => { const s = await spots('#markers .marker'); if (s && s.length) await click(...pick(s)); },
      async () => { const s = await spots('#markers .marker'); if (s && s.length) await dbl(...pick(s)); },
      async () => { const s = await spots('#room-card-go'); if (s && s.length) await click(...pick(s)); },
      async () => { const s = await spots('#unit-floors button'); if (s && s.length) { await click(...pick(s)); await sleep(80); await click(...pick(s)); } },
      async () => { const s = await spots('#plan-start'); if (s && s.length) await click(...pick(s)); },
    ],
    show: [
      async () => { const s = await spots('.tour-door'); if (s && s.length) await click(...pick(s)); },
      async () => { const r = await js(`(() => { const ms = [...document.querySelectorAll('.minimap-target')]; if (!ms.length) return null; return ms.map((g) => { const b = g.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2]; }); })()`);
        if (r && r.length) { const box = await spots('.minimap'); if (box && box.length) await mouse('mouseMoved', ...box[0]); await sleep(150); await click(...pick(r)); } },
      async () => { await drag(W * 0.5, H * 0.5, (rnd() - 0.5) * 800, 200 + rnd() * 500); },
      async () => { const s = await spots('#tour-views button'); if (s && s.length) await click(...pick(s)); },
      async () => { await key('ArrowRight', 39); },
    ],
  };
  log('start', W, H, 'for', minutes, 'min');
  const end = Date.now() + minutes * 60000;
  let n = 0;
  while (Date.now() < end) {
    const m = (await mode()) || 'building';
    const pool = rnd() < 0.35 ? actions.any : (actions[m] || actions.any);
    const name = `${m}:${pool === actions.any ? 'any' : m}`;
    try { await pick(pool)(); } catch (e) { log('action failed', e.message); }
    counts[name] = (counts[name] || 0) + 1;
    n += 1;
    await sleep(rnd() < 0.7 ? 40 + rnd() * 250 : 400 + rnd() * 1500);
    if (n % 8 === 0) {
      const s = await js(stateExpr);
      const k = JSON.stringify([s.mode, s.wbusy, s.flying, s.room]);
      if (k !== lastKey) { lastKey = k; lastChange = Date.now(); }
      if ((s.mode === 'moving' || s.wbusy || s.flying) && Date.now() - lastChange > 12000) { stuck.push({ at: ((Date.now() - t00) / 1000).toFixed(0), ...s }); log('STUCK?', JSON.stringify(s)); lastChange = Date.now(); }
      if (n % 40 === 0) log('state', JSON.stringify(s));
    }
  }
  log('quiet: letting everything settle 12 s');
  await sleep(12000);
  const after = await js(stateExpr);
  const settleOk = !(after.mode === 'moving' || after.wbusy || after.flying);
  // Can it still get back to the orbit and turn? (Esc a few times.)
  for (let i = 0; i < 4; i++) { await key('Escape', 27); await sleep(2500); }
  const backOk = await until(`document.getElementById('app').dataset.mode === 'building'`, 15000);
  const t1 = await js('performance.now()');
  const score = await js(`__probe.score(${t0}, ${t1})`);
  const heap1 = (await send('Performance.getMetrics')).result.metrics.find((m) => m.name === 'JSHeapUsedSize').value;
  const freezes = (score.loaf || []).filter((l) => l.d > 100);
  const byCause = {};
  freezes.forEach((l) => { const c = l.scripts.length ? l.scripts[0].f : `render/layout ${l.render > l.d / 2 ? 'render' : 'other'}`; (byCause[c] = byCause[c] || []).push(l.d); });
  const out = { label, minutes, actions: n, counts, frames: score.frames, p95: score.p95, max: score.max, missed: score.missed, longTasks: score.longTasks,
    freezes100: freezes.length, worst: freezes.map((l) => l.d).sort((a, b) => b - a).slice(0, 8), byCause,
    errors: [...new Set(errors)], stuck, settleState: after, settleOk, backToOrbitOk: backOk, heapMB: [+(heap0 / 1e6).toFixed(1), +(heap1 / 1e6).toFixed(1)] };
  fs.writeFileSync(path.join(__dirname, `stress-${label}.json`), JSON.stringify({ ...out, loaf: freezes }, null, 1));
  console.log(JSON.stringify(out, null, 1));
  ws.close(); brave.kill(); spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
})().catch((e) => { console.error(e); process.exit(1); });
