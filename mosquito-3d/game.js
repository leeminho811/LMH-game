// 나는 모기 3D: 게임 본체

// ---------- 난이도 숫자 ----------
const RULE = {
  quota: (n) => 60 + n * 40,                     // n일째 밤에 모아야 하는 피
  time: 90,                                      // 하룻밤 길이 (초)
  suck: 25,                                      // 1초에 빠는 양
  itch: (n) => [1.8 * Math.pow(0.94, n - 1), 3.3 * Math.pow(0.93, n - 1)], // 물고 나서 손이 오기까지 (초)
  warn: (n) => Math.max(0.58, 1.12 - n * 0.07),  // 손이 보이고 내리치기까지 (초)
  slow: 4.6, fast: 12.5,                         // 보통 속도, 빠른 속도
  loud: 0.7,                                     // 소리에 얼마나 잘 깨는지
  awake: 9,                                      // 깨어 있는 시간 (초)
  palm: 1.25,                                    // 손바닥 크기
  fanFrom: 2,                                    // 선풍기가 나오는 밤
};

const Game = (() => {
  const $ = (id) => document.getElementById(id), canvas = $('view');
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
  const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, rand = (a, b) => a + Math.random() * (b - a);
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('cardText').textContent = '이 기기에서는 3D 화면을 켤 수 없어요.'; throw e; }
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, 0.05, 90);
  scene.background = new THREE.Color('#0b1030');

  let me = { night: 0 };
  try { me = { ...me, ...JSON.parse(localStorage.getItem('mosquito3d-v1') || '{}') }; } catch (e) { /* 저장 공간 없음 */ }

  let mode = 'load';                             // load | title | play | dead | clear | over
  let W = 1, H = 1, quality = 1, t = 0, slow = 0, shake = 0, clock = 0, endIn = 0, next = 1, soon = false;
  let night = 1, bank = 0, total = 0, sleepy = 0, awake = 0, bites = [], dodges = 0, tips = {};
  let itch = 0, itchAt = 2, rollIn = 9, rolling = 0, snoreIn = 1, swatIn = 0, huntIn = 0, lostFor = 0, mumble = 0;
  let attacks = [], shoe = null, scene2 = 0;     // scene2: 벌떡 일어나는 모습을 보여주는 시간
  // 모기. p 자리, v 속도, on 앉은 곳, n 앉은 면이 보는 쪽
  const m = { p: V(1, 7, 18), v: V(), yaw: 0, pitch: 0, belly: 0, on: null, n: V(0, 1, 0), hop: 0, noise: 0, got: 0, alive: true, turn: 0 };
  const eye = { p: V(0, 8, 22), at: V(), off: V(0, 1.2, 2.5), fov: 62 };

  // ---------- 세상과의 거리 ----------
  const near = { d: 0, kind: '', i: -1, cloth: false, tag: '' };
  function dist(p, skip) {
    let d = Sleeper.dist(p, skip), kind = 'body';
    const i = Sleeper.hit.i, cloth = Sleeper.hit.cloth, q = Bedding.quiltAt(p.x, p.z);
    if (q > -90 && p.y - q > -1.4) { const k = (p.y - q) * 0.82; if (k < d) { d = k; kind = 'quilt'; } }
    const r = Room.dist(p); if (r < d) { d = r; kind = 'room'; }
    near.d = d; near.kind = kind; near.i = i; near.cloth = cloth; near.tag = kind === 'room' ? Room.hit.tag : '';
    return d;
  }
  const q1 = V(), q1b = V();
  function normal(p, out, skip) {
    const e = 0.03, g = (x, y, z) => dist(q1.set(p.x + x, p.y + y, p.z + z), skip);
    out.set(g(e, 0, 0) - g(-e, 0, 0), g(0, e, 0) - g(0, -e, 0), g(0, 0, e) - g(0, 0, -e));
    return out.lengthSq() < 1e-9 ? out.set(0, 1, 0) : out.normalize();
  }
  function free(a, b, r = 0.22) { // a에서 b로 가다가 막히는 곳까지의 비율
    const d = b.clone().sub(a), L = d.length(), p = V(); d.normalize();
    for (let s = 0.05, i = 0; i < 9; i++) { p.copy(a).addScaledVector(d, s); const k = dist(p) - r; if (k < 0.02) return clamp(s / L, 0, 1); s += k; if (s >= L) return 1; }
    return 1;
  }

  // ---------- 조종 ----------
  const stick = { x: 0, y: 0, boost: false }, keys = {};
  let by = '', mouse = { x: 0, y: 0, down: false }, finger = null, dashing = false, pilot = null, ease = 0;
  const touchy = () => { document.body.dataset.touch = ''; };
  if (matchMedia('(pointer: coarse)').matches) touchy();
  canvas.addEventListener('pointerdown', (e) => {
    Sound.wake();
    if (e.pointerType === 'mouse') { if (e.button === 0) { mouse.down = true; by = 'mouse'; mouse.x = e.clientX; mouse.y = e.clientY; } return; }
    touchy(); by = 'touch';
    if (finger) return;
    finger = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY };
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* 오래된 브라우저 */ }
  });
  // 마우스가 진짜로 움직였을 때만 따라가요 (안 움직였는데 신호를 보내는 브라우저가 있어요)
  addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') { if (e.clientX === mouse.x && e.clientY === mouse.y) return; mouse.x = e.clientX; mouse.y = e.clientY; by = 'mouse'; return; }
    if (!finger || e.pointerId !== finger.id) return;
    finger.x = e.clientX; finger.y = e.clientY;
    const dx = finger.x - finger.x0, dy = finger.y - finger.y0, L = Math.hypot(dx, dy); // 손가락이 멀리 가면 동그라미도 따라가요
    if (L > 74) { finger.x0 += dx * (1 - 74 / L); finger.y0 += dy * (1 - 74 / L); }
  });
  const lift = (e) => { if (e.pointerType === 'mouse') mouse.down = false; else if (finger && e.pointerId === finger.id) finger = null; };
  addEventListener('pointerup', lift); addEventListener('pointercancel', lift);
  $('dash').addEventListener('pointerdown', (e) => { e.preventDefault(); Sound.wake(); dashing = true; try { $('dash').setPointerCapture(e.pointerId); } catch (err) { /* */ } });
  for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) $('dash').addEventListener(n, () => { dashing = false; });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  const KEY = { ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', Space: 'b', ShiftLeft: 'b', ShiftRight: 'b' };
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$('card').hidden) { if (!e.repeat && (e.code === 'Space' || e.code === 'Enter') && document.activeElement !== $('go') && !$('go').hidden) { e.preventDefault(); $('go').click(); } return; }
    if (KEY[e.code]) { keys[KEY[e.code]] = 1; if (KEY[e.code] !== 'b') by = 'keys'; e.preventDefault(); }
  });
  addEventListener('keyup', (e) => { delete keys[KEY[e.code]]; });
  addEventListener('blur', () => { for (const k in keys) delete keys[k]; mouse.down = dashing = false; finger = null; });
  function steer(dt) {
    let x = 0, y = 0;
    const shape = (v) => Math.sign(v) * Math.pow(clamp((Math.abs(v) - 0.05) / 0.95, 0, 1), 1.35);
    if (pilot) { pilot(stick, dt); return; }
    if (by === 'keys') { x = (keys.r || 0) - (keys.l || 0); y = ((keys.d || 0) - (keys.u || 0)) * 0.75; }
    else if (by === 'mouse') { ease = Math.max(0, ease - dt); const R = Math.min(W, H) * 0.46; x = shape(clamp((mouse.x - W / 2) / R, -1, 1)); y = shape(clamp((mouse.y - H * 0.5) / R, -1, 1)); }
    else if (finger) { x = shape(clamp((finger.x - finger.x0) / 74, -1, 1)); y = shape(clamp((finger.y - finger.y0) / 74, -1, 1)); }
    if (by === 'mouse' && ease > 0) { const k = 1 - ease / 1.4; x *= k; y *= k; } // 시작 단추에서 마우스를 옮길 틈
    const f = by === 'keys' ? 1 - Math.exp(-dt * 9) : 1 - Math.exp(-dt * 22);
    stick.x += (x - stick.x) * f; stick.y += (y - stick.y) * f;
    stick.boost = !!(mouse.down || dashing || keys.b);
  }

  // ---------- 화면에 붙는 글자 ----------
  const pops = [], pv = V();
  function pop(p, text, color = '#fff3dc', size = 30, up = 0.7) {
    const el = document.createElement('b'); el.textContent = text; el.style.color = color; el.style.fontSize = `${size * clamp(Math.min(W, H) / 640, 0.72, 1.25)}px`; el.style.opacity = 0;
    $('pops').append(el); pops.push({ el, p: p.clone(), up, age: 0 });
    if (pops.length > 9) pops.shift().el.remove();
  }
  function say(text, color, size = 42) { // 자는 사람의 말. 앞의 말은 지워요.
    for (const q of pops) if (q.talk) q.age = 9;
    pop(Sleeper.head(V()), text, color, size, awake > 0 ? 3.2 : 2.1); pops[pops.length - 1].talk = 1;
  }
  let tipT = 0;
  function tip(id, text) { if (id && tips[id]) return; if (id) tips[id] = 1; $('tip').textContent = text; $('tip').className = 'on'; tipT = 3; }
  function screen(p) { pv.copy(p).project(cam); return { x: (pv.x * 0.5 + 0.5) * W, y: (0.5 - pv.y * 0.5) * H, back: pv.z > 1 }; }
  function drawPops(dt) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const q = pops[i]; q.age += dt;
      if (q.age > 1.15) { q.el.remove(); pops.splice(i, 1); continue; }
      const s = screen(q.p), w = q.el.offsetWidth / 2, k = Math.min(1, 0.45 + q.age * 7) * (q.age < 0.16 ? 1 + (0.16 - q.age) * 1.2 : 1);
      if (s.back) { q.el.style.opacity = 0; continue; }
      const y = s.y - (q.up * H * 0.9) / Math.max(cam.position.distanceTo(q.p), 1.5) - (calm ? 0 : q.age * 26);
      q.el.style.opacity = clamp((1.15 - q.age) * 3.5, 0, 1);
      q.el.style.transform = `translate(${clamp(s.x, w + 8, W - w - 8) - w}px, ${clamp(y, 74, H * 0.68)}px) translateY(-50%) scale(${k})`;
    }
    tipT -= dt; if (tipT < 0) $('tip').className = '';
  }

  // ---------- 알갱이, 고리 ----------
  const BITS = 90, bits = [], bitMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.4 }), BITS), mat4 = new THREE.Matrix4(), cc = new THREE.Color();
  bitMesh.frustumCulled = false; for (let i = 0; i < BITS; i++) { bitMesh.setColorAt(i, cc.set('#fff')); bitMesh.setMatrixAt(i, mat4.makeScale(0, 0, 0)); } scene.add(bitMesh);
  function burst(p, n, color, v = 4, size = 0.09, dir) {
    for (let i = 0; i < n; i++) { const d = V(rand(-1, 1), rand(-1, 1), rand(-1, 1)).normalize().multiplyScalar(rand(0.3, 1) * v); if (dir) d.addScaledVector(dir, v * 0.6); bits.push({ p: p.clone(), v: d, s: rand(0.4, 1) * size, age: 0, color }); }
    while (bits.length > BITS) bits.shift();
  }
  function drawBits(dt) {
    for (let i = bits.length - 1; i >= 0; i--) { const b = bits[i]; b.age += dt; if (b.age > 0.9) { bits.splice(i, 1); continue; } b.v.multiplyScalar(1 - 2.6 * dt); b.v.y -= 6 * dt; b.p.addScaledVector(b.v, dt); }
    for (let i = 0; i < BITS; i++) { const b = bits[i]; if (b) { const s = b.s * (1 - (b.age / 0.9) ** 2); bitMesh.setMatrixAt(i, mat4.makeScale(s, s, s).setPosition(b.p)); bitMesh.setColorAt(i, cc.set(b.color)); } else bitMesh.setMatrixAt(i, mat4.makeScale(0, 0, 0)); }
    bitMesh.instanceMatrix.needsUpdate = true; if (bitMesh.instanceColor) bitMesh.instanceColor.needsUpdate = true;
  }
  const hoops = [], hoopG = new THREE.RingGeometry(0.93, 1, 56), Z = V(0, 0, 1);
  for (let i = 0; i < 12; i++) { const o = new THREE.Mesh(hoopG, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); o.visible = false; scene.add(o); hoops.push({ o, age: 9, life: 1 }); }
  let hoopAt = 0;
  function hoop(p, n, r0, r1, life, color, power = 0.8) { const h = hoops[hoopAt++ % hoops.length]; Object.assign(h, { age: 0, life, r0, r1, power, n: n ? n.clone() : null }); h.o.position.copy(p); h.o.material.color.set(color); h.o.visible = true; }
  // 손이 떨어질 자리: 빨간 동그라미와 어두운 그림자
  const aims = [0, 1].map(() => { const g = new THREE.Group(), disc = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: '#12061c', transparent: true, depthWrite: false, depthTest: false })), rim = new THREE.Mesh(new THREE.RingGeometry(0.96, 1, 64), new THREE.MeshBasicMaterial({ color: '#ff4a55', transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide })); g.add(disc, rim); disc.renderOrder = 4; rim.renderOrder = 5; g.visible = false; scene.add(g); return { g, disc, rim }; });
  const splat = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), new THREE.MeshStandardMaterial({ roughness: 0.16, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, side: THREE.DoubleSide, map: (() => { // 핏자국: 가운데 얼룩, 뻗은 줄기, 튄 방울
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d'), R = Tex.seed(41); g.translate(256, 256);
    const blot = (x, y, r, k) => { g.beginPath(); for (let i = 0; i <= 40; i++) { const a = (i / 40) * 6.283, q = r * (1 + k * (0.5 * Math.sin(a * 3 + x) + 0.35 * Math.sin(a * 7 + y) + 0.2 * Math.sin(a * 13 + r))); g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); };
    for (const [col, off] of [['#7d0713', 0], ['#a80c1c', -5]]) { const R2 = Tex.seed(43); g.fillStyle = col; blot(off, off, 92 + off, 0.12); for (let i = 0; i < 30; i++) { const a = R2() * 6.283, L = 80 + R2() * R2() * 150, w = 3 + R2() * 9; g.beginPath(); g.moveTo(Math.cos(a - 0.09) * 76, Math.sin(a - 0.09) * 76); g.quadraticCurveTo(Math.cos(a) * L * 0.7, Math.sin(a) * L * 0.7, Math.cos(a) * L, Math.sin(a) * L); g.quadraticCurveTo(Math.cos(a) * L * 0.7, Math.sin(a) * L * 0.7, Math.cos(a + 0.09) * 76, Math.sin(a + 0.09) * 76); g.fill(); blot(Math.cos(a) * L + off * 0.3, Math.sin(a) * L + off * 0.3, w + off * 0.3, 0.1); } for (let i = 0; i < 46; i++) { const a = R2() * 6.283, L = 110 + R2() * 130; blot(Math.cos(a) * L, Math.sin(a) * L, 1.5 + R2() * 4, 0.1); } }
    void R; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })() }));
  const splatN = V(0, 1, 0); splat.visible = false; scene.add(splat);

  // ---------- 시작 ----------
  function begin(n) {
    night = n;
    if (n === 1) { total = 0; bites = []; dodges = 0; Sleeper.clearSpots(); }
    bank = 0; sleepy = 0; awake = 0; clock = 0; itch = 0; rollIn = rand(10, 14); rolling = 0; snoreIn = 0.8; swatIn = 0; huntIn = 0; lostFor = 0; slow = 0; endIn = 0; soon = false; shoe = null; attacks = []; mumble = 0; scene2 = 0;
    itchAt = rand(...RULE.itch(night));
    Room.shoe.visible = false; splat.visible = false; Room.light(false);
    Sleeper.reset((n - 1) % 4); Bedding.reset();
    Object.assign(m, { yaw: 0, pitch: -0.12, belly: 0, on: null, hop: 0, noise: 0, got: 0, alive: true, turn: 0 });
    m.p.set(Room.WIN.x, 7, 19); m.v.set(0, 0, -5);
    eye.p.set(Room.WIN.x, 8, 21.5); eye.at.set(0, 3, 0); stick.x = stick.y = 0;
    mouse.down = dashing = false; ease = 1.4; if (by === 'mouse') by = '';
    mode = 'play'; document.body.dataset.mode = 'play'; $('card').hidden = true; $('go').blur();
    Sound.wake();
    tips.start || tip('start', '팔, 다리, 얼굴로 날아가요');
  }
  function card(title, text, button, how = false) { $('cardTitle').textContent = title; $('cardText').textContent = text; $('go').textContent = button; $('go').hidden = false; $('how').hidden = !how; $('card').hidden = false; document.body.dataset.mode = 'over'; }
  function finish(title, more) {
    mode = 'over';
    const old = me.night; total += bank; me.night = Math.max(me.night, night);
    try { localStorage.setItem('mosquito3d-v1', JSON.stringify(me)); } catch (e) { /* 저장 공간 없음 */ }
    next = 1;
    card(title, `${more}\n${night}일째 밤까지 왔어요${night > old && old ? '. 새 기록!' : ''}\n빨아 온 피 ${Math.round(total)}, 물린 곳 ${bites.length}군데, 아슬아슬 ${dodges}번\n최고 기록 ${me.night}일째 밤`, '다시 물러 가기');
  }

  // ---------- 날기, 앉기, 빨기 ----------
  const facing = (yaw, pitch, out) => out.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
  const dir = V(), tmp = V(), nn = V();
  function fly(dt) {
    const full = m.belly / 100, boost = stick.boost && mode === 'play';
    m.hop = Math.max(0, m.hop - dt);
    if (m.turn > 0) { m.turn -= dt; const d = Math.atan2(Math.sin(-m.yaw), Math.cos(-m.yaw)); m.yaw += d * Math.min(1, dt * 7); }
    m.yaw += stick.x * (boost ? 2.5 : 2.9) * dt;
    m.pitch += (-stick.y * 1.2 - m.pitch) * (1 - Math.exp(-dt * 7));
    facing(m.yaw, m.pitch, dir);
    const d0 = dist(m.p);
    let speed = boost ? RULE.fast * (1 - 0.3 * full) : Math.min(RULE.slow, 1.5 + Math.max(d0, 0) * 2.6);
    if (mode === 'clear') speed = 7;
    if (m.hop <= 0) m.v.lerp(tmp.copy(dir).multiplyScalar(speed), 1 - Math.exp(-dt * (boost ? 9 : 6.5 - 2 * full)));
    if (night >= RULE.fanFrom && mode === 'play') { const w = wind(m.p); if (w) { m.v.addScaledVector(windDir, w * dt); tip('fan', '선풍기 바람이에요!'); } }
    m.p.addScaledVector(m.v, dt);
    const s = m.v.length();
    m.noise = clamp((s / RULE.fast) * (1 + 0.4 * full), 0.05, 1);
    if (mode === 'clear') return;
    if (m.p.z > Room.FRONT - 0.7) m.p.z = Room.FRONT - 0.7;

    const d = dist(m.p), R = 0.15;
    if (d < R) {
      const kind = near.kind, i = near.i, cloth = near.cloth, tag = near.tag;
      normal(m.p, nn);
      const roomy = dist(tmp.copy(m.p).addScaledVector(nn, 1.1)) > 0.75; // 몸과 침대 사이 좁은 틈에는 안 앉아요
      if (roomy && !boost && m.hop <= 0 && mode === 'play' && !(awake > 0 && kind === 'body') && !attacks.length && !Sleeper.moving) land(d, kind, i, cloth, tag);
      else { m.p.addScaledVector(nn, Math.min(R - d, 0.6)); const into = m.v.dot(nn); if (into < 0) m.v.addScaledVector(nn, -into * 1.25); }
    }
    // 창문에 피 내려놓기
    if (m.belly >= 1 && m.p.z > 17 && Math.abs(m.p.x - Room.WIN.x) < 5.6 && Math.abs(m.p.y - Room.WIN.y) < 5.4) {
      bank += m.belly; pop(m.p, `+${Math.round(m.belly)}`, '#ff8e96', 52); m.belly = 0; Sound.bank(); burst(m.p, 14, '#ff4a5c', 3, 0.07); hoop(m.p, Z, 0.4, 3, 0.6, '#ff9aa0');
      if (bank >= RULE.quota(night)) { mode = 'clear'; endIn = 1.2; m.yaw = Math.PI; m.pitch = 0; for (const n in Sleeper.over) delete Sleeper.over[n]; attacks = []; } else m.turn = 0.8;
    }
  }
  function land(d, kind, i, cloth, tag) {
    const pin = kind === 'body' ? Sleeper.touch(m.p) : null; // 눈에 보이는 살 위의 한 점
    if (kind === 'body' && !pin) { m.p.addScaledVector(nn, 0.1); m.v.set(0, 0, 0); return; }
    if (pin) { Sleeper.where(pin, m.p, nn); cloth = pin.cloth; } else m.p.addScaledVector(nn, -d); // 겉면에 딱
    const skin = kind === 'body' && !cloth, part = skin ? Sleeper.kind(i) : '';
    m.on = { skin, hide: tag === 'hide', soft: kind === 'quilt' || tag === 'pillow', bone: kind === 'body' ? i : -1, name: Sleeper.NAME[part] || '', rate: Sleeper.RATE[part] || 1, pin, dry: false };
    m.n.copy(nn); m.v.set(0, 0, 0); m.got = 0;
    m.yaw = Math.atan2(dir.x, -dir.z);
    if (skin) {
      if (bites.some((b) => Sleeper.where(b, tmp).distanceTo(m.p) < 0.85)) { m.on.dry = true; pop(m.p, '이미 문 자리', '#fff3dc', 24); }
      else { Sound.bite(); itch *= 0.5; itchAt = rand(...RULE.itch(night)); tip('bite', '쪽쪽! 손이 내려오면 도망쳐요'); if (m.on.rate > 1.5) pop(m.p, `${m.on.name}! 두 배`, '#ff8e96', 28); }
    } else if (kind !== 'room' || !m.on.hide) tip('cloth', kind === 'room' ? '여기는 피가 없어요' : '옷과 이불은 못 뚫어요. 맨살로!');
    perchView();
  }
  // 앉으면 카메라가 옆으로 내려와서, 얼굴과 떨어지는 손이 함께 보이게 해요.
  function perchView() {
    m.on.who = nearest(m.n); const from0 = m.on.pin ? Sleeper.bone((m.on.who.startsWith('hand') ? 'arm' : 'thigh') + m.on.who.slice(-1), V()) : Sleeper.head(V()), root = from0.sub(m.p).normalize(), fwd = facing(m.yaw, 0, V()), a = V().crossVectors(m.n, Math.abs(m.n.y) > 0.9 ? V(1, 0, 0) : UP).normalize(), b = V().crossVectors(m.n, a), from = m.p.clone().addScaledVector(m.n, 0.55);
    let best = -9;
    for (const [out, up, cost] of [[2.3, 1.15, 0], [1.85, 1.8, 0.35], [1.2, 2.3, 0.9]]) for (let i = 0; i < 12; i++) { // 막힌 데가 없는 방향과 높이를 골라요
      const w = (i / 12) * 6.283, c = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)), off = c.clone().multiplyScalar(out).addScaledVector(m.n, up);
      const s = free(from, q1b.copy(m.p).add(off), 0.24) * 3.4 + free(from, q1b.copy(m.p).addScaledVector(off, 1.62), 0.24) * 2.6 - cost - c.dot(fwd) * 0.5 - c.dot(root) * 1.2 + clamp(c.y, -1, 0.3) * 0.9;
      if (s > best) { best = s; eye.off.copy(off); }
    }
  }
  function takeOff() {
    const f = V().copy(eye.off).negate(); f.addScaledVector(m.n, -f.dot(m.n)).normalize();
    const r = V().crossVectors(f, UP).normalize(), go = f.multiplyScalar(0.75).addScaledVector(r, stick.x * 1.5).addScaledVector(UP, -stick.y * 0.5 + 0.12).addScaledVector(m.n, 0.72).normalize();
    // 앞이 막혔으면 옆으로
    if (free(m.p.clone().addScaledVector(m.n, 0.4), m.p.clone().addScaledVector(go, 2.6), 0.1) < 0.7) go.copy(m.n).addScaledVector(r, Math.random() < 0.5 ? 0.8 : -0.8).normalize();
    if (m.got > 2 && m.on.pin) { const b = { ...m.on.pin, size: Math.min(1, m.got / 40) }; bites.push(b); b.spot = Sleeper.spot(b, 0.17 + b.size * 0.2); }
    m.p.addScaledVector(m.n, 0.22); m.v.copy(go).multiplyScalar(RULE.fast * (1 - 0.25 * m.belly / 100)); m.hop = 0.22; m.on = null;
    m.yaw = Math.atan2(go.x, -go.z); m.pitch = Math.asin(clamp(go.y, -0.9, 0.9)) * 0.5;
  }
  let gulp = 0;
  function sit(dt) {
    const o = m.on;
    if (o.pin) Sleeper.where(o.pin, m.p, m.n);
    m.noise = 0;
    if (stick.boost) { takeOff(); return; }
    if (!o.skin || o.dry || awake > 0) return;
    if (m.belly >= 100) { tip('full', '배불러요! 창문으로 돌아가요'); }
    const take = Math.min(100 - m.belly, RULE.suck * o.rate * dt);
    m.belly += take; m.got += take; gulp += take;
    if (gulp > 7) { gulp = 0; Sound.gulp(m.belly / 100); }
    itch += dt / itchAt;
    if (itch >= 1 && !attacks.length) { itch = 0; itchAt = rand(...RULE.itch(night)); swat(RULE.warn(night)); tip('dodge', document.body.dataset.touch === undefined ? '눌러서 도망!' : '단추 눌러서 도망!'); }
  }

  // ---------- 때리기 ----------
  function strike(id, warn, n, off = 0) {
    const p = m.p.clone().addScaledVector(n, off);
    attacks.push({ id, t: 0, warn, p, n: n.clone(), off, phase: 0, close: 0 });
    Sleeper.over[id] = { p, n: attacks[attacks.length - 1].n, w: 0, h: 0 };
  }
  function nearest(n) { // 앉은 팔다리를 빼고, 제일 가까운 손발
    const on = m.on && m.on.bone >= 0 ? Sleeper.BONES[m.on.bone].id : '';
    let best = 99, who = 'handR';
    for (const s of ['R', 'L']) {
      if (!/^(arm|fore|hand|fing)/.test(on) || !on.endsWith(s)) { const root = Sleeper.bone('arm' + s, V()), k = root.distanceTo(m.p) / 6.6 + clamp(-n.dot(tmp.copy(root).sub(m.p).normalize()) - 0.3, 0, 1) * 0.4; if (k < best) { best = k; who = 'hand' + s; } }
      if (m.p.z > 6 && (!/^(thigh|shin|foot)/.test(on) || !on.endsWith(s))) { const k = Sleeper.bone('thigh' + s, V()).distanceTo(m.p) / 8 + 0.12; if (k < best) { best = k; who = 'foot' + s; } }
    }
    return who;
  }
  function swat(warn) {
    if (attacks.length) return;
    const n = m.on ? m.n.clone() : m.p.clone().sub(Sleeper.bone('chest', V())).normalize().add(V(0, 0.4, 0)).normalize();
    strike((m.on && m.on.who) || nearest(n), warn, n); Sound.rustle(); Sound.danger();
  }
  const HAND = (id) => { const s = id.slice(-1); return id.startsWith('hand') ? ['arm' + s, 'fore' + s, 'hand' + s] : ['shin' + s, 'foot' + s]; };
  function fight(dt) {
    for (const a of attacks) {
      const o = Sleeper.over[a.id]; a.t += dt;
      if (a.phase === 0) { // 들어 올려서 따라다녀요
        const k = clamp(a.t / (a.warn * 0.62), 0, 1), e = k * k * (3 - 2 * k);
        o.w = e; o.h = lerp(0.5, 1, e) + Math.sin(a.t * 26) * 0.012;
        if (a.t < a.warn - 0.19) { const f = 1 - Math.exp(-dt * 10); a.p.lerp(tmp.copy(m.p).addScaledVector(a.n, a.off), f); if (m.on && !a.pair) a.n.lerp(m.n, f).normalize(); }
        const far = m.p.distanceTo(a.p); if (far < RULE.palm + 0.25) a.close = 0.36; else a.close -= dt;
        if (a.t > a.warn) { a.phase = 1; a.t = 0; Sound.whoosh(); }
      } else if (a.phase === 1) { // 내리쳐요
        const k = a.t / 0.085; o.h = Math.max(0, 1 - k * k);
        if (k < 1) continue;
        o.h = 0; a.phase = 2; a.t = 0; shake = 1; Sound.slap(); hoop(a.p, a.n, 0.6, 3.6, 0.4, '#ffe9c8', 0.7); burst(a.p, 12, '#fff3dc', 5, 0.07, a.n);
        const skip = HAND(a.id), sd = Sleeper.dist(a.p, skip), hitI = Sleeper.hit.i, bare = !Sleeper.hit.cloth && sd < 0.6;
        const mark = bare && Sleeper.touch(a.p, 1); if (mark && !mark.cloth) Sleeper.spot(mark, -0.8);
        const r = tmp.copy(m.p).sub(a.p), up = r.dot(a.n), side = r.addScaledVector(a.n, -up).length();
        if (m.alive && side < RULE.palm && up < 1.05 && up > -1) { die(a.p, a.n); return; }
        if (a.close > 0 && !a.pair) { dodges++; slow = 0.3; m.belly = Math.min(100, m.belly + 6); const face = bare && hitI === Sleeper.at.head; pop(a.p, face ? '자기 얼굴을!' : '아슬아슬!', '#ffd34d', 46, 1); Sound.close(); if (face) Sleeper.face.peek = 0.5; }
        if (awake <= 0) sleepy = Math.min(1, sleepy + 0.12);
      } else if (a.phase === 2) { if (a.t > 0.3) { a.phase = 3; a.t = 0; } }
      else { o.w = 1 - clamp(a.t / 0.5, 0, 1); o.h = Math.sin(Math.min(1, a.t / 0.5) * 3.1) * 0.35; if (a.t > 0.5) { delete Sleeper.over[a.id]; a.done = 1; } }
    }
    attacks = attacks.filter((a) => !a.done);
  }
  function die(p, n) {
    m.alive = false; m.on = null; mode = 'dead'; endIn = 1.7; slow = 0;
    burst(m.p, 34, '#e0142c', 6 + m.belly * 0.03, 0.1, n);
    splatN.copy(n); splat.position.copy(p).addScaledVector(n, 0.06); splat.quaternion.setFromUnitVectors(Z, n); splat.scale.setScalar(0.42 + m.belly * 0.005);
    pop(p, '찰싹!', '#ff5a64', 76, 1.2); Sound.squash();
  }

  // ---------- 자는 사람 ----------
  function person(dt) {
    const h = Sleeper.head(V()), far = m.p.distanceTo(h), close = clamp(1 - (far - 1.8) / 7.5, 0, 1);
    tmp.copy(m.p).sub(h).normalize(); const right = q1.set(1, 0, 0).applyQuaternion(cam.quaternion);
    Sound.fly(m.noise, close, clamp(tmp.dot(right), -1, 1) * 0.8, !m.on && mode === 'play');
    if (m.belly > 45) tip('home', '배를 채웠으면 창문으로 돌아가요');
    mumble = Math.max(0, mumble - dt);
    if (awake > 0) { hunt(dt); return; }
    snore(dt);
    sleepy = clamp(sleepy + (Math.pow(m.noise, 1.7) * (0.05 + close * close * RULE.loud) - 0.05) * dt, 0, 1);
    if (sleepy > 0.45) tip('noise', '윙 소리에 깨려고 해요. 천천히!');
    swatIn -= dt; // 귓가에서 시끄러우면 자면서도 휘둘러요
    if (close > 0.62 && m.noise > 0.45 && swatIn < 0 && !attacks.length && !m.on) { swatIn = 2.8; swat(RULE.warn(night) + 0.1); }
    if (sleepy > 0.99) {
      awake = RULE.awake; huntIn = 0.9; scene2 = 1.25; lostFor = 0; Room.light(true); Sound.lamp(); say('모기다!!', '#ff5a64', 64); tip(null, '까만 물건 위에 앉아서 숨어요!');
      for (const n in Sleeper.over) delete Sleeper.over[n]; attacks = []; Sleeper.sitUp(); if (m.on && (m.on.pin || m.on.soft)) takeOff();
      m.yaw = Math.atan2(h.x - m.p.x, m.p.z - h.z); m.v.multiplyScalar(0.2);
      return;
    }
    if (rolling > 0) { // 뒤척이기
      rolling -= dt;
      if (rolling <= 0) { if (m.on && (m.on.pin || m.on.soft)) { pop(m.p, '으악', '#fff3dc', 32); takeOff(); sleepy = Math.min(1, sleepy + 0.08); } Sleeper.roll(); Sound.rustle(); rollIn = rand(11, 17); }
    } else if (!Sleeper.moving && !attacks.length && (rollIn -= dt) < 0) { rolling = 1.1; mumble = 1.1; Sound.mumble(); say('으음…'); }
  }
  function snore(dt) { if (rolling > 0) return; snoreIn -= dt; if (snoreIn < 0) { snoreIn = 3.93; if (mode === 'play') { Sound.snore(); say('쿨', '#b9c3ff', 32); } } }
  // 불을 켜고 일어나 앉아요. 가까우면 손뼉, 멀면 슬리퍼.
  function hunt(dt) {
    const hidden = !!(m.on && m.on.hide);
    lostFor = hidden ? lostFor + dt : 0; awake -= dt * (lostFor > 0.4 ? 2.4 : 1);
    if (lostFor > 0.4 && lostFor - dt <= 0.4) say('어디 갔지?');
    huntIn -= dt;
    if (huntIn < 0 && !attacks.length && !shoe && lostFor < 0.4 && !Sleeper.moving) {
      const c = Sleeper.bone('neck', V()), to = m.p.clone().sub(c);
      if (to.length() < 8.6) {
        const side = V().crossVectors(UP, to).normalize(), w = Math.max(0.62, RULE.warn(night) - 0.02); // 사람의 오른쪽(+x)이 어느 쪽인지
        const s = side.x >= 0 ? 1 : -1; strike('handR', w, side.clone().multiplyScalar(s), 0.02); strike('handL', w, side.clone().multiplyScalar(-s), 0.02); attacks[1].pair = attacks[0].twin = 1; attacks[0].pair = 0; huntIn = 0.45;
      } else { // 슬리퍼 던지기
        const from = Sleeper.tip('handR', V()); shoe = { t: 0, wind: 0.45, fly: 0.5, from, to: m.p.clone(), prev: m.p.clone() }; huntIn = 0.7; Sound.rustle();
      }
    }
    if (awake <= 0) { awake = 0; sleepy = 0.25; Room.light(false); Sound.lamp(); Sleeper.lieDown(); for (const n in Sleeper.over) delete Sleeper.over[n]; attacks = []; rollIn = Math.max(rollIn, 6); say('하암…', '#b9c3ff'); }
  }
  function throwShoe(dt) {
    const o = Room.shoe; if (!shoe) return;
    shoe.t += dt;
    if (shoe.t < shoe.wind) { shoe.to.lerp(m.p, 1 - Math.exp(-dt * 12)); Sleeper.tip('handR', shoe.from); o.visible = true; o.position.copy(shoe.from).add(V(0, 0.5, 0)); o.rotation.set(0.4, 0, 0); if (m.p.distanceTo(shoe.to) < 1.6) shoe.close = 1; return; }
    const k = (shoe.t - shoe.wind) / shoe.fly; if (!shoe.gone) { shoe.gone = 1; Sound.whoosh(); }
    if (k < 1) { o.position.lerpVectors(shoe.from, shoe.to, k); o.position.y += Math.sin(k * Math.PI) * 1.1; o.rotation.set(k * 14, k * 6, 0); return; }
    if (!shoe.hit) {
      shoe.hit = 1; shoe.v = V().subVectors(shoe.to, shoe.from).normalize().multiplyScalar(-2); Sound.thump(); shake = 0.6; burst(shoe.to, 8, '#f0a03c', 4, 0.07);
      if (m.alive && m.p.distanceTo(shoe.to) < 1.35) { die(m.p, V().subVectors(shoe.from, shoe.to).normalize()); return; }
      if (m.p.distanceTo(shoe.to) < 3.4) pop(m.p, '슬리퍼를 피했다!', '#ffd34d', 34);
    }
    shoe.v.y -= 22 * dt; o.position.addScaledVector(shoe.v, dt); o.rotation.x += dt * 8;
    if (o.position.y < Room.FLOOR + 0.3) { o.visible = false; shoe = null; }
  }

  // 선풍기: 고개를 돌리며 침대 위로 바람을 보내요
  const windDir = V();
  function wind(p) {
    const f = Room.fan, a = Math.sin(clock * 0.6) * 0.75; f.userData.head.rotation.y = a;
    windDir.set(Math.cos(a), 0.05, -Math.sin(a));
    const r = tmp.copy(p).sub(q1.set(f.position.x, f.position.y + 7, f.position.z)), al = r.dot(windDir), side = r.addScaledVector(windDir, -al).length();
    return al > 0 && al < 24 && side < 2 + al * 0.09 ? 34 * (1 - al / 27) : 0;
  }

  // ---------- 매 순간 ----------
  function update(real) {
    let dt = real; if (slow > 0) { slow -= real; dt = real * 0.25; }
    t += dt; shake = Math.max(0, shake - real * 3.6);
    steer(real);
    Room.update(dt, night >= RULE.fanFrom && mode !== 'title', m.p);
    const f = Sleeper.face; f.mood = sleepy; f.open += ((awake > 0 ? 1 : 0) - f.open) * Math.min(1, dt * 11); f.peek = Math.max(0, lerp(f.peek, sleepy > 0.75 ? 0.32 : 0, Math.min(1, dt * 3)));
    f.jaw = awake > 0 ? 0.25 + Math.abs(Math.sin(t * 9)) * 0.3 * (awake > RULE.awake - 1.2 ? 1 : 0.2) : mumble > 0 ? 0.2 + Math.abs(Math.sin(t * 15)) * 0.4 : 0.12 + f.breath * 0.5;
    Sleeper.look.copy(lostFor > 0.4 ? tmp.set(Math.sin(t * 2.4) * 12, 6, 12) : m.p);
    if (mode === 'play' || mode === 'dead') { fight(dt); throwShoe(dt); }
    Sleeper.update(dt); Bedding.update();
    if (mode === 'title') { Sound.fly(0, 0, 0, false); Sleeper.where(m.on.pin, m.p, m.n); }
    if (mode === 'dead') { Sound.fly(0, 0, 0, false); if ((endIn -= real) < 0) finish('찰싹!', '맞아서 납작해졌어요.'); }
    if (mode === 'clear') { fly(dt); Sound.fly(0.4, 0, 0, true); if ((endIn -= real) < 0) { mode = 'over'; total += bank; next = night + 1; Sound.fly(0, 0, 0, false); card(`${night}일째 밤 성공`, `피 ${Math.round(bank)}을 가져왔어요.\n${next}일째 밤에는 ${RULE.quota(next)}이 필요해요.${next === RULE.fanFrom ? ' 사람이 선풍기를 틀었어요.' : ''}`, '다음 밤'); } }
    if (mode === 'over') Sound.fly(0, 0, 0, false);
    if (mode !== 'play') return;
    clock += dt;
    if (scene2 > 0) { // 일어나는 몸에 파묻히지 않게 살짝 물러나요
      scene2 -= dt; const h = Sleeper.head(tmp).clone(), back = m.p.clone().sub(h), L = back.length(); if (!m.on && L < 7.5) m.p.addScaledVector(back.normalize(), dt * 6); m.p.y = Math.max(m.p.y, 2.2);
      for (let i = 0; i < 4 && !m.on; i++) { const d = dist(m.p); if (d > 0.4) break; normal(m.p, nn); m.p.addScaledVector(nn, Math.min(0.5, 0.42 - d)); }
      Sound.fly(0.1, 0.2, 0, !m.on); return; }
    if (m.on) sit(dt); else fly(dt);
    if (mode === 'play') person(dt);
    if (mode !== 'play') return;
    if (clock > RULE.time - 15 && !soon) { soon = true; tip(null, '곧 아침이에요!'); }
    if (clock > RULE.time) finish('아침이에요', `피가 ${Math.ceil(RULE.quota(night) - bank)} 모자라요.`);
  }

  // ---------- 그리기 ----------
  const want = V(), at = V(), mm = new THREE.Matrix4(), qq = new THREE.Quaternion(), look = V(), bx = V();
  let ringIn = 0, warnGlow = 0;
  function draw(dt) {
    if (mode === 'load') return;
    // 모기 놓기
    const g = Bug.group; g.visible = (m.alive && mode !== 'over') || mode === 'title' || !m.alive; g.scale.y = m.alive ? 1 : 0.16; // 맞으면 납작
    if (!m.alive) { g.position.copy(splat.position); g.quaternion.setFromUnitVectors(UP, splatN); }
    else if (m.on) { look.copy(eye.off).negate(); look.addScaledVector(m.n, -look.dot(m.n)).normalize().applyAxisAngle(m.n, mode === 'title' ? 0 : 0.95); bx.crossVectors(m.n, look); mm.makeBasis(bx, m.n, look); qq.setFromRotationMatrix(mm); g.position.copy(m.p); }
    else { facing(m.yaw, m.pitch * 0.7, look); if (m.hop > 0) look.copy(m.v).normalize(); bx.crossVectors(UP, look).normalize(); const up = V().crossVectors(look, bx).addScaledVector(bx, -stick.x * 0.5).normalize(); bx.crossVectors(up, look).normalize(); mm.makeBasis(bx, up, look); qq.setFromRotationMatrix(mm); g.position.copy(m.p); }
    if (m.alive) g.quaternion.slerp(qq, 1 - Math.exp(-dt * 14));
    Bug.update(dt, { full: m.alive ? m.belly / 100 : 0.1, sit: !!m.on || !m.alive, drink: !!(m.on && m.on.skin && !m.on.dry && m.belly < 100 && mode === 'play'), speed: clamp(m.v.length() / RULE.fast, 0, 1), scare: attacks.some((a) => a.phase < 2) || awake > 0 });

    // 카메라
    let fov = 62, rate = 7;
    if (mode === 'title' || mode === 'load') { const a = Math.sin(t * 0.16) * 0.22, tall = H > W; at.set(tall ? 0 : 1.9, tall ? 1.4 : 2.7, -5.8); want.set(at.x + Math.sin(0.62 + a) * (tall ? 9 : 7.4), tall ? 7.4 : 5.6, at.z + Math.cos(0.62 + a) * (tall ? 9 : 7.4)); fov = tall ? 58 : 46; rate = 60; }
    else if (mode === 'dead' || (mode === 'over' && !m.alive)) { want.copy(splat.position).addScaledVector(eye.off, 1.9); want.y = Math.max(want.y, 1.6); at.copy(splat.position); fov = 58; rate = 3; }
    else if (mode === 'over') { want.set(6, 9, 15); at.set(0, 2, -2); rate = 1.5; }
    else if (mode === 'clear') { want.set(Room.WIN.x - 2, 8, 13); at.copy(m.p); rate = 4; }
    else if (scene2 > 0) { Sleeper.head(at); at.y -= 0.8; look.copy(m.p).sub(at).normalize(); want.copy(m.p).addScaledVector(look, 1.9); want.y += 0.9; want.x = clamp(want.x, -14.5, 14.5); want.z = clamp(want.z, -10.5, 19); want.y = clamp(want.y, 1.5, 15); fov = 66; rate = 9; }
    else if (m.on) {
      const danger = attacks.length ? 1 : 0; // 손이 오면 뒤로 물러나 전체를 보여줘요
      want.copy(m.p).addScaledVector(eye.off, 1 + danger * 0.62); at.copy(m.p).addScaledVector(m.n, 0.35 + danger * Math.min(1.75, eye.p.distanceTo(m.p) * 0.42)); // 모기도 꼭 화면 안에 at.addScaledVector(eye.off, -0.25); fov = 58 + danger * 16; rate = 6.5;
    } else { facing(m.yaw, m.pitch * 0.75, look); want.copy(m.p).addScaledVector(look, -2.5); want.y += 0.8; at.copy(m.p).addScaledVector(look, 3.2); at.y += 0.25; fov = 64 + clamp(m.v.length() / RULE.fast, 0, 1) * 14; rate = 11; }
    if (mode === 'play' || mode === 'dead' || (mode === 'over' && !m.alive)) { const from = m.alive ? tmp.copy(m.p).addScaledVector(m.on ? m.n : UP, 0.35).clone() : splat.position.clone().addScaledVector(splatN, 0.5), k = free(from, want, 0.24); if (k < 1) want.lerpVectors(from, want, Math.max(k, m.on ? 0.42 : 0.16)); }
    const f = 1 - Math.exp(-dt * rate); eye.p.lerp(want, f); eye.at.lerp(at, 1 - Math.exp(-dt * rate * 1.5)); eye.fov += (fov * (W < H ? 1.16 : 1) - eye.fov) * (1 - Math.exp(-dt * 6));
    cam.position.copy(eye.p); const j = calm ? 0 : shake * shake * 0.3; cam.position.add(tmp.set(rand(-j, j), rand(-j, j), rand(-j, j)));
    cam.fov = eye.fov; cam.aspect = W / H;
    // 세로 폰의 제목 화면은 카드 위쪽에 얼굴이 오게
    if (mode === 'title') { if (H > W) cam.setViewOffset(W, H, 0, H * 0.2, W, H); else cam.setViewOffset(W, H, W * 0.02, 0, W, H); } else if (cam.view) cam.clearViewOffset();
    cam.lookAt(eye.at); cam.updateProjectionMatrix(); cam.updateMatrixWorld();

    // 떨어질 자리
    aims.forEach((q, i) => {
      const a = attacks[i], s = !a && i === 0 && shoe && !shoe.hit ? shoe : null; q.g.visible = !!(a && a.phase < 2 && !a.pair) || !!s; if (!q.g.visible) return;
      const k = a ? (a.phase ? 1 : clamp(a.t / a.warn, 0, 1)) : clamp(s.t / (s.wind + s.fly), 0, 1), p = a ? a.p : s.to, n = a && !a.twin ? a.n : tmp.copy(cam.position).sub(p).normalize();
      q.g.position.copy(p).addScaledVector(n, 0.12); q.g.quaternion.setFromUnitVectors(Z, n); q.g.scale.setScalar(RULE.palm * (2.3 - k * 1.3)); q.disc.material.opacity = 0.12 + k * 0.33; q.rim.material.opacity = 0.55 + k * 0.45;
    });
    for (const h of hoops) { if (!h.o.visible) continue; h.age += dt; const k = h.age / h.life; if (k >= 1) { h.o.visible = false; continue; } const e = 1 - (1 - k) * (1 - k); h.o.scale.setScalar(lerp(h.r0, h.r1, e)); h.o.material.opacity = (1 - k) * h.power; if (h.n) h.o.quaternion.setFromUnitVectors(Z, h.n); else h.o.quaternion.copy(cam.quaternion); }
    ringIn -= dt; if (mode === 'play' && !m.on && m.noise > 0.42 && ringIn < 0) { ringIn = 0.2; hoop(m.p, null, 0.3, 0.7 + m.noise * 1.2, 0.45, '#ffd34d', (m.noise - 0.3) * 0.4); }
    splat.visible = !m.alive && (mode === 'dead' || mode === 'over');
    drawBits(dt); drawPops(dt); hud(dt);
    Room.lod(cam); renderer.render(scene, cam);
  }

  const last = {}, put = (id, v) => { if (last[id] !== v) $(id).textContent = last[id] = v; };
  function hud(dt) {
    const min = Math.floor((clock / RULE.time) * 240), time = `${2 + Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`, q = RULE.quota(night);
    Room.setClock(time, soon);
    put('night', `${night}일째 밤 ${time}`);
    $('bank').style.transform = `scaleX(${clamp(bank / q, 0, 1)})`; $('carry').style.transform = `scaleX(${clamp((bank + m.belly) / q, 0, 1)})`; put('bloodNum', `${Math.round(bank)}/${q}`);
    $('wakeBar').style.transform = `scaleX(${awake > 0 ? 1 : sleepy})`; put('wakeText', awake > 0 ? '깼다!' : sleepy > 0.7 ? '뒤척' : sleepy > 0.35 ? '음냐' : '쿨쿨'); $('wake').classList.toggle('up', awake > 0 || sleepy > 0.7);
    put('dash', m.on ? '도망' : '빨리'); $('dash').classList.toggle('flee', attacks.some((a) => a.phase === 0));
    const g = mode === 'play' && attacks.some((a) => a.phase < 2) ? 0.6 : mode === 'play' && m.on && itch > 0.55 ? 0.3 + Math.sin(t * 22) * 0.12 : mode === 'dead' ? 0.8 : 0;
    warnGlow += (g - warnGlow) * Math.min(1, dt * 12); $('edge').style.opacity = warnGlow.toFixed(2);
    // 창문 화살표
    const show = mode === 'play' && !m.on && (m.belly > 30 || (awake > 0)), G = $('guide'); G.style.opacity = show ? 1 : 0;
    if (show) {
      let goal = Room.WINDOW, name = '창문'; if (awake > 0) { goal = Room.HIDE.reduce((a, b) => (a.p.distanceTo(m.p) < b.p.distanceTo(m.p) ? a : b)); name = `숨기: ${goal.name}`; goal = goal.p; }
      put('guideName', name);
      const s = screen(goal); let x = s.x - W / 2, y = s.y - H / 2; if (s.back) { x = -x; y = Math.abs(y) + H * 0.3; }
      const mx = W / 2 - 60, my = H / 2 - (y > 0 ? 132 : 92), k = Math.max(Math.abs(x) / mx, Math.abs(y) / my), off = k > 1 || s.back; if (off) { x /= k; y /= k; }
      G.style.transform = `translate(${W / 2 + x}px, ${H / 2 + y}px)`; G.firstElementChild.style.transform = off ? `rotate(${Math.atan2(y, x) + Math.PI / 2}rad)` : 'rotate(180deg)';
    }
    const K = finger && mode === 'play' ? 0.55 : 0; for (const [id, x, y] of [['ring', finger?.x0, finger?.y0], ['knob', finger?.x, finger?.y]]) { $(id).style.opacity = K; if (K) $(id).style.transform = `translate(${x}px, ${y}px)`; }
  }
  $('guide').lastElementChild.id = 'guideName';

  function resize() {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.6 : 2) * quality); renderer.setSize(W, H, false);
  }
  addEventListener('resize', resize);
  $('go').onclick = () => { const n = next; next = 1; begin(n); };

  // ---------- 불러오기 ----------
  // 사람과 방을 하나씩 빚어요. 한 개 만들 때마다 화면에 숨 쉴 틈을 줘요.
  resize();
  const jobs = [...Sleeper.JOBS, ...Bedding.JOBS, ...Room.JOBS]; let done = 0;
  function build() {
    if (done < jobs.length) { jobs[done++](); $('cardText').textContent = `방을 꾸미고 있어요 ${Math.round((done / (jobs.length + 1)) * 100)}%`; setTimeout(build, 0); return; }
    if (Flesh.pending) { setTimeout(build, 30); return; } // 살결 그림이 다 펼쳐질 때까지
    Sleeper.build(); Bedding.reset(); scene.add(Sleeper.group, Bedding.group, Room.group, Bug.group); Room.bake(renderer, scene, [Sleeper.group, Bedding.group, Bug.group]);
    const head = Sleeper.M[Sleeper.at.head]; // 제목에서는 코 위에 앉아 있어요
    m.on = { pin: Sleeper.touch(V(0, 1.75, -5.72).applyMatrix4(head), 2), skin: true }; eye.off.set(-2, 0.4, -1.4);
    mode = 'title'; document.body.dataset.mode = 'title'; card('나는 모기', '거인이 잠든 사이에 피를 빨아 창문으로 돌아오세요.', '물러 가기', true); document.body.dataset.mode = 'title';
    requestAnimationFrame(frame);
  }
  let prev = 0, frames = 0, spent = 0;
  function frame(now) {
    const raw = (now - prev) / 1000 || 0.016, dt = Math.min(0.045, raw); prev = now;
    if (!Game.hold) {
      update(dt); draw(dt);
      if (raw < 1.5) { frames++; spent += raw; } // 느린 기기에서는 선명도를 낮춰요. 아주 느리면 더 빨리 낮춰요
      if (frames >= 60 || spent > 2.4) { if (spent / frames > 1 / 38 && quality > 0.45) { quality = Math.max(0.42, quality * (spent / frames > 1 / 18 ? 0.62 : 0.82)); if (quality < 0.7 && Room.key.shadow.mapSize.x > 1024) { Room.key.shadow.mapSize.set(1024, 1024); Room.key.shadow.map?.dispose(); Room.key.shadow.map = null; } resize(); } frames = spent = 0; }
    }
    requestAnimationFrame(frame);
  }
  setTimeout(build, 30);

  const Game = {
    hold: false, update, draw, begin, m, stick, eye, RULE,
    set pilot(f) { pilot = f; }, get mode() { return mode; }, get night() { return night; }, get bank() { return bank; }, get next() { return next; }, get attacks() { return attacks; }, get shoe() { return shoe; }, get awake() { return awake; }, get sleepy() { return sleepy; }, set sleepy(v) { sleepy = v; }, get clock() { return clock; }, get bites() { return bites; }, set rollIn(v) { rollIn = v; }, set itch(v) { itch = v; },
    get info() { return renderer.info.render; }, get quality() { return quality; }, dist, near, cam, renderer,
  };
  return Game;
})();
