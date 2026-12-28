// 이 게임의 핵심: 수압에 눌려 진짜로 우그러지는 입체 조종석.
// 창 둘레 점 56개를 안쪽으로 밀고, 그 점에 붙은 철판을 구겨요.

const Hull = (() => {
  const N = 56, R = 11;                          // 둘레 점 수, 철판 겹 수
  const BAR = { top: 74, bottom: 88, side: 14 }; // 계기판이 올라가는 자리
  const COIN = 74;                               // 한계 깊이에서 남는 창의 반지름
  const FOV = 60;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = Math.random;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const pts = Array.from({ length: N }, () => ({ dent: 0, want: 0, speed: 0, jag: rand() * 2 - 1, rivet: true }));
  const bump = Array.from({ length: N * R }, () => [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1]);
  let shown = 0, speed = 0, step = 0, extra = 0, shake = 0;
  let cracks = [], chips = [], leaks = [];
  let W = 1, H = 1, F = 1;
  let edge = pts.map(() => ({ x: 0, y: 0, a: 0 })), outer = edge;
  let entry = 0;                                 // 1이면 조종석이 화면 밖으로 벌어져 있어요 (들어가는 장면)

  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(FOV, 1, 0.05, 10);
  const lamp = new THREE.PointLight('#ffeccb', 0.9, 0, 2);
  const sea = new THREE.PointLight('#5fd0e0', 0.5, 0, 2);
  const siren = new THREE.PointLight('#ff2a1a', 0, 0, 2);
  lamp.position.set(-0.22, 0.62, 0.1);
  sea.position.set(0, 0, -1.25);
  siren.position.set(0.5, 0.45, -0.1);
  scene.add(lamp, sea, siren, new THREE.HemisphereLight('#d8e4e4', '#3a2c20', 0.45));

  // ---------- 철판 무늬 ----------
  function plateTexture() {
    const S = 512, c = document.createElement('canvas'), b = document.createElement('canvas');
    c.width = c.height = b.width = b.height = S;
    const g = c.getContext('2d'), h = b.getContext('2d');
    g.fillStyle = '#dfe6df'; g.fillRect(0, 0, S, S);
    h.fillStyle = '#808080'; h.fillRect(0, 0, S, S);
    const both = (f, ink, high) => { g.fillStyle = g.strokeStyle = ink; h.fillStyle = h.strokeStyle = high; f(g); f(h); };
    for (let i = 0; i < 900; i++) { g.fillStyle = i % 2 ? 'rgba(90,70,40,.05)' : 'rgba(255,250,235,.06)'; g.beginPath(); g.ellipse(rand() * S, rand() * S, 4 + rand() * 40, 2 + rand() * 12, rand() * 3, 0, 7); g.fill(); }
    for (let i = 0; i < 26; i++) { // 벗겨진 페인트와 녹
      const x = rand() * S, y = rand() * S, r = 1.5 + rand() * rand() * 15;
      const blob = (q, k) => { q.beginPath(); for (let a = 0; a < 6.3; a += 0.7) q.lineTo(x + Math.cos(a) * r * k * (0.6 + ((a * 7 + i) % 1) * 0.6), y + Math.sin(a) * r * k * (0.6 + ((a * 5 + i) % 1) * 0.6)); q.closePath(); q.fill(); };
      g.fillStyle = 'rgba(122,62,30,.55)'; blob(g, 1.5);
      both((q) => blob(q, 1), '#4a3a32', '#5c5c5c');
      const run = g.createLinearGradient(0, y, 0, y + 70); run.addColorStop(0, 'rgba(120,60,28,.4)'); run.addColorStop(1, 'rgba(120,60,28,0)');
      g.fillStyle = run; g.fillRect(x - r * 0.4, y, r * 0.8, 70);
    }
    for (let i = 0; i < 90; i++) { const x = rand() * S, y = rand() * S, a = rand() * 6.3, l = 8 + rand() * 60; both((q) => { q.lineWidth = 0.6 + (i % 3) * 0.5; q.beginPath(); q.moveTo(x, y); q.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); q.stroke(); }, 'rgba(120,96,66,.4)', '#5a5a5a'); }
    both((q) => q.fillRect(0, 0, S, 5), 'rgba(60,44,30,.8)', '#202020');     // 이음매
    both((q) => q.fillRect(0, 0, 5, S), 'rgba(60,44,30,.8)', '#202020');
    const tex = (cv, srgb) => { const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
    return { map: tex(c, true), bumpMap: tex(b) };
  }

  // 금속에 비칠 작은 방
  function setup(renderer) {
    const room = new THREE.Scene();
    room.background = new THREE.Color('#0c1414');
    const panel = (hex, k, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(hex).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m); };
    panel('#fff0dc', 6, 3, 1.2, -1.5, 4, 1);
    panel('#c4e4e6', 2.4, 5, 5, 0, 0, -5);
    panel('#f2e6d6', 1.2, 2, 4, 5, 0.5, 2);
    panel('#6f8580', 1.2, 6, 3, 0, -4, 1);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromScene(room, 0.03).texture;
    scene.environmentIntensity = 1;
    pm.dispose();
  }

  // ---------- 모양 ----------
  const dyn = (geo, name, n, size) => { const a = new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, a); return a.array; };
  const add = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; scene.add(m); return m; };

  const plateGeo = new THREE.BufferGeometry();
  const platePos = dyn(plateGeo, 'position', (N + 1) * R, 3), plateUv = dyn(plateGeo, 'uv', (N + 1) * R, 2);
  {
    const idx = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < R - 1; j++) {
      const a = i * R + j, b = a + R;
      if ((i + j) % 2) idx.push(a, a + 1, b, b, a + 1, b + 1); else idx.push(a, a + 1, b + 1, a, b + 1, b);
    }
    plateGeo.setIndex(idx);
    plateGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((N + 1) * R * 3), 3));
  }
  const plateMat = new THREE.MeshStandardMaterial({ ...plateTexture(), bumpScale: 1.6, metalness: 0.62, roughness: 0.4, flatShading: true, side: THREE.DoubleSide });
  add(plateGeo, plateMat);

  // 둘레를 따라가는 관 (고무 테두리, 놋쇠 테두리, 구리 배관)
  function tube(mat, sides, order) {
    const geo = new THREE.BufferGeometry();
    const pos = dyn(geo, 'position', (N + 1) * sides, 3), nor = dyn(geo, 'normal', (N + 1) * sides, 3);
    const idx = [];
    for (let i = 0; i < N; i++) for (let k = 0; k < sides; k++) { const a = i * sides + k, b = i * sides + ((k + 1) % sides); idx.push(a, b, a + sides, b, b + sides, a + sides); }
    geo.setIndex(idx);
    add(geo, mat, order);
    return (at, radius) => {
      for (let i = 0; i <= N; i++) {
        const p = at(i % N), q = at((i + 1) % N), o = at((i + N - 1) % N);
        let tx = q[0] - o[0], ty = q[1] - o[1];
        const len = Math.hypot(tx, ty) || 1;
        tx /= len; ty /= len;
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * 6.2832, c = Math.cos(a), s = Math.sin(a), n = (i * sides + k) * 3;
          nor[n] = -ty * c; nor[n + 1] = tx * c; nor[n + 2] = s;
          pos[n] = p[0] + nor[n] * radius; pos[n + 1] = p[1] + nor[n + 1] * radius; pos[n + 2] = p[2] + s * radius;
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    };
  }
  const metal = (color, rough, metalness = 1) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness, side: THREE.DoubleSide });
  const rubber = tube(metal('#0d1211', 0.6, 0), 8);
  const brass = tube(metal('#c08a45', 0.32), 8);
  const pipe = tube(metal('#b5623a', 0.35), 8);
  const pipe2 = tube(metal('#7d8f8b', 0.4), 8);

  const rivets = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6), metal('#b9c7bf', 0.38, 0.85), N * 3);
  rivets.frustumCulled = false;
  scene.add(rivets);

  // 유리 가장자리 그림자
  const shadeGeo = new THREE.BufferGeometry();
  const shadePos = dyn(shadeGeo, 'position', (N + 1) * 2, 3), shadeCol = dyn(shadeGeo, 'color', (N + 1) * 2, 4);
  { const idx = []; for (let i = 0; i < N; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); shadeGeo.setIndex(idx); }
  add(shadeGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), -2);

  const crackGeo = new THREE.BufferGeometry();
  const CR = 2400, crackPos = dyn(crackGeo, 'position', CR, 3);
  add(crackGeo, new THREE.MeshBasicMaterial({ color: '#d8f6ff', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }), -1);

  // 새는 물
  const DROPS = 260, dropGeo = new THREE.BufferGeometry(), dropPos = dyn(dropGeo, 'position', DROPS, 3);
  const drops = Array.from({ length: DROPS }, () => ({ x: 0, y: 0, z: 1, vx: 0, vy: 0, vz: 0, life: 0 }));
  const spray = new THREE.Points(dropGeo, new THREE.PointsMaterial({ color: '#cdeff5', size: 0.007, transparent: true, opacity: 0.75, depthWrite: false }));
  spray.frustumCulled = false;
  spray.renderOrder = 3;
  scene.add(spray);

  // 튀어나온 나사
  const bolt = new THREE.InstancedMesh(Models.bolt(), metal('#c9d4cc', 0.35, 0.9), 12);
  bolt.frustumCulled = false;
  scene.add(bolt);

  // 매달린 문어 인형: 잠수정이 움직이면 흔들려요.
  const charm = Models.charm();
  scene.add(charm);
  const swing = { x: 0, z: 0, vx: 0, vz: 0 };

  // ---------- 찌그러짐 ----------
  function squeeze(depth, limit) {
    const p = depth / limit;
    if (p < 0.1) return 0;
    return p <= 1 ? Math.pow((p - 0.1) / 0.9, 0.92) : 1 + (p - 1) * 7;
  }

  function reset() {
    shown = speed = step = extra = shake = 0;
    cracks = []; chips = []; leaks = [];
    for (const d of drops) d.life = 0;
    for (const p of pts) { p.dent = p.want = p.speed = 0; p.rivet = true; }
  }

  // 우그러지는 순간: 한쪽이 푹 들어가요.
  function crunch(power) {
    const at = Math.floor(rand() * N), wide = 3 + rand() * 5;
    for (let i = 0; i < N; i++) {
      const gap = Math.min(Math.abs(i - at), N - Math.abs(i - at)), p = pts[i];
      p.want *= 0.8;
      if (gap < wide) {
        p.want += power * (1 - gap / wide) * (0.7 + rand() * 0.6);
        p.jag = rand() * 2 - 1;
        for (let j = 2; j < R; j++) bump[i * R + j] = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
      }
      p.want = Math.min(0.3, p.want);
    }
    shake = Math.max(shake, 0.25 + power * 3.2);
    if (pts[at].rivet) {
      pts[at].rivet = false;
      const e = edge[at];
      chips.push({ x: (e.x - W / 2) / F, y: -(e.y - H / 2) / F, z: -0.93, vx: -Math.cos(e.a) * 0.9 + rand() * 0.3, vy: Math.sin(e.a) * 0.9 + 0.4, vz: 0.55, spin: rand() * 6, life: 1.3 });
      if (chips.length > 12) chips.shift();
      if (shown > 0.38 && leaks.length < 7) leaks.push({ at, flow: 0 });
    }
    if (shown > 0.25 && cracks.length < 14) crackAt(at);
  }

  function crackAt(at) {
    const grow = (far, side, turn, n, w) => {
      const line = [[far, side, w]];
      for (let k = 0; k < n; k++) {
        const s = 0.05 + rand() * 0.08;
        turn += (rand() - 0.5) * 0.9;
        far += Math.cos(turn) * s; side += Math.sin(turn) * s;
        line.push([far, side, w * (1 - (k + 1) / n)]);
        if (n > 3 && rand() < 0.35) lines.push(...grow(far, side, turn + (rand() < 0.5 ? 0.8 : -0.8), 3, w * 0.6));
      }
      return [line];
    };
    const lines = [];
    for (let k = 0; k < 2; k++) lines.push(...grow(0, (k - 0.5) * 0.02, (k - 0.5) * 0.8 + (rand() - 0.5) * 0.4, 6, 2.6));
    cracks.push({ at, lines });
  }

  function update(dt, depth, limit) {
    extra = Math.max(0, extra - dt * 0.03);
    const target = squeeze(depth, limit) + extra;
    // 조금씩 눌리다가 한 단계마다 쾅 하고 우그러져요.
    const now = Math.floor(target * 14);
    let banged = 0;
    if (now > step) {
      banged = 0.07 + Math.min(1, target) * 0.09;
      crunch(banged);
    } else if (now < step - 1) {
      cracks.pop();
      leaks.pop();
      for (const p of pts) if (!p.rivet && rand() < 0.3) p.rivet = true;
    }
    if (now > step || now < step - 1) step = now;
    const goal = target * 0.35 + (step / 14) * 0.65;
    const rising = goal > shown;
    speed += ((goal - shown) * (rising ? 90 : 14) - speed * (rising ? 11 : 9)) * dt;
    shown = Math.max(0, shown + speed * dt);
    for (const p of pts) {
      p.speed += ((p.want * Math.min(1, shown * 2) - p.dent) * 240 - p.speed * 15) * dt;
      p.dent += p.speed * dt;
    }
    shake = Math.max(0, shake - dt * 1.1);
    for (const c of chips) { c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; c.vy -= 2.6 * dt; c.spin += dt * 13; c.life -= dt; }
    chips = chips.filter((c) => c.life > 0 && c.z < -0.1);
    leak(dt);
    shape();
    return banged;
  }

  function leak(dt) {
    for (const d of drops) if (d.life > 0) { d.life -= dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.vy -= 2.2 * dt; }
    for (const l of leaks) {
      l.flow += dt * 70;
      const e = edge[l.at], x = (e.x - W / 2) / F, y = -(e.y - H / 2) / F;
      for (const d of drops) {
        if (l.flow < 1) break;
        if (d.life > 0) continue;
        l.flow--;
        const s = 0.5 + rand() * 0.5;
        Object.assign(d, { x: x * 0.94, y: y * 0.94, z: -0.93, vx: -Math.cos(e.a) * s + (rand() - 0.5) * 0.16, vy: Math.sin(e.a) * s + (rand() - 0.5) * 0.16 + 0.1, vz: 0.35 + rand() * 0.25, life: 0.7 + rand() * 0.4 });
      }
      l.flow = Math.min(l.flow, 3);
    }
    drops.forEach((d, i) => { dropPos[i * 3] = d.x; dropPos[i * 3 + 1] = d.y; dropPos[i * 3 + 2] = d.life > 0 ? d.z : 9; });
    dropGeo.attributes.position.needsUpdate = true;
  }

  function shape() {
    const hw = W / 2 - BAR.side, hh = (H - BAR.top - BAR.bottom) / 2;
    const cx = W / 2, cy = BAR.top + hh;
    const open = Math.max(0, 1 - Math.min(1, shown));
    const coin = Math.min(COIN, hh * 0.45) * Math.max(0, 1 - Math.max(0, shown - 1) * 1.25);
    const wide = 1 + entry * entry * 1.3;
    edge = pts.map((p, i) => {
      const [rx, ry] = frame(i / N, hw, hh, Math.min(90, hh * 0.42));
      const a = Math.atan2(ry, rx), ca = Math.cos(a), sa = Math.sin(a);
      const grow = Math.max(0, open - p.dent);
      const x = ca * coin + (rx - ca * coin) * grow, y = sa * coin + (ry - sa * coin) * grow;
      const len = Math.hypot(x, y) || 1;
      const k = (Math.max(0, len + (coin > 4 ? p.jag * Math.min(1, shown * 1.6) * 8 : 0)) / len) * wide;
      return { x: cx + x * k, y: cy + y * k, a };
    });
    outer = pts.map((p, i) => {
      const [rx, ry] = frame(i / N, W * 0.66, H * 0.66 + 40, 60);
      return { x: W / 2 + rx * wide, y: H / 2 + ry * wide };
    });
  }

  // 모서리가 둥근 네모의 둘레를 u(0~1)만큼 돌았을 때의 점
  function frame(u, hw, hh, r) {
    const w = 2 * (hw - r), h = 2 * (hh - r), arc = (Math.PI / 2) * r;
    let d = u * (2 * w + 2 * h + 4 * arc);
    const corners = [[hw - r, r - hh, -Math.PI / 2], [hw - r, hh - r, 0], [r - hw, hh - r, Math.PI / 2], [r - hw, r - hh, Math.PI]];
    const sides = [[r - hw, -hh, 1, 0, w], [hw, r - hh, 0, 1, h], [hw - r, hh, -1, 0, w], [-hw, hh - r, 0, -1, h]];
    for (let k = 0; k < 4; k++) {
      const [x, y, dx, dy, len] = sides[k];
      if (d <= len) return [x + dx * d, y + dy * d];
      d -= len;
      if (d <= arc) { const [px, py, from] = corners[k]; return [px + Math.cos(from + d / r) * r, py + Math.sin(from + d / r) * r]; }
      d -= arc;
    }
    return [r - hw, -hh];
  }

  // ---------- 3D로 옮기기 ----------
  const LIP = [0, 9, 26], FRAC = [0.1, 0.2, 0.31, 0.43, 0.56, 0.7, 0.85, 1];
  // 화면 좌표(px)와 거리(z)를 조종석 공간의 점으로
  const lift = (x, y, z) => [((x - W / 2) / F) * z, (-(y - H / 2) / F) * z, -z];
  // 둘레 i번째에서 바깥으로 s px 떨어진 철판 위의 점
  function on(i, s, out = 0) {
    const e = edge[i], o = outer[i], dx = o.x - e.x, dy = o.y - e.y, L = Math.hypot(dx, dy) || 1;
    return lift(e.x + (dx / L) * s, e.y + (dy / L) * s, 1 - 0.05 - (s / L) * 0.42 - out);
  }

  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3(), eul = new THREE.Euler();
  function place(info) {
    const crush = Math.min(1, shown);
    for (let i = 0; i <= N; i++) {
      const n = i % N, e = edge[n], o = outer[n];
      const dx = o.x - e.x, dy = o.y - e.y, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
      for (let j = 0; j < R; j++) {
        const s = j < 3 ? LIP[j] : LIP[2] + (L - LIP[2]) * FRAC[j - 3];
        const b = bump[n * R + j];
        const k = j < 2 ? 0 : crush * Math.min(1, j / 4), wild = Math.min(1, L / 300);
        const ridge = j % 2 ? 1 : -0.7; // 주름이 겹겹이 접혀요
        const x = e.x + ux * s + (b[0] * 18 - uy * b[1] * 14) * k * wild, y = e.y + uy * s + (b[1] * 18 + ux * b[0] * 14) * k * wild;
        let z = j === 0 ? 1 : 0.95 - (s / L) * 0.42;
        z -= (b[2] * 0.05 + ridge * 0.034) * k + pts[n].dent * 0.35 * Math.sin((s / L) * 3.14);
        const v = lift(x, y, z), at = (i * R + j) * 3;
        platePos[at] = v[0]; platePos[at + 1] = v[1]; platePos[at + 2] = v[2];
        plateUv[(i * R + j) * 2] = (i / N) * 7;
        plateUv[(i * R + j) * 2 + 1] = (L - s) / 330;
      }
    }
    plateGeo.attributes.position.needsUpdate = plateGeo.attributes.uv.needsUpdate = true;

    const px = 1 / F;
    rubber((i) => lift(edge[i].x, edge[i].y, 0.985), 8 * px);
    brass((i) => on(i, 12, 0.005), 6 * px);
    const deep = (i, f, j) => { const e = edge[i], o = outer[i]; const L = Math.hypot(o.x - e.x, o.y - e.y), b = bump[i * R + j]; return on(i, 26 + L * f + b[0] * 14 * crush, 0.045 + b[2] * 0.03 * crush); };
    pipe((i) => deep(i, 0.17, 5), 7 * px);
    pipe2((i) => deep(i, 0.215, 6), 4 * px);

    for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) {
      const e = edge[i], o = outer[i], L = Math.hypot(o.x - e.x, o.y - e.y);
      const p = on(i, k === 0 ? 24 : 26 + L * (k === 1 ? 0.3 : 0.52), 0.004 + crush * 0.02 * k);
      const r = k === 0 && !pts[i].rivet ? 0 : (k === 0 ? 4.6 : 3.8) * px;
      m4.compose(v3.set(p[0], p[1], p[2]), q4.identity(), s3.set(r, r, r * 0.8));
      rivets.setMatrixAt(i * 3 + k, m4);
    }
    rivets.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < 12; i++) {
      const c = chips[i];
      if (c) m4.compose(v3.set(c.x, c.y, c.z), q4.setFromEuler(eul.set(c.spin, c.spin * 0.7, 0)), s3.setScalar(0.011)); else m4.makeScale(0, 0, 0);
      bolt.setMatrixAt(i, m4);
    }
    bolt.instanceMatrix.needsUpdate = true;

    const c = center(), soft = Math.min(56, Math.max(18, 56 * (1 - crush)));
    for (let i = 0; i <= N; i++) {
      const e = edge[i % N], dx = c.x - e.x, dy = c.y - e.y, L = Math.hypot(dx, dy) || 1, s = Math.min(soft, L);
      const a = lift(e.x, e.y, 1.0), b = lift(e.x + (dx / L) * s, e.y + (dy / L) * s, 1.0);
      shadePos.set(a, i * 6); shadePos.set(b, i * 6 + 3);
      shadeCol.set([0, 0.03, 0.05, 0.72], i * 8); shadeCol.set([0, 0.03, 0.05, 0], i * 8 + 4);
    }
    shadeGeo.attributes.position.needsUpdate = shadeGeo.attributes.color.needsUpdate = true;
    drawCracks(c);

    // 흔들리는 인형
    const hang = on(Math.round(N * 0.06), Math.min(40, 30 + crush * 200), 0.09);
    charm.position.set(hang[0], hang[1], hang[2]);
    charm.scale.setScalar(Math.min(1, H / 700) * (1 - crush * 0.35));
    charm.rotation.set(swing.x, 0, swing.z);

    // 조명
    const flick = crush > 0.5 && rand() < 0.04 ? 0.25 : 1;
    lamp.intensity += ((1.0 - crush * 0.5) * flick - lamp.intensity) * (flick < 1 ? 1 : 0.2);
    sea.color.copy(info.water).multiplyScalar(3).lerp(new THREE.Color('#9fd8e0'), 0.25);
    sea.intensity = 0.12 + info.sun * 0.75;
    siren.intensity = info.alarm * (0.5 + 0.5 * Math.sin(info.t * 7)) * 1.6;
    scene.environmentIntensity = 1.0 - crush * 0.5;
  }

  function drawCracks(c) {
    let n = 0;
    for (const k of cracks) {
      const e = edge[k.at], dx = c.x - e.x, dy = c.y - e.y;
      const at = ([far, side]) => [e.x + dx * far - dy * side, e.y + dy * far + dx * side];
      for (const line of k.lines) for (let i = 1; i < line.length && n < CR - 6; i++) {
        const a = at(line[i - 1]), b = at(line[i]), L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const nx = -(b[1] - a[1]) / L / 2, ny = (b[0] - a[0]) / L / 2, w0 = line[i - 1][2] + 0.5, w1 = line[i][2] + 0.5;
        for (const q of [[a[0] + nx * w0, a[1] + ny * w0], [a[0] - nx * w0, a[1] - ny * w0], [b[0] + nx * w1, b[1] + ny * w1], [b[0] + nx * w1, b[1] + ny * w1], [a[0] - nx * w0, a[1] - ny * w0], [b[0] - nx * w1, b[1] - ny * w1]]) crackPos.set(lift(q[0], q[1], 0.999), n++ * 3);
      }
    }
    crackGeo.setDrawRange(0, n);
    crackGeo.attributes.position.needsUpdate = true;
  }

  // 잠수정이 움직인 만큼 인형이 반대로 흔들려요.
  function sway(dt, ax, az) {
    swing.vx += (-swing.x * 30 - swing.vx * 1.6 + az) * dt;
    swing.vz += (-swing.z * 30 - swing.vz * 1.6 + ax) * dt;
    swing.x = clamp(swing.x + swing.vx * dt, -1.1, 1.1);
    swing.z = clamp(swing.z + swing.vz * dt, -1.1, 1.1);
  }

  const center = () => ({ x: W / 2, y: BAR.top + (H - BAR.top - BAR.bottom) / 2 });
  // 이 화면 좌표가 창 안에 보이는지
  function sees(x, y) {
    let inside = false;
    for (let i = 0, j = N - 1; i < N; j = i++) {
      const a = edge[i], b = edge[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  return {
    scene, cam, setup, reset, update, place, sees, sway, squeeze,
    resize(w, h) { W = w; H = h; F = H / 2 / Math.tan((FOV * Math.PI) / 360); cam.aspect = W / H; cam.updateProjectionMatrix(); shape(); },
    hit(power) { extra += power; crunch(0.12); },
    close(amount) { extra += amount; },          // 침몰할 때 창이 천천히 닫혀요
    set entry(v) { entry = v; shape(); },
    get crush() { return shown; },
    get shake() { return calm ? 0 : shake; },
    get center() { return center(); },
    // 창이 차지하는 네모. 바깥쪽 바다는 그리지 않아서 빨라져요.
    get box() { let x0 = W, y0 = H, x1 = 0, y1 = 0; for (const e of edge) { x0 = Math.min(x0, e.x); y0 = Math.min(y0, e.y); x1 = Math.max(x1, e.x); y1 = Math.max(y1, e.y); } return { x0: Math.max(0, x0 - 4), y0: Math.max(0, y0 - 4), x1: Math.min(W, x1 + 4), y1: Math.min(H, y1 + 4) }; },
  };
})();
