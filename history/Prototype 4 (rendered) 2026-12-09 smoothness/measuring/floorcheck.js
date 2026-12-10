// Screenshot of the rendered site at a stop: node --experimental-websocket shot.js <stop> <out.png>
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [stop, out] = process.argv.slice(2);
const PORT = 9338;
const BRAVE = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const brave = spawn(BRAVE, [`--user-data-dir=${path.join(__dirname, 'brave-exp2')}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--window-position=0,0', '--window-size=1550,880', '--new-window', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 200; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch (e) {} await sleep(300); }
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const wait = new Map();
  const errs = []; ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } if (m.method === 'Runtime.exceptionThrown') errs.push(m.params.exceptionDetails.exception ? m.params.exceptionDetails.exception.description : m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errs.push(JSON.stringify(m.params.args).slice(0, 200)); });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return m.result.result && m.result.result.value; };
  await send('Page.enable'); await send('Runtime.enable'); await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(__dirname, 'probe.js'), 'utf8') }); await send('Page.bringToFront');
  await send('Page.navigate', { url: 'http://localhost:4193/' });
  for (let i = 0; i < 150; i++) { if (await js("!!document.getElementById('start-walk') && !document.getElementById('start-walk').hidden")) break; await sleep(400); }
  await sleep(2500);
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  const [W, H] = await js('[innerWidth, innerHeight]');
  for (let y = H * 0.75; y > H * 0.3; y -= 20) { await mouse('mouseMoved', W / 2, y); await sleep(40); if (!(await js("document.getElementById('tip').hidden"))) { await mouse('mousePressed', W / 2, y); await mouse('mouseReleased', W / 2, y); break; } }
  for (let i = 0; i < 60; i++) { if (await js("document.getElementById('app').dataset.mode === 'floor'")) break; await sleep(250); }
  await sleep(4000);
  const t0 = await js('performance.now()');
  await js("document.getElementById('to-orbit').click(), true");
  for (let i = 0; i < 60; i++) { if (await js("document.getElementById('app').dataset.mode === 'building'")) break; await sleep(100); }
  await sleep(1500);
  const sc = await js(`__probe.score(${t0}, performance.now())`);
  console.log('floor out', JSON.stringify({ max: sc.max, missed: sc.missed, vids: sc.vids }));  const shot = await send('Page.captureScreenshot', { format: 'jpeg', quality: 70 });
  fs.writeFileSync(out, Buffer.from(shot.result.data, 'base64'));
  console.log('room', await js('Walkthrough.room'), 'errors', JSON.stringify(errs));
  ws.close(); brave.kill(); spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
})().catch((e) => { console.error(e); process.exit(1); });
