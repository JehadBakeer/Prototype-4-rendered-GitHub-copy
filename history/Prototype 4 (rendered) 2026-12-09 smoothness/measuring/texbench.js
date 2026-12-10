// Times the steps of putting one stop picture (shots/*.jpg) on the graphics card, as walkthrough.js does, in a blank page
// served by the site: decode, allocate, strips. Run: node --experimental-websocket texbench.js [port=9337]
const { spawn } = require('child_process');
const path = require('path');
const PORT = Number(process.argv[2] || 9337);
const BRAVE = 'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe';
const DIR = path.join(__dirname, 'brave-exp2');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const brave = spawn(BRAVE, [`--user-data-dir=${DIR}`, `--remote-debugging-port=${PORT}`, '--no-first-run', '--no-default-browser-check',
    '--window-position=0,0', '--window-size=1000,700', '--new-window', 'http://localhost:4193/style.css'], { stdio: 'ignore' });
  let targets;
  for (let i = 0; i < 200; i++) { try { targets = await (await fetch(`http://127.0.0.1:${PORT}/json`)).json(); if (targets.some((t) => t.type === 'page' && t.url.includes('4193'))) break; } catch (e) {} await sleep(300); }
  const page = targets.find((t) => t.type === 'page' && t.url.includes('4193'));
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r));
  let id = 0; const wait = new Map();
  ws.addEventListener('message', (e) => { const m = JSON.parse(e.data); if (m.id && wait.has(m.id)) { wait.get(m.id)(m); wait.delete(m.id); } });
  const send = (method, params = {}) => new Promise((r) => { id += 1; wait.set(id, r); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expr) => { const m = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); return m.result.exceptionDetails ? JSON.stringify(m.result.exceptionDetails).slice(0, 300) : m.result.result.value; };
  await send('Page.enable'); await send('Page.bringToFront'); await send('Page.navigate', { url: 'http://localhost:4193/style.css' });
  await sleep(2500); console.log(await js('location.href'));
  const r = await js(`(async () => {
    const tour = await (await fetch('http://localhost:4193/tour.json')).json();
    const files = Object.values(tour.rooms).map((r) => r.image).slice(0, 5);
    const c = document.createElement('canvas'); document.body.append(c); const gl = c.getContext('webgl2') || c.getContext('webgl');
    const fin = () => { const px = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); };
    const fb = gl.createFramebuffer();
    const t = () => performance.now();
    const out = [];
    for (const f of files) {
      const row = { f };
      const blob = await (await fetch('http://localhost:4193/' + f)).blob();
      let a = t(); const bmp = await createImageBitmap(blob, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); row.decode = Math.round(t() - a); row.size = bmp.width + 'x' + bmp.height;
      const w = bmp.width, h = bmp.height;
      a = t(); const tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, w, h, 0, gl.RGB, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0); fin(); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      row.allocRGB = Math.round(t() - a);
      // strips of 64 rows through a 2D canvas (the quiet path)
      const sc = document.createElement('canvas'); sc.width = w; sc.height = 64; const sp = sc.getContext('2d');
      const strips = [];
      for (let y = 0; y < Math.min(h, 640); y += 64) { a = t(); sp.drawImage(bmp, 0, y, w, 64, 0, 0, w, 64); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGB, gl.UNSIGNED_BYTE, sc); fin(); strips.push(Math.round(t() - a)); }
      row.strip64canvas = strips.join(',');
      // bands of 512 rows straight from a cropped bitmap (the needed path)
      const bands = [];
      for (let y = 0; y < Math.min(h, 2048); y += 512) { const b = await createImageBitmap(bmp, 0, y, w, 512, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); a = t(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGB, gl.UNSIGNED_BYTE, b); fin(); bands.push(Math.round(t() - a)); b.close(); }
      row.band512bitmap = bands.join(',');
      // 128-row bands, RGBA texture, from bitmap
      const tex2 = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex2);
      a = t(); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex2, 0); fin(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); row.allocRGBA = Math.round(t() - a);
      const b2 = [];
      for (let y = 0; y < Math.min(h, 1024); y += 128) { const b = await createImageBitmap(bmp, 0, y, w, 128, { premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); a = t(); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, b); fin(); b2.push(Math.round(t() - a)); b.close(); }
      row.band128rgba = b2.join(',');
      gl.deleteTexture(tex); gl.deleteTexture(tex2); bmp.close();
      out.push(row);
    }
    return out;
  })()`);
  console.log(JSON.stringify(r, null, 1));
  ws.close(); brave.kill(); spawn('taskkill', ['/F', '/T', '/PID', String(brave.pid)], { stdio: 'ignore' });
  setTimeout(() => process.exit(0), 500);
})().catch((e) => { console.error(e); process.exit(1); });
