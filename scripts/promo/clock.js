/*
 * A clock the recorder owns. Injected into the film and into every report it embeds,
 * before their own scripts run: timers, animation frames, CSS animations and transitions
 * all move only when the recorder steps them, so each frame of the film is drawn at
 * exactly its own time however long the screenshot takes.
 */
(() => {
  if (window.__clock) return;
  let now = 0;
  let ids = 0;
  const timers = new Map();
  let frames = [];
  performance.now = () => now;
  // The same "random" every run, so two renders of the film are the same film.
  let seed = 0x2f6e2b1;
  Math.random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
  window.setTimeout = (fn, ms, ...args) => {
    timers.set(++ids, { at: now + Math.max(0, Number(ms) || 0), fn, args });
    return ids;
  };
  window.setInterval = (fn, ms, ...args) => {
    const every = Math.max(1, Number(ms) || 0);
    timers.set(++ids, { at: now + every, fn, args, every });
    return ids;
  };
  window.clearTimeout = window.clearInterval = (id) => void timers.delete(id);
  window.requestAnimationFrame = (fn) => {
    frames.push({ id: ++ids, fn });
    return ids;
  };
  window.cancelAnimationFrame = (id) => {
    frames = frames.filter((f) => f.id !== id);
  };
  const call = (fn, args) => {
    try {
      if (typeof fn === 'function') fn(...args);
    } catch (error) {
      console.error(error);
    }
  };
  // When each animation was first seen, on this clock.
  const born = new WeakMap();
  function animations() {
    for (const a of document.getAnimations()) {
      if (!born.has(a)) {
        a.pause();
        born.set(a, now);
      }
      a.currentTime = now - born.get(a);
    }
  }
  window.__clock = {
    get now() {
      return now;
    },
    /** Move to a time in milliseconds: run what fell due, then one animation frame. */
    step(to) {
      for (;;) {
        let due = 0;
        for (const [id, t] of timers) if (t.at <= to && (!due || t.at < timers.get(due).at)) due = id;
        if (!due) break;
        const t = timers.get(due);
        now = Math.max(now, t.at);
        if (t.every) t.at += t.every;
        else timers.delete(due);
        call(t.fn, t.args);
      }
      now = Math.max(now, to);
      const run = frames;
      frames = [];
      for (const f of run) call(f.fn, [now]);
      animations();
    },
  };
})();
