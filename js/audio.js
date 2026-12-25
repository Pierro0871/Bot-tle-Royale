// Bruitages synthétisés : aucun fichier son à charger.
(function (root) {
  'use strict';
  let ctx = null, out = null, noise = null, muted = false, motors = [], crowd = null;

  // À appeler depuis un clic : les navigateurs bloquent le son avant.
  function unlock() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : 0.35;
      out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // Deux moteurs par robot : l'arme (aigu) et les roues (grave).
      motors = [0, 1].map(() => ({ blade: loop('sawtooth'), wheels: loop('square') }));
      crowd = murmur();
    }
    ctx.resume().catch(() => {});
  }

  function loop(type) {
    const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    o.type = type;
    f.type = 'lowpass';
    f.frequency.value = 900;
    g.gain.value = 0;
    o.connect(f).connect(g).connect(out);
    o.start();
    return { o, g };
  }

  function murmur() {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise;
    s.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 700;
    f.Q.value = 0.6;
    g.gain.value = 0;
    s.connect(f).connect(g).connect(out);
    s.start();
    return g;
  }

  // Accorde les moteurs à l'état du combat ; null les coupe.
  function engines(w) {
    if (!ctx) return;
    const t = ctx.currentTime;
    motors.forEach(({ blade, wheels }, i) => {
      const b = w && w.bots[i], on = b && b.hp > 0, v = on ? Math.hypot(b.vx, b.vy) : 0;
      blade.o.frequency.setTargetAtTime(60 + (b ? b.spin : 0) * (b && b.build.weapon === 'scie' ? 420 : 210), t, 0.05);
      blade.g.gain.setTargetAtTime(on ? b.spin * 0.13 : 0, t, 0.05);
      wheels.o.frequency.setTargetAtTime(45 + v * 0.28, t, 0.05);
      wheels.g.gain.setTargetAtTime(Math.min(0.06, v * 0.0003), t, 0.05);
    });
    crowd.gain.setTargetAtTime(w ? 0.05 : 0, t, 0.4);
  }

  function env(vol, len, at) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(Math.max(0.002, vol), at);
    g.gain.exponentialRampToValueAtTime(0.001, at + len);
    g.connect(out);
    return g;
  }
  function tone(type, from, to, len, vol, delay = 0) {
    const at = ctx.currentTime + delay, o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(to, at + len);
    o.connect(env(vol, len, at));
    o.start(at);
    o.stop(at + len);
  }
  function hiss(freq, len, vol, type = 'lowpass', end = 80) {
    const at = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    f.type = type;
    f.frequency.setValueAtTime(freq, at);
    f.frequency.exponentialRampToValueAtTime(end, at + len);
    s.connect(f).connect(env(vol, len, at));
    s.start(at, Math.random() * 0.1, len);
  }
  // Choc métallique : partiels non harmoniques.
  const clang = (v) => { for (const f of [410, 673, 1129, 1787]) tone('triangle', f * (0.94 + Math.random() * 0.12), f * 0.9, 0.18 + 200 / f * 0.4, v * 0.3); };
  const cheer = (v) => { if (crowd) { const t = ctx.currentTime; crowd.gain.cancelScheduledValues(t); crowd.gain.setTargetAtTime(v, t, 0.08); } };

  function event(e) {
    if (!ctx || muted) return;
    if (e.type === 'hit') {
      const v = Math.min(1, e.amount / 9);
      if (e.cause === 'flamme') { if (Math.random() < 0.4) hiss(700, 0.3, 0.5); } else if (e.cause === 'scie' || e.cause === 'sol' || e.cause === 'vis' || e.cause === 'pince') hiss(3800, 0.13, 0.4, 'bandpass', 2400);
      else { clang(0.35 + v * 0.65); hiss(1800, 0.2 + v * 0.3, 0.4 + v * 0.8); tone('sine', 120, 38, 0.25, v); }
      if (v > 0.6) cheer(0.4);
    } else if (e.type === 'strike') { if (e.weapon === 'verin') hiss(5000, 0.3, 0.7, 'highpass', 900); else if (!e.hit) clang(0.4); } else if (e.type === 'swing') hiss(900, 0.12, 0.3);
    else if (e.type === 'land' || e.type === 'wall' || e.type === 'bump') { tone('sine', 140, 40, 0.2, 0.7); clang(0.3); } else if (e.type === 'boost') tone('sawtooth', 120, 300, 0.25, 0.25);
    else if (e.type === 'scoop') { clang(0.8); tone('sine', 150, 420, 0.2, 0.5); cheer(0.45); } else if (e.type === 'blast') { hiss(1400, 0.8, 1.3); tone('sine', 110, 28, 0.6, 1.2); cheer(0.5); } else if (e.type === 'hook') { tone('sawtooth', 900, 200, 0.25, 0.25); if (e.hit) clang(0.6); } else if (e.type === 'jump') tone('square', 130, 420, 0.22, 0.3);
    else if (e.type === 'shield') tone('sine', 300, 1200, 0.4, 0.4);
    else if (e.type === 'repair') { tone('square', 520, 530, 0.1, 0.2); tone('square', 780, 790, 0.16, 0.2, 0.1); } else if (e.type === 'mine') tone('square', 240, 180, 0.1, 0.25);
    else if (e.type === 'brick') hiss(2600, 0.3, 0.9);
    else if (e.type === 'slam') { tone('sine', 95, 28, 0.5, 1.2); clang(0.9); } else if (e.type === 'over') { if (e.by === 'ko') { hiss(1300, 1.1, 1.4); tone('sine', 100, 26, 0.8, 1.2); } tone('square', 330, 325, 0.7, 0.2, 0.5); cheer(0.7); }
  }

  const beep = (last) => { if (ctx && !muted) tone('square', last ? 880 : 440, last ? 870 : 435, last ? 0.5 : 0.15, 0.25); };

  function setMuted(m) {
    muted = m;
    if (out) out.gain.value = m ? 0 : 0.35;
  }

  root.Sound = { unlock, event, engines, beep, setMuted };
})(globalThis);
