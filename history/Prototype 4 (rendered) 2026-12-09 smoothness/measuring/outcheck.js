// Floor-out check only: on each floor, the Orbit button's way out, counting the flight's frames shown.
// Run: node --experimental-websocket outcheck.js [old]   ("old" hides the hurried films, as before 2026-12-10)
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const OLD = process.argv[2] === 'old';
const PORT = 9339;
const BRAVE = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const brave = spawn(BRAVE, [`--user-data-dir=${path.join(__dirname, 'brave-exp2')}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--window-position=0,0', '--window-size=1550,880', '--new-window', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 200; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch (e) {} await sleep(300); }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const wait = new Map(); const errs = [];
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text); });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return m.result.result && m.result.result.value; };
  const until = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(100); } return false; };
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.clearBrowserCache');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(__dirname, 'probe.js'), 'utf8') });
  if (OLD) await send('Page.addScriptToEvaluateOnNewDocument', { source: `{ const f = window.fetch; window.fetch = (u, o) => f(u, o).then((r) => String(u).includes('flights.json') ? r.json().then((j) => { Object.values(j.levels).forEach((l) => l.forEach((it) => { delete it.outFast; })); return new Response(JSON.stringify(j)); }) : r); }` });
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: 'http://localhost:4193/' });
  await until("!!document.getElementById('start-walk') && !document.getElementById('start-walk').hidden", 90000);
  await sleep(4000);
  const [W, H] = await js('[innerWidth, innerHeight]');
  const out = [];
  for (const level of [0, 1, 2]) {
    await until("document.getElementById('app').dataset.mode === 'building'");
    await sleep(2500);
    for (let y = H * 0.75; y > H * 0.25; y -= 15) { await mouse('mouseMoved', W / 2, y); await sleep(40); if (!(await js("document.getElementById('tip').hidden"))) { await mouse('mousePressed', W / 2, y); await mouse('mouseReleased', W / 2, y); break; } }
    await until("document.getElementById('app').dataset.mode === 'floor'");
    await sleep(1500);
    const idx = await js(`(() => { const bs = [...document.querySelectorAll('#unit-floors button')]; return bs.length > ${level} ? ${level} : -1; })()`);
    const pressed = await js(`[...document.querySelectorAll('#unit-floors button')].findIndex((b) => b.getAttribute('aria-pressed') === 'true')`);
    if (idx >= 0 && idx !== pressed) { await js(`document.querySelectorAll('#unit-floors button')[${idx}].click(), true`); await sleep(2500); await until("document.getElementById('app').dataset.mode === 'floor'"); }
    const onLevel = await js(`[...document.querySelectorAll('#unit-floors button')].findIndex((b) => b.getAttribute('aria-pressed') === 'true')`);
    await sleep(3500);
    const t0 = await js('performance.now()');
    await js("document.getElementById('to-orbit').click(), true");
    await until("document.getElementById('app').dataset.mode === 'building'", 10000);
    await sleep(1200);
    const s = await js(`__probe.score(${t0}, performance.now())`);
    const v = s.vids.find((x) => x.v.startsWith('flight-video')) || {};
    out.push({ level: onLevel, film: v.v, presented: (v.n || 0) + (v.skippedPresent || 0), callbacks: v.n, skipped: v.skippedPresent, gapP95: v.gapP95, gapMax: v.gapMax, pageWorst: s.max });
    console.log(JSON.stringify(out[out.length - 1]));
  }
  console.log('errors', JSON.stringify(errs));
  ws.close(); brave.kill(); spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
})().catch((e) => { console.error(e); process.exit(1); });
