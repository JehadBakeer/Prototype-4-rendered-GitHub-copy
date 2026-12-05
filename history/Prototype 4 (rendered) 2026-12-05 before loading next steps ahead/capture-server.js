/* The Wareef no render walkthrough's capture server (2026-12-01), made from the Bayt Al Bustan one.
   It receives the pictures the live 3D site makes (capture-in-wareef.js) and writes the walkthrough's files into the
   site folder (the folder above this one). It also serves that folder, so the walkthrough can be opened at
   http://localhost:4193.
   Run:  node "Prototype 4 (rendered)/tools/capture-server.js"
   GET  /...                    the walkthrough's own files
   GET  /script                 capture-in-wareef.js, for the live site's page to load
   POST /shot/<room>            a JPEG: shots/<room>.jpg (the stop's 360° picture)
   POST /frame/<clip>/<n>       one raw RGBA frame of a move (bottom row first), kept as a PNG in tools/.frames/<clip>/
                                only until the move is made into a video
   POST /finish/<clip>?fps=     joins that move's frames into moves/<clip>.mp4 and deletes them, so no frames are left
                                (owner's rule: no piles of frame images). There is no ffmpeg on this PC, so the frames
                                are joined by the video encoder built into Blender (make-video.py). Blender renders nothing.
   POST /tour                   tour.json and tour.js */
const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { execFile } = require('child_process');

const site = path.resolve(__dirname, '..');
const framesRoot = path.join(__dirname, '.frames');
const BLENDER = process.env.BLENDER || 'D:\\arct project\\Claude workshop\\render\\blender\\blender-5.2.3-windows-x64\\blender.exe';
const port = Number(process.argv[2]) || 4193;
const NAME = /^[a-z0-9-]{1,80}$/;
const STILL_FOLDERS = ['orbit', 'masks', 'plans', 'photos', 'pictures'];
const DATA_NAMES = ['orbit', 'plans', 'photos', 'flights'];
const VISIT_FIELDS = ['name', 'phone', 'email', 'date', 'time', 'people', 'homes', 'notes', 'at'];
const TYPES = { '.svg': 'image/svg+xml', '.woff2': 'font/woff2','.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.png': 'image/png' };

const read = (request) => new Promise((done, fail) => {
  const chunks = [];
  request.on('data', (chunk) => chunks.push(chunk));
  request.on('end', () => done(Buffer.concat(chunks)));
  request.on('error', fail);
});
const reply = (response, code, text = '') => {
  response.writeHead(code, { 'Content-Type': 'text/plain' });
  response.end(text);
};

/* A PNG from raw RGBA pixels that come bottom row first (as WebGL reads them), written top row first. */
const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
const crc32 = (buf) => { let c = -1; for (let i = 0; i < buf.length; i += 1) c = CRC[(c ^ buf[i]) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
function png(rgba, width, height) {
  const row = width * 4;
  const raw = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y += 1) {
    raw[y * (row + 1)] = 0;
    rgba.copy(raw, y * (row + 1) + 1, (height - 1 - y) * row, (height - y) * row);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4);
  head[8] = 8; head[9] = 6; head[10] = 0; head[11] = 0; head[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw, { level: 1 })), chunk('IEND', Buffer.alloc(0))]);
}

http.createServer(async (request, response) => {
  response.setHeader('Access-Control-Allow-Origin', '*');
  response.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  response.setHeader('Access-Control-Allow-Headers', '*');
  response.setHeader('Access-Control-Allow-Private-Network', 'true');
  if (request.method === 'OPTIONS') return reply(response, 204);
  const url = decodeURIComponent(request.url.split('?')[0]);
  const query = new URLSearchParams(request.url.split('?')[1] || '');
  if (request.method === 'GET') {
    if (url === '/script' || url === '/script/extras' || url === '/script/flights') {
      response.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' });
      return response.end(fs.readFileSync(path.join(__dirname, { '/script': 'capture-in-wareef.js', '/script/extras': 'capture-extras.js', '/script/flights': 'capture-flights.js' }[url])));
    }
    if (url.startsWith('/data/')) return reply(response, 404); // the visit requests are private
    const file = path.join(site, url === '/' ? 'index.html' : url);
    if (!file.startsWith(site + path.sep) || file.startsWith(__dirname) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) return reply(response, 404);
    /* Parts of a file on request (byte ranges), which a browser needs to play and seek a film: Blender writes the film's
       index at its end, so the browser fetches that first, then plays from the start and seeks anywhere. */
    const size = fs.statSync(file).size;
    const type = TYPES[path.extname(file)] || 'application/octet-stream';
    const range = /^bytes=(\d*)-(\d*)$/.exec(request.headers.range || '');
    if (range && (range[1] || range[2])) {
      let start = range[1] ? Number(range[1]) : size - Number(range[2]);
      let end = range[1] && range[2] ? Number(range[2]) : size - 1;
      start = Math.max(0, start);
      end = Math.min(end, size - 1);
      if (start > end) { response.writeHead(416, { 'Content-Range': `bytes */${size}` }); return response.end(); }
      response.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Content-Length': end - start + 1, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
      return fs.createReadStream(file, { start, end }).pipe(response);
    }
    response.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes', 'Cache-Control': 'no-cache' });
    return fs.createReadStream(file).pipe(response);
  }
  if (request.method !== 'POST') return reply(response, 404);
  const parts = url.split('/').filter(Boolean);
  /* Book a visit, as the live site's server (Prototype 4 (live)\tools\serve.js): a request is added to data\visit-requests.json. */
  if (url === '/api/visits') {
    let body = '';
    request.on('data', (piece) => { body += piece; if (body.length > 8192) request.destroy(); });
    request.on('end', () => {
      try {
        const sent = JSON.parse(body);
        if (!sent.name || !sent.phone || !Array.isArray(sent.homes)) throw new Error('Missing details');
        const file = path.join(site, 'data', 'visit-requests.json');
        fs.mkdirSync(path.dirname(file), { recursive: true });
        const visits = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : [];
        visits.push(Object.fromEntries(VISIT_FIELDS.map((field) => [field, sent[field]])));
        fs.writeFileSync(file, JSON.stringify(visits, null, 2));
        reply(response, 201);
      } catch { reply(response, 400); }
    });
    return undefined;
  }
  try {
    /* POST /still/<folder>/<name>  a JPEG: <folder>/<name>.jpg (the orbit, the plans, the room photos, the stops' pictures). */
    if (parts[0] === 'still' && STILL_FOLDERS.includes(parts[1]) && NAME.test(parts[2] || '')) {
      fs.mkdirSync(path.join(site, parts[1]), { recursive: true });
      /* ?type=png: the orbit's floor masks, kept exact (no JPEG blur on their edges). */
      fs.writeFileSync(path.join(site, parts[1], `${parts[2]}.${query.get('type') === 'png' ? 'png' : 'jpg'}`), await read(request));
      return reply(response, 201, 'saved');
    }
    /* POST /json/<name>  orbit.json, plans.json or photos.json; site-data.js carries them all for the page opened from the folder. */
    if (parts[0] === 'json' && DATA_NAMES.includes(parts[1])) {
      const body = (await read(request)).toString('utf8');
      JSON.parse(body);
      fs.writeFileSync(path.join(site, `${parts[1]}.json`), body);
      const all = Object.fromEntries(DATA_NAMES.filter((n) => fs.existsSync(path.join(site, `${n}.json`))).map((n) => [n, JSON.parse(fs.readFileSync(path.join(site, `${n}.json`), 'utf8'))]));
      fs.writeFileSync(path.join(site, 'site-data.js'), `/* The orbit, plans and photos data as a script, so the page also works opened straight from the folder. Written by the capture with orbit.json, plans.json and photos.json. */\nwindow.SITE_DATA = ${JSON.stringify(all)};\n`);
      return reply(response, 201, 'saved');
    }
    /* POST /masks  orbit-masks.bin, the floors' hit boxes for every other frame of the orbit (tools\make-masks.js). */
    if (parts[0] === 'masks' && parts.length === 1) {
      fs.writeFileSync(path.join(site, 'orbit-masks.bin'), await read(request));
      return reply(response, 201, 'saved');
    }
    if (parts[0] === 'shot' && NAME.test(parts[1] || '')) {
      fs.writeFileSync(path.join(site, 'shots', `${parts[1]}.jpg`), await read(request));
      return reply(response, 201, 'saved');
    }
    if (parts[0] === 'frame' && NAME.test(parts[1] || '') && /^\d{1,5}$/.test(parts[2] || '')) {
      const body = await read(request);
      const dir = path.join(framesRoot, parts[1]);
      fs.mkdirSync(dir, { recursive: true });
      /* ?type=jpg: a finished JPEG frame (the orbit film, thousands of frames; PNGs would take gigabytes on the way). */
      if (query.get('type') === 'jpg') {
        fs.writeFileSync(path.join(dir, `${parts[2].padStart(5, '0')}.jpg`), body);
        return reply(response, 201, 'saved');
      }
      const width = Number(query.get('w'));
      const height = Number(query.get('h'));
      if (body.length !== width * height * 4) return reply(response, 400, 'wrong size');
      fs.writeFileSync(path.join(dir, `${parts[2].padStart(5, '0')}.png`), png(body, width, height));
      return reply(response, 201, 'saved');
    }
    if (parts[0] === 'finish' && NAME.test(parts[1] || '')) {
      await read(request);
      const fps = Number(query.get('fps')) || 30;
      const gop = Number(query.get('gop')) || fps;
      const dir = path.join(framesRoot, parts[1]);
      /* The orbit film goes beside the page (orbit.mp4); the moves in moves\. */
      /* The flights between the orbit and the plans (in-<floor>-<start>, out-<floor>-<start>, capture-flights.js) in flights\. */
      const out = parts[1] === 'orbit' ? path.join(site, 'orbit.mp4') : /^((in|out)-\d-\d\d|opening)$/.test(parts[1]) ? path.join(site, 'flights', `${parts[1]}.mp4`) : path.join(site, 'moves', `${parts[1]}.mp4`);
      fs.mkdirSync(path.dirname(out), { recursive: true });
      await new Promise((done, fail) => execFile(BLENDER, ['-b', '--factory-startup', '--python', path.join(__dirname, 'make-video.py'), '--', dir, out, String(fps), String(gop)], { maxBuffer: 1 << 24, timeout: 3600000 },
        (error, stdout, stderr) => (error || !fs.existsSync(out) ? fail(new Error((stderr || '') + (error ? error.message : 'no video written'))) : done())));
      const count = fs.readdirSync(dir).length;
      fs.rmSync(dir, { recursive: true, force: true });
      return reply(response, 201, `encoded ${count} frames`);
    }
    if (parts[0] === 'tour') {
      const body = (await read(request)).toString('utf8');
      JSON.parse(body);
      fs.writeFileSync(path.join(site, 'tour.json'), body);
      fs.writeFileSync(path.join(site, 'tour.js'), `/* The walkthrough's data as a script, so the page also works opened straight from the folder (a browser will not read tour.json from a file). Same as tour.json; the capture writes both. */\nwindow.TOUR_DATA = ${body.trim()};\n`);
      return reply(response, 201, 'saved');
    }
    return reply(response, 404);
  } catch (error) {
    console.error(error.message);
    return reply(response, 500, error.message);
  }
}).listen(port, '127.0.0.1', () => console.log(`Wareef walkthrough + capture server on http://127.0.0.1:${port}`));
