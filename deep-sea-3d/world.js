// 3D 해구 지형. 숫자 하나(seed)로 늘 똑같은 바다가 만들어져요.
// 1. 공간을 격자로 나눠 칸마다 "바위인 정도"를 계산하고
// 2. 바위와 물의 경계를 따라 면을 붙여서 (서피스 네트) 동굴 모양을 만들어요.

const World = (() => {
  const CELL = 3.2;
  const N = 55;                                   // 가로세로 격자 점 수
  const HALF = ((N - 1) * CELL) / 2;
  const DEEP = BOTTOM / U;                        // 바닥 y = -DEEP
  const NY = Math.ceil((DEEP + 30) / CELL);
  const ROWS = 12;                                // 한 덩어리의 세로 칸 수

  let seed = 20260;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return ((seed ^ (seed >>> 15)) >>> 0) / 4294967296;
  };

  // ---------- 노이즈 ----------
  const perm = new Uint8Array(512), val = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; val[i] = rnd(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = perm[i]; perm[i] = perm[j]; perm[j] = t; }
  for (let i = 0; i < 256; i++) perm[256 + i] = perm[i];
  function noise(x, y, z) {
    const xf = Math.floor(x), yf = Math.floor(y), zf = Math.floor(z);
    let u = x - xf, v = y - yf, w = z - zf;
    u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
    const X = xf & 255, Y = yf & 255, Z = zf & 255;
    const A = perm[X] + Y, B = perm[X + 1] + Y;
    const AA = perm[A & 511] + Z, AB = perm[(A + 1) & 511] + Z, BA = perm[B & 511] + Z, BB = perm[(B + 1) & 511] + Z;
    const g = (n) => val[perm[n & 511]];
    const a = g(AA) + (g(BA) - g(AA)) * u, b = g(AB) + (g(BB) - g(AB)) * u;
    const c = g(AA + 1) + (g(BA + 1) - g(AA + 1)) * u, d = g(AB + 1) + (g(BB + 1) - g(AB + 1)) * u;
    const e = a + (b - a) * v, f = c + (d - c) * v;
    return e + (f - e) * w;
  }
  const fbm = (x, y, z) => noise(x, y, z) * 0.62 + noise(x * 2.3 + 7, y * 2.3, z * 2.3 + 3) * 0.38;

  // 해구를 따라 내려가는 길. 여기는 항상 뚫려 있고 안내등이 달려 있어요.
  function path(y, out = {}) {
    const s = -y, a = Math.min(1, s / 90);
    out.x = a * (17 * Math.sin(s / 71) + 8 * Math.sin(s / 29 + 2));
    out.z = a * (16 * Math.sin(s / 83 + 1) + 8 * Math.sin(s / 25));
    return out;
  }

  // 0보다 크면 바위
  const p0 = {};
  function rock(x, y, z) {
    const s = -y;
    if (s < 7) return -1;
    path(y, p0);
    const shelf = Math.sin(s / 5.2 + noise(x / 30, 4, z / 30) * 7);         // 층층이 튀어나온 턱
    const wide = 41 + 9 * Math.sin(s / 47) + 5 * Math.sin(s / 21 + 1) + shelf * 3.6 + Math.max(0, 40 - s) * 0.35;
    const r = Math.hypot(x - p0.x * 0.55, z - p0.z * 0.55);
    const reef = 14 + 7 * noise(x / 19, 1, z / 19);
    let d = Math.min((r - wide) / 7, (s - reef) / 3);
    if (d < 1.6 && d > -3) d += (fbm(x / 15, y / 11, z / 15) - 0.5) * 3.6;
    if (s > 50) d = Math.max(d, (fbm(x / 21 + 40, y / 11, z / 21) - 0.645) * 13 * Math.min(1, (s - 50) / 90)); // 떠 있는 바위 다리
    const q = Math.hypot(x - p0.x, z - p0.z);
    if (q < 18) d = Math.min(d, (q - 11.5) / 4);
    d = Math.max(d, (s - DEEP - 3 + 5 * noise(x / 13, 9, z / 13)) / 3);
    return Math.max(-1.5, Math.min(1.5, d));
  }

  const grid = new Float32Array(N * N * NY);
  const id = (i, j, k) => (j * N + k) * N + i;    // j가 아래로 내려가는 방향
  const X = (i) => i * CELL - HALF, Y = (j) => -j * CELL;
  const at = (i, j, k) => grid[id(i < 0 ? 0 : i > N - 1 ? N - 1 : i, j < 0 ? 0 : j > NY - 1 ? NY - 1 : j, k < 0 ? 0 : k > N - 1 ? N - 1 : k)];

  function density(x, y, z) {
    const gx = (x + HALF) / CELL, gy = -y / CELL, gz = (z + HALF) / CELL;
    const i = Math.floor(gx), j = Math.floor(gy), k = Math.floor(gz);
    const u = gx - i, v = gy - j, w = gz - k;
    const a = at(i, j, k) * (1 - u) + at(i + 1, j, k) * u, b = at(i, j + 1, k) * (1 - u) + at(i + 1, j + 1, k) * u;
    const c = at(i, j, k + 1) * (1 - u) + at(i + 1, j, k + 1) * u, d = at(i, j + 1, k + 1) * (1 - u) + at(i + 1, j + 1, k + 1) * u;
    return (a * (1 - v) + b * v) * (1 - w) + (c * (1 - v) + d * v) * w;
  }
  // 물 쪽을 가리키는 방향
  function slope(x, y, z, out) {
    const e = 1.6;
    out.set(density(x - e, y, z) - density(x + e, y, z), density(x, y - e, z) - density(x, y + e, z), density(x, y, z - e) - density(x, y, z + e));
    const len = out.length();
    return len > 1e-5 ? out.divideScalar(len) : out.set(0, 1, 0);
  }

  // 공 모양이 바위에 파고들었으면 밀어낼 방향과 깊이
  const DIRS = [];
  for (let n = 0; n < 18; n++) { const y = 1 - (2 * n + 1) / 18, r = Math.sqrt(1 - y * y), a = n * 2.39996; DIRS.push([Math.cos(a) * r, y, Math.sin(a) * r]); }
  function push(p, r, out) {
    out.set(0, 0, 0);
    let deep = 0;
    for (const d of DIRS) {
      const v = density(p.x + d[0] * r, p.y + d[1] * r, p.z + d[2] * r);
      if (v > 0) { out.x -= d[0] * v; out.y -= d[1] * v; out.z -= d[2] * v; deep = Math.max(deep, v); }
    }
    if (deep > 0) out.normalize();
    return deep;
  }

  const open = new Uint8Array(N * N * NY);        // 시작점에서 갈 수 있는 칸
  const floors = [];                              // 물건을 놓을 수 있는 바닥
  const chunks = [];                              // 그릴 덩어리들

  async function build(tell) {
    const rest = () => new Promise((r) => setTimeout(r, 0));
    for (let j = 0; j < NY; j++) {
      for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) grid[id(i, j, k)] = rock(X(i), Y(j), X(k));
      if (j % 16 === 0) { tell(0.05 + (j / NY) * 0.65); await rest(); }
    }
    dust();
    flood();
    tell(0.75);
    await rest();
    mesh();
    tell(0.9);
    await rest();
  }

  // 부스러기처럼 떠 있는 작은 바위는 지워요.
  function dust() {
    const seen = new Uint8Array(grid.length);
    const near = [1, -1, N, -N, N * N, -N * N];
    for (let n = 0; n < grid.length; n++) {
      if (seen[n] || grid[n] <= 0) continue;
      const lump = [n];
      seen[n] = 1;
      for (let q = 0; q < lump.length; q++) for (const o of near) {
        const m = lump[q] + o;
        if (m >= 0 && m < grid.length && !seen[m] && grid[m] > 0) { seen[m] = 1; lump.push(m); }
      }
      if (lump.length < 26) for (const m of lump) grid[m] = -0.3;
    }
  }

  function flood() {
    const stack = [id((N - 1) / 2, 2, (N - 1) / 2)];
    while (stack.length) {
      const n = stack.pop();
      if (open[n] || grid[n] > -0.45) continue;
      const i = n % N, k = Math.floor(n / N) % N, j = Math.floor(n / N / N);
      if (i < 2 || k < 2 || j < 1 || i > N - 3 || k > N - 3 || j > NY - 2) continue;
      open[n] = 1;
      stack.push(n + 1, n - 1, n + N, n - N, n + N * N, n - N * N);
    }
    for (let j = 3; j < NY - 2; j++) for (let k = 3; k < N - 3; k++) for (let i = 3; i < N - 3; i++) {
      const n = id(i, j, k), low = grid[n + N * N];
      if (grid[n] < 0 && low > 0 && (open[n] || open[n - N * N])) {
        const t = grid[n] / (grid[n] - low);
        if (Math.hypot(X(i), X(k)) < 74) floors.push({ x: X(i), y: Y(j + t), z: X(k) });
      }
    }
  }

  // 서피스 네트: 경계가 지나는 칸마다 점 하나, 이웃한 네 점으로 면 하나
  function mesh() {
    const spot = new Int32Array(grid.length).fill(-1);
    const px = [], py = [], pz = [];
    const c = [0, 1, N, N + 1, N * N, N * N + 1, N * N + N, N * N + N + 1];
    const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
    const ox = (q) => q & 1, oz = (q) => (q >> 1) & 1, oy = (q) => q >> 2;
    for (let j = 0; j < NY - 1; j++) for (let k = 0; k < N - 1; k++) for (let i = 0; i < N - 1; i++) {
      const n = id(i, j, k);
      let mask = 0;
      for (let q = 0; q < 8; q++) if (grid[n + c[q]] > 0) mask |= 1 << q;
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (const [a, b] of edges) {
        const va = grid[n + c[a]], vb = grid[n + c[b]];
        if (va > 0 === vb > 0) continue;
        const t = va / (va - vb);
        x += ox(a) + (ox(b) - ox(a)) * t;
        y += oy(a) + (oy(b) - oy(a)) * t;
        z += oz(a) + (oz(b) - oz(a)) * t;
        m++;
      }
      spot[n] = px.length;
      px.push(X(i + x / m));
      py.push(-(j + y / m) * CELL);
      pz.push(X(k + z / m));
    }
    const nrm = new THREE.Vector3();
    const local = new Int32Array(px.length).fill(-1);
    for (let from = 0; from < NY - 1; from += ROWS) {
      const pos = [], nor = [], idx = [], used = [];
      const add = (v) => {
        if (local[v] < 0) {
          local[v] = pos.length / 3;
          used.push(v);
          pos.push(px[v], py[v], pz[v]);
          slope(px[v], py[v], pz[v], nrm);
          nor.push(nrm.x, nrm.y, nrm.z);
        }
        return local[v];
      };
      const quad = (a, b, d, e, flip) => {
        if (a < 0 || b < 0 || d < 0 || e < 0) return;
        const A = add(a), B = add(b), D = add(d), E = add(e);
        if (flip) idx.push(A, D, B, A, E, D); else idx.push(A, B, D, A, D, E);
      };
      for (let j = from; j < Math.min(NY - 1, from + ROWS); j++) for (let k = 0; k < N - 1; k++) for (let i = 0; i < N - 1; i++) {
        const n = id(i, j, k), s = grid[n] > 0;
        if (j && k && grid[n + 1] > 0 !== s) quad(spot[n], spot[n - N], spot[n - N - N * N], spot[n - N * N], !s);
        if (j && i && grid[n + N] > 0 !== s) quad(spot[n], spot[n - N * N], spot[n - 1 - N * N], spot[n - 1], !s);
        if (i && k && grid[n + N * N] > 0 !== s) quad(spot[n], spot[n - 1], spot[n - 1 - N], spot[n - N], !s);
      }
      for (const v of used) local[v] = -1;
      if (!idx.length) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      chunks.push(geo);
    }
  }

  const isOpen = (x, y, z) => {
    const i = Math.round((x + HALF) / CELL), j = Math.round(-y / CELL), k = Math.round((z + HALF) / CELL);
    return i >= 0 && k >= 0 && j >= 0 && i < N && k < N && j < NY && open[id(i, j, k)] === 1;
  };

  function placeTreasures() {
    const list = [];
    const far = (f) => list.every((t) => Math.hypot(t.x - f.x, t.y - f.y, t.z - f.z) > 9);
    for (const kind of TREASURES) {
      const spots = floors.filter((f) => -f.y * U > kind.from && -f.y * U < kind.to);
      for (let n = 0, tries = 0; n < kind.count && tries < 600 && spots.length; tries++) {
        const f = spots[Math.floor(rnd() * spots.length)];
        if (!far(f)) continue;
        list.push({ kind, x: f.x, y: f.y, z: f.z, turn: rnd() * 6.28, vy: 0 });
        n++;
      }
    }
    const end = path(-DEEP);
    const deep = floors.filter((f) => f.y < -DEEP + 16);
    deep.sort((a, b) => Math.hypot(a.x - end.x, a.z - end.z) - Math.hypot(b.x - end.x, b.z - end.z));
    if (deep[0]) list.push({ kind: HEART, x: deep[0].x, y: deep[0].y + 1.4, z: deep[0].z, turn: 0, vy: 0 });
    return list;
  }

  // 물속 빈 자리 하나 고르기 (생물 배치용). from, to는 미터
  function water(from, to, room = 1) {
    for (let n = 0; n < 500; n++) {
      const y = -(from + rnd() * (to - from)) / U, c = path(y);
      const a = rnd() * 6.28, r = 8 + rnd() * 30;
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
      if (isOpen(x, y, z) && density(x, y, z) < -room) return { x, y, z };
    }
    const y = -(from + to) / 2 / U, c = path(y);
    return { x: c.x, y, z: c.z };
  }

  return { N, NY, CELL, HALF, DEEP, chunks, floors, open, id, build, density, slope, push, path, isOpen, noise, rnd, water, placeTreasures };
})();
