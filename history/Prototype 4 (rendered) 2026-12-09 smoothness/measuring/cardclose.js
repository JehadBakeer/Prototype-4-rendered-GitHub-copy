// Room card close check: opens a plan, opens a room's card, presses on the card, and reports how soon it is gone,
// whether its fading copy is cleaned up, then double-presses a card (should go inside). Errors listed.
// Run: node --experimental-websocket cardclose.js <url>
const { spawn } = require('child_process');
const path = require('path');
const URL0 = process.argv[2];
const PORT = 9340;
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
    if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description.slice(0, 200) : m.params.exceptionDetails.text); });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return m.result.result && m.result.result.value; };
  const until = async (expr, ms = 30000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(150); } return false; };
  const mouse = (type, x, y, count = 1) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : count });
  const click = async (x, y, count = 1) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y, count); await sleep(40); await mouse('mouseReleased', x, y, count); };
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.bringToFront');
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await send('Page.navigate', { url: URL0 });
  await until("document.readyState === 'complete'");
  await sleep(14000);
  const skip = await js("(() => { const s = document.getElementById('flight-skip') || [...document.querySelectorAll('button')].find((b) => /skip/i.test(b.textContent) && b.offsetParent); if (s && s.offsetParent) { s.click(); return true; } return false; })()");
  await sleep(4000);
  const [W, H] = await js('[innerWidth, innerHeight]');
  for (let y = H * 0.78; y > H * 0.25; y -= 15) { await mouse('mouseMoved', W / 2, y); await sleep(50); if (await js("document.getElementById('tip') && !document.getElementById('tip').hidden")) { await click(W / 2, y); break; } }
  const inFloor = await until("document.getElementById('app').dataset.mode === 'floor'", 15000);
  await sleep(3000);
  const markers = await js(`[...document.querySelectorAll('#markers .marker')].filter((m) => m.offsetParent).map((m) => { const r = m.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })`);
  const res = { skip, inFloor, markers: markers ? markers.length : 0 };
  if (markers && markers.length) {
    await click(...markers[0]);
    await sleep(500);
    res.cardOpen = await js("!document.getElementById('room-card').hidden");
    const c = await js("(() => { const r = document.getElementById('room-card').getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; })()");
    await mouse('mouseMoved', ...c);
    await mouse('mousePressed', ...c);
    res.hiddenOnPress = await js("document.getElementById('room-card').hidden");
    res.ghostDuringFade = await js("document.querySelectorAll('.room-card').length");
    await sleep(40); await mouse('mouseReleased', ...c);
    await sleep(250);
    res.ghostAfter = await js("document.querySelectorAll('.room-card').length");
    res.modeAfterSinglePress = await js("document.getElementById('app').dataset.mode");
    res.cardAfterSinglePress = await js("!document.getElementById('room-card').hidden");
    await sleep(800);
    await click(...markers[0]);
    await sleep(600);
    const c2 = await js("(() => { const r = document.getElementById('room-card').getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; })()");
    await click(...c2, 1); await sleep(90); await click(...c2, 2);
    await sleep(2500);
    res.modeAfterDoublePress = await js("document.getElementById('app').dataset.mode");
  }
  res.errors = errs;
  console.log(JSON.stringify(res));
  ws.close(); brave.kill(); spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
})().catch((e) => { console.error(e); process.exit(1); });
