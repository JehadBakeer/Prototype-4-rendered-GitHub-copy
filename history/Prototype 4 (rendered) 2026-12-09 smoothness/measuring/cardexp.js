// Room card experiment: opens a room's card on the ground floor plan several times with parts of its look switched off
// (injected CSS / stubs), and reports the worst frame and missed frames in the 1.2 s after each click.
// Run: node --experimental-websocket cardexp.js [port=9336] [profile=brave-exp1]
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const PORT = Number(process.argv[2] || 9336);
const BRAVE = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const DIR = path.join(__dirname, process.argv[3] || 'brave-exp1');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const VARIANTS = {
  willChange: '.room-card { will-change: transform, opacity; }',
  noPop0: '',
  asis: '',
  scaleOnly: '',
  fadeOnly: '',
  noPop: '',
};
(async () => {
  const brave = spawn(BRAVE, [`--user-data-dir=${DIR}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--no-default-browser-check',
    '--window-position=0,0', '--window-size=1550,880', '--new-window', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 200; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch (e) {} await sleep(300); }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const wait = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return m.result && m.result.result && m.result.result.value; };
  const until = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(100); } return false; };
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: 0, clickCount: type === 'mouseMoved' ? 0 : 1, ...extra });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await sleep(30); await mouse('mouseReleased', x, y); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(__dirname, 'probe.js'), 'utf8') });
  await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: 'http://localhost:4193/' });
  await until("document.getElementById('start-walk') && !document.getElementById('start-walk').hidden", 90000);
  if (process.env.NOPRELOAD) await js('Walkthrough.preload = async () => {}; true');
  await sleep(3000);
  // Open the ground floor plan through the floor button path the page offers (wheel up over the house).
  const [W, H] = await js('[innerWidth, innerHeight]');
  for (let y = H * 0.75; y > H * 0.3; y -= 20) { await mouse('mouseMoved', W / 2, y); await sleep(30); if (!(await js("document.getElementById('tip').hidden"))) { await click(W / 2, y); break; } }
  await until("document.getElementById('app').dataset.mode === 'floor'", 15000);
  await sleep(3000);
  const style = await js("(() => { const s = document.createElement('style'); s.id = 'exp'; document.head.append(s); return true; })()");
  const markers = await js(`[...document.querySelectorAll('#markers .marker:not(.photo)')].map((m) => { const r = m.getBoundingClientRect(); return [r.left + 6, r.top + 8]; })`);
  const out = {};
  for (const round of [1, 2]) {
    for (const [name, css] of Object.entries(VARIANTS)) {
      await js(`document.getElementById('exp').textContent = ${JSON.stringify(css)}; window.__popMode = ${JSON.stringify(name)}; true`);
      await js("Element.prototype.__animate = Element.prototype.__animate || Element.prototype.animate; Element.prototype.animate = function (k, o) { if (this.id !== 'room-card') return this.__animate(k, o); const m = window.__popMode; if (m === 'noPop' || m === 'noPop0') return { cancel() {} }; if (m === 'scaleOnly') k = k.map((f) => ({ ...f, opacity: 1 })); if (m === 'fadeOnly') k = k.map((f) => ({ ...f, transform: 'none' })); return this.__animate(k, o); }; true");
      for (let k = 0; k < 3; k++) {
        const m = markers[(k * 3 + round) % markers.length];
        await sleep(900);
        const t0 = await js('performance.now()');
        await click(m[0], m[1]);
        await sleep(1200);
        const t1 = await js('performance.now()');
        const s = await js(`__probe.score(${t0}, ${t1})`);
        (out[name] = out[name] || []).push(`${s.max}/${s.missed}`); if (s.max > 90) console.log(name, JSON.stringify(s.loaf), JSON.stringify(await js('__probe.long.slice(-3)')));
        await click(W - 30, H / 2);
        await sleep(400);
      }
    }
  }
  console.log('variant: worst frame ms / missed frames, per open');
  Object.entries(out).forEach(([k, v]) => console.log(k.padEnd(12), v.join('  ')));
  ws.close(); brave.kill(); spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
})().catch((e) => { console.error(e); process.exit(1); });
