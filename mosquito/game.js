// 나는 모기: 게임 본체

// ---------- 난이도 숫자 ----------
const RULE = {
  quota: (n) => 60 + n * 40,                     // n일째 밤에 모아야 하는 피
  time: 70,                                      // 하룻밤 길이 (초)
  suck: 27,                                      // 1초에 빠는 양
  itch: (n) => [1.7 * Math.pow(0.94, n - 1), 3.1 * Math.pow(0.93, n - 1)], // 물고 나서 손이 오기까지 (초)
  warn: (n) => Math.max(0.42, 0.86 - n * 0.06),  // 그림자가 보이고 내리치기까지 (초)
  fast: 640,                                     // 가장 빠른 속도
  loud: 0.8,                                     // 소리에 얼마나 잘 깨는지
  awake: 8,                                      // 깨어 있는 시간 (초)
  fanFrom: 2,                                    // 선풍기가 나오는 밤
};

const Game = (() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('room'), g = canvas.getContext('2d');
  const sheet = document.createElement('canvas'), sg = sheet.getContext('2d');
  const WW = 720, WH = 1190, TOP = 52;
  const HIDE = [{ x: 58, y: 420, name: '가방' }, { x: 662, y: 640, name: '코트' }, { x: 60, y: 900, name: '양말' }];
  const OUT = { x: 360, y: 1130 };               // 창문
  const FAN = { x: 655, y: 985 };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = (a, b) => a + Math.random() * (b - a);

  let me = { night: 0 };
  try { me = { ...me, ...JSON.parse(localStorage.getItem('mosquito-v1') || '{}') }; } catch (e) { /* 저장 공간 없음 */ }

  let mode = 'title';                            // title | play | dead | clear | over
  let W = 1, H = 1, dpr = 1, S = 1, turned = false, zoom = 1;
  const cam = { x: WW / 2, y: WH / 2 };
  let t = 0, slow = 0, shake = 0, clock = 0, endIn = 0;
  let night = 1, bank = 0, total = 0, sleepy = 0, awake = 0, lamp = 0, bites = [], marks = [], dodges = 0;
  let itch = 0, itchAt = 2, rollIn = 9, rolling = 0, snoreIn = 1, swatIn = 0, clapIn = 0, lostFor = 0;
  let attacks = [], pops = [], bits = [], tips = {};
  const m = { x: 0, y: 0, vx: 0, vy: 0, belly: 0, on: null, still: 0, noise: 0, dir: 0, alive: true, wing: 0 };
  const aim = { x: 0, y: 0 };                    // 모기가 따라가는 곳
  let soon = false;                              // 곧 아침이라고 알렸는지
  let grip = null;                               // 앉은 순간에 가리키던 곳

  // ---------- 화면 ----------
  function resize() {
    W = innerWidth; H = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;
    turned = W > H;
    S = turned ? Math.min(W / (WH - 20), (H - TOP) / (WW - 30)) : Math.min(W / (WW - 30), (H - TOP) / (WH - 20));
  }
  const mid = () => ({ x: W / 2, y: TOP + (H - TOP) / 2 });
  function toWorld(sx, sy) {
    const c = mid(), z = S * zoom, dx = (sx - c.x) / z, dy = (sy - c.y) / z;
    return turned ? { x: cam.x - dy, y: cam.y + dx } : { x: cam.x + dx, y: cam.y + dy };
  }

  // ---------- 입력: 가리키는 곳으로 날아가요 ----------
  const keys = {};
  let hand = { x: 0, y: 0, touch: false, id: null };
  let by = '';                                   // 마지막으로 쓴 조종: mouse | touch | keys
  canvas.addEventListener('pointerdown', (e) => {
    Sound.wake();
    hand = { x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', id: e.pointerId };
    by = hand.touch ? 'touch' : 'mouse';
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 브라우저 */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' || e.pointerId !== hand.id) return;
    // 손가락은 모기를 가리지 않게, 움직인 만큼만 옮겨요.
    const dx = e.clientX - hand.x, dy = e.clientY - hand.y, k = 1.5 / S;
    hand.x = e.clientX; hand.y = e.clientY;
    if (mode !== 'play') return;
    if (turned) { aim.x -= dy * k; aim.y += dx * k; } else { aim.x += dx * k; aim.y += dy * k; }
    keepAim();
  });
  // 마우스는 단추 위에서도 따라가요. 안 움직였는데 브라우저가 보내는 신호는 무시해요.
  addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || (e.clientX === hand.x && e.clientY === hand.y)) return;
    hand.x = e.clientX; hand.y = e.clientY; by = 'mouse';
  });
  function keepAim() { aim.x = clamp(aim.x, 14, WW - 14); aim.y = clamp(aim.y, 14, WH - 14); }
  const DIR = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (DIR[e.code]) { keys[e.code] = 1; by = 'keys'; if (mode === 'play') e.preventDefault(); }
    if (!e.repeat && (e.code === 'Space' || e.code === 'Enter') && !$('card').hidden && document.activeElement !== $('go')) { e.preventDefault(); $('go').click(); }
  });
  addEventListener('keyup', (e) => { delete keys[e.code]; });
  addEventListener('blur', () => { for (const k in keys) delete keys[k]; });

  // ---------- 시작 ----------
  function begin(n) {
    night = n;
    if (n === 1) { total = 0; bites = []; marks = []; dodges = 0; }
    bank = 0; sleepy = 0; awake = 0; clock = 0; itch = 0; rollIn = rand(9, 12); rolling = 0; snoreIn = 0.6; swatIn = 0; clapIn = 0; lostFor = 0; slow = 0; endIn = 0; soon = false;
    attacks = []; pops = []; bits = [];
    itchAt = rand(...RULE.itch(night));
    Body.reset((n - 1) % 4);
    Object.assign(m, { x: OUT.x, y: OUT.y + 20, vx: 0, vy: 0, belly: 0, on: null, still: 0, noise: 0, dir: -1.57, alive: true });
    aim.x = OUT.x; aim.y = OUT.y - 90;
    mode = 'play';
    document.body.dataset.mode = 'play';
    $('card').hidden = true;
    $('go').blur();
    Sound.wake();
  }
  function card(title, text, button, how = false) {
    $('cardTitle').textContent = title; $('cardText').textContent = text; $('go').textContent = button; $('how').hidden = !how; $('card').hidden = false;
  }

  // lift는 화면에서 위로 띄우는 높이. 방을 눕혀 그려도 늘 위쪽이에요.
  const pop = (x, y, text, color = '#fff3dc', size = 30, lift = 62) => pops.push({ x, y, text, color, size, lift, age: 0 });
  const say = (text, color = '#fff3dc', size = 40) => pop(Body.J.head[0], Body.J.head[1], text, color, size, 104); // 자는 사람의 말
  // 처음 겪을 때 한 번만 나오는 도움말
  function tip(id, text, x, y) {
    if (tips[id]) return;
    tips[id] = 1;
    if (x === undefined) pops = pops.filter((p) => !p.follow);
    pops.push({ x: x ?? m.x, y: y ?? m.y, text, color: '#ffd34d', size: 26, lift: 62, age: -1.6, follow: x === undefined });
  }
  const spill = (x, y, n, color, v = 260) => { for (let i = 0; i < n; i++) { const a = rand(0, 6.28), s = rand(0.2, 1) * v; bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, r: rand(3, 9), color, age: 0 }); } };

  // ---------- 때리기 ----------
  // 물린 팔이 아닌 손발 중에서 가장 가까운 것이 와요.
  function strike(n, warn, dx = 0, dy = 0) {
    attacks.push({ n, t: 0, warn, x: m.x + dx, y: m.y + dy, dx, dy, phase: 0, close: 0 });
    Body.over[n] = { x: m.x + dx, y: m.y + dy, w: 0, h: 0 };
  }
  function swat(warn) {
    if (attacks.length) return;
    const J = Body.J, busy = m.on && m.on.limb, able = [];
    for (const [n, L] of Object.entries(Body.LIMBS)) {
      if (n === busy) continue;
      const d = Math.hypot(m.x - J[n].a[0], m.y - J[n].a[1]), arm = n[0] === 'a';
      able.push([n, d / (L.l1 + L.l2) + (arm ? 0 : m.y < J.hip[1] + 60 ? 9 : 0.5)]); // 발은 다리 쪽만 때려요
    }
    able.sort((a, b) => a[1] - b[1]);
    strike(able[0][0], warn);
    Sound.rustle();
  }

  function fight(dt) {
    for (const a of attacks) {
      const o = Body.over[a.n], R = Body.LIMBS[a.n].r;
      a.t += dt;
      if (a.phase === 0) { // 들어 올려서 따라다녀요
        const k = Math.min(1, a.t / (a.warn * 0.55));
        o.w = k * k * (3 - 2 * k); o.h = o.w;
        if (a.t < a.warn - 0.17) { const f = 1 - Math.exp(-dt * 11); a.x += (m.x + a.dx - a.x) * f; a.y += (m.y + a.dy - a.y) * f; }
        if (Math.hypot(m.x - a.x, m.y - a.y) < R + 12) a.close = 0.3; else a.close -= dt;
        o.x = a.x; o.y = a.y;
        if (a.t > a.warn) { a.phase = 1; a.t = 0; Sound.whoosh(); }
      } else if (a.phase === 1) { // 내리쳐요
        o.h = 1 - a.t / 0.07;
        if (a.t < 0.07) continue;
        o.h = 0; a.phase = 2; a.t = 0;
        shake = 1; Sound.slap();
        const d = Math.hypot(m.x - a.x, m.y - a.y);
        spill(a.x, a.y, 7, '#fff3dc', 330);
        const s = Body.skinAt({ x: a.x, y: a.y });
        if (s) marks.push({ s, age: 0, arm: a.n[0] === 'a' });
        if (m.alive && d < R + 5) { die(); return; }
        if (a.close > 0 && !a.pair) {
          dodges++;
          pops = pops.filter((p) => !p.follow);
          slow = 0.28;
          const gain = 6;
          m.belly = Math.min(100, m.belly + gain);
          pop(a.x, a.y, s && s.limb === 'head' ? '자기 얼굴을!' : '아슬아슬!', '#ffd34d', 38);
          Sound.close();
        }
        sleepy = Math.min(1, sleepy + (awake > 0 ? 0 : 0.13));
      } else if (a.phase === 2) { if (a.t > 0.28) { a.phase = 3; a.t = 0; } }
      else { o.w = 1 - clamp(a.t / 0.4, 0, 1); if (a.t > 0.4) { delete Body.over[a.n]; a.done = 1; } }
    }
    attacks = attacks.filter((a) => !a.done);
  }

  function die() {
    m.alive = false; m.on = null;
    mode = 'dead'; endIn = 1.25; slow = 0;
    spill(m.x, m.y, 26 + m.belly * 0.3, '#e02436', 420);
    marks.push({ s: null, x: m.x, y: m.y, age: 0, splat: 10 + m.belly * 0.34 });
    pop(m.x, m.y, '찰싹!', '#ff5a64', 64);
    Sound.squash();
  }

  function finish(why, more) {
    mode = 'over';
    const old = me.night;
    total += bank;
    me.night = Math.max(me.night, night);
    try { localStorage.setItem('mosquito-v1', JSON.stringify(me)); } catch (e) { /* 저장 공간 없음 */ }
    card(why, `${more}\n${night}일째 밤까지 왔어요${night > old && old ? '. 새 기록!' : ''}\n빨아 온 피 ${Math.round(total)}, 물린 곳 ${bites.length}군데, 아슬아슬 ${dodges}번\n최고 기록 ${me.night}일째 밤`, '다시 물러 가기');
  }

  // ---------- 매 순간 ----------
  function update(real) {
    let dt = real;
    if (slow > 0) { slow -= real; dt = real * 0.22; }
    t += dt;
    shake = Math.max(0, shake - real * 4);
    for (const p of pops) { p.age += real; if (p.follow) { p.x = m.x; p.y = m.y; } }
    pops = pops.filter((p) => p.age < 1.1);
    for (const b of bits) { b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 4 * dt; b.vy *= 1 - 4 * dt; }
    bits = bits.filter((b) => b.age < 0.7);
    for (const q of marks) q.age += dt;
    lamp += ((awake > 0 ? 1 : 0) - lamp) * Math.min(1, dt * 14);

    const moving = Body.move(dt);
    Body.solve(Math.sin(t * 1.7) * 0.5 + 0.5);
    if (mode === 'dead') { fight(dt); if ((endIn -= real) < 0) finish('찰싹!', '맞아서 납작해졌어요.'); }
    if (mode === 'clear') { fly(dt); if ((endIn -= real) < 0) { mode = 'over'; total += bank; card(`${night}일째 밤 성공`, `피 ${Math.round(bank)}을 가져왔어요.\n${night + 1}일째 밤에는 ${RULE.quota(night + 1)}이 필요해요.${night + 1 === RULE.fanFrom ? ' 사람이 선풍기를 틀었어요.' : ''}`, '다음 밤'); next = night + 1; } }
    if (mode !== 'play') { Sound.fly(0, 0, 0, false); if (mode !== 'clear') snore(dt); return; }

    clock += dt;
    fly(dt);
    fight(dt);
    if (mode !== 'play') return;
    person(dt, moving);
    if (clock > RULE.time - 15 && !soon) { soon = true; pop(360, 620, '곧 아침이에요!', '#ffd34d', 46); }
    if (clock > RULE.time) finish('아침이에요', `피가 ${Math.ceil(RULE.quota(night) - bank)} 모자라요.`);
  }
  let next = 1;

  function snore(dt) { if (awake > 0 || rolling > 0) return; snoreIn -= dt; if (snoreIn < 0) { snoreIn = 3.7; if (mode === 'play') { Sound.snore(); const h = Body.J.head; pop(h[0], h[1], '쿨', '#aeb6ff', 30, 88); } } }

  function fly(dt) {
    let kx = 0, ky = 0;
    for (const k in keys) { kx += DIR[k][0]; ky += DIR[k][1]; }
    if (kx || ky) { const L = Math.hypot(kx, ky); if (turned) [kx, ky] = [-ky, kx]; aim.x = m.x + (kx / L) * 105; aim.y = m.y + (ky / L) * 105; keepAim(); }
    else if (by === 'mouse' && mode === 'play') { const p = toWorld(hand.x, hand.y); aim.x = p.x; aim.y = p.y; keepAim(); }
    m.wing += dt;
    const full = m.belly / 100;
    if (m.on) return drink(dt, kx || ky);

    let dx = aim.x - m.x, dy = aim.y - m.y, d = Math.hypot(dx, dy) || 1;
    const top = RULE.fast * (1 - 0.32 * full), v = Math.min(top, d * 8.5);
    const f = 1 - Math.exp(-dt * (15 - 6 * full));
    m.vx += ((dx / d) * v - m.vx) * f; m.vy += ((dy / d) * v - m.vy) * f;
    if (night >= RULE.fanFrom) { const w = wind(m.x, m.y); m.vx += w.x * dt; m.vy += w.y * dt; if (w.x) tip('fan', '바람이 불어요!'); }
    m.x = clamp(m.x + m.vx * dt, 10, WW - 10); m.y = clamp(m.y + m.vy * dt, 10, WH - 10);
    const speed = Math.hypot(m.vx, m.vy);
    if (speed > 30) { const to = Math.atan2(m.vy, m.vx); m.dir += Math.atan2(Math.sin(to - m.dir), Math.cos(to - m.dir)) * Math.min(1, dt * 14); }
    m.noise = clamp((speed / RULE.fast) * (1 + 0.45 * full), 0.05, 1);

    // 살 위에서 멈추면 앉아요.
    const s = speed < 62 && d < 20 ? Body.skinAt(m) : null;
    m.still = s || speed < 40 ? m.still + dt : 0;
    if (s && m.still > 0.13 && mode === 'play' && m.belly < 100 && !attacks.length && awake <= 0) {
      if (bites.some((b) => { const p = Body.where(b); return Math.hypot(p.x - m.x, p.y - m.y) < 36; })) { if (m.still < 0.13 + dt * 1.5) pop(m.x, m.y, '이미 문 자리', '#fff3dc', 24); }
      else { m.on = s; m.got = 0; grip = { x: aim.x, y: aim.y }; m.vx = m.vy = 0; Sound.bite(); itch *= 0.5; itchAt = rand(...RULE.itch(night)); tip('bite', '쪽쪽… 손이 오면 도망!'); }
    }
    if (!s && m.still > 0.7 && !attacks.length && m.x > 124 && m.x < 596 && m.y < 988) tip('skin', '맨살에 앉아야 해요');
    if (m.y > OUT.y - 40 && Math.abs(m.x - OUT.x) < 135 && m.belly >= 1 && mode === 'play') {
      bank += m.belly;
      pop(m.x, m.y, `+${Math.round(m.belly)}`, '#ff8e96', 46);
      m.belly = 0;
      Sound.bank();
      if (bank >= RULE.quota(night)) { mode = 'clear'; endIn = 1.0; m.vx = m.vy = 0; aim.x = OUT.x; aim.y = WH - 14; for (const n in Body.over) delete Body.over[n]; attacks = []; }
    }
  }

  function drink(dt, key) {
    const p = Body.where(m.on);
    m.x = p.x; m.y = p.y; m.noise = 0;
    const left = Math.hypot(aim.x - grip.x, aim.y - grip.y) > 24;
    if (left || key) { // 날아올라요
      const dx = aim.x - m.x, dy = aim.y - m.y, d = Math.hypot(dx, dy) || 1;
      if (m.got > 2) bites.push({ ...m.on, size: Math.min(1, m.got / 40) });
      m.on = null; m.still = 0;
      m.vx = (dx / d) * 430; m.vy = (dy / d) * 430;
      return;
    }
    const before = Math.floor(m.belly / 7);
    const take = Math.min(100 - m.belly, RULE.suck * m.on.rate * dt);
    m.belly += take; m.got += take;
    if (Math.floor(m.belly / 7) > before) Sound.gulp(m.belly / 100);
    if (m.belly >= 100) tip('full', '배불러요!');
    itch += dt / itchAt;
    if (itch >= 1 && !attacks.length && awake <= 0) { itch = 0; itchAt = rand(...RULE.itch(night)); swat(RULE.warn(night)); tip('dodge', '도망!'); }
  }

  function person(dt, moving) {
    const h = Body.J.head, d = Math.hypot(m.x - h[0], m.y - h[1]), near = clamp(1 - (d - 55) / 330, 0, 1);
    const side = turned ? (h[0] - m.x) / 200 : (m.x - h[0]) / 200;
    Sound.fly(m.noise, near, clamp(side, -1, 1), !m.on);
    if (night > 1 || m.belly > 25) tip('home', '배를 채워서 창문으로!', OUT.x, OUT.y);

    if (awake > 0) { hunt(dt); return; }
    snore(dt);
    sleepy = clamp(sleepy + (Math.pow(m.noise, 1.7) * (0.09 + near * near * RULE.loud) - 0.055) * dt, 0, 1);
    if (sleepy > 0.45) tip('noise', '조용히, 천천히!');
    // 귓가에서 시끄러우면 자면서도 휘둘러요.
    swatIn -= dt;
    if (near > 0.72 && m.noise > 0.4 && swatIn < 0 && !attacks.length) { swatIn = 2.4; swat(RULE.warn(night) + 0.08); }
    if (sleepy > 0.99) { awake = RULE.awake; clapIn = 1.0; lostFor = 0; Sound.lamp(); say('모기다!!', '#ff5a64', 58); tip('hide', '어두운 곳에 숨기!', 360, 700); return; }

    // 뒤척이기
    if (rolling > 0) {
      rolling -= dt;
      if (rolling <= 0) {
        if (m.on) { m.on = null; m.vx = rand(-1, 1) * 500; m.vy = 300; pop(m.x, m.y, '으악', '#fff3dc', 30); sleepy = Math.min(1, sleepy + 0.1); }
        Body.roll(); Sound.rustle(); rollIn = rand(9, 14);
      }
    } else if (!moving && !attacks.length && (rollIn -= dt) < 0) { rolling = 1.0; Sound.mumble(); say('으음…', '#fff3dc', 40); }
  }

  // 불을 켜고 두 손으로 잡으러 와요. 어두운 물건 위에 가만히 있으면 놓쳐요.
  function hunt(dt) {
    const hidden = HIDE.some((q) => Math.hypot(q.x - m.x, q.y - m.y) < 48) && Math.hypot(m.vx, m.vy) < 60;
    lostFor = hidden ? lostFor + dt : 0;
    awake -= dt * (lostFor > 0.5 ? 2.6 : 1);
    if (m.on) { m.on = null; m.vx = rand(-1, 1) * 420; m.vy = 260; }
    if (lostFor > 0.5 && lostFor - dt <= 0.5) say('어디 갔지?', '#fff3dc', 40);
    clapIn -= dt;
    if (clapIn < 0 && !attacks.length && lostFor < 0.5) {
      const a = Math.random() * 3.14, w = Math.max(0.5, RULE.warn(night) + 0.02);
      strike('aL', w, -Math.cos(a) * 20, -Math.sin(a) * 20); strike('aR', w, Math.cos(a) * 20, Math.sin(a) * 20);
      attacks[1].pair = 1;
      clapIn = 0.42;
      Sound.rustle();
    }
    if (awake <= 0) { sleepy = 0.3; awake = 0; say('하암…', '#aeb6ff', 40); rollIn = Math.max(rollIn, 5); }
  }

  // 선풍기 바람: 좌우로 돌면서 침대 쪽으로 불어요
  const fanDir = () => -2.35 + Math.sin(clock * 0.7) * 0.62;
  function wind(x, y) {
    const dx = x - FAN.x, dy = y - FAN.y, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx) - fanDir();
    if (d < 50 || d > 780 || Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) > 0.24) return { x: 0, y: 0 };
    const p = 2700 * (1 - d / 900);
    return { x: Math.cos(fanDir()) * p, y: Math.sin(fanDir()) * p };
  }

  // ---------- 그리기 ----------
  const round = (x, y, w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
  function text(p) {
    g.save();
    g.translate(p.x, p.y); if (turned) g.rotate(Math.PI / 2);
    const a = Math.max(0, p.age), k = p.age < 0 ? 1 : Math.min(1, a * 9 + 0.4);
    const px = p.size / Math.min(1, Math.max(0.55, S)) / Math.sqrt(zoom);
    g.scale(k, k); g.globalAlpha = clamp((1.1 - a) * 3, 0, 1);
    g.font = `${px}px Jua, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = px * 0.24; g.strokeStyle = '#1b1f45'; g.fillStyle = p.color;
    // 글자가 화면 밖으로 나가지 않게
    const half = g.measureText(p.text).width / 2, pos = turned ? p.y : p.x, z = zoom;
    const view = W / (S * z) / 2 - 12, c = turned ? cam.y : cam.x;
    const over = Math.max(0, pos + half - (c + view)) - Math.max(0, c - view - (pos - half));
    const row = (turned ? cam.x - p.x : p.y - cam.y) - (p.lift || 0), tall = (H - TOP) / (S * z) / 2 - px * 0.7;
    g.translate(-over, clamp(row, -tall, tall) - row - (p.lift || 0) - (p.age > 0 && !calm ? a * 26 : 0));
    g.strokeText(p.text, 0, 0); g.fillText(p.text, 0, 0);
    g.restore();
  }

  function roomBack() {
    g.fillStyle = '#c79a68'; g.fillRect(-900, -900, 2600, 3000);
    g.fillStyle = '#b98b5a';
    for (let x = -900; x < 1700; x += 92) g.fillRect(x, -900, 4, 3000);
    for (let i = 0; i < 60; i++) g.fillRect(-900 + (i % 28) * 92, -880 + ((i * 397) % 2900), 92, 4);
    // 벽과 창문
    round(-900, WH - 34, 2600, 900, 0, '#8c94c4');
    round(OUT.x - 150, WH - 46, 300, 60, 14, '#fff3dc');
    round(OUT.x - 134, WH - 34, 268, 200, 0, '#7fb6ff');
    // 러그
    g.fillStyle = '#6f9fa8'; g.beginPath(); g.ellipse(360, 1030, 300, 78, 0, 0, 7); g.fill();
    g.fillStyle = '#86b5bb'; g.beginPath(); g.ellipse(360, 1030, 262, 60, 0, 0, 7); g.fill();
    // 협탁과 스탠드
    round(612, 120, 100, 118, 16, '#8a5a3a'); round(620, 128, 84, 102, 12, '#a26c47');
    g.fillStyle = '#fff3dc'; g.beginPath(); g.arc(662, 178, 34, 0, 7); g.fill(); g.fillStyle = '#ffd98a'; g.beginPath(); g.arc(662, 178, 20, 0, 7); g.fill();
    // 침대
    round(108, 104, 504, 900, 40, '#7d4f35'); round(124, 126, 472, 862, 34, '#efe7d6');
    round(168, 142, 384, 176, 52, '#d9cfbb'); round(168, 136, 384, 172, 52, '#ffffff');
    // 숨을 수 있는 어두운 물건
    const [bag, coat, sock] = HIDE;
    round(bag.x - 42, bag.y - 52, 84, 104, 24, '#2b2440'); round(bag.x - 28, bag.y + 2, 56, 40, 12, '#3b3258'); g.strokeStyle = '#2b2440'; g.lineWidth = 10; g.beginPath(); g.arc(bag.x, bag.y - 52, 18, 3.14, 0); g.stroke();
    g.fillStyle = '#2b2440'; g.beginPath(); g.moveTo(coat.x - 24, coat.y - 62); g.lineTo(coat.x + 26, coat.y - 58); g.lineTo(coat.x + 50, coat.y + 40); g.lineTo(coat.x + 20, coat.y + 64); g.lineTo(coat.x - 38, coat.y + 58); g.lineTo(coat.x - 48, coat.y - 10); g.closePath(); g.fill(); g.fillStyle = '#3b3258'; g.fillRect(coat.x - 3, coat.y - 50, 6, 100);
    for (const q of [[-14, -12, 0.3], [16, 14, -0.5]]) { g.save(); g.translate(sock.x + q[0], sock.y + q[1]); g.rotate(q[2]); round(-16, -42, 32, 62, 14, '#2b2440'); round(-16, 0, 52, 30, 15, '#2b2440'); round(-16, -42, 32, 12, 6, '#524775'); g.restore(); }
    if (night >= RULE.fanFrom) drawFan();
  }

  function drawFan() {
    const a = fanDir();
    g.save(); g.translate(FAN.x, FAN.y);
    g.fillStyle = '#5b6ea8'; g.beginPath(); g.arc(0, 0, 40, 0, 7); g.fill();
    g.rotate(a); round(-10, -46, 34, 92, 16, '#8fa4e0');
    g.strokeStyle = '#dfe7ff'; g.lineWidth = 5; g.beginPath(); g.moveTo(26, -40); g.quadraticCurveTo(38, 0, 26, 40); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.lineWidth = 5; g.lineCap = 'round';
    for (let i = 0; i < 9; i++) { const d = 60 + ((clock * 520 + i * 173) % 700), y = Math.sin(i * 2.4) * d * 0.2; g.globalAlpha = (1 - d / 780) * 0.8; g.beginPath(); g.moveTo(d, y); g.lineTo(d + 54, y * 1.08); g.stroke(); }
    g.restore(); g.globalAlpha = 1;
  }

  function drawMarks() {
    for (const b of bites) {
      const p = Body.where(b), r = 6 + b.size * 9;
      if (Body.skinAt(p) === null && b.limb !== 'head') continue;
      g.fillStyle = '#ef6a5a'; g.beginPath(); g.arc(p.x, p.y, r, 0, 7); g.fill();
      g.fillStyle = '#ffab98'; g.beginPath(); g.arc(p.x - r * 0.2, p.y - r * 0.25, r * 0.5, 0, 7); g.fill();
    }
    for (const q of marks) {
      if (q.splat) { g.fillStyle = '#d81f32'; g.beginPath(); for (let i = 0; i < 22; i++) { const a = (i / 22) * 6.283, r = q.splat * (i % 2 ? 0.7 : 1.15 + ((i * 7) % 5) * 0.12); g.lineTo(q.x + Math.cos(a) * r, q.y + Math.sin(a) * r); } g.closePath(); g.fill(); continue; }
      const k = clamp(1 - q.age / 14, 0, 1), p = Body.where(q.s); // 손자국
      if (!k) continue;
      g.save(); g.globalAlpha = k * 0.6; g.translate(p.x, p.y); g.fillStyle = g.strokeStyle = '#e8483f'; g.lineCap = 'round';
      g.beginPath(); g.ellipse(0, 4, 17, 15, 0, 0, 7); g.fill(); g.lineWidth = 7;
      if (q.arm) for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(-11 + i * 7.4, -6); g.lineTo(-15 + i * 10, -26 - (i % 3 ? 4 : 0)); g.stroke(); }
      g.restore();
    }
  }

  function drawMosquito() {
    if (!m.alive) return;
    const full = m.belly / 100, k = clamp(0.95 / (S * zoom), 0.9, 1.75);
    const hover = m.on ? 0 : 1, bob = hover * Math.sin(m.wing * 11) * 3;
    g.save();
    g.fillStyle = 'rgba(20,14,50,.35)'; g.beginPath(); g.ellipse(m.x + 9 * hover, m.y + 15 * hover + 3, 11 * k, 7 * k, 0, 0, 7); g.fill();
    g.translate(m.x, m.y + bob); g.rotate(m.dir); g.scale(k, k);
    g.strokeStyle = '#120d2b'; g.lineWidth = 2; g.lineCap = 'round';
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const x = 6 - i * 7; g.beginPath(); g.moveTo(x, s * 3); g.quadraticCurveTo(x + 4 - i * 3, s * 13, x + 7 - i * 9, s * (19 + (m.on ? 2 : Math.sin(m.wing * 20 + i) * 2))); g.stroke(); }
    // 배: 피가 차면 빨간 풍선이 돼요
    const w = 13 + full * 9, h = 5 + full * 11;
    g.fillStyle = '#1d1538'; g.beginPath(); g.ellipse(-10 - full * 7, 0, w + 2, h + 2, 0, 0, 7); g.fill();
    g.fillStyle = full > 0.02 ? '#f0303f' : '#5c5482'; g.beginPath(); g.ellipse(-10 - full * 7, 0, w, h, 0, 0, 7); g.fill();
    if (full > 0.1) { g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.ellipse(-8 - full * 7, -h * 0.45, w * 0.35, h * 0.2, 0, 0, 7); g.fill(); }
    // 날개
    const flap = m.on ? 0.2 : Math.abs(Math.sin(m.wing * 60));
    g.fillStyle = 'rgba(214,232,255,.8)';
    for (const s of [-1, 1]) { g.save(); g.translate(1, s * 3); g.rotate(s * (m.on ? 2.6 : 1.75 + flap * 0.5)); g.beginPath(); g.ellipse(13, 0, 15, 5.5, 0, 0, 7); g.fill(); g.restore(); }
    g.fillStyle = '#1d1538'; g.beginPath(); g.ellipse(4, 0, 8, 6.5, 0, 0, 7); g.fill();
    g.strokeStyle = '#1d1538'; g.lineWidth = 2.6; g.beginPath(); g.moveTo(14, 0); g.lineTo(m.on ? 23 : 28, 0); g.stroke();
    g.fillStyle = '#1d1538'; g.beginPath(); g.arc(13, 0, 6.5, 0, 7); g.fill();
    for (const s of [-1, 1]) { g.fillStyle = '#fff'; g.beginPath(); g.arc(15, s * 4.6, 4.3, 0, 7); g.fill(); g.fillStyle = '#120d2b'; g.beginPath(); g.arc(16.3, s * 4.8, 2, 0, 7); g.fill(); }
    g.restore();
    // 소리 물결
    if (!m.on && m.noise > 0.34 && mode === 'play') {
      g.strokeStyle = '#ffd34d'; g.lineWidth = 3;
      for (let i = 0; i < 2; i++) { const q = (t * 2.6 + i * 0.5) % 1; g.globalAlpha = (1 - q) * (m.noise - 0.25) * 1.3; g.beginPath(); g.arc(m.x, m.y, 24 + q * 95 * m.noise, 0, 7); g.stroke(); }
      g.globalAlpha = 1;
    }
  }

  function draw() {
    const c = mid();
    const want = mode === 'play' && m.on && !calm ? 1.32 : 1;
    zoom += (want - zoom) * 0.055;
    const pull = 1 - 1 / zoom, cx = WW / 2 + (m.x - WW / 2) * pull, cy = WH / 2 + (m.y - WH / 2) * pull;
    cam.x = cx; cam.y = cy;
    const j = calm ? 0 : shake * shake * 11;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.translate(c.x + rand(-j, j), c.y + rand(-j, j));
    g.scale(S * zoom, S * zoom);
    if (turned) g.rotate(-Math.PI / 2);
    g.translate(-cam.x, -cam.y);

    roomBack();
    const breath = Math.sin(t * 1.7) * 0.5 + 0.5, up = (n) => Body.over[n] && Body.over[n].w > 0.05, h = Body.J.head;
    if (rolling > 0) { g.save(); g.translate(Math.sin(t * 60) * 3, 0); }
    for (const n of ['gL', 'gR']) if (!up(n)) Body.limb(g, n);
    Body.torso(g);
    Body.blanket(g);
    for (const n of ['aL', 'aR']) if (!up(n)) Body.limb(g, n);
    const L = Math.hypot(m.x - h[0], m.y - h[1]) || 1, a = -h[2];
    const ex = (m.x - h[0]) / L, ey = (m.y - h[1]) / L;
    Body.head(g, awake > 0 ? 1 : sleepy * 0.95, breath, { x: ex * Math.cos(a) - ey * Math.sin(a), y: ex * Math.sin(a) + ey * Math.cos(a) });
    drawMarks();
    if (rolling > 0) g.restore();

    // 밤의 어둠. 불을 켜면 밝아져요.
    g.save();
    g.globalCompositeOperation = 'multiply';
    const mixc = (x, y) => Math.round(x + (y - x) * lamp);
    g.fillStyle = `rgb(${mixc(140, 255)},${mixc(142, 246)},${mixc(218, 226)})`; g.fillRect(-900, -900, 2600, 3000);
    g.restore();
    if (lamp < 0.9) { // 창문으로 들어오는 달빛
      g.save(); g.globalAlpha = 1 - lamp; g.globalCompositeOperation = 'screen';
      const beam = g.createLinearGradient(0, WH - 40, 0, 560); beam.addColorStop(0, 'rgba(110,150,255,.55)'); beam.addColorStop(1, 'rgba(110,150,255,0)');
      g.fillStyle = beam; g.beginPath(); g.moveTo(OUT.x - 134, WH - 34); g.lineTo(OUT.x + 134, WH - 34); g.lineTo(OUT.x + 250, 560); g.lineTo(OUT.x - 60, 560); g.fill(); g.restore();
    }
    if (awake > 0) for (const q of HIDE) { g.strokeStyle = '#ffd34d'; g.lineWidth = 6; g.setLineDash([16, 13]); g.lineDashOffset = -t * 40; g.beginPath(); g.arc(q.x, q.y, 58, 0, 7); g.stroke(); g.setLineDash([]); }

    // 때리는 손발은 모기 위로 와요. 그림자가 먼저 보여요.
    for (const q of attacks) if (q.phase === 0) {
      const R = Body.LIMBS[q.n].r, k = clamp(q.t / q.warn, 0, 1);
      g.fillStyle = `rgba(14,8,40,${0.2 + k * 0.4})`; g.beginPath(); g.arc(q.x, q.y, R * (1.9 - k * 0.9), 0, 7); g.fill();
      g.strokeStyle = '#ff5a64'; g.lineWidth = 4 + k * 3; g.beginPath(); g.arc(q.x, q.y, R * (1.9 - k * 0.9), 0, 7); g.stroke();
    }
    const down = attacks.some((q) => q.phase >= 2);
    if (!down) drawMosquito();
    const raised = attacks.some((q) => q.phase === 0), hands = Object.keys(Body.over).filter(up);
    if (raised && hands.length) { // 모기가 비쳐 보이게, 따로 그린 뒤 반투명하게 얹어요
      if (sheet.width !== canvas.width || sheet.height !== canvas.height) { sheet.width = canvas.width; sheet.height = canvas.height; }
      sg.setTransform(1, 0, 0, 1, 0, 0); sg.clearRect(0, 0, sheet.width, sheet.height); sg.setTransform(g.getTransform());
      for (const n of hands) Body.limb(sg, n);
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 0.68; g.drawImage(sheet, 0, 0); g.restore();
    } else for (const n of hands) Body.limb(g, n);
    if (down) drawMosquito();
    if (m.on && itch > 0.55) { const k = 1 + Math.sin(t * 30) * 0.08; pops.length < 6 && text({ x: m.x + (turned ? 0 : 46), y: m.y - (turned ? 46 : 34), text: '움찔', color: '#ff8e96', size: 22 * k, age: 0.2 }); }
    for (const b of bits) { g.globalAlpha = 1 - b.age / 0.7; g.fillStyle = b.color; g.beginPath(); g.arc(b.x, b.y, b.r * (1 - b.age), 0, 7); g.fill(); }
    g.globalAlpha = 1;
    // 창문 안내
    if (mode === 'play' && m.belly > 30) { const k = 1 + Math.sin(t * 6) * 0.06; g.strokeStyle = '#ff8e96'; g.lineWidth = 7; g.setLineDash([22, 16]); g.lineDashOffset = -t * 60; g.beginPath(); g.ellipse(OUT.x, OUT.y + 22, 146 * k, 50 * k, 0, 0, 7); g.stroke(); g.setLineDash([]); }
    for (const p of pops) text(p);
    hud();
  }

  const last = {};
  const put = (id, v) => { if (last[id] !== v) $(id).textContent = last[id] = v; };
  function hud() {
    const min = Math.floor((clock / RULE.time) * 240), q = RULE.quota(night);
    put('night', `${night}일째 밤 ${2 + Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`);
    $('bank').style.transform = `scaleX(${clamp(bank / q, 0, 1)})`;
    $('carry').style.transform = `scaleX(${clamp((bank + m.belly) / q, 0, 1)})`;
    put('bloodNum', `${Math.round(bank)}/${q}`);
    $('wakeBar').style.transform = `scaleX(${awake > 0 ? 1 : sleepy})`;
    put('wakeText', awake > 0 ? '깼다!' : sleepy > 0.7 ? '뒤척' : sleepy > 0.35 ? '음냐' : '쿨쿨');
    $('wake').classList.toggle('up', awake > 0 || sleepy > 0.7);
  }

  let prev = 0;
  function frame(now) {
    const dt = Math.min(0.04, (now - prev) / 1000 || 0.016);
    prev = now;
    if (!Game.hold) { update(dt); draw(); }
    requestAnimationFrame(frame);
  }
  addEventListener('resize', resize);
  // 캔버스에 쓰는 글자는 미리 불러 둬요. 안 그러면 처음 나올 때 다른 글꼴로 보여요.
  if (document.fonts) document.fonts.load('26px Jua', '갔곧곳굴기는다도두디람러로를리말망맨면모문미바배불사살서손숨슬싹아악앉암야어얼에오요용운움워으을음의이자조지쪽찔찰창채천침쿨하해히').catch(() => {});
  $('go').onclick = () => { const n = next; next = 1; begin(n); };
  resize();
  Body.reset(0);
  Object.assign(m, { x: 470, y: 700, dir: -2 });
  requestAnimationFrame(frame);
  const Game = { hold: false, update, draw, begin, m, aim, get mode() { return mode; }, get night() { return night; }, get bank() { return bank; }, get attacks() { return attacks; }, get awake() { return awake; }, get sleepy() { return sleepy; }, set sleepy(v) { sleepy = v; }, get clock() { return clock; }, get bites() { return bites; }, get rolling() { return rolling; }, set rollIn(v) { rollIn = v; }, OUT, HIDE, get next() { return next; } };
  return Game;
})();
