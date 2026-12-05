/* The orbit for turning by hand (2026-12-04, owner: "draging freezes the site and makes it very laggy"). Seeking the
   orbit film takes 40 to 130 ms a step on this laptop, so a drag cannot be drawn from it. scrub.mp4 is the same turn,
   every fourth frame (810 frames, 1600 x 900 since 2026-12-05, as sharp as the orbit film), each frame whole on its
   own; the browser's video decoder (WebCodecs) is handed the frames asked for straight from the file, a few
   milliseconds each, and they are kept ready for app.js to draw. */
(() => {
  const KEEP = 96;
  const box = (buf, at) => {
    const view = new DataView(buf);
    let size = view.getUint32(at);
    const type = String.fromCharCode(...new Uint8Array(buf, at + 4, 4));
    let head = 8;
    if (size === 1) { size = Number(view.getBigUint64(at + 8)); head = 16; }
    if (size === 0) size = buf.byteLength - at;
    return { size, type, body: at + head, end: at + size };
  };
  const children = (buf, from, to) => {
    const list = [];
    for (let at = from; at + 8 <= to;) { const b = box(buf, at); list.push(b); at = b.end; }
    return list;
  };
  const find = (buf, from, to, path) => {
    let range = { body: from, end: to };
    for (const type of path) {
      range = children(buf, range.body, range.end).find((b) => b.type === type);
      if (!range) return null;
    }
    return range;
  };
  /* The samples' places in the file and the decoder's set-up, from the file's index (moov). */
  const parse = (buf) => {
    const view = new DataView(buf);
    const stbl = find(buf, 0, buf.byteLength, ['moov', 'trak', 'mdia', 'minf', 'stbl']);
    const stsd = find(buf, stbl.body, stbl.end, ['stsd']);
    const avc1 = box(buf, stsd.body + 8);
    const avcC = children(buf, avc1.body + 78, avc1.end).find((b) => b.type === 'avcC');
    const description = new Uint8Array(buf.slice(avcC.body, avcC.end));
    const codec = `avc1.${[...description.slice(1, 4)].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
    const width = view.getUint16(avc1.body + 24);
    const height = view.getUint16(avc1.body + 26);
    const stsz = find(buf, stbl.body, stbl.end, ['stsz']);
    const fixed = view.getUint32(stsz.body + 4);
    const count = view.getUint32(stsz.body + 8);
    const sizes = Array.from({ length: count }, (_, i) => fixed || view.getUint32(stsz.body + 12 + i * 4));
    const stco = find(buf, stbl.body, stbl.end, ['stco']) || find(buf, stbl.body, stbl.end, ['co64']);
    const wide = stco.type === 'co64';
    const chunks = Array.from({ length: view.getUint32(stco.body + 4) }, (_, i) => (wide ? Number(view.getBigUint64(stco.body + 8 + i * 8)) : view.getUint32(stco.body + 8 + i * 4)));
    const stsc = find(buf, stbl.body, stbl.end, ['stsc']);
    const runs = Array.from({ length: view.getUint32(stsc.body + 4) }, (_, i) => ({ first: view.getUint32(stsc.body + 8 + i * 12) - 1, per: view.getUint32(stsc.body + 12 + i * 12) }));
    const offsets = [];
    for (let c = 0, s = 0; c < chunks.length && s < count; c += 1) {
      const run = runs.filter((r) => r.first <= c).pop();
      let at = chunks[c];
      for (let k = 0; k < run.per && s < count; k += 1, s += 1) { offsets.push(at); at += sizes[s]; }
    }
    return { codec, description, width, height, count, sizes, offsets };
  };

  /* One reader per film: window.Scrub (scrub.mp4, the turn by hand, the most recent `keep` frames kept) and window.Tiles
     (orbit-tiles.mp4, the floors' hit boxes and glows under the playing orbit, a few kept). */
  const make = (KEEP) => ({
    ok: false,
    count: 0,
    queue: 8,
    cache: new Map(),
    asked: new Set(),
    onFrame: null,
    kick: 0,
    async load(src) {
      if (!('VideoDecoder' in window)) return false;
      try {
        const buf = await fetch(src).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))));
        const info = parse(buf);
        const config = { codec: info.codec, description: info.description, codedWidth: info.width, codedHeight: info.height, optimizeForLatency: true };
        const support = await VideoDecoder.isConfigSupported(config);
        if (!support.supported) return false;
        this.bytes = new Uint8Array(buf);
        this.info = info;
        this.count = info.count;
        this.width = info.width;
        this.height = info.height;
        this.config = config;
        this.start();
        this.ok = true;
        return true;
      } catch (error) {
        return false;
      }
    },
    start() {
      this.decoder = new VideoDecoder({
        output: (frame) => {
          const i = Math.round(frame.timestamp / 1000);
          this.asked.delete(i);
          const old = this.cache.get(i);
          if (old) old.close();
          this.cache.delete(i);
          this.cache.set(i, frame);
          while (this.cache.size > KEEP) {
            const [first, oldest] = this.cache.entries().next().value;
            oldest.close();
            this.cache.delete(first);
          }
          if (this.onFrame) this.onFrame(i);
        },
        error: () => { this.asked.clear(); try { this.start(); } catch { this.ok = false; } },
      });
      this.decoder.configure(this.config);
    },
    index(i) { return ((Math.round(i) % this.count) + this.count) % this.count; },
    /* Asks for frame i (if not ready or on its way); false when the decoder is too busy to take it now. */
    want(i) {
      i = this.index(i);
      if (this.cache.has(i) || this.asked.has(i)) return true;
      if (this.decoder.state !== 'configured' || this.decoder.decodeQueueSize > this.queue) return false;
      const { offsets, sizes } = this.info;
      this.asked.add(i);
      this.decoder.decode(new EncodedVideoChunk({ type: 'key', timestamp: i * 1000, data: this.bytes.subarray(offsets[i], offsets[i] + sizes[i]) }));
      /* A decoder may hold its last frame back until more come; once no more are asked for, it is told to let go. */
      clearTimeout(this.kick);
      this.kick = setTimeout(() => { if (this.asked.size && this.decoder.state === 'configured' && !this.decoder.decodeQueueSize) this.decoder.flush().catch(() => {}); }, 30);
      return true;
    },
    /* Frame i if ready (kept as the most recently used), else null. */
    get(i) {
      i = this.index(i);
      const frame = this.cache.get(i);
      if (!frame) return null;
      this.cache.delete(i);
      this.cache.set(i, frame);
      return frame;
    },
    /* The ready frame nearest i, looking up to `reach` frames either side (the side it is going to first). */
    near(i, direction = 1, reach = 12) {
      for (let d = 0; d <= reach; d += 1) {
        const a = this.cache.has(this.index(i + d * direction)) ? this.index(i + d * direction) : this.cache.has(this.index(i - d * direction)) ? this.index(i - d * direction) : -1;
        if (a >= 0) return a;
      }
      return -1;
    },
    /* All of a list ready (for a turn worked out in advance), or as many as are by the time limit. */
    async prepare(list, ms = 500) {
      const todo = [...new Set(list.map((i) => this.index(i)))].slice(-KEEP + 8);
      const until = performance.now() + ms;
      let k = 0;
      while (performance.now() < until) {
        while (k < todo.length && this.want(todo[k])) k += 1;
        if (k >= todo.length && todo.every((i) => this.cache.has(i))) return true;
        if (k >= todo.length && this.decoder.decodeQueueSize === 0 && this.asked.size) await this.decoder.flush().catch(() => {});
        await new Promise((done) => setTimeout(done, 4));
      }
      return false;
    },
  });
  window.Scrub = make(64);
  window.Tiles = make(16);
})();
