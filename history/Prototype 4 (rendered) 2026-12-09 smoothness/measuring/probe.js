// Injected before the page's own scripts: records every animation frame, every video frame each <video> presents,
// long tasks, and named marks, so each action can be scored afterwards. Read-only: changes nothing the page does.
(() => {
  const P = (window.__probe = { frames: [], marks: [], long: [], vids: new Map(), vq: [] });
  const loop = (t) => { P.frames.push(t); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => P.long.push([e.startTime, e.duration]))).observe({ type: 'longtask', buffered: true });
  } catch (e) {}
  /* Long animation frames (over 50 ms) with what ran in them: scripts (where from, how long, forced layout) and the
     render part (style/layout/paint) - names the cause of each freeze. */
  P.loaf = [];
  try {
    new PerformanceObserver((list) => list.getEntries().forEach((e) => P.loaf.push({
      t: e.startTime, d: Math.round(e.duration), block: Math.round(e.blockingDuration || 0),
      render: e.renderStart ? Math.round(e.startTime + e.duration - e.renderStart) : 0,
      layout: e.styleAndLayoutStart ? Math.round(e.startTime + e.duration - e.styleAndLayoutStart) : 0,
      scripts: (e.scripts || []).map((s) => ({ d: Math.round(s.duration), f: `${s.invoker || ''} ${s.sourceFunctionName || ''} ${(s.sourceURL || '').split('/').pop()}:${s.sourceCharPosition}`, forced: Math.round(s.forcedStyleAndLayoutDuration || 0) })).sort((a, b) => b.d - a.d).slice(0, 4),
    }))).observe({ type: 'long-animation-frame', buffered: true });
  } catch (e) {}
  let vid = 0;
  const watch = (v) => {
    if (P.vids.has(v)) return;
    const rec = { id: ++vid, name: '', log: [] };
    P.vids.set(v, rec);
    const cb = (now, m) => {
      rec.name = (v.id || v.className || '') + ' ' + (v.currentSrc || '').split('/').pop().slice(0, 40);
      rec.log.push([m.expectedDisplayTime, m.mediaTime, m.presentedFrames, v.playbackRate, v.paused ? 1 : 0]);
      v.requestVideoFrameCallback(cb);
    };
    v.requestVideoFrameCallback(cb);
  };
  /* Seek latency: time from setting currentTime to 'seeked' (a superseded seek counts once, at its own set time). */
  P.seeks = [];
  const desc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'currentTime');
  Object.defineProperty(HTMLMediaElement.prototype, 'currentTime', {
    configurable: true,
    get() { return desc.get.call(this); },
    set(v) {
      const t = performance.now();
      const el = this;
      const name = (el.id || '') + ' ' + (el.currentSrc || '').split('/').pop().slice(0, 30);
      el.addEventListener('seeked', () => P.seeks.push([t, performance.now() - t, name]), { once: true });
      desc.set.call(this, v);
    },
  });
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (this instanceof HTMLVideoElement) watch(this); return origPlay.apply(this, arguments); };
  const scan = () => document.querySelectorAll('video').forEach(watch);
  new MutationObserver(scan).observe(document, { childList: true, subtree: true });
  P.mark = (name) => P.marks.push([name, performance.now()]);
  const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
  // Scores the time between t0 and t1: animation frames and, for each video that presented frames then, its frame gaps.
  P.score = (t0, t1, vsync = 1000 / 60) => {
    const f = P.frames.filter((t) => t >= t0 && t <= t1);
    const d = f.slice(1).map((t, i) => t - f[i]);
    const missed = d.reduce((s, x) => s + Math.max(0, Math.round(x / vsync) - 1), 0);
    const out = { ms: Math.round(t1 - t0), frames: f.length, p95: +pct(d, 0.95).toFixed(1), max: +Math.max(0, ...d).toFixed(1), late: d.filter((x) => x > vsync * 1.5).length, missed,
      longTasks: P.long.filter(([s]) => s >= t0 && s <= t1).length, longMax: Math.round(Math.max(0, ...P.long.filter(([s]) => s >= t0 && s <= t1).map((x) => x[1]))) };
    const vids = [];
    P.vids.forEach((rec) => {
      const l = rec.log.filter((r) => r[0] >= t0 && r[0] <= t1);
      if (l.length < 3) return;
      const gaps = l.slice(1).map((r, i) => r[0] - l[i][0]);
      const skipped = l.slice(1).reduce((s, r, i) => s + Math.max(0, r[2] - l[i][2] - 1), 0);
      vids.push({ v: rec.name.trim(), n: l.length, gapP95: +pct(gaps, 0.95).toFixed(1), gapMax: +Math.max(...gaps).toFixed(1), stalls: gaps.filter((g) => g > vsync * 1.5).length, skippedPresent: skipped });
    });
    out.vids = vids;
    out.loaf = P.loaf.filter((l) => l.t >= t0 && l.t <= t1 && l.d > 90).map((l) => ({ ...l, t: Math.round(l.t - t0) }));
    const sk = P.seeks.filter(([s]) => s >= t0 && s <= t1).map((x) => x[1]);
    if (sk.length) out.seek = { n: sk.length, p50: +pct(sk, 0.5).toFixed(1), p95: +pct(sk, 0.95).toFixed(1), max: +Math.max(...sk).toFixed(1), over17: sk.filter((x) => x > 17).length };
    let dropped = 0;
    document.querySelectorAll('video').forEach((v) => { if (v.getVideoPlaybackQuality) dropped += v.getVideoPlaybackQuality().droppedVideoFrames; });
    out.droppedTotalSoFar = dropped;
    return out;
  };
})();
