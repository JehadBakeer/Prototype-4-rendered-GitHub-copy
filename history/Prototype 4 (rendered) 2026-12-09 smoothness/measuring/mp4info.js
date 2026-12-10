// Prints codec, size, frame count, keyframe count/interval and bitrate of mp4 files.
const fs = require('fs');
function boxes(buf, start, end, cb) {
  let p = start;
  while (p + 8 <= end) {
    let size = buf.readUInt32BE(p); const type = buf.toString('latin1', p + 4, p + 8); let hdr = 8;
    if (size === 1) { size = Number(buf.readBigUInt64BE(p + 8)); hdr = 16; } else if (size === 0) size = end - p;
    cb(type, p + hdr, p + size); p += size;
  }
}
for (const f of process.argv.slice(2)) {
  const buf = fs.readFileSync(f);
  const info = { file: f.split(/[\\/]/).pop(), MB: (buf.length / 1e6).toFixed(1) };
  const walk = (s, e) => boxes(buf, s, e, (t, a, b) => {
    if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(t)) walk(a, b);
    else if (t === 'stsd') { info.codec = buf.toString('latin1', a + 12, a + 16); info.w = buf.readUInt16BE(a + 8 + 24 + 8); info.h = buf.readUInt16BE(a + 8 + 26 + 8); }
    else if (t === 'stsz') info.frames = buf.readUInt32BE(a + 8);
    else if (t === 'stss') info.keys = buf.readUInt32BE(a + 4);
    else if (t === 'mdhd') { const v = buf[a]; info.ts = v ? buf.readUInt32BE(a + 20) : buf.readUInt32BE(a + 12); info.dur = v ? Number(buf.readBigUInt64BE(a + 24)) : buf.readUInt32BE(a + 16); }
  });
  walk(0, buf.length);
  info.sec = +(info.dur / info.ts).toFixed(2); info.fps = +(info.frames / info.sec).toFixed(1);
  info.gop = info.keys ? +(info.frames / info.keys).toFixed(1) : 'all-intra?';
  info.mbps = +((buf.length * 8) / info.sec / 1e6).toFixed(1);
  console.log(JSON.stringify(info));
}
