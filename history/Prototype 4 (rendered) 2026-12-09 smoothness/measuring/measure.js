// Frame-time measurement of Prototype 4 (rendered). Run: node --experimental-websocket measure.js <label>
// Starts ONE separate, visible Brave with its own profile and debugging port, runs the actions, prints a table, closes it.
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const label = process.argv[2] || 'run';
const only = process.argv[3] || '';
const PORT = 9333;
const BRAVE = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const DIR = path.join(__dirname, 'brave-measure');
const URL0 = 'http://localhost:4193/';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

(async () => {
  const brave = spawn(BRAVE, [`--user-data-dir=${DIR}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--no-default-browser-check',
    '--disable-features=BraveRewards', '--window-position=0,0', '--window-size=1550,880', '--new-window', 'about:blank'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 50; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page')) break; } catch (e) {} await sleep(300); }
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const wait = new Map();
  const traceEvents = []; let traceDone = null;
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); }
    if (m.method === 'Tracing.dataCollected') traceEvents.push(...m.params.value); if (m.method === 'Tracing.tracingComplete' && traceDone) traceDone(); });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (m.result && m.result.exceptionDetails) throw new Error(JSON.stringify(m.result.exceptionDetails).slice(0, 400)); return m.result && m.result.result && m.result.result.value; };
  const until = async (expr, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await js(expr)) return true; await sleep(100); } log('timeout:', expr); return false; };
  const mouse = (type, x, y, extra = {}) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons: extra.down ? 1 : 0, clickCount: extra.count || (type === 'mouseMoved' ? 0 : 1), ...extra });
  const click = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await sleep(40); await mouse('mouseReleased', x, y); };
  const dragPath = async (x0, y0, dx, dy, ms) => {
    await mouse('mouseMoved', x0, y0); await mouse('mousePressed', x0, y0); const t = Date.now(); let x = x0, y = y0;
    while (Date.now() - t < ms) { const k = (Date.now() - t) / ms; x = x0 + dx * k; y = y0 + dy * k; await mouse('mouseMoved', x, y, { down: 1, button: 'left' }); await sleep(8); }
    await mouse('mouseMoved', x0 + dx, y0 + dy, { down: 1, button: 'left' }); await mouse('mouseReleased', x0 + dx, y0 + dy);
  };
  const center = async (sel) => js(`(() => { const e = document.querySelector(${JSON.stringify(sel)}); if (!e) return null; const b = e.getBoundingClientRect(); return b.width ? [b.left + b.width / 2, b.top + b.height / 2] : null; })()`);
  const results = [];
  const seg = async (name, fn) => {
    if (only && !only.split(',').includes(name)) { await fn(); return; }
    const t0 = await js(`(performance.mark(${JSON.stringify('seg<' + name)}), performance.now())`);
    await fn();
    const t1 = await js(`(performance.mark(${JSON.stringify('seg>' + name)}), performance.now())`);
    const s = await js(`__probe.score(${t0}, ${t1})`);
    results.push({ name, ...s });
    log(name, JSON.stringify(s));
  };

  await send('Page.enable'); await send('Runtime.enable'); await send('Network.enable'); await send('Network.clearBrowserCache');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: fs.readFileSync(path.join(__dirname, 'probe.js'), 'utf8') });
  await send('Page.bringToFront');
  const TRACE = false; // Tracing needs the browser target; long animation frames (probe.js) name the causes instead.
  if (TRACE) await send('Tracing.start', { transferMode: 'ReportEvents', traceConfig: { includedCategories: ['devtools.timeline', 'blink.user_timing', 'toplevel'] } });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true });
  const mode = "document.getElementById('app').dataset.mode";

  await send('Page.navigate', { url: URL0 });
  await seg('load (under loading screen)', async () => {
    await until("document.readyState === 'complete'", 30000);
    await until("document.getElementById('loading') && document.getElementById('loading').hidden", 60000);
  });
  await seg('opening', async () => {
    await until("!document.getElementById('start-walk').hidden", 40000);
    await sleep(1000);
  });
  const vp = await js('[innerWidth, innerHeight]');
  const [W, H] = vp; log('viewport', W, H);
  await seg('orbit idle turn', async () => { await sleep(4000); });
  await seg('orbit drag slow+glide', async () => { await dragPath(W * 0.3, H * 0.55, 300, 0, 3000); await sleep(2500); });
  await seg('orbit drag fast+glide', async () => { await dragPath(W * 0.7, H * 0.55, -600, 0, 400); await sleep(3000); });
  await sleep(2500);

  // Find a point over the ground floor: move over a grid until the tip says floor 0... any floor will do; prefer ground.
  const findFloor = async (want) => {
    for (let y = H * 0.75; y > H * 0.25; y -= 20) for (let x = W * 0.35; x < W * 0.65; x += 40) {
      await mouse('mouseMoved', x, y); await sleep(30);
      const n = await js("document.getElementById('tip').hidden ? null : document.getElementById('tip-number').textContent");
      if (n !== null && (want === undefined || String(n).trim() === String(want))) return [x, y, n];
    }
    return null;
  };
  let spot = await findFloor('G') || await findFloor('0') || await findFloor('1') || await findFloor();
  log('floor spot', spot);
  await seg('floor in', async () => { await click(spot[0], spot[1]); await until(`${mode} === 'floor'`); await sleep(1200); });
  const floorBtn = async (i) => js(`(() => { const b = document.querySelectorAll('#unit-floors button')[${i}]; if (!b) return null; const r = b.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  const pressed = async () => js(`[...document.querySelectorAll('#unit-floors button')].findIndex((b) => b.getAttribute('aria-pressed') === 'true')`);
  const cur = await pressed(); log('floor index', cur);
  const other = cur === 0 ? 1 : 0;
  await seg('floor switch', async () => { const b = await floorBtn(other); await click(b[0], b[1]); await sleep(300); await until(`${mode} === 'floor'`); await sleep(1200); });
  await seg('floor switch back', async () => { const b = await floorBtn(cur); await click(b[0], b[1]); await sleep(300); await until(`${mode} === 'floor'`); await sleep(1200); });
  await seg('floor out', async () => { const b = await center('#to-orbit'); await click(b[0], b[1]); await sleep(300); await until(`${mode} === 'building'`); await sleep(1500); });
  await sleep(1500);
  spot = await findFloor('G') || await findFloor('0') || await findFloor('1') || await findFloor();
  await click(spot[0], spot[1]); await until(`${mode} === 'floor'`); await sleep(2500);
  // Room card on a room with a stop (dining if there is one).
  const marker = await js(`(() => { const ms = [...document.querySelectorAll('#markers .marker:not(.photo)')]; const m = ms.find((e) => /dining/i.test(e.textContent)) || ms[0]; const r = m.getBoundingClientRect(); return [r.left + 6, r.top + 8, m.textContent]; })()`);
  log('marker', marker);
  await seg('room card', async () => { await click(marker[0], marker[1]); await sleep(1200); });
  await seg('enter stop', async () => { const b = await center('#room-card-go'); await click(b[0], b[1]); await until(`${mode} === 'show' && window.Walkthrough && Walkthrough.room && !Walkthrough.busy`); await sleep(1500); });
  log('stop', await js('Walkthrough.room'));
  await sleep(1500);
  await seg('panorama drag', async () => { await dragPath(W * 0.4, H * 0.5, 350, 40, 1500); await sleep(600); await dragPath(W * 0.6, H * 0.5, -500, -40, 700); await sleep(600); });
  const real = await center('.photoreal-switch');
  if (real) {
    await seg('photoreal off', async () => { await click(real[0], real[1]); await sleep(1500); });
    await seg('photoreal on', async () => { await click(real[0], real[1]); await sleep(1500); });
  } else log('no photoreal switch here');
  await sleep(2500);
  // A move to a neighbouring stop, by its dot.
  const door = await js(`(() => { const d = [...document.querySelectorAll('.tour-door:not([hidden]):not(.is-soon):not(.is-behind)')][0]; if (!d) return null; const r = d.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  log('door', door);
  if (door) await seg('room-to-room film', async () => { await click(door[0], door[1]); await sleep(400); await until('!Walkthrough.busy', 20000); await sleep(800); });
  await sleep(3000);
  const far = await js(`(() => { const near = new Set(Walkthrough.ways().map((w) => w.to)); return Object.keys(Walkthrough.stops).find((k) => k !== Walkthrough.room && !near.has(k) && Walkthrough.canReach(k)) || null; })()`);
  log('far stop', far);
  if (far) {
    // Through the minimap if its group for that stop is there, else the same call the minimap makes.
    await seg('minimap trip', async () => { await js(`Walkthrough.goTo(${JSON.stringify(far)})`); await sleep(400); await until('!Walkthrough.busy', 40000); await sleep(800); });
  }
  const frames = await js('__probe.frames.length');
  const gpu = await js("(() => { const c = document.createElement('canvas').getContext('webgl'); const e = c && c.getExtension('WEBGL_debug_renderer_info'); return e ? c.getParameter(e.UNMASKED_RENDERER_WEBGL) : '?'; })()");
  log('gpu', gpu, 'frames', frames);
  const out = path.join(__dirname, `results-${label}.json`);
  fs.writeFileSync(out, JSON.stringify({ label, at: new Date().toISOString(), viewport: vp, gpu, results }, null, 1));
  console.log('\nseg'.padEnd(26), 'p95  max  late missed long | videos (stalls/p95)');
  results.forEach((r) => console.log(r.name.padEnd(25), String(r.p95).padStart(5), String(r.max).padStart(5), String(r.late).padStart(4), String(r.missed).padStart(5), String(r.longTasks).padStart(4), '|', r.seek ? `seek n${r.seek.n} p50 ${r.seek.p50} p95 ${r.seek.p95} max ${r.seek.max} >17:${r.seek.over17}` : '', '|', r.vids.map((v) => `${v.v.slice(0, 28)} ${v.stalls}/${v.n} ${v.gapP95}`).join('; ')));
  if (TRACE) {
    const done = new Promise((r) => { traceDone = r; });
    await send('Tracing.end'); await done;
    // Renderer main thread of the page: the thread named CrRendererMain whose events include our segment marks.
    const marks = traceEvents.filter((e) => e.cat && e.cat.includes('blink.user_timing') && /^seg[<>]/.test(e.name));
    const pid = marks.length ? marks[0].pid : null;
    const mainTid = (traceEvents.find((e) => e.pid === pid && e.name === 'thread_name' && e.args && e.args.name === 'CrRendererMain') || {}).tid;
    const segs = {};
    marks.forEach((m) => { const k = m.name.slice(4); segs[k] = segs[k] || {}; segs[k][m.name[3] === '<' ? 'a' : 'b'] = m.ts; });
    const main = traceEvents.filter((e) => e.pid === pid && e.tid === mainTid && e.ph === 'X');
    const big = main.filter((e) => e.dur > 8000);
    const tasks = main.filter((e) => e.name === 'RunTask' || e.name === 'ThreadControllerImpl::RunTask').filter((e) => e.dur > 50000);
    const label2 = (e) => { const d = e.args && e.args.data; if (!d) return e.name; if (d.functionName || d.url) return `${e.name} ${d.functionName || ''} ${(d.url || '').split('/').pop()}:${d.lineNumber || ''}`; if (d.type) return `${e.name} ${d.type}`; return e.name; };
    const lines = [];
    Object.entries(segs).forEach(([k, { a, b }]) => {
      tasks.filter((t) => t.ts >= a && t.ts <= b).forEach((t) => {
        const kids = big.filter((e) => e !== t && e.ts >= t.ts && e.ts + (e.dur || 0) <= t.ts + t.dur);
        const top = kids.sort((x, y) => y.dur - x.dur).slice(0, 7).map((e) => `${label2(e)} ${(e.dur / 1000).toFixed(0)}`);
        lines.push(`${k} @${((t.ts - a) / 1000).toFixed(0)}ms task ${(t.dur / 1000).toFixed(0)}ms: ${top.join(' | ')}`);
      });
    });
    // Long tasks on every other thread too (GPU process, compositor, media), named by process and thread.
    const tname = new Map(); const pname = new Map();
    traceEvents.forEach((e) => { if (e.name === 'thread_name') tname.set(e.pid + ':' + e.tid, e.args.name); if (e.name === 'process_name') pname.set(e.pid, e.args.name); });
    const other = traceEvents.filter((e) => e.ph === 'X' && e.dur > 60000 && !(e.pid === pid && e.tid === mainTid) && /RunTask/.test(e.name));
    Object.entries(segs).forEach(([k, { a, b }]) => {
      other.filter((t) => t.ts >= a && t.ts <= b).forEach((t) => {
        const kids = traceEvents.filter((e) => e.ph === 'X' && e.pid === t.pid && e.tid === t.tid && e !== t && e.dur > 10000 && e.ts >= t.ts && e.ts + e.dur <= t.ts + t.dur).sort((x, y) => y.dur - x.dur).slice(0, 5);
        lines.push(`${k} @${((t.ts - a) / 1000).toFixed(0)}ms [${pname.get(t.pid)}/${tname.get(t.pid + ':' + t.tid)}] ${(t.dur / 1000).toFixed(0)}ms: ${kids.map((e) => `${label2(e)} ${(e.dur / 1000).toFixed(0)}`).join(' | ')} ${t.args && t.args.src_func ? t.args.src_file + ':' + t.args.src_func : ''}`);
      });
    });
    lines.sort();
    fs.writeFileSync(path.join(__dirname, `trace-${label}.txt`), lines.join('\n'));
    console.log('\nLONG TASKS (>50 ms) by segment:\n' + lines.join('\n'));
  }
  console.log('\nLONG FRAMES (>90 ms) and what ran in them:');
  results.forEach((r) => (r.loaf || []).forEach((l) => console.log(r.name.padEnd(22), '@' + l.t, l.d + 'ms', 'render ' + l.render, 'layout ' + l.layout, '|', l.scripts.map((x) => x.d + 'ms ' + x.f + (x.forced ? ' forced ' + x.forced : '')).join(' ; '))));
  ws.close();
  brave.kill();
  spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' });
})().catch((e) => { console.error(e); process.exit(1); });
