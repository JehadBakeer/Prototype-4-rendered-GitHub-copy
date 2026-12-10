// Seek-time bench for orbit film candidates. Run: node --experimental-websocket seekbench.js <folder> <file1.mp4> [file2.mp4 ...]
// Serves <folder> on port 4199, opens ONE separate visible Brave, loads each film whole as a blob (as app.js does), times
// 300 forward +2-frame seeks (the slow turn), 200 +-1..6-frame seeks (a drag) and 150 random seeks, then closes it.
const http = require('http');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const [dir, ...files] = process.argv.slice(2);
const PORT = 9334;
const BRAVE = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const PROFILE = path.join(__dirname, 'brave-measure');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = http.createServer((req, res) => {
  const name = decodeURIComponent(req.url.split('?')[0].slice(1));
  if (!name) { res.writeHead(200, { 'content-type': 'text/html' }); res.end('<!doctype html><body style="background:#000"><video id=v muted playsinline style="width:854px"></video>'); return; }
  const f = path.join(dir, name);
  if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
  res.writeHead(200, { 'content-type': 'video/mp4', 'access-control-allow-origin': '*' });
  fs.createReadStream(f).pipe(res);
}).listen(4199);

(async () => {
  const brave = spawn(BRAVE, [`--user-data-dir=${PROFILE}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--no-default-browser-check',
    '--window-position=0,0', '--window-size=1000,700', '--new-window', 'http://localhost:4199/'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 200; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page' && t.url.includes('4199'))) break; } catch (e) {} await sleep(300); }
  const page = targets.find((t) => t.type === 'page' && t.url.includes('4199'));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const wait = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 400)); return m.result.result.value; };
  await send('Page.bringToFront');
  await sleep(1500);
  console.log('page', page.url);
  if (process.env.COMPARE) {
    // Frame-for-frame check of files[1] against files[0]: mean difference at offsets -2..2 on a few frames.
    const r = await js(`(async () => {
      const load = async (f) => { const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(await (await fetch('/' + f)).blob());
        await new Promise((ok) => v.addEventListener('loadeddata', ok, { once: true })); return v; };
      const a = await load('${files[0]}'), b = await load('${files[1]}');
      const at = (v, fr) => new Promise((ok) => { v.addEventListener('seeked', () => setTimeout(ok, 30), { once: true }); v.currentTime = (fr + 0.25) / 120; });
      const c = document.createElement('canvas'); c.width = 214; c.height = 120; const x = c.getContext('2d', { willReadFrequently: true });
      const px = (v) => { x.drawImage(v, 0, 0, 214, 120); return x.getImageData(0, 0, 214, 120).data; };
      const out = [];
      for (const fr of [7, 1001, 2502, 4003, 6001]) {
        await at(a, fr); const pa = px(a); const row = { fr };
        for (const o of [-2, -1, 0, 1, 2]) { await at(b, fr + o); const pb = px(b); let d = 0, s = 0; for (let i = 0; i < pa.length; i += 4) { d += Math.abs(pa[i] - pb[i]) + Math.abs(pa[i+1] - pb[i+1]) + Math.abs(pa[i+2] - pb[i+2]); s += (pb[i] + pb[i+1] + pb[i+2]) - (pa[i] + pa[i+1] + pa[i+2]); } row['d' + o] = +(d / (pa.length / 4) / 3).toFixed(2); if (o === 0) row.bright = +(s / (pa.length / 4) / 3).toFixed(2); }
        out.push(row);
      }
      return out;
    })()`);
    console.log(JSON.stringify(r));
    files.length = 0;
  }
  for (const f of files) {
    console.log('bench', f);
    const r = await js(`(async () => {
      const v = document.getElementById('v');
      const blob = await (await fetch('/${f}')).blob();
      v.src = URL.createObjectURL(blob);
      await new Promise((ok) => { if (v.readyState >= 2) ok(); v.addEventListener('loadeddata', ok, { once: true }); setTimeout(ok, 10000); });
      const fps = 120, N = 6480;
      const seekTo = (fr) => new Promise((ok) => { const t = performance.now(); let done = false;
        const end = () => { if (!done) { done = true; ok([performance.now() - t]); } };
        v.addEventListener('seeked', () => { end(); }, { once: true }); setTimeout(end, 1500); v.currentTime = (fr + 0.25) / fps; });
      const pct = (a, p) => { const s = [...a].sort((x, y) => x - y); return +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(1); };
      const run = async (frames) => { const out = []; for (const fr of frames) { const [ms] = await seekTo(fr); out.push(ms); } return { p50: pct(out, 0.5), p95: pct(out, 0.95), max: pct(out, 1), over17: out.filter((x) => x > 17).length }; };
      await seekTo(100);
      let a = 1000; const seq = Array.from({ length: 300 }, () => (a += 2));
      let b = 3000; const drag = Array.from({ length: 200 }, (_, i) => (b += (1 + (i * 7) % 6) * (i % 40 < 20 ? 1 : -1)));
      const rnd = Array.from({ length: 150 }, (_, i) => (i * 2654435761 >>> 0) % N);
      return { file: '${f}', MB: +(blob.size / 1e6).toFixed(1), turn: await run(seq), drag: await run(drag), random: await run(rnd) };
    })()`);
    console.log(JSON.stringify(r));
  }
  ws.close(); brave.kill(); spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' }); server.close();
  setTimeout(() => process.exit(0), 500);
})().catch((e) => { console.error(e); process.exit(1); });
