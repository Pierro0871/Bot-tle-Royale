// Bruitages synthétisés : aucun fichier son à charger.
(function (root) {
  'use strict';
  let ctx = null, out = null, noise = null, muted = false;

  // À appeler depuis un clic : les navigateurs bloquent le son avant.
  function unlock() {
    const AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    if (!ctx) {
      ctx = new AC();
      out = ctx.createGain();
      out.gain.value = muted ? 0 : 0.35;
      const limit = ctx.createDynamicsCompressor();
      out.connect(limit).connect(ctx.destination);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    ctx.resume().catch(() => {});
  }

  function env(vol, len, at) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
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

  function hiss(freq, len, vol) {
    const at = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter();
    s.buffer = noise;
    f.type = 'lowpass';
    f.frequency.setValueAtTime(freq, at);
    f.frequency.exponentialRampToValueAtTime(80, at + len);
    s.connect(f).connect(env(vol, len, at));
    s.start(at, Math.random() * 0.4, len);
  }

  const shots = {
    canon: (v) => { tone('square', 320, 90, 0.1, v * 0.35); hiss(2500, 0.08, v * 0.5); },
    mitraille: (v) => hiss(3800, 0.05, v * 0.5),
    pompe: (v) => { hiss(2600, 0.22, v); tone('square', 160, 50, 0.14, v * 0.4); },
    rail: (v) => tone('sawtooth', 1700, 110, 0.32, v * 0.4),
    roquette: (v) => { hiss(1300, 0.35, v * 0.7); tone('sawtooth', 150, 320, 0.2, v * 0.2); },
  };

  function event(e, cam) {
    if (!ctx || muted) return;
    const v = e.x === undefined ? 1 : Math.max(0, 1 - Math.hypot(e.x - cam.x, e.y - cam.y) / 900) ** 1.5;
    if (v < 0.03) return;
    if (e.type === 'shot') shots[e.weapon](v * 0.6);
    else if (e.type === 'hit' && (e.target.isPlayer || (e.src && e.src.isPlayer))) tone('triangle', e.target.isPlayer ? 200 : 900, e.target.isPlayer ? 80 : 500, 0.07, 0.5);
    else if (e.type === 'dash') hiss(1800, 0.18, v * 0.5);
    else if (e.type === 'boom' || e.type === 'death') { hiss(1100, 0.7, v * 1.3); tone('sine', 130, 32, 0.5, v); }
    else if (e.type === 'pickup' && e.src.isPlayer) { tone('square', 520, 540, 0.08, 0.25); tone('square', 780, 800, 0.12, 0.25, 0.08); }
    else if (e.type === 'zone') { tone('sawtooth', 330, 320, 0.25, 0.25); tone('sawtooth', 330, 320, 0.25, 0.25, 0.35); }
  }

  function setMuted(m) {
    muted = m;
    if (out) out.gain.value = m ? 0 : 0.35;
  }

  root.Sound = { unlock, event, setMuted };
})(globalThis);
