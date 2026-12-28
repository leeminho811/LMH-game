// 소리 파일 없이 만든 바다 소리. 좁아진 창에서는 소리가 눈이에요.

const Sound = (() => {
  let ctx, out, wet, noiseBuf;
  let on = true;
  let sea, motor, beast;

  function wake() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      return;
    }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (e) {
      return;
    }
    out = ctx.createGain();
    out.gain.value = on ? 0.9 : 0;
    const comp = ctx.createDynamicsCompressor();
    out.connect(comp).connect(ctx.destination);

    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    // 물속 메아리
    const len = ctx.sampleRate * 2.6;
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const b = ir.getChannelData(c);
      let low = 0;
      for (let i = 0; i < len; i++) {
        low += (Math.random() * 2 - 1 - low) * 0.25;
        b[i] = low * Math.pow(1 - i / len, 2.6);
      }
    }
    const rev = ctx.createConvolver();
    rev.buffer = ir;
    wet = ctx.createGain();
    wet.gain.value = 0.9;
    wet.connect(rev).connect(out);

    sea = loop(260, 0.0001);
    motor = hum(58, 'sawtooth', 240);
    beast = hum(31, 'sawtooth', 120, true);
  }

  // 계속 깔리는 물소리
  function loop(freq, vol) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = freq;
    const v = ctx.createGain();
    v.gain.value = vol;
    src.connect(f).connect(v).connect(out);
    src.start();
    return { f, v };
  }

  function hum(freq, type, cut, pan) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const wob = ctx.createOscillator(), wobAmt = ctx.createGain();
    wob.frequency.value = pan ? 3.1 : 9;
    wobAmt.gain.value = pan ? 5 : 1.5;
    wob.connect(wobAmt).connect(o.frequency);
    wob.start();
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = cut;
    const v = ctx.createGain();
    v.gain.value = 0;
    const p = ctx.createStereoPanner();
    o.connect(f).connect(v).connect(p).connect(out);
    o.start();
    return { o, f, v, p };
  }

  const glide = (param, to, t = 0.2) => param.setTargetAtTime(to, ctx.currentTime, t);

  // 매 프레임: 깊이, 엔진 세기, '그것'과의 거리(0~1)와 방향(-1~1)
  function ambience(depth, thrust, near, side) {
    if (!ctx) return;
    glide(sea.f.frequency, Math.max(70, 520 - depth * 0.22));
    glide(sea.v.gain, 0.1 + Math.min(0.12, depth / 12000));
    glide(motor.v.gain, 0.012 + thrust * 0.035);
    glide(motor.o.frequency, 46 + thrust * 34);
    glide(beast.v.gain, near * near * 0.5, 0.4);
    glide(beast.p.pan, side, 0.3);
  }

  function tone(freq, to, time, { type = 'sine', vol = 0.2, at = 0, echo = 0, attack = 0.005, pan = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at;
    const o = ctx.createOscillator(), v = ctx.createGain(), p = ctx.createStereoPanner();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + time);
    v.gain.setValueAtTime(0.0001, t);
    v.gain.exponentialRampToValueAtTime(vol, t + attack);
    v.gain.exponentialRampToValueAtTime(0.0001, t + time);
    p.pan.value = pan;
    o.connect(v).connect(p).connect(out);
    if (echo) {
      const e = ctx.createGain();
      e.gain.value = echo;
      p.connect(e).connect(wet);
    }
    o.start(t);
    o.stop(t + time + 0.05);
  }

  function hiss(freq, to, time, { vol = 0.3, q = 1, type = 'bandpass', at = 0, echo = 0 } = {}) {
    if (!ctx) return;
    const t = ctx.currentTime + at;
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), v = ctx.createGain();
    s.buffer = noiseBuf;
    s.loop = true;
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + time);
    v.gain.setValueAtTime(vol, t);
    v.gain.exponentialRampToValueAtTime(0.0001, t + time);
    s.connect(f).connect(v).connect(out);
    if (echo) {
      const e = ctx.createGain();
      e.gain.value = echo;
      v.connect(e).connect(wet);
    }
    s.start(t, Math.random());
    s.stop(t + time);
  }

  return {
    wake,
    ambience,
    get on() { return on; },
    toggle() {
      on = !on;
      if (ctx) glide(out.gain, on ? 0.9 : 0, 0.05);
      return on;
    },
    // 철판이 우그러지는 소리
    crunch(power) {
      const k = Math.min(1, power * 6);
      tone(95, 28, 0.7, { vol: 0.5 * k + 0.15, echo: 0.5 });
      hiss(1400, 180, 0.28, { vol: 0.45 * k + 0.1, q: 0.8, echo: 0.6 });
      for (let i = 0; i < 4; i++) {
        const f = 260 + Math.random() * 700;
        tone(f, f * 0.82, 0.25 + Math.random() * 0.4, { type: 'triangle', vol: 0.07, at: Math.random() * 0.12, echo: 0.8 });
      }
    },
    // 끼이이익
    creak() {
      const f = 130 + Math.random() * 190;
      tone(f, f * (0.7 + Math.random() * 0.7), 0.9 + Math.random(), { type: 'sawtooth', vol: 0.022, attack: 0.3, echo: 1.6, pan: Math.random() * 1.6 - 0.8 });
    },
    ping() { tone(1180, 1130, 1.5, { vol: 0.16, echo: 1.3 }); },
    echo(delay, pan) { tone(860, 820, 0.35, { vol: 0.07, at: delay, echo: 0.8, pan }); },
    growl() {
      tone(62, 26, 2.4, { type: 'sawtooth', vol: 0.3, attack: 0.4, echo: 1.4 });
      tone(88, 40, 2.1, { type: 'square', vol: 0.07, attack: 0.5, echo: 1.4 });
    },
    whale() {
      tone(190, 330, 1.5, { vol: 0.06, attack: 0.5, echo: 2 });
      tone(330, 150, 2.2, { vol: 0.06, attack: 0.4, at: 1.4, echo: 2 });
    },
    grab() { [660, 880, 1320].forEach((f, i) => tone(f, f, 0.3, { vol: 0.09, at: i * 0.06, echo: 0.5 })); },
    find() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.6, { vol: 0.07, at: i * 0.09, echo: 0.9 })); },
    drop() { tone(300, 120, 0.3, { vol: 0.12, echo: 0.4 }); },
    warn() { tone(740, 740, 0.12, { type: 'square', vol: 0.045 }); tone(740, 740, 0.12, { type: 'square', vol: 0.045, at: 0.2 }); },
    buy() { tone(420, 640, 0.14, { type: 'triangle', vol: 0.14 }); hiss(3000, 900, 0.18, { vol: 0.12, at: 0.08 }); },
    splash() { hiss(900, 240, 0.9, { vol: 0.3, q: 0.5, type: 'lowpass' }); },
    dead() { tone(120, 22, 2.2, { vol: 0.5, echo: 1 }); hiss(2200, 60, 1.6, { vol: 0.5, q: 0.5, echo: 1 }); },
  };
})();
