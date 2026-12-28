// 게임 본체: 조종, 산소, 보물, 카메라, 화면 그리기

const Game = (() => {
  const $ = (id) => document.getElementById(id);
  const V = THREE.Vector3;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const canvas = $('sea');

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    $('go').textContent = '3D를 켤 수 없어요';
    $('lead').textContent = '이 브라우저에서는 3D(WebGL)가 꺼져 있어요. 다른 브라우저로 열어 보세요.';
    throw e;
  }
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.autoClear = false;

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(70, 1, 0.12, 420);
  cam.rotation.order = 'YXZ';

  // ---------- 저장 ----------
  const STORE = 'deep-sea-3d-v1';
  let me = { gold: 0, up: { glass: 0, tank: 0, engine: 0 }, found: [], best: 0, won: false };
  try {
    const old = JSON.parse(localStorage.getItem(STORE) || '{}');
    me = { ...me, ...old, up: { ...me.up, ...old.up } };
  } catch (e) { /* 저장 공간이 없으면 새로 시작 */ }
  const keep = () => { try { localStorage.setItem(STORE, JSON.stringify(me)); } catch (e) { /* 위와 같음 */ } };
  const stat = (id) => UPGRADES[id].value[me.up[id]];

  // ---------- 상태 ----------
  let mode = 'load'; // load | title | enter | dive | dead | dock
  let W = 1, H = 1, sharp = 1, quality = 1;
  let t = 0, clock = 0;
  const sub = { pos: new V(0, -7, 0), vel: new V(), yaw: 0, pitch: -0.5, roll: 0, vy: 0, vp: 0, thrust: 0 };
  const dir = new V(), right = new V(), tmp = new V(), tmp2 = new V(), old = new V();
  let air = 1, cargo = [], loot = [], life = [];
  let deepest = 0, warned = 0, creakIn = 4, msgTime = 0, armed = false, jolt = 0;
  const seen = {};

  function say(text, time = 3.4) { $('msg').textContent = text; msgTime = time; }
  const weight = () => cargo.reduce((n, c) => n + c.weight, 0);
  const value = () => cargo.reduce((n, c) => n + c.gold, 0);
  const meters = () => Math.max(0, -sub.pos.y * U);

  // ---------- 세상 만들기 ----------
  const sun = new THREE.DirectionalLight('#e8fff6', 2), sky = new THREE.HemisphereLight('#a8ecec', '#4c8088', 1);
  const beam = new THREE.SpotLight('#fff1d6', 0, 130, 0.58, 0.8, 0.25), near = new THREE.PointLight('#cfe9e6', 0, 18, 1.3);
  const pool = [new THREE.PointLight('#fff', 0, 34, 1.5), new THREE.PointLight('#fff', 0, 34, 1.5)]; // 빛나는 생물 근처를 물들이는 빛
  const rocks = [], lamps = [];
  let boat, ship, decor, cable;

  async function build() {
    await World.build((k) => { $('go').textContent = `바다를 만드는 중 ${Math.round(k * 100)}%`; });
    Water.init(scene);
    const stone = Water.rockMaterial();
    for (const g of World.chunks) { const m = new THREE.Mesh(g, stone); rocks.push(m); scene.add(m); }
    scene.add(Water.shoal(stone));
    decor = Models.decor();
    scene.add(decor);
    sun.position.set(20, 60, 12);
    scene.add(sun, sky, beam, beam.target, near, ...pool, Creatures.group);

    boat = Models.boat();
    boat.position.set(-9, 0.6, -5);
    boat.rotation.y = 1.05;
    ship = Models.sub();
    scene.add(boat, ship);
    boat.scale.setScalar(0.85);

    // 안내등 케이블
    const pts = [];
    for (let y = -2; y > -CABLE_END / U; y -= 6) { const c = World.path(y); pts.push(new V(c.x + 5 * Math.min(1, -y / 30), y, c.z)); }
    const curve = new THREE.CatmullRomCurve3(pts);
    cable = new THREE.Group();
    scene.add(cable);
    cable.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 420, 0.09, 5), new THREE.MeshStandardMaterial({ color: '#1c2426', roughness: 0.6 })));
    const cage = new THREE.InstancedMesh(Models.merge([[new THREE.CylinderGeometry(0.34, 0.34, 0.9, 10), '#ffcf70', { lum: 1.8 }], [new THREE.CylinderGeometry(0.42, 0.42, 0.16, 10), '#e8482a', { p: [0, 0.5, 0] }], [new THREE.CylinderGeometry(0.42, 0.42, 0.16, 10), '#e8482a', { p: [0, -0.5, 0] }]]), Models.skin(), pts.length);
    const m = new THREE.Matrix4();
    pts.forEach((p, i) => { if (i % 2 === 0 && i) { m.makeTranslation(p.x, p.y, p.z); lamps.push(p); } else m.makeScale(0, 0, 0); cage.setMatrixAt(i, m); });
    cage.frustumCulled = false;
    cable.add(cage);
    for (let d = 200; d < CABLE_END; d += 200) { const c = World.path(-d / U), s = Models.sign(`${d}m`); s.position.set(c.x + 5, -d / U + 1.2, c.z); scene.add(s); }
    const last = Models.sign('끝'); // 여기서부터는 안내등이 없어요.
    last.position.copy(pts[pts.length - 1]); scene.add(last);

    Sonar.init();
    Hull.setup(renderer);
    fresh();
    // 난파선 두 척
    for (const [d, turn] of [[520, 0.6], [2940, 2.1]]) {
      const c = World.path(-d / U);
      const spot = World.floors.filter((f) => Math.abs(-f.y * U - d) < 90).sort((a, b) => Math.hypot(a.x - c.x, a.z - c.z) - Math.hypot(b.x - c.x, b.z - c.z)).filter((f) => d < 2000 || loot.every((l) => Math.hypot(l.pos.x - f.x, l.pos.z - f.z) > 24 || l.pos.y - f.y > 12))[4];
      if (!spot) continue;
      const w = Models.wreck();
      w.position.set(spot.x, spot.y - 0.4, spot.z);
      w.rotation.set(0.1, turn, 0.22);
      scene.add(w);
    }
    resize();
    renderer.compile(scene, cam);
    mode = 'title';
    document.body.dataset.mode = 'title';
    $('go').textContent = '잠수 시작';
    $('go').disabled = false;
  }

  function addLoot(kind, x, y, z, more = {}) {
    const obj = Models.loot(kind.id);
    obj.position.set(x, y, z);
    obj.rotation.y = more.turn || 0;
    obj.scale.setScalar(kind === HEART ? 1.1 : 1.05);
    scene.add(obj);
    loot.push({ kind, obj, pos: obj.position, vy: 0, wait: 0, pull: 0, ...more });
  }
  function fresh() {
    for (const l of loot) scene.remove(l.obj);
    loot = [];
    for (const l of World.placeTreasures()) if (!(me.won && l.kind === HEART)) addLoot(l.kind, l.x, l.y, l.z, { turn: l.turn });
    life = Creatures.spawn();
  }

  function resize() {
    W = innerWidth; H = innerHeight;
    sharp = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.6 : 2) * quality;
    renderer.setPixelRatio(sharp);
    renderer.setSize(W, H, false);
    cam.aspect = W / H;
    Hull.resize(W, H);
  }

  let began = false, told = false;
  function launch() {
    if (mode === 'load' || mode === 'enter') return;
    if (began) fresh();
    began = true;
    Object.assign(sub, { yaw: 0.35, pitch: -0.55, roll: 0, vy: 0, vp: 0, thrust: 0 });
    sub.pos.set(6, -7.5, 9);
    sub.vel.set(0, 0, 0);
    air = stat('tank');
    cargo = [];
    deepest = warned = jolt = 0;
    armed = false;
    Sonar.stop();
    Hull.reset();
    from.p.copy(cam.position);
    from.q.copy(cam.quaternion);
    from.fov = cam.fov;
    clock = 0;
    mode = 'enter';
    document.body.dataset.mode = 'enter';
    $('dock').hidden = true;
    Sound.wake();
    Sound.splash();
    stick = null;
  }
  const from = { p: new V(), q: new THREE.Quaternion(), fov: 60 };

  // ---------- 입력 ----------
  const keys = {};
  let stick = null;  // 누르고 있는 손가락/마우스
  let mouse = null;  // 마우스가 가리키는 곳
  let back = false;
  const MOVES = { KeyW: 'go', KeyS: 'back', KeyA: 'left', KeyD: 'right', KeyE: 'up', KeyQ: 'down', ArrowUp: 'pu', ArrowDown: 'pd', ArrowLeft: 'tl', ArrowRight: 'tr' };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (MOVES[e.code]) { keys[MOVES[e.code]] = true; if (mode === 'dive') e.preventDefault(); }
    if (e.repeat) return;
    if (e.code === 'KeyM') mute();
    if (mode === 'dive') {
      if (e.code === 'Space') { e.preventDefault(); ping(); }
      if (e.code === 'KeyX') drop();
    } else if (document.activeElement === document.body && (e.code === 'Enter' || (e.code === 'Space' && mode === 'title'))) {
      e.preventDefault();
      if (mode === 'title' || mode === 'dock') launch();
    }
  });
  addEventListener('keyup', (e) => { if (MOVES[e.code]) keys[MOVES[e.code]] = false; });
  const letGo = () => { for (const n in keys) keys[n] = false; stick = null; back = false; mouse = null; };
  addEventListener('blur', letGo);
  document.addEventListener('mouseleave', () => { mouse = null; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    Sound.wake();
    if (e.button > 0) { back = true; return; }
    stick = { id: e.pointerId, touch: e.pointerType !== 'mouse', sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 브라우저 */ }
  });
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') mouse = { x: e.clientX, y: e.clientY };
    if (stick && stick.id === e.pointerId) { stick.x = e.clientX; stick.y = e.clientY; }
  });
  for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, (e) => { if (e.button > 0) back = false; if (stick && stick.id === e.pointerId) stick = null; });
  const hold = $('back');
  hold.addEventListener('pointerdown', (e) => { back = true; try { hold.setPointerCapture(e.pointerId); } catch (err) { /* 위와 같음 */ } });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) hold.addEventListener(n, () => { back = false; });

  let pilot = null; // 시험용 자동 조종
  const soft = (v) => { const a = Math.abs(v); return a < 0.09 ? 0 : Math.sign(v) * Math.pow(Math.min(1, (a - 0.09) / 0.91), 1.5); };
  // x, y: 돌리기(-1~1), go: 앞뒤, side: 옆, lift: 위아래
  function steer() {
    if (pilot) return pilot;
    let x = (keys.tr ? 1 : 0) - (keys.tl ? 1 : 0), y = (keys.pu ? 1 : 0) - (keys.pd ? 1 : 0);
    let go = (keys.go ? 1 : 0) - (keys.back ? 1 : 0);
    if (stick && stick.touch) {
      const far = 74, dx = (stick.x - stick.sx) / far, dy = (stick.y - stick.sy) / far, len = Math.hypot(dx, dy);
      if (len > 1.25) { stick.sx = stick.x - (dx / len) * far * 1.25; stick.sy = stick.y - (dy / len) * far * 1.25; }
      x += soft(dx); y -= soft(dy);
      go = 1;
    } else if (mouse && !x && !y) {
      const c = Hull.center, far = Math.min(W, H) * 0.44;
      x = soft((mouse.x - c.x) / far); y = -soft((mouse.y - c.y) / far);
      if (stick) go = 1;
    }
    if (back) go = -1;
    return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), go, side: (keys.right ? 1 : 0) - (keys.left ? 1 : 0), lift: (keys.up ? 1 : 0) - (keys.down ? 1 : 0) };
  }

  // ---------- 음파 ----------
  function ping() {
    if (mode !== 'dive' || Sonar.age < 1.4) return;
    air -= 2;
    Sonar.fire(sub.pos);
    right.set(1, 0, 0).applyQuaternion(cam.quaternion);
    const pan = (p) => clamp(tmp.copy(p).sub(sub.pos).normalize().dot(right) * 1.2, -1, 1);
    let heard = 0;
    for (const l of [...loot].sort((a, b) => a.pos.distanceTo(sub.pos) - b.pos.distanceTo(sub.pos))) {
      const d = Sonar.mark(tmp2.copy(l.pos).setY(l.pos.y + 1), l.kind === HEART ? 44 : 22, 'gold');
      if (d >= 0 && heard++ < 4) Sound.echo(0.2 + d / Sonar.SPEED, pan(l.pos));
    }
    let beast = false;
    for (const c of life) {
      c.dots((p, size, kind) => Sonar.mark(p, size, kind));
      if (c.id === 'it' && c.pos.distanceTo(sub.pos) < 125 && sub.pos.y < -285 && c.hear(sub.pos)) beast = true;
    }
    Sound.ping();
    if (beast) {
      Sound.growl();
      say(me.found.includes('it') ? '그것이 소리를 들었어요.' : '…방금 뭔가 대답했어요.', 4);
    }
  }

  function drop() {
    if (mode !== 'dive') return;
    if (!cargo.length) { say('버릴 짐이 없어요.', 1.6); return; }
    const c = cargo.reduce((a, b) => (b.weight / b.gold > a.weight / a.gold ? b : a));
    cargo.splice(cargo.indexOf(c), 1);
    addLoot(c, sub.pos.x, sub.pos.y - 3, sub.pos.z, { vy: -3, wait: 3 });
    Sound.drop();
    say(`${c.name}, 버렸어요. 조금 가벼워졌어요.`, 2.2);
  }

  function mute() {
    Sound.wake();
    const on = Sound.toggle();
    $('mute').textContent = on ? '소리 켜짐' : '소리 꺼짐';
    $('mute').setAttribute('aria-pressed', on);
  }

  function pop(text) {
    const e = $('pop');
    e.textContent = text;
    e.classList.remove('on');
    void e.offsetWidth;
    e.classList.add('on');
  }

  // ---------- 매 순간 ----------
  const api = {
    bitten(crush, lose, text, toSub) {
      Hull.hit(crush);
      Sound.crunch(0.16);
      air -= lose;
      sub.vel.addScaledVector(tmp2.copy(toSub).normalize(), 13);
      sub.vy += (Math.random() - 0.5) * 3;
      jolt = 1;
      say(text, 3);
    },
  };

  function update(dt) {
    t += dt;
    clock += dt;
    if (msgTime > 0 && (msgTime -= dt) <= 0) $('msg').textContent = '';
    if (mode === 'load') return;
    boat.position.y = 0.6 + Math.sin(t * 0.8) * 0.3;
    boat.rotation.z = Math.sin(t * 0.7) * 0.035;
    if (mode === 'title' || mode === 'dock') {
      for (const a of life) if (a.id === 'sardine' && a.pos.y > -40) a.update(dt, t, { pos: tmp2.set(0, 40, 0) }, api);
      return;
    }
    if (mode === 'enter') {
      moveLife(dt, false);
      Hull.update(dt, 0, 1000);
      Hull.entry = clamp(1 - (clock - 1.0) / 0.8, 0, 1);
      if (clock > 1.8) { mode = document.body.dataset.mode = 'dive'; Hull.entry = 0; mouse = null; Sound.crunch(0.04); say(me.best < 60 ? '보는 쪽으로 나아가요. 아래를 보고 내려가 보세요.' : '', 6); }
      return;
    }

    const depth = meters(), limit = stat('glass');
    if (mode === 'dead') {
      sub.vel.multiplyScalar(1 - dt);
      sub.vel.y -= 2.4 * dt;
      sub.pos.addScaledVector(sub.vel, dt);
      collide(dt, 0);
      sub.roll += dt * 0.25;
      Hull.close(dt * 0.85);
      Hull.update(dt, depth, limit);
      moveLife(dt, false);
      Sonar.update(dt);
      if (clock > 2.6) dock(false);
      return;
    }

    // 돌리기
    const want = steer(), power = stat('engine');
    sub.vy += (want.x * 1.9 - sub.vy) * Math.min(1, 6 * dt);
    sub.vp += (want.y * 1.45 - sub.vp) * Math.min(1, 6 * dt);
    sub.yaw -= sub.vy * dt;
    sub.pitch = clamp(sub.pitch + sub.vp * dt, -1.45, 1.45);
    sub.roll += (-sub.vy * 0.16 - want.side * 0.09 - sub.roll) * Math.min(1, 4 * dt);

    // 움직이기. 무거울수록 가라앉아요.
    look();
    old.copy(sub.vel);
    tmp.set(0, 0, 0).addScaledVector(dir, want.go < 0 ? want.go * 0.6 : want.go).addScaledVector(right, want.side * 0.7);
    tmp.y += want.lift * 0.8;
    if (tmp.length() > 1) tmp.normalize();
    sub.thrust += (tmp.length() - sub.thrust) * Math.min(1, 6 * dt);
    tmp.multiplyScalar(power);
    tmp.y -= weight() * 0.36 * (10 / power);
    sub.vel.lerp(tmp, Math.min(1, 2.1 * dt));
    sub.pos.addScaledVector(sub.vel, dt);
    if (sub.pos.y > -2) { sub.pos.y = -2; sub.vel.y = Math.min(0, sub.vel.y); }
    const edge = Math.hypot(sub.pos.x, sub.pos.z);
    if (edge > 76) { sub.pos.x *= 76 / edge; sub.pos.z *= 76 / edge; }
    collide(dt, 5.5);
    tmp.copy(sub.vel).sub(old).multiplyScalar(1 / Math.max(dt, 0.001));
    Hull.sway(dt, -tmp.dot(right) * 1.4 + sub.vy * 9, tmp.dot(dir) * 1.2 - sub.vp * 5);

    // 수압
    const bang = Hull.update(dt, depth, limit);
    if (bang) {
      Sound.crunch(bang);
      if (navigator.vibrate) try { navigator.vibrate(30); } catch (e) { /* 진동이 안 되는 기기 */ }
    }
    const p = depth / limit;
    if (p > 0.2 && warned < 1) { warned = 1; say('수압 때문에 선체가 찌그러지기 시작했어요.'); }
    if (p > 0.55 && warned < 2) { warned = 2; say('창이 좁아졌어요. 음파를 쏘면 철판 너머가 보여요.', 4.5); }
    if (p > 0.9 && warned < 3) { warned = 3; Sound.warn(); say('한계 깊이예요. 더 내려가면 선체가 무너져요!', 4); }
    if (p < 0.8 && warned === 3) warned = 2;
    if ((creakIn -= dt * (0.3 + Hull.crush * 2)) < 0) { creakIn = 1.5 + Math.random() * 4; if (Hull.crush > 0.08) Sound.creak(); }

    // 산소
    const before = air;
    if (depth < 24) air = Math.min(stat('tank'), air + 40 * dt); else air -= dt;
    const half = stat('tank') / 2;
    if (before > half && air <= half) say(cargo.length ? '산소가 절반 남았어요. 위를 보고 올라갈 때예요.' : '산소가 절반 남았어요.');
    for (const n of [30, 15, 5]) if (before > n && air <= n) { Sound.warn(); say(`산소가 ${n}초 남았어요!`); }

    deepest = Math.max(deepest, depth);
    if (depth > 40) armed = true;
    if (armed && depth < 14) { dock(true); return; }
    if (air <= 0) { die('산소가 떨어졌어요', ''); return; }
    if (Hull.crush > 1.72) { die('선체가 찌그러졌어요', `이 유리창은 ${limit}m까지예요. `); return; }

    collect(dt);
    moveLife(dt, true);
    Sonar.update(dt);
  }

  function look() {
    cam.rotation.set(sub.pitch, sub.yaw, sub.roll);
    cam.updateMatrixWorld();
    dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
    right.set(1, 0, 0).applyQuaternion(cam.quaternion);
  }

  function collide(dt, loud) {
    const wall = World.push(sub.pos, 2.3, tmp2);
    if (!wall) return;
    sub.pos.addScaledVector(tmp2, Math.min(0.5, wall * 9 * dt + 0.02));
    const into = -sub.vel.dot(tmp2);
    if (into > 0) {
      sub.vel.addScaledVector(tmp2, into * 1.25);
      if (loud && into > loud) { Sound.crunch(0.05); jolt = Math.max(jolt, 0.35); }
    }
  }

  function collect(dt) {
    for (let i = loot.length - 1; i >= 0; i--) {
      const l = loot[i];
      if (l.wait > 0) l.wait -= dt;
      if (l.vy) {
        l.vy = Math.max(-7, l.vy - 5 * dt);
        l.pos.y += l.vy * dt;
        if (World.density(l.pos.x, l.pos.y - 0.2, l.pos.z) > 0) l.vy = 0;
      }
      if (l.kind === HEART) l.obj.rotation.y += dt * 0.7;
      const d = l.pos.distanceTo(sub.pos);
      if (d < 24 && !told && me.best < 60 && msgTime <= 0) { told = true; say('반짝이는 보물이 가까이 있어요. 다가가면 집게가 당겨 와요.', 4.5); }
      if (d > 7.5 || l.wait > 0) { l.pull = 0; continue; }
      // 집게가 당겨 와요.
      l.pull += dt;
      l.pos.lerp(sub.pos, Math.min(1, dt * (2 + l.pull * 9)));
      l.obj.rotation.x += dt * 5;
      if (d > 2.4) continue;
      scene.remove(l.obj);
      loot.splice(i, 1);
      cargo.push(l.kind);
      Sound.grab();
      pop(`+${l.kind.gold}`);
      say(l.kind === HEART ? '심해의 심장을 찾았어요. 이제 살아서 돌아가야 해요!' : `${l.kind.name} ${l.kind.gold}골드, 무게 ${l.kind.weight}`, l.kind === HEART ? 6 : 2.4);
    }
  }

  function moveLife(dt, live) {
    let close = 0, pan = 0;
    for (const a of life) {
      const d = a.pos.distanceTo(sub.pos);
      if (d < 150 || a.id === 'it') a.update(dt, t, live ? sub : { pos: tmp2.set(0, 60, 0) }, api);
      if (a.id === 'it') { close = clamp(1 - d / 95, 0, 1); pan = clamp(tmp.copy(a.pos).sub(sub.pos).normalize().dot(right), -1, 1); }
      if (live && mode === 'dive' && !me.found.includes(a.id) && d < (a.id === 'whale' ? 55 : 38) && inView(a.pos, d)) {
        seen[a.id] = (seen[a.id] || 0) + dt;
        if (seen[a.id] > 0.5) discover(a);
      }
    }
    Sound.ambience(meters(), sub.thrust, close, pan);
  }

  // 창으로 보이고, 바위에 가리지 않았는지
  function inView(p, d) {
    tmp.copy(p).project(cam);
    if (tmp.z > 1 || !Hull.sees((tmp.x * 0.5 + 0.5) * W, (0.5 - tmp.y * 0.5) * H)) return false;
    for (let k = 1; k < 14; k++) { tmp.copy(sub.pos).lerp(p, k / 14); if (World.density(tmp.x, tmp.y, tmp.z) > 0.1 && (k / 14) * d < d - 4) return false; }
    return true;
  }

  function discover(a) {
    const s = SPECIES[a.id];
    me.found.push(a.id);
    me.gold += s.gold;
    keep();
    Sound.find();
    pop(s.name);
    say(`새로운 발견: ${s.name}! +${s.gold}골드`, 4);
  }

  // ---------- 죽음과 귀환 ----------
  let ending = ['', ''];
  function die(title, text) {
    mode = 'dead';
    clock = 0;
    ending = [title, text];
    stick = null;
    Sound.dead();
    Sound.crunch(0.2);
    say(title, 4);
  }

  function dock(alive) {
    mode = 'dock';
    letGo();
    document.body.dataset.mode = 'dock';
    me.best = Math.max(me.best, Math.round(deepest));
    let title = ending[0], text = ending[1];
    if (!alive) {
      const saved = Math.round(value() / 3);
      me.gold += saved;
      text += saved ? `구조대가 보물을 3분의 1만 건져서 ${saved}골드를 받았어요.` : '구조대가 끌어올려 줬어요.';
    } else {
      const got = value();
      me.gold += got;
      title = '돌아왔어요';
      text = got ? `${cargo.map((c) => c.name).join(', ')}. 모두 팔아서 ${got}골드를 벌었어요.` : '이번에는 빈손이에요. 바닥에서 반짝이는 것을 찾아보세요.';
      if (cargo.includes(HEART)) {
        me.won = true;
        title = '심해의 심장을 가져왔어요!';
        text = `${BOTTOM}m 바닥까지 갔다가 살아 돌아왔어요. 축하해요! 계속 잠수해도 돼요.`;
      }
      Sound.find();
    }
    keep();
    Sound.ambience(0, 0, 0, 0);
    Sonar.stop();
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
      if (cost) { const price = document.createElement('em'); price.textContent = `${cost}골드`; b.append(price); }
      b.disabled = !cost || me.gold < cost;
      b.onclick = () => { me.gold -= cost; me.up[id]++; keep(); Sound.wake(); Sound.buy(); shop(); };
      return b;
    }));
    $('log').replaceChildren(...Object.entries(SPECIES).map(([id, s]) => {
      const e = document.createElement('span'), ok = me.found.includes(id);
      e.textContent = ok ? s.name : '???';
      e.className = ok ? '' : 'no';
      return e;
    }));
  }

  // ---------- 그리기 ----------
  const qa = new THREE.Quaternion();
  function camera(dt) {
    const tall = W < H;
    if (mode === 'title' || mode === 'dock') {
      // 바깥에서 본 배와 잠수정
      ship.visible = true;
      ship.position.set(tall ? 1 : 7.6, (tall ? -6.6 : -4.6) + Math.sin(t * 0.8) * 0.3, tall ? 2 : 3);
      ship.rotation.set(Math.sin(t * 0.6) * 0.04, 0.75 + Math.sin(t * 0.3) * 0.12, Math.sin(t * 0.7) * 0.04);
      cam.fov = tall ? 74 : 56;
      cam.position.set(Math.sin(t * 0.12) * 1.2, -10.5, tall ? 25 : 23);
      cam.lookAt(0, tall ? -9.5 : -8.6, 0);
    } else {
      const crush = Math.min(1, Hull.crush);
      let fov = (W < H ? 82 : 68) + crush * 18 + sub.vel.length() * 0.25;
      jolt = Math.max(0, jolt - dt * 1.8);
      look();
      const s = (Hull.shake * 0.02 + jolt * 0.05);
      cam.position.copy(sub.pos);
      if (s > 0) { cam.rotation.x += Math.sin(t * 61) * s; cam.rotation.y += Math.sin(t * 53 + 2) * s; cam.rotation.z += Math.sin(t * 47 + 1) * s; }
      ship.visible = false;
      if (mode === 'enter') {
        const k = clamp(clock / 1.5, 0, 1), e = k * k * (3 - 2 * k);
        qa.copy(cam.quaternion);
        cam.position.lerpVectors(from.p, sub.pos, e);
        cam.quaternion.slerpQuaternions(from.q, qa, e);
        fov = from.fov + (fov - from.fov) * e;
        ship.visible = k < 0.8;
        ship.position.copy(sub.pos).y -= 0.5;
        ship.rotation.set(0.4, sub.yaw + Math.PI, 0);
      }
      cam.fov = fov;
    }
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    dir.set(0, 0, -1).applyQuaternion(cam.quaternion);
  }

  function light() {
    const m = Math.max(0, -cam.position.y * U), day = Math.max(0, 1 - m / 420), outside = mode === 'title' || mode === 'dock';
    sun.intensity = 1.9 * day * day;
    sky.intensity = 0.16 + 1.05 * day;
    beam.intensity = outside ? 0 : 1.5 + 5 * Math.min(1, m / 600);
    near.intensity = outside ? 0 : 1.6;
    beam.position.copy(cam.position).addScaledVector(right.set(1, 0, 0).applyQuaternion(cam.quaternion), 0.9);
    beam.position.y -= 1.1;
    beam.target.position.copy(cam.position).addScaledVector(dir, 30);
    near.position.copy(cam.position);
    // 가장 가까운 빛나는 생물 둘
    const shine = life.filter((a) => a.tint && a.pos.distanceTo(cam.position) < 70).sort((a, b) => a.pos.distanceTo(cam.position) - b.pos.distanceTo(cam.position));
    pool.forEach((l, i) => {
      const a = shine[i];
      l.intensity += ((a ? a.bright * 11 : 0) - l.intensity) * 0.1;
      if (a) { l.position.copy(a.lamp || a.pos); l.color.set(a.tint); }
    });
    return m;
  }

  function draw(dt) {
    camera(dt);
    const m = light(), px = (H * sharp) / 2 / Math.tan((cam.fov * Math.PI) / 360), inside = mode === 'enter' || mode === 'dive' || mode === 'dead';
    Models.time.value = t;
    Water.update(scene, t, cam.position, dir, m, px, inside ? 1 : 0.15);

    // 먼 것은 숨겨요.
    const y = cam.position.y, p = cam.position;
    for (const r of rocks) r.visible = Math.abs(r.geometry.boundingSphere.center.y - y) < 150;
    for (const d of decor.children) d.visible = Math.abs(d.boundingSphere.center.y - y) < 110;
    for (const a of life) a.obj.visible = !inside ? a.id === 'sardine' && a.pos.y > -40 : a.id === 'it' ? Math.abs(a.pos.y - y) < 190 : a.pos.distanceTo(p) < a.reach;
    boat.visible = y > -80;
    cable.visible = inside;

    Water.beginGlows();
    for (const l of loot) {
      l.obj.visible = l.pos.distanceTo(p) < 80;
      if (!l.obj.visible) continue;
      const k = 0.5 + 0.5 * Math.sin(t * 3 + l.pos.x);
      if (l.kind === HEART) Water.glow(l.pos.x, l.pos.y, l.pos.z, 15, '#ff3a50', 0.6 + 0.2 * k);
      else { Water.glow(l.pos.x, l.pos.y + 1.1, l.pos.z, 4.6, '#ffc64a', 0.16 + 0.16 * k); Water.glow(l.pos.x + 0.4, l.pos.y + 1.7, l.pos.z, 1.1, '#fff3c8', k * k * k); }
    }
    if (inside) for (const l of lamps) if (Math.abs(l.y - y) < 100) Water.glow(l.x, l.y, l.z, 5.5, '#ffb24a', 0.6);
    for (const l of decor.userData.lamps) if (Math.abs(l[1] - y) < 60 && Math.hypot(l[0] - p.x, l[2] - p.z) < 60) Water.glow(l[0], l[1], l[2], 4.5, '#38e8cc', 0.3);
    if (ship.visible) for (const x of [-1.05, 1.05]) { tmp.set(x, -1.25, 1.7).applyQuaternion(ship.quaternion).add(ship.position); Water.glow(tmp.x, tmp.y, tmp.z, 3.4, '#ffe9b0', 0.55); }
    for (const a of life) if (a.obj.visible) a.glow(t);
    Water.endGlows();
    ship.userData.prop.rotation.z = t * 5;

    renderer.setScissorTest(false);
    renderer.clear();
    if (inside) { const b = Hull.box; renderer.setScissor(b.x0, H - b.y1, b.x1 - b.x0, b.y1 - b.y0); renderer.setScissorTest(true); }
    renderer.render(scene, cam);
    renderer.setScissorTest(false);
    if (inside) {
      const over = clamp((meters() / stat('glass') - 0.88) * 9, 0, 1), low = air < 15 ? 0.8 : 0;
      Hull.place({ t, water: Water.shared.fogC.value, sun: Water.shared.sun.value, alarm: Math.max(over, low) });
      renderer.clearDepth();
      renderer.render(Hull.scene, Hull.cam);
      Sonar.render(renderer, cam, sharp);
      hud(over);
    }
  }

  let last = {};
  function put(id, v) { if (last[id] !== v) { last[id] = v; $(id).textContent = v; } }
  function hud(over) {
    put('airNum', Math.max(0, Math.ceil(air)));
    $('airBar').style.transform = `scaleX(${clamp(air / stat('tank'), 0, 1)})`;
    $('air').classList.toggle('low', air < 30);
    put('depthNum', Math.round(meters()));
    $('depth').classList.toggle('over', over > 0.1);
    put('loadNum', weight());
    put('loadGold', `${value()}골드`);
    const thumb = stick && stick.touch, c = thumb ? { x: stick.sx, y: stick.sy } : Hull.center;
    $('ring').style.transform = `translate(${c.x}px, ${c.y}px)`;
    $('ring').classList.toggle('touching', !!thumb);
    $('knob').classList.toggle('touching', !!thumb);
    if (thumb) $('knob').style.transform = `translate(${stick.x}px, ${stick.y}px)`;
  }

  // ---------- 돌리기 ----------
  let prev = 0, slow = 0, fast = 0;
  function frame(now) {
    const real = Math.min(0.25, (now - prev) / 1000 || 0.016), dt = Math.min(0.05, real);
    prev = now;
    // 느린 기기에서는 화면을 조금 덜 촘촘하게 그려요.
    if (mode === 'dive' || mode === 'title') {
      if (real > 0.027) slow++; else fast++;
      if (slow + fast > 70) { if (slow > 42 && quality > 0.5) { quality *= 0.82; resize(); } slow = fast = 0; }
    }
    if (!Game.hold) { const n = Math.ceil(dt / 0.021); for (let i = 0; i < n; i++) update(dt / n); draw(dt); }
    requestAnimationFrame(frame);
  }

  addEventListener('resize', () => { if (mode !== 'load') resize(); });
  $('go').onclick = $('dive').onclick = launch;
  $('ping').onclick = ping;
  $('drop').onclick = drop;
  $('mute').onclick = mute;

  const Game = {
    hold: false, update, draw, sub, launch, ping, cam, scene, renderer, steer,
    set pilot(v) { pilot = v; }, get mode() { return mode; }, get air() { return air; }, set air(v) { air = v; }, get loot() { return loot; }, get life() { return life; }, get cargo() { return cargo; }, me, stat,
  };
  addEventListener('DOMContentLoaded', () => build().then(() => requestAnimationFrame(frame)));
  return Game;
})();
