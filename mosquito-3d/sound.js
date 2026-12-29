// 소리. 파일 없이 만들어요. 자는 사람의 귀로 듣는 것처럼, 머리에 가까울수록 윙 소리가 커져요.

const Sound = (() => {
  let ctx, out, noise, buzz;
  function wake() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume().catch(() => {}); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    out = ctx.createGain();
    out.gain.value = 0.8;
    out.connect(ctx.createDynamicsCompressor()).connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // 윙
    const a = ctx.createOscillator(), b = ctx.createOscillator(), f = ctx.createBiquadFilter(), v = ctx.createGain(), p = ctx.createStereoPanner();
    a.type = 'sawtooth'; b.type = 'square';
    f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.8;
    v.gain.value = 0;
    a.connect(f); b.connect(f); f.connect(v).connect(p).connect(out);
    a.start(); b.start();
    buzz = { a, b, f, v, p };
  }
  const glide = (q, to, t = 0.03) => q.setTargetAtTime(to, ctx.currentTime, t);
  // speed, near: 0~1, side: -1~1
  function fly(speed, near, side, on) {
    if (!ctx) return;
    const hz = 430 + speed * 330 + Math.sin(ctx.currentTime * 23) * 14;
    glide(buzz.a.frequency, hz);
    glide(buzz.b.frequency, hz * 1.007);
    glide(buzz.f.frequency, 900 + near * 1900);
    glide(buzz.v.gain, on ? (0.012 + speed * 0.05) * (0.35 + near * near * 2.6) : 0);
    glide(buzz.p.pan, side);
  }
  function tone(f0, f1, time, { type = 'sine', vol = 0.15, at = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), v = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(f1, t + time);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    v.gain.exponentialRampToValueAtTime(0.0001, t + time);
    o.connect(v).connect(out);
    o.start(t); o.stop(t + time + 0.05);
  }
  function hiss(f0, f1, time, { vol = 0.3, q = 1, type = 'bandpass', at = 0, soft = 0.004 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
    s.buffer = noise; s.loop = true;
    f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t);
    f.frequency.exponentialRampToValueAtTime(f1, t + time);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(vol, t + soft);
    v.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(f).connect(v).connect(out);
    s.start(t, Math.random()); s.stop(t + time);
  }
  document.addEventListener('visibilitychange', () => { if (ctx) document.hidden ? ctx.suspend() : ctx.resume(); });
  return {
    wake, fly,
    snore() { hiss(190, 420, 1.0, { vol: 0.16, q: 3, soft: 0.6 }); tone(62, 84, 0.95, { type: 'sawtooth', vol: 0.035 }); hiss(900, 500, 0.8, { vol: 0.03, at: 1.15, soft: 0.3 }); },
    mumble() { tone(150, 105, 0.3, { type: 'triangle', vol: 0.14 }); tone(120, 160, 0.35, { type: 'triangle', vol: 0.12, at: 0.28 }); },
    rustle() { hiss(2600, 700, 0.5, { vol: 0.12, q: 0.5, soft: 0.15 }); },
    whoosh() { hiss(300, 1500, 0.2, { vol: 0.14, q: 1.2, soft: 0.1 }); },
    slap() { hiss(2600, 700, 0.11, { vol: 0.75, q: 0.5 }); hiss(900, 200, 0.2, { vol: 0.35, q: 0.6 }); tone(190, 70, 0.12, { vol: 0.35 }); },
    bite() { tone(1500, 900, 0.06, { type: 'triangle', vol: 0.1 }); },
    gulp(full) { tone(210 + full * 420, 330 + full * 560, 0.09, { vol: 0.13 }); },
    close() { [880, 1320].forEach((f, i) => tone(f, f * 1.02, 0.18, { type: 'triangle', vol: 0.12, at: i * 0.07 })); },
    bank() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.22, { type: 'triangle', vol: 0.13, at: i * 0.07 })); },
    lamp() { hiss(4000, 2500, 0.04, { vol: 0.5 }); tone(330, 520, 0.3, { type: 'square', vol: 0.05, at: 0.12 }); },
    thump() { hiss(500, 160, 0.16, { vol: 0.5, q: 0.6 }); tone(120, 55, 0.16, { vol: 0.3 }); },
    danger() { tone(95, 60, 0.5, { type: 'sine', vol: 0.4 }); hiss(180, 420, 0.5, { vol: 0.12, q: 0.8, soft: 0.3 }); },
    squash() { hiss(700, 120, 0.3, { vol: 0.5, q: 0.7 }); tone(420, 60, 0.45, { type: 'sawtooth', vol: 0.1, at: 0.05 }); },
  };
})();
