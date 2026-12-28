// 게임 본체: 조종, 산소, 보물, 카메라, 그리기

const Game = (() => {
  const $ = (id) => document.getElementById(id);
  const canvas = $('sea');
  const g = canvas.getContext('2d');
  const shadeCanvas = document.createElement('canvas'); // 어둠을 담는 작은 도화지
  const k = shadeCanvas.getContext('2d');
  const BOAT = World.pathX(0);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------- 저장 ----------
  const STORE = 'deep-sea-v1';
  let me = { gold: 0, up: { glass: 0, tank: 0, engine: 0 }, found: [], best: 0, won: false };
  try {
    const old = JSON.parse(localStorage.getItem(STORE) || '{}');
    me = { ...me, ...old, up: { ...me.up, ...old.up } };
  } catch (e) { /* 저장 공간이 없으면 새로 시작 */ }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(me)); } catch (e) { /* 위와 같음 */ } };
  const stat = (id) => UPGRADES[id].value[me.up[id]];

  // ---------- 상태 ----------
  let mode = 'title'; // title | dive | dead | dock
  let W = 1, H = 1, dpr = 1, zoom = 1;
  let t = 0, dead = 0;
  const cam = { x: BOAT, y: 60 };
  const sub = { x: BOAT, y: 40, vx: 0, vy: 0, face: 1, turn: 1, tilt: 0, aim: 0.5, thrust: 0 };
  let air = stat('tank'), cargo = [], loot = World.placeTreasures(), life = Creatures.spawn();
  let deepest = 0, warned = 0, creakIn = 4, msgTime = 0, armed = false;
  let pings = [], bubbles = [], floats = [];
  const seen = {}; // 생물을 비춘 시간
  const snow = Array.from({ length: 170 }, () => ({ x: Math.random(), y: Math.random(), z: 0.35 + Math.random() * 0.9, r: 0.6 + Math.random() * 1.7 }));

  function say(text, time = 3.4) { $('msg').textContent = text; msgTime = time; }
  const weight = () => cargo.reduce((n, c) => n + c.weight, 0);
  const value = () => cargo.reduce((n, c) => n + c.gold, 0);

  function resize() {
    W = innerWidth;
    H = innerHeight;
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    shadeCanvas.width = Math.ceil(W / 4);
    shadeCanvas.height = Math.ceil(H / 4);
    zoom = clamp(Math.min(W, H) / 780, 0.6, 1.2);
    Hull.resize(W, H);
  }

  function launch() {
    Object.assign(sub, { x: BOAT, y: 46, vx: 0, vy: 60, aim: 0.7, tilt: 0 });
    cam.x = sub.x;
    cam.y = sub.y;
    air = stat('tank');
    cargo = [];
    deepest = 0;
    warned = 0;
    armed = false;
    pings = [];
    floats = [];
    loot = World.placeTreasures();
    if (me.won) loot = loot.filter((l) => l.kind !== HEART);
    life = Creatures.spawn();
    Hull.reset();
    mode = 'dive';
    document.body.className = 'diving';
    $('title').hidden = true;
    $('dock').hidden = true;
    Sound.wake();
    Sound.splash();
    say(me.best < 60 ? '아래로 내려가 반짝이는 것을 찾아보세요.' : '');
  }

  // ---------- 입력 ----------
  const keys = {};
  let stick = null; // 누르고 있는 손가락/마우스
  let look = null;  // 마우스가 가리키는 곳
  const MOVES = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r' };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVES[e.code]) { keys[MOVES[e.code]] = true; look = null; if (mode === 'dive') e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'KeyM') mute();
    if (mode === 'dive') {
      if (e.code === 'Space') { e.preventDefault(); ping(); }
      if (e.code === 'KeyX') drop();
    } else if (document.activeElement === document.body && (e.code === 'Enter' || (e.code === 'Space' && mode === 'title'))) {
      e.preventDefault();
      if (mode !== 'dead') launch();
    }
  });
  addEventListener('keyup', (e) => { if (MOVES[e.code]) keys[MOVES[e.code]] = false; });
  addEventListener('blur', () => { for (const n in keys) keys[n] = false; stick = null; });
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return;
    Sound.wake();
    stick = { id: e.pointerId, touch: e.pointerType !== 'mouse', sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 브라우저 */ }
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') look = { x: e.clientX, y: e.clientY };
    if (stick && stick.id === e.pointerId) { stick.x = e.clientX; stick.y = e.clientY; }
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { if (stick && stick.id === e.pointerId) stick = null; });

  let pilot = null; // 시험용 자동 조종
  function steer() {
    if (pilot) return pilot;
    let x = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), y = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    if (stick) {
      const c = Hull.center;
      const ox = stick.touch ? stick.sx : c.x, oy = stick.touch ? stick.sy : c.y;
      const far = stick.touch ? 52 : 110;
      x = (stick.x - ox) / far;
      y = (stick.y - oy) / far;
      // 손가락이 멀리 가면 기준점도 따라와서 방향을 바로 바꿀 수 있어요.
      const len = Math.hypot(x, y);
      if (stick.touch && len > 1.3) { stick.sx = stick.x - (x / len) * far * 1.3; stick.sy = stick.y - (y / len) * far * 1.3; }
    }
    const len = Math.hypot(x, y);
    return len > 1 ? { x: x / len, y: y / len } : { x, y };
  }

  // ---------- 음파: 창 밖의 모양이 철판 위에 비쳐요 ----------
  function ping() {
    if (mode !== 'dive' || (pings[0] && pings[0].age < 1.1)) return;
    air -= 2;
    const segs = [];
    const reach = Math.max(W, H) / zoom * 0.62;
    const c0 = Math.floor((sub.y - reach) / (World.CELL * World.CHUNK)), c1 = Math.floor((sub.y + reach) / (World.CELL * World.CHUNK));
    for (let c = Math.max(0, c0); c <= Math.min(World.chunks.length - 1, c1); c++) {
      for (const s of World.chunks[c].segs) {
        const d = Math.hypot((s[0] + s[2]) / 2 - sub.x, (s[1] + s[3]) / 2 - sub.y);
        if (d < reach) segs.push({ s, d });
      }
    }
    const dots = [];
    const mark = (x, y, r, color) => { const d = Math.hypot(x - sub.x, y - sub.y); if (d < reach * 1.15) dots.push({ x, y, r, color, d }); };
    for (const l of loot) mark(l.x, l.y, 9, '255,214,92');
    let beast = null;
    for (const c of life) {
      if (c.id === 'it') {
        c.nodes.forEach((n, i) => mark(n.x, n.y, 26 - i * 0.6, '255,72,60'));
        if (Math.hypot(c.x - sub.x, c.y - sub.y) < 1900 && c.hear(sub.x, sub.y)) beast = c;
      } else if (c.nodes) c.nodes.forEach((n, i) => i % 4 || mark(n.x, n.y, 6, '150,225,255'));
      else mark(c.x, c.y, Math.min(60, c.r * 0.5), '150,225,255');
    }
    pings.unshift({ x: sub.x, y: sub.y, age: 0, segs, dots });
    pings.length = Math.min(pings.length, 2);
    Sound.ping();
    dots.filter((d) => d.color === '255,214,92').slice(0, 4).forEach((d) => Sound.echo(0.25 + d.d / 900, clamp((d.x - sub.x) / 500, -1, 1)));
    if (beast) {
      Sound.growl();
      say(me.found.includes('it') ? '그것이 소리를 들었어요.' : '…방금 뭔가 대답했어요.', 4);
    }
  }

  function drop() {
    if (mode !== 'dive') return;
    if (!cargo.length) return say('버릴 짐이 없어요.', 1.6);
    const c = cargo.reduce((a, b) => (b.weight / b.gold > a.weight / a.gold ? b : a));
    cargo.splice(cargo.indexOf(c), 1);
    loot.push({ kind: c, x: sub.x, y: sub.y + 60, vy: 40, wait: 2.5 });
    Sound.drop();
    say(`${c.name}, 버렸어요. 조금 가벼워졌어요.`, 2.2);
  }

  function mute() {
    Sound.wake();
    const on = Sound.toggle();
    $('mute').textContent = on ? '소리 켜짐' : '소리 꺼짐';
    $('mute').setAttribute('aria-pressed', on);
  }

  // ---------- 매 순간 ----------
  const api = {
    // 생물에게 물렸을 때
    bitten(crush, lose, text) {
      Hull.hit(crush);
      Sound.crunch(0.16);
      air -= lose;
      sub.vx += (Math.random() - 0.5) * 500;
      sub.vy -= 180;
      say(text, 3);
    },
  };

  function update(dt) {
    t += dt;
    if (msgTime > 0 && (msgTime -= dt) <= 0) $('msg').textContent = '';
    if (mode === 'title') {
      sub.x = BOAT + clamp((W / zoom) * 0.3, 200, 420) + Math.sin(t * 0.5) * 16;
      sub.y = 72 + Math.sin(t * 0.9) * 10;
      sub.aim = 0.5 + Math.sin(t * 0.4) * 0.2;
      cam.x = BOAT;
      cam.y = 205;
      Hull.update(dt, 0, 1000);
      return;
    }
    if (mode === 'dock') return;

    const depth = sub.y / M;
    if (mode === 'dead') {
      dead += dt;
      sub.vy += (60 - sub.vy) * dt;
      sub.y += sub.vy * dt;
      Hull.close(dt * 0.9);
      Hull.update(dt, depth, stat('glass'));
      if (dead > 2.4) dock(false);
      return;
    }

    // 조종. 무거울수록 가라앉아요.
    const want = steer();
    const power = stat('engine');
    const push = Math.hypot(want.x, want.y);
    sub.thrust += (push - sub.thrust) * 6 * dt;
    const sink = weight() * 9.5 * (250 / power);
    sub.vx += (want.x * power - sub.vx) * 2.6 * dt;
    sub.vy += (want.y * power + sink - sub.vy) * 2.6 * dt;
    sub.x += sub.vx * dt;
    sub.y += sub.vy * dt;
    sub.x = clamp(sub.x, 90, WORLD_W - 90);
    if (sub.y < 30) { sub.y = 30; sub.vy = Math.max(0, sub.vy); }
    const wall = World.push(sub.x, sub.y, 34);
    if (wall) {
      sub.x += wall.x * wall.depth * 260 * dt + wall.x * 0.6;
      sub.y += wall.y * wall.depth * 260 * dt + wall.y * 0.6;
      const into = -(sub.vx * wall.x + sub.vy * wall.y);
      if (into > 0) {
        sub.vx += wall.x * into * 1.25;
        sub.vy += wall.y * into * 1.25;
        if (into > 170) { Sound.crunch(0.05); burstBubbles(5); }
      }
    }
    if (Math.abs(want.x) > 0.15) sub.face = Math.sign(want.x);
    sub.turn += (sub.face - sub.turn) * 8 * dt;
    sub.tilt += (clamp(sub.vy / 520, -0.45, 0.45) - sub.tilt) * 5 * dt;

    // 전조등은 마우스를, 없으면 가는 쪽을 봐요.
    let aim = sub.aim;
    const c = Hull.center;
    if (look && !stick) aim = Math.atan2(look.y - c.y, look.x - c.x);
    else if (push > 0.15) aim = Math.atan2(want.y, want.x);
    let turn = aim - sub.aim;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    sub.aim += turn * Math.min(1, 7 * dt);

    // 수압
    const limit = stat('glass');
    const bang = Hull.update(dt, depth, limit);
    if (bang) {
      Sound.crunch(bang);
      burstBubbles(8);
      if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* 진동이 안 되는 기기 */ }
    }
    const p = depth / limit;
    if (p > 0.22 && warned < 1) { warned = 1; say('유리창이 찌그러지기 시작했어요.'); }
    if (p > 0.55 && warned < 2) { warned = 2; say('창이 좁아졌어요. 음파를 쏘면 철판 너머가 보여요.', 4.5); }
    if (p > 0.9 && warned < 3) { warned = 3; Sound.warn(); say('한계 깊이예요. 더 내려가면 선체가 무너져요!', 4); }
    if (p < 0.8 && warned === 3) warned = 2;
    if ((creakIn -= dt * (0.3 + Hull.crush * 2)) < 0) { creakIn = 1.5 + Math.random() * 4; if (Hull.crush > 0.08) Sound.creak(); }

    // 산소
    const before = air;
    if (sub.y < 44) air = Math.min(stat('tank'), air + 40 * dt);
    else air -= dt;
    for (const n of [20, 10, 5]) if (before > n && air <= n) { Sound.warn(); say(`산소가 ${n}초 남았어요!`); }

    deepest = Math.max(deepest, depth);
    if (depth > 25) armed = true;
    if (armed && sub.y < 62 && Math.abs(sub.x - BOAT) < 170) return dock(true);
    if (air <= 0) return die('산소가 떨어졌어요', '');
    if (Hull.crush > 1.72) return die('선체가 찌그러졌어요', `이 유리창은 ${limit}m까지예요. `);

    // 보물
    for (let i = loot.length - 1; i >= 0; i--) {
      const l = loot[i];
      if (l.wait > 0) l.wait -= dt;
      if (l.vy) {
        l.vy = Math.min(110, l.vy + 90 * dt);
        l.y += l.vy * dt;
        if (World.density(l.x, l.y + 14) > 0) l.vy = 0;
      }
      if (!(l.wait > 0) && Math.hypot(l.x - sub.x, l.y - sub.y) < 56) {
        loot.splice(i, 1);
        cargo.push(l.kind);
        Sound.grab();
        floats.push({ x: l.x, y: l.y - 30, text: `+${l.kind.gold}`, age: 0 });
        say(l.kind === HEART ? '심해의 심장을 찾았어요. 이제 살아서 돌아가야 해요!' : `${l.kind.name} ${l.kind.gold}골드, 무게 ${l.kind.weight}`, l.kind === HEART ? 6 : 2.4);
      }
    }

    // 생물
    let near = 0, side = 0;
    for (const a of life) {
      const d = Math.hypot(a.x - sub.x, a.y - sub.y);
      if (d < 1500 || a.id === 'it') a.update(dt, t, sub, api);
      if (a.id === 'it') { near = clamp(1 - d / 1500, 0, 1); side = clamp((a.x - sub.x) / 500, -1, 1); }
      if (!me.found.includes(a.id) && d < 700) {
        const s = toScreen(a.x, a.y);
        if (Hull.sees(s.x, s.y) && lit(a, d)) {
          seen[a.id] = (seen[a.id] || 0) + dt;
          if (seen[a.id] > 0.5) discover(a);
        }
      }
    }
    Sound.ambience(depth, sub.thrust, near, side);

    if (Math.random() < sub.thrust * dt * 26) bubbles.push({ x: sub.x - sub.face * 52, y: sub.y + 4, r: 1.5 + Math.random() * 4, age: 0, vx: -sub.face * 40 });
    for (const q of pings) q.age += dt;
    pings = pings.filter((q) => q.age < 4.2);

    // 카메라: 창이 좁을수록 잠수정에 바짝 붙어요.
    const free = Math.max(0, 1 - Hull.crush);
    cam.x += (sub.x + sub.vx * 0.38 * free - cam.x) * Math.min(1, 6 * dt);
    cam.y += (sub.y + sub.vy * 0.38 * free - cam.y) * Math.min(1, 6 * dt);
    if (Hull.crush > 0.7) { const f = Math.min(1, (Hull.crush - 0.7) * 5); cam.x += (sub.x - cam.x) * f; cam.y += (sub.y - cam.y) * f; }
  }

  function lit(a, d) {
    if (a.y < 260 * M || a.id === 'jelly' || a.id === 'siphon' || a.id === 'lantern' || a.id === 'it') return true;
    const off = Math.atan2(a.y - sub.y, a.x - sub.x) - sub.aim;
    return d < 190 || Math.abs(Math.atan2(Math.sin(off), Math.cos(off))) < 0.5;
  }

  function discover(a) {
    const s = SPECIES[a.id];
    me.found.push(a.id);
    me.gold += s.gold;
    keep();
    Sound.find();
    floats.push({ x: a.x, y: a.y - 50, text: s.name, age: -1.2 });
    say(`새로운 발견: ${s.name}! +${s.gold}골드`, 4);
  }

  function burstBubbles(n) {
    for (let i = 0; i < n; i++) bubbles.push({ x: sub.x + (Math.random() - 0.5) * 80, y: sub.y + (Math.random() - 0.5) * 40, r: 2 + Math.random() * 6, age: 0, vx: (Math.random() - 0.5) * 120 });
  }

  // ---------- 죽음과 귀환 ----------
  let ending = ['', ''];
  function die(title, text) {
    mode = 'dead';
    dead = 0;
    ending = [title, text];
    stick = null;
    burstBubbles(40);
    Sound.dead();
    Sound.crunch(0.2);
    say(title, 4);
  }

  function dock(alive) {
    mode = 'dock';
    stick = null;
    document.body.className = '';
    me.best = Math.max(me.best, Math.round(deepest));
    let title = ending[0], text = ending[1];
    if (!alive) {
      const saved = Math.round(value() / 3);
      me.gold += saved;
      text += saved ? `구조대가 보물을 3분의 1만 건져서 ${saved}골드를 받았어요.` : '구조대가 끌어올려 줬어요.';
    }
    if (alive) {
      const got = value();
      me.gold += got;
      title = '돌아왔어요';
      text = got ? `${cargo.map((c) => c.name).join(', ')}. 모두 팔아서 ${got}골드를 벌었어요.` : '이번에는 빈손이에요. 바닥에서 반짝이는 것을 찾아보세요.';
      if (cargo.includes(HEART)) {
        me.won = true;
        title = '심해의 심장을 가져왔어요!';
        text = `${BOTTOM}m 바닥까지 갔다가 살아 돌아왔어요. 여기까지가 작은 버전의 끝이에요. 계속 잠수해도 돼요.`;
      }
      Sound.find();
    }
    keep();
    Sound.ambience(0, 0, 0, 0);
    cargo = [];
    $('dockTitle').textContent = title;
    $('dockText').textContent = `${text}\n이번 깊이 ${Math.round(deepest)}m, 최고 ${me.best}m.`;
    shop();
    $('dock').hidden = false;
    $('dock').scrollTop = 0;
  }

  function shop() {
    $('gold').textContent = `${me.gold.toLocaleString()}골드`;
    $('shop').replaceChildren(...Object.entries(UPGRADES).map(([id, u]) => {
      const lv = me.up[id], cost = u.cost[lv];
      const b = document.createElement('button');
      b.type = 'button';
      b.id = `buy-${id}`;
      const name = document.createElement('b');
      name.textContent = `${u.name} ${lv + 1}단계`;
      const now = document.createElement('small');
      now.textContent = cost ? `${u.tell(u.value[lv])} → ${u.tell(u.value[lv + 1])}` : `${u.tell(u.value[lv])}, 최고 단계`;
      b.append(name, now);
      if (cost) {
        const price = document.createElement('em');
        price.textContent = `${cost}골드`;
        b.append(price);
      }
      b.disabled = !cost || me.gold < cost;
      b.onclick = () => {
        me.gold -= cost;
        me.up[id]++;
        keep();
        Sound.wake();
        Sound.buy();
        shop();
      };
      return b;
    }));
    $('log').replaceChildren(...Object.entries(SPECIES).map(([id, s]) => {
      const e = document.createElement('span');
      const ok = me.found.includes(id);
      e.textContent = ok ? s.name : '???';
      e.className = ok ? '' : 'no';
      return e;
    }));
  }

  // ---------- 그리기 ----------
  const toScreen = (x, y) => { const c = Hull.center; return { x: (x - cam.x) * zoom + c.x, y: (y - cam.y) * zoom + c.y }; };

  // 깊이에 따른 물 색
  const WATER = [[0, [86, 214, 214]], [60, [38, 164, 190]], [200, [14, 98, 150]], [480, [10, 52, 100]], [1000, [8, 26, 58]], [1800, [10, 12, 34]], [3000, [22, 6, 26]]];
  function waterColor(m) {
    for (let i = 1; i < WATER.length; i++) {
      if (m <= WATER[i][0]) {
        const [d0, a] = WATER[i - 1], [d1, b] = WATER[i];
        const u = clamp((m - d0) / (d1 - d0), 0, 1);
        return a.map((v, n) => Math.round(v + (b[n] - v) * u));
      }
    }
    return WATER[WATER.length - 1][1];
  }
  const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;

  // 바위 무늬
  const rockTile = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 480;
    const q = c.getContext('2d');
    q.fillStyle = '#4d6b74';
    q.fillRect(0, 0, 480, 480);
    for (let i = 0; i < 520; i++) {
      const x = Math.random() * 480, y = Math.random() * 480, r = 5 + Math.random() * 34;
      q.fillStyle = ['rgba(20,38,46,.13)', 'rgba(150,185,185,.08)', 'rgba(94,70,84,.10)'][i % 3];
      for (const dx of [-480, 0, 480]) for (const dy of [-480, 0, 480]) { q.beginPath(); q.ellipse(x + dx, y + dy, r, r * 0.42, 0.3, 0, 7); q.fill(); }
    }
    return g.createPattern(c, 'repeat');
  })();

  function drawSea(view) {
    const top = view.y0 / M, low = view.y1 / M;
    const grad = g.createLinearGradient(0, 0, 0, H);
    for (let i = 0; i <= 4; i++) grad.addColorStop(i / 4, css(waterColor(Math.max(0, top + ((low - top) * i) / 4))));
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);

    // 멀리 보이는 해구 벽 두 겹
    for (const [far, tone] of [[0.35, 0.8], [0.62, 0.62]]) {
      const base = waterColor(Math.max(0, cam.y / M));
      g.fillStyle = css(base.map((v) => v * tone));
      const c = Hull.center;
      for (const s of [-1, 1]) {
        g.beginPath();
        const edgeX = s < 0 ? -10 : W + 10;
        g.moveTo(edgeX, -10);
        for (let y = -10; y <= H + 24; y += 24) {
          const wy = cam.y * far + (y - c.y) / zoom + s * 777 * far;
          const reach = (World.noise(wy / 210, far * 9) * 0.6 + World.noise(wy / 70, far * 5) * 0.25 + 0.05 + Math.min(0.12, cam.y / 90000)) * W * 0.4 * Math.min(1, Math.max(0, (cam.y + (y - c.y)) / 900));
          g.lineTo(edgeX - s * reach + (BOAT - cam.x) * far * 0.25 * zoom, y);
        }
        g.lineTo(edgeX, H + 24);
        g.closePath();
        g.fill();
      }
    }
  }

  function drawRays() {
    const depth = cam.y / M;
    const a = clamp(1 - depth / 230, 0, 1) * 0.2;
    if (a <= 0) return;
    g.save();
    g.globalCompositeOperation = 'lighter';
    const s = toScreen(0, 0);
    for (let i = 0; i < 9; i++) {
      const x = ((i * 331 + 120) % WORLD_W - cam.x * 0.9) * zoom + W * 0.35 + Math.sin(t * 0.25 + i * 1.7) * 40;
      const w = 34 + (i % 4) * 26, len = 1150 * zoom;
      const grad = g.createLinearGradient(0, s.y, 0, s.y + len);
      grad.addColorStop(0, `rgba(210,255,245,${a * (0.6 + 0.4 * Math.sin(t * 0.7 + i * 2))})`);
      grad.addColorStop(1, 'rgba(210,255,245,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(x, s.y);
      g.lineTo(x + w, s.y);
      g.lineTo(x + w * 2.4 + 210, s.y + len);
      g.lineTo(x + 130, s.y + len);
      g.fill();
    }
    g.restore();
  }

  function drawSky(view) {
    if (view.y0 > 20) return;
    const s = toScreen(0, 0);
    const sky = g.createLinearGradient(0, s.y - 420 * zoom, 0, s.y);
    sky.addColorStop(0, '#5fb9e6');
    sky.addColorStop(1, '#fdf3d4');
    g.fillStyle = sky;
    g.beginPath();
    g.moveTo(0, -20);
    g.lineTo(W, -20);
    for (let x = W + 10; x >= -10; x -= 14) g.lineTo(x, s.y + Math.sin(x * 0.018 + t * 1.6) * 5 + Math.sin(x * 0.041 - t * 2.1) * 3);
    g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 3;
    g.beginPath();
    for (let x = -10; x <= W + 10; x += 14) g.lineTo(x, s.y + Math.sin(x * 0.018 + t * 1.6) * 5 + Math.sin(x * 0.041 - t * 2.1) * 3);
    g.stroke();
  }

  // 전조등: 바위에 막히는 빛
  function beam(spread, reach) {
    const pts = [];
    const n = 34;
    const ox = sub.x + Math.cos(sub.aim) * 20, oy = sub.y + 12 + Math.sin(sub.aim) * 14;
    for (let i = 0; i <= n; i++) {
      const a = sub.aim + (i / n - 0.5) * 2 * spread;
      const dx = Math.cos(a), dy = Math.sin(a);
      let d = 20;
      while (d < reach) {
        if (World.density(ox + dx * d, oy + dy * d) > 0.04) { d += 46; break; }
        d += 18;
      }
      pts.push([ox + dx * Math.min(d, reach), oy + dy * Math.min(d, reach)]);
    }
    return { ox, oy, pts };
  }
  function beamPath(q, b) {
    q.beginPath();
    q.moveTo(b.ox, b.oy);
    for (const [x, y] of b.pts) q.lineTo(x, y);
    q.closePath();
  }

  function draw(dt) {
    const c = Hull.center;
    const shake = Hull.shake;
    const jx = (Math.random() - 0.5) * shake, jy = (Math.random() - 0.5) * shake;
    const view = { x0: cam.x - c.x / zoom - 60, x1: cam.x + (W - c.x) / zoom + 60, y0: cam.y - c.y / zoom - 60, y1: cam.y + (H - c.y) / zoom + 60 };
    const depth = Math.max(0, cam.y / M);
    const world = (q, k0) => { q.setTransform(k0 * zoom, 0, 0, k0 * zoom, k0 * (c.x + jx - cam.x * zoom), k0 * (c.y + jy - cam.y * zoom)); };
    const near = (o, pad = 200) => o.x > view.x0 - pad && o.x < view.x1 + pad && o.y > view.y0 - pad && o.y < view.y1 + pad;

    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.save();
    Hull.trace(g);
    g.clip();
    drawSea(view);
    drawRays();
    drawSky(view);

    world(g, dpr);
    const whaleOrIt = life.filter((a) => (a.id === 'whale' || a.id === 'it') && near(a, 1500));
    for (const a of whaleOrIt) a.draw(g, t);

    // 바위
    const c0 = Math.max(0, Math.floor(view.y0 / (World.CELL * World.CHUNK))), c1 = Math.min(World.chunks.length - 1, Math.floor(view.y1 / (World.CELL * World.CHUNK)));
    for (const d of World.decor) if (near(d, 60)) Art.decor(g, d, t);
    g.lineJoin = 'round';
    g.lineCap = 'round';
    for (let i = c0; i <= c1; i++) {
      g.fillStyle = rockTile;
      g.strokeStyle = rockTile;
      g.lineWidth = 2;
      g.fill(World.chunks[i].fill);
      g.stroke(World.chunks[i].fill);
    }
    for (let i = c0; i <= c1; i++) {
      g.lineWidth = 16;
      g.strokeStyle = 'rgba(12,28,38,.3)';
      g.stroke(World.chunks[i].edge);
      g.lineWidth = 5;
      g.strokeStyle = depth < 300 ? '#8fc3ae' : '#93a9b4';
      g.stroke(World.chunks[i].edge);
    }
    // 바위도 물빛에 물들어요.
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = css(waterColor(depth), 0.28);
    g.fillRect(0, 0, W, H);
    world(g, dpr);

    if (view.y0 < 60) Art.boat(g, BOAT, t);
    for (const l of loot) if (near(l)) Art.loot(g, l, t);
    if (mode !== 'title') for (const a of life) if (near(a, 700) && !whaleOrIt.includes(a)) a.draw(g, t);
    Art.sub(g, sub, t);

    // 물에 떠다니는 알갱이
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = 'rgba(225,245,245,.6)';
    for (const s of snow) {
      const x = ((((s.x * W * 1.2 - cam.x * zoom * s.z) % (W * 1.2)) + W * 1.2) % (W * 1.2)) - W * 0.1;
      const y = ((((s.y * H * 1.2 - cam.y * zoom * s.z + t * 9 * s.z) % (H * 1.2)) + H * 1.2) % (H * 1.2)) - H * 0.1;
      if (cam.y + (y - c.y) / zoom > 20) g.fillRect(x, y, s.r * s.z * 1.5, s.r * s.z * 1.5);
    }

    // 어둠: 작은 도화지에 어둠을 칠하고 빛이 닿는 곳을 지워요.
    const dark = clamp((depth - 90) / 520, 0, 1) * 0.965;
    const light = beam(0.46, 720);
    if (dark > 0) {
      k.setTransform(1, 0, 0, 1, 0, 0);
      k.globalCompositeOperation = 'source-over';
      k.clearRect(0, 0, shadeCanvas.width, shadeCanvas.height);
      k.fillStyle = `rgba(1,4,12,${dark})`;
      k.fillRect(0, 0, shadeCanvas.width, shadeCanvas.height);
      k.globalCompositeOperation = 'destination-out';
      world(k, shadeCanvas.width / W);
      const hole = (x, y, r, a) => {
        const q = k.createRadialGradient(x, y, 0, x, y, r);
        q.addColorStop(0, `rgba(0,0,0,${a})`);
        q.addColorStop(0.5, `rgba(0,0,0,${a * 0.5})`);
        q.addColorStop(1, 'rgba(0,0,0,0)');
        k.fillStyle = q;
        k.beginPath();
        k.arc(x, y, r, 0, 7);
        k.fill();
      };
      hole(sub.x, sub.y, 210, 0.95);
      const q = k.createRadialGradient(light.ox, light.oy, 10, light.ox, light.oy, 720);
      q.addColorStop(0, 'rgba(0,0,0,1)');
      q.addColorStop(0.45, 'rgba(0,0,0,.8)');
      q.addColorStop(1, 'rgba(0,0,0,0)');
      k.fillStyle = q;
      beamPath(k, light);
      k.fill();
      for (const a of life) {
        if (!near(a, 300)) continue;
        if (a.id === 'jelly') hole(a.x, a.y, 130, 0.5);
        if (a.id === 'angler') hole(a.x + 47 * a.dir, a.y - 44, 70, 0.55);
        if (a.id === 'siphon') a.nodes.forEach((n, i) => i % 8 || hole(n.x, n.y, 80, 0.4));
      }
      g.drawImage(shadeCanvas, 0, 0, W, H);
    }

    // 스스로 빛나는 것들
    world(g, dpr);
    g.globalCompositeOperation = 'lighter';
    if (depth > 60) {
      const fog = clamp((depth - 60) / 300, 0, 1) * 0.2;
      const q = g.createRadialGradient(light.ox, light.oy, 6, light.ox, light.oy, 620);
      q.addColorStop(0, `rgba(200,245,235,${fog})`);
      q.addColorStop(0.4, `rgba(140,215,220,${fog * 0.4})`);
      q.addColorStop(1, 'rgba(120,200,220,0)');
      g.fillStyle = q;
      beamPath(g, light);
      g.fill();
      Art.glow(g, sub.x + Math.cos(sub.aim) * 34, sub.y + 24, 46, '255,250,220', 0.8);
    }
    for (const a of life) if (near(a, 800)) a.glow(g, t);
    for (const d of World.decor) if (d.type === 'worm' && near(d)) Art.glow(g, d.x, d.y - 28, 42, '255,70,110', 0.2 + 0.08 * Math.sin(t * 2 + d.x));
    for (const l of loot) {
      if (!near(l)) continue;
      const tw = 0.5 + 0.5 * Math.sin(t * 3.4 + l.x);
      Art.glow(g, l.x, l.y - 4, l.kind === HEART ? 190 : 44, l.kind === HEART ? '255,60,130' : '255,226,130', 0.28 + tw * 0.4);
    }
    g.globalCompositeOperation = 'source-over';

    for (const b of bubbles) {
      b.age += dt;
      b.vx *= 1 - 2 * dt;
      b.x += b.vx * dt + Math.sin(b.age * 7 + b.r) * 0.5;
      b.y -= (34 + b.r * 9) * dt;
      g.strokeStyle = `rgba(220,250,250,${0.6 * (1 - b.age / 2.4)})`;
      g.lineWidth = 1.3;
      g.beginPath();
      g.arc(b.x, b.y, b.r, 0, 7);
      g.stroke();
    }
    bubbles = bubbles.filter((b) => b.age < 2.4 && b.y > 6);

    g.textAlign = 'center';
    for (const f of floats) {
      f.age += dt;
      g.globalAlpha = clamp(1.4 - f.age, 0, 1);
      g.font = "30px 'Do Hyeon', sans-serif";
      g.lineWidth = 6;
      g.strokeStyle = '#10201f';
      g.fillStyle = '#ffe9a6';
      const y = f.y - Math.max(0, f.age) * 40;
      g.strokeText(f.text, f.x, y);
      g.fillText(f.text, f.x, y);
    }
    g.globalAlpha = 1;
    floats = floats.filter((f) => f.age < 1.4);
    g.restore();

    // 찌그러지는 선체
    g.setTransform(dpr, 0, 0, dpr, jx * 0.5 * dpr, jy * 0.5 * dpr);
    const lowAir = mode === 'dive' && air < 20 ? 0.5 + 0.5 * Math.sin(t * 7) : 0;
    Hull.draw(g, Math.max(lowAir, mode === 'dead' ? 1 : 0, clamp((Hull.crush - 0.9) * 3, 0, 1) * (0.5 + 0.5 * Math.sin(t * 9))));

    // 철판에 비치는 음파
    world(g, dpr);
    for (const q of pings) {
      const wave = q.age * 1000;
      g.lineCap = 'round';
      for (let b = 0; b < 6; b++) {
        g.beginPath();
        let any = false;
        for (const { s, d } of q.segs) {
          const old = q.age - d / 1000;
          if (old < b * 0.55 || old >= (b + 1) * 0.55) continue;
          g.moveTo(s[0], s[1]);
          g.lineTo(s[2], s[3]);
          any = true;
        }
        if (!any) continue;
        const a = 1 - b / 6;
        g.strokeStyle = `rgba(0,20,24,${a * 0.5})`;
        g.lineWidth = 8;
        g.stroke();
        g.strokeStyle = `rgba(190,255,228,${a})`;
        g.lineWidth = 3;
        g.stroke();
      }
      for (const d of q.dots) {
        const old = q.age - d.d / 1000;
        if (old < 0 || old > 3.2) continue;
        const a = 1 - old / 3.2;
        g.fillStyle = `rgba(${d.color},${a * (d.r < 10 ? 0.95 : 0.22)})`;
        g.strokeStyle = `rgba(${d.color},${a})`;
        g.lineWidth = 3;
        g.beginPath();
        g.arc(d.x, d.y, d.r * (1 + Math.max(0, 0.3 - old) * 2), 0, 7);
        g.fill();
        if (d.r >= 10) g.stroke();
      }
      if (wave < 1500) {
        g.strokeStyle = `rgba(210,255,238,${0.7 * (1 - wave / 1500)})`;
        g.lineWidth = 4;
        g.beginPath();
        g.arc(q.x, q.y, wave, 0, 7);
        g.stroke();
      }
    }
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function hud() {
    const depth = Math.max(0, Math.round((sub.y - 30) / M));
    const playing = mode === 'dive' || mode === 'dead';
    $('top').hidden = $('bottom').hidden = !playing;
    if (!playing) return;
    $('depthNum').textContent = depth.toLocaleString();
    $('depth').classList.toggle('over', depth > stat('glass') * 0.9);
    $('airNum').textContent = Math.max(0, Math.ceil(air));
    $('airBar').style.transform = `scaleX(${clamp(air / stat('tank'), 0, 1)})`;
    $('air').classList.toggle('low', air < 20);
    $('loadNum').textContent = weight();
    $('loadGold').textContent = `${value().toLocaleString()}골드`;
  }

  let last = 0;
  function frame(now) {
    const dt = Math.min(0.04, (now - last) / 1000 || 0);
    last = now;
    update(dt);
    if (mode !== 'dock') draw(dt);
    hud();
    requestAnimationFrame(frame);
  }

  addEventListener('resize', resize);
  $('go').onclick = launch;
  $('dive').onclick = launch;
  $('mute').onclick = mute;
  for (const [id, act] of [['ping', ping], ['drop', drop]]) {
    $(id).addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.wake(); act(); });
    $(id).addEventListener('click', (e) => { if (e.detail === 0) act(); });
  }
  resize();
  requestAnimationFrame(frame);

  // 시험할 때 쓰는 손잡이
  return { update, set pilot(v) { pilot = v; }, drop, value, weight, sub, me, stat, launch, get mode() { return mode; }, get air() { return air; }, set air(v) { air = v; }, get cargo() { return cargo; }, get loot() { return loot; }, get life() { return life; }, ping };
})();
