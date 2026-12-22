/*
 * The film's soundtrack, synthesised: 120 beats a minute, so a bar is two seconds and
 * every cut in the film falls on a bar line. Four chords go round (A minor, F, C, G);
 * drums, an off-beat bass, a plucked arpeggio and a pad carry them, and the picture's own
 * moments (keys, cuts, the reel, the posters landing) are played as sounds on top.
 * renderScore() returns a 48 kHz stereo WAV as base64.
 */
async function renderScore(cue) {
  const RATE = 48000;
  const ctx = new OfflineAudioContext(2, Math.ceil(cue.seconds * RATE), RATE);
  const STEP = 0.125;
  const CHORDS = { Am: [57, 60, 64, 67, 71], F: [53, 57, 60, 64, 69], C: [48, 52, 55, 59, 64], G: [55, 59, 62, 64, 67] };
  const ROOTS = { Am: 45, F: 41, C: 48, G: 43 };
  // One chord a bar. Bar 0 is the terminal; the reel spins over bar 8 and lands on bar 9.
  const BARS = ['Am', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'Am', 'F', 'C', 'G', 'F', 'C', 'C'];
  const ARP = [0, 2, 4, 3, 1, 2, 4, 3];
  // The tune over the last full section: eight eighth-notes a bar, null for a rest.
  const TUNE = { Am: [76, null, 74, 72, null, 69, 72, null], F: [69, null, 72, null, 74, 72, null, 77], C: [76, null, 79, 76, null, 74, null, 72], G: [74, null, 71, null, 74, 79, null, null] };
  const hz = (m) => 440 * 2 ** ((m - 69) / 12);
  // Its own random numbers, so the noise is the same in every render.
  let seed = 20261222;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296) * 2 - 1;

  const master = ctx.createGain();
  master.gain.value = 0.55;
  const squeeze = ctx.createDynamicsCompressor();
  Object.entries({ threshold: -12, knee: 8, ratio: 5, attack: 0.004, release: 0.16 }).forEach(([key, value]) => (squeeze[key].value = value));
  // Synthesised drums and bass crowd the low mids; phones play none of the bottom octave.
  // So the mix is tilted: less around 220 Hz, more above 1.6 kHz.
  const body = ctx.createBiquadFilter(), air = ctx.createBiquadFilter();
  Object.assign(body, { type: 'peaking' });
  body.frequency.value = 220;
  body.Q.value = 0.7;
  body.gain.value = -5.5;
  Object.assign(air, { type: 'highshelf' });
  air.frequency.value = 1600;
  air.gain.value = 5;
  master.connect(body).connect(air).connect(squeeze).connect(ctx.destination);
  // The music ducks under each kick, which is most of what makes it pump.
  const music = ctx.createGain();
  music.connect(master);
  const hall = ctx.createConvolver(), wet = ctx.createGain(), tail = Math.floor(RATE * 1.9);
  const impulse = ctx.createBuffer(2, tail, RATE);
  for (let c = 0; c < 2; c++) {
    const data = impulse.getChannelData(c);
    for (let k = 0; k < tail; k++) data[k] = random() * (1 - k / tail) ** 3;
  }
  hall.buffer = impulse;
  wet.gain.value = 0.3;
  hall.connect(wet).connect(master);
  const noise = ctx.createBuffer(1, RATE * 2, RATE);
  const grains = noise.getChannelData(0);
  for (let k = 0; k < grains.length; k++) grains[k] = random();

  /** One note: an oscillator through a low-pass, with a quick attack and a decay to nothing. */
  function note(m, t, dur, { type = 'triangle', level = 0.05, cutoff = 3000, attack = 0.006, to = music, send = 0, pan = 0, detune = 0, glide = 0 } = {}) {
    if (t < 0 || t >= cue.seconds) return;
    const osc = ctx.createOscillator(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    osc.type = type;
    osc.frequency.setValueAtTime(hz(m), t);
    if (glide) osc.frequency.exponentialRampToValueAtTime(hz(m + glide), t + dur);
    osc.detune.value = detune;
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(level, t + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    side.pan.value = pan;
    osc.connect(filter).connect(gain).connect(side).connect(to);
    if (send) {
      const share = ctx.createGain();
      share.gain.value = send;
      side.connect(share).connect(hall);
    }
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }
  /** Filtered noise: hats and claps when short, a whoosh or a riser when it sweeps. */
  function hiss(t, dur, level, { type = 'highpass', from = 7000, to = 0, q = 0.7, swell = false, dest = master, send = 0, pan = 0 } = {}) {
    if (t < 0 || t >= cue.seconds) return;
    const source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain(), side = ctx.createStereoPanner();
    source.buffer = noise;
    source.loop = true;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(from, t);
    if (to) filter.frequency.exponentialRampToValueAtTime(to, t + dur);
    if (swell) {
      // Grows to its end, then stops short.
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(level, t + dur * 0.96);
      gain.gain.linearRampToValueAtTime(0, t + dur);
    } else {
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(level, t + 0.002);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    }
    side.pan.value = pan;
    source.connect(filter).connect(gain).connect(side).connect(dest);
    if (send) {
      const share = ctx.createGain();
      share.gain.value = send;
      side.connect(share).connect(hall);
    }
    source.start(t, (Math.abs(random()) * 1.5) % 1.5);
    source.stop(t + dur + 0.02);
  }
  function kick(t, level = 0.58) {
    if (t < 0 || t >= cue.seconds) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.frequency.setValueAtTime(165, t);
    osc.frequency.exponentialRampToValueAtTime(48, t + 0.11);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.34);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + 0.36);
    hiss(t, 0.012, level * 0.18, { from: 2500 });
    music.gain.setValueAtTime(0.55, t);
    music.gain.linearRampToValueAtTime(1, t + 0.2);
  }
  const clap = (t, level = 0.42) => {
    [0, 0.011, 0.023].forEach((late) => hiss(t + late, 0.02, level * 0.7, { type: 'bandpass', from: 1700, q: 0.9 }));
    hiss(t + 0.03, 0.16, level, { type: 'bandpass', from: 1500, q: 0.8, send: 0.25 });
  };
  const hat = (t, level, dur = 0.035, pan = 0.2) => hiss(t, dur, level, { from: 8500, pan });
  const crash = (t, level = 0.22) => hiss(t, 1.5, level, { from: 4200, send: 0.3 });
  /** A drum with a pitch: posters and stamps landing. */
  const tom = (t, m = 43, level = 0.4) => {
    note(m + 7, t, 0.24, { type: 'sine', level, cutoff: 900, to: master, glide: -12, attack: 0.002 });
    hiss(t, 0.05, level * 0.22, { type: 'bandpass', from: 2200, q: 0.7 });
  };
  const whoosh = (t, dur = 0.24, level = 0.07) => hiss(t - dur, dur, level, { type: 'bandpass', from: 500, to: 5200, q: 1.1, swell: true });
  /** The big moments: a deep kick, a drop under it, and a crash. */
  const hit = (t, level = 1) => {
    kick(t, 0.85 * level);
    note(33, t, 0.9, { type: 'sine', level: 0.3 * level, cutoff: 400, to: master, glide: -12, attack: 0.004 });
    crash(t, 0.24 * level);
  };
  const pad = (name, t, dur, level = 0.06, cutoff = 2400) => {
    CHORDS[name].slice(0, 4).forEach((m, i) => {
      for (const detune of [-7, 7]) note(m + (i > 1 ? 12 : 0), t, dur, { type: 'sawtooth', level: level * (i > 1 ? 1 : 0.6), cutoff, attack: 0.06, detune, pan: (i - 1.5) * 0.3, send: 0.25 });
    });
  };

  // What plays in each bar: d = drums, b = bass, a = arpeggio, p = pad, t = the tune.
  const PARTS = ['', 'p', 'dbap', 'dbap', 'dbap', 'dbap', 'dbap', 'dbap', 'p', 'dbapt', 'dbapt', 'dbapt', 'dbapt', 'ap', 'ap', ''];
  BARS.forEach((name, bar) => {
    const start = bar * 2, parts = PARTS[bar], chord = CHORDS[name];
    if (parts.includes('p')) pad(name, start, 2.05, 0.06, bar === 8 ? 900 : 2400);
    for (let s = 0; s < 16; s++) {
      const t = start + s * STEP;
      if (parts.includes('d')) {
        // Bar 7 drops its last beat, to leave room for the reel.
        const quiet = bar === 7 && s >= 12;
        if (s % 4 === 0 && !quiet) kick(t);
        if (s % 8 === 4 && !quiet) clap(t);
        if (s % 4 === 2) hat(t, 0.15, s === 14 ? 0.16 : 0.04);
        else if (s % 2 === 1) hat(t, 0.06, 0.03, -0.25);
      }
      if (parts.includes('b') && (s % 4 === 2 || s === 15)) {
        const m = ROOTS[name] + (s === 15 ? 12 : 0);
        note(m, t, 0.2, { type: 'sawtooth', level: 0.16, cutoff: 1100, attack: 0.004 });
        note(m, t, 0.22, { type: 'sine', level: 0.2, cutoff: 400, attack: 0.004 });
      }
      if (parts.includes('a')) {
        // The last bars slow the arpeggio to eighths and let it fade.
        const slow = bar >= 13;
        if (!slow || s % 2 === 0) {
          const m = chord[ARP[(slow ? s / 2 : s) % 8]] + 24, level = (s % 4 === 0 ? 0.28 : 0.2) * (bar === 14 ? 0.6 : 1), pan = s % 2 ? 0.4 : -0.4;
          note(m, t, slow ? 0.5 : 0.17, { level, cutoff: 7000, send: 0.35, pan });
          note(m, t, slow ? 0.4 : 0.14, { type: 'sawtooth', level: level * 0.4, cutoff: 6000, send: 0.2, pan });
        }
      }
      if (parts.includes('t') && s % 2 === 0 && TUNE[name][s / 2]) {
        const m = TUNE[name][s / 2];
        note(m + 12, t, 0.36, { type: 'sawtooth', level: 0.11, cutoff: 5200, send: 0.4, attack: 0.012 });
        note(m + 24, t, 0.3, { type: 'sine', level: 0.06, cutoff: 9000, send: 0.4 });
        note(m, t, 0.36, { level: 0.08, cutoff: 3000, send: 0.3, attack: 0.012 });
      }
    }
  });

  // Bar 0: keys going down, the room filling, and a riser into the title.
  cue.keys.forEach((t, i) => {
    hiss(t, 0.02, 0.3, { type: 'bandpass', from: 2600 + (i % 3) * 500, q: 1.4 });
    note(52 + (i % 4), t, 0.03, { type: 'sine', level: 0.12, cutoff: 800, to: master });
  });
  tom(cue.enter, 38, 0.3);
  pad('Am', 0.1, 1.95, 0.06, 900);
  hiss(0.9, 1.1, 0.3, { type: 'bandpass', from: 350, to: 6000, q: 1.2, swell: true });
  // Bar 1, the title: both lines land on a hit, then a roll into the reports.
  hit(2);
  kick(2.5, 1);
  kick(3, 0.9);
  kick(3.5, 0.9);
  CHORDS.Am.slice(0, 4).forEach((m) => [2, 2.5].forEach((t) => note(m + 12, t, 0.4, { type: 'sawtooth', level: 0.07, cutoff: 2800, send: 0.3 })));
  [3.5, 3.625, 3.75, 3.8125, 3.875, 3.9375].forEach((t, i) => clap(t, 0.14 + i * 0.035));
  crash(4, 0.2);
  // Cuts breathe in; numbers tick as they count; a right guess rings.
  cue.cuts.forEach((t) => whoosh(t));
  for (let t = cue.count[0]; t < cue.count[1]; t += 0.09) {
    const p = (t - cue.count[0]) / (cue.count[1] - cue.count[0]);
    note(79 + Math.round(p * 9), t, 0.05, { type: 'sine', level: 0.03, cutoff: 6000, to: master });
  }
  [76, 83].forEach((m, k) => note(m, cue.guess + k * 0.09, 0.9, { level: 0.07, cutoff: 4500, to: master, send: 0.4 }));
  // The reel: every face ticks, a riser climbs under them, and it lands on the downbeat.
  cue.blips.forEach((t, k) => note(84 + k * 0.5, t, 0.06, { type: 'square', level: 0.09, cutoff: 5000, to: master }));
  // Under them, a heartbeat that doubles, and a roll into the landing.
  [2, 1.5, 1, 0.75, 0.5, 0.375, 0.25, 0.125].forEach((before, k) => kick(cue.land - before, 0.3 + k * 0.03));
  [0.5, 0.375, 0.25, 0.1875, 0.125, 0.0625].forEach((before, k) => clap(cue.land - before, 0.16 + k * 0.05));
  hiss(cue.land - 2, 2, 0.3, { type: 'bandpass', from: 300, to: 7000, q: 1.3, swell: true });
  note(57, cue.land - 2, 2, { type: 'sawtooth', level: 0.08, cutoff: 2400, to: master, glide: 24, attack: 1.6 });
  hit(cue.land);
  [72, 76, 79, 84, 88].forEach((m, k) => note(m, cue.land + k * 0.06, 1.4, { level: 0.08, cutoff: 4500, to: master, send: 0.5 }));
  // Posters and stamps land like drums.
  cue.slams.forEach((t, i) => tom(t, 40 + i * 2, 0.32));
  cue.stamps.forEach((t) => tom(t, 36, 0.45));
  // The end card: one last hit, the chords come to rest on C, and a bell rings out.
  hit(26);
  kick(28, 0.8);
  crash(28, 0.12);
  kick(30, 0.6);
  [60, 64, 67, 72, 76, 79, 84].forEach((m, k) => note(m, 30 + k * 0.09, 1.5 - k * 0.05, { level: 0.07, cutoff: 5000, to: master, send: 0.6, pan: (k - 3) * 0.15 }));
  pad('C', 30, 1.5, 0.045, 1200);
  master.gain.setValueAtTime(0.55, cue.seconds - 0.5);
  master.gain.linearRampToValueAtTime(0, cue.seconds - 0.02);

  const sound = await ctx.startRendering();
  const [left, right] = [sound.getChannelData(0), sound.getChannelData(1)];
  const bytes = new Uint8Array(44 + left.length * 4), view = new DataView(bytes.buffer);
  const text = (at, word) => [...word].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
  text(0, 'RIFF');
  view.setUint32(4, 36 + left.length * 4, true);
  text(8, 'WAVEfmt ');
  [16, 1, 2].forEach((value, i) => (i === 0 ? view.setUint32(16, value, true) : view.setUint16(18 + i * 2, value, true)));
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  text(36, 'data');
  view.setUint32(40, left.length * 4, true);
  for (let k = 0; k < left.length; k++) {
    view.setInt16(44 + k * 4, Math.max(-1, Math.min(1, left[k])) * 32767, true);
    view.setInt16(46 + k * 4, Math.max(-1, Math.min(1, right[k])) * 32767, true);
  }
  let binary = '';
  for (let k = 0; k < bytes.length; k += 0x8000) binary += String.fromCharCode.apply(null, bytes.subarray(k, k + 0x8000));
  return btoa(binary);
}
