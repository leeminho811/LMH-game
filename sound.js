// 소리도 파일 없이 바로 만들어요. 브라우저는 첫 클릭 뒤에만 소리를 허락해요.

const Sound = (() => {
  let ctx = null;
  let on = true;

  function wake() {
    try {
      ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch (e) {
      ctx = null;
    }
  }

  // freq에서 to까지 미끄러지는 짧은 음
  function tone(freq, to, time, { type = 'square', vol = 0.06, at = 0 } = {}) {
    if (!ctx || !on) return;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(to, t + time);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + time);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + time);
  }

  const play = {
    // 플로피 드라이브가 드르륵 하는 소리
    save() {
      for (let i = 0; i < 5; i++) tone(i % 2 ? 95 : 140, 70, 0.05, { type: 'sawtooth', vol: 0.12, at: i * 0.055 });
      tone(880, 1320, 0.12, { at: 0.3 });
    },
    load() { tone(330, 660, 0.12); },
    nope() { tone(140, 100, 0.12); },
    sword() { tone(700, 1400, 0.1); },
    key() { tone(900, 1200, 0.07); tone(1200, 1600, 0.09, { at: 0.07 }); },
    door() { tone(200, 90, 0.18, { type: 'triangle', vol: 0.2 }); },
    slay() { tone(500, 120, 0.15, { type: 'sawtooth', vol: 0.08 }); },
    switch() { tone(260, 260, 0.05); tone(390, 390, 0.08, { at: 0.06 }); },
    crumble() { tone(120, 50, 0.2, { type: 'sawtooth', vol: 0.08 }); },
    die() { tone(440, 70, 0.4); },
    stuck() { tone(200, 60, 0.7, { type: 'sawtooth', vol: 0.08 }); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.16, { at: i * 0.1 })); },
  };

  return {
    wake,
    play: (name) => play[name] && play[name](),
    toggle: () => (on = !on),
  };
})();
