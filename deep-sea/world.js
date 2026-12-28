// 바다 지형. 숫자 하나(seed)로 늘 똑같은 해구가 만들어져요.

const World = (() => {
  const CELL = 40;
  const COLS = WORLD_W / CELL + 1;
  const ROWS = Math.ceil((BOTTOM * M + 900) / CELL) + 1;
  const CHUNK = 10; // 세로로 몇 칸씩 묶어서 그릴지

  let s = 20260;
  const rnd = () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return ((s ^ (s >>> 15)) >>> 0) / 4294967296;
  };

  // 부드러운 노이즈
  const hash = (x, y) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const u = x - xi, v = y - yi;
    const a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
    const top = hash(xi, yi) * (1 - a) + hash(xi + 1, yi) * a;
    const low = hash(xi, yi + 1) * (1 - a) + hash(xi + 1, yi + 1) * a;
    return top * (1 - b) + low * b;
  }
  const fbm = (x, y) => noise(x, y) * 0.55 + noise(x * 2.1 + 9, y * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 5) * 0.15;

  // 해구의 가운데 길. 여기는 항상 뚫려 있어요.
  const pathX = (y) => WORLD_W / 2 + Math.min(1, y / 1500) * (430 * Math.sin(y / 1750) + 190 * Math.sin(y / 690 + 2));

  // 0보다 크면 바위
  function rock(x, y) {
    if (y < 90) return -1;
    const wide = y < 1200 ? 1150 - y * 0.32 : 766 + 130 * Math.sin(y / 1100);
    const mid = WORLD_W / 2 + (pathX(y) - WORLD_W / 2) * 0.55;
    let d = (Math.abs(x - mid) - wide) / 190 + (fbm(x / 230, y / 230) - 0.5) * 2.6;
    const island = (fbm(x / 330 + 40, y / 210) - 0.585) * 9;
    if (y > 700) d = Math.max(d, island * Math.min(1, (y - 700) / 900));
    const lane = Math.abs(x - pathX(y));
    if (lane < 190) d = Math.min(d, (lane - 150) / 60);
    const floor = (y - BOTTOM * M - 60 + 60 * fbm(x / 160, 3)) / 70;
    d = Math.max(d, floor);
    if (x < CELL * 1.5 || x > WORLD_W - CELL * 1.5) d = Math.max(d, 1);
    return Math.max(-1.5, Math.min(1.5, d));
  }

  const grid = new Float32Array(COLS * ROWS);
  for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) grid[j * COLS + i] = rock(i * CELL, j * CELL);
  const at = (i, j) => grid[Math.min(ROWS - 1, Math.max(0, j)) * COLS + Math.min(COLS - 1, Math.max(0, i))];

  // 부스러기처럼 떠 있는 작은 바위는 지워요.
  {
    const seen = new Uint8Array(COLS * ROWS);
    for (let n = 0; n < grid.length; n++) {
      if (seen[n] || grid[n] <= 0) continue;
      const lump = [n];
      seen[n] = 1;
      for (let q = 0; q < lump.length; q++) {
        const i = lump[q] % COLS;
        for (const m of [lump[q] - COLS, lump[q] + COLS, i ? lump[q] - 1 : -1, i < COLS - 1 ? lump[q] + 1 : -1]) {
          if (m >= 0 && m < grid.length && !seen[m] && grid[m] > 0) { seen[m] = 1; lump.push(m); }
        }
      }
      if (lump.length < 8) for (const m of lump) grid[m] = -0.3;
    }
  }

  // 아무 좌표나 바위인지 물어볼 수 있어요.
  function density(x, y) {
    const gx = x / CELL, gy = y / CELL;
    const i = Math.floor(gx), j = Math.floor(gy);
    const u = gx - i, v = gy - j;
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
  }

  // 바위 안으로 들어간 만큼 밀어낼 방향
  function push(x, y, r) {
    let px = 0, py = 0, hit = false;
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      const d = density(x + Math.cos(a) * r, y + Math.sin(a) * r);
      if (d > 0) {
        px -= Math.cos(a) * d;
        py -= Math.sin(a) * d;
        hit = true;
      }
    }
    const len = Math.hypot(px, py) || 1;
    return hit ? { x: px / len, y: py / len, depth: Math.min(1, len) } : null;
  }

  // 격자를 매끈한 바위 모양으로 바꾸기 (마칭 스퀘어)
  const chunks = [];
  for (let c = 0; c * CHUNK < ROWS - 1; c++) {
    const fill = new Path2D(), edge = new Path2D();
    const segs = [];
    for (let j = c * CHUNK; j < Math.min(ROWS - 1, (c + 1) * CHUNK); j++) {
      let run = -1;
      if (j * CELL >= 120) { // 바다 가장자리 바깥도 바위로 채워요.
        fill.rect(-1600, j * CELL, 1601, CELL);
        fill.rect(WORLD_W - 1, j * CELL, 1600, CELL);
      }
      for (let i = 0; i < COLS; i++) {
        const v = i < COLS - 1 ? [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] : [-1, -1, -1, -1];
        const full = v.every((n) => n > 0);
        if (full && run < 0) run = i;
        if (!full && run >= 0) {
          fill.rect(run * CELL, j * CELL, (i - run) * CELL, CELL);
          run = -1;
        }
        if (full || v.every((n) => n <= 0)) continue;
        const p = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [a * CELL, b * CELL]);
        const poly = [], cut = [];
        for (let k = 0; k < 4; k++) {
          const n = (k + 1) % 4;
          if (v[k] > 0) poly.push(p[k]);
          if (v[k] > 0 !== v[n] > 0) {
            const t = v[k] / (v[k] - v[n]);
            const q = [p[k][0] + (p[n][0] - p[k][0]) * t, p[k][1] + (p[n][1] - p[k][1]) * t];
            poly.push(q);
            cut.push(q);
          }
        }
        poly.forEach((q, k) => (k ? fill.lineTo(...q) : fill.moveTo(...q)));
        fill.closePath();
        for (let k = 0; k + 1 < cut.length; k += 2) {
          edge.moveTo(...cut[k]);
          edge.lineTo(...cut[k + 1]);
          segs.push([...cut[k], ...cut[k + 1]]);
        }
      }
    }
    chunks.push({ fill, edge, segs, top: c * CHUNK * CELL });
  }

  // 시작점에서 헤엄쳐 갈 수 있는 칸 찾기
  const open = new Uint8Array(COLS * ROWS);
  const stack = [[Math.round(COLS / 2), 1]];
  while (stack.length) {
    const [i, j] = stack.pop();
    if (i < 1 || j < 1 || i > COLS - 2 || j > ROWS - 2 || open[j * COLS + i] || at(i, j) > -0.25) continue;
    open[j * COLS + i] = 1;
    stack.push([i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]);
  }
  const reachable = (x, y) => open[Math.round(y / CELL) * COLS + Math.round(x / CELL)] === 1;

  // 보물이 놓일 바닥 찾기
  const floors = [];
  for (let j = 2; j < ROWS - 2; j++) {
    for (let i = 2; i < COLS - 2; i++) {
      if (!open[j * COLS + i] || at(i, j + 1) <= 0) continue;
      const t = at(i, j) / (at(i, j) - at(i, j + 1));
      floors.push({ x: i * CELL, y: (j + t) * CELL });
    }
  }

  function placeTreasures() {
    const list = [];
    const far = (f) => list.every((t) => Math.hypot(t.x - f.x, t.y - f.y) > 110);
    for (const kind of TREASURES) {
      const spots = floors.filter((f) => f.y > kind.from * M && f.y < kind.to * M);
      for (let n = 0, tries = 0; n < kind.count && tries < 400 && spots.length; tries++) {
        const f = spots[Math.floor(rnd() * spots.length)];
        if (!far(f)) continue;
        list.push({ kind, x: f.x, y: f.y - 14, vy: 0 });
        n++;
      }
    }
    const deep = floors.filter((f) => f.y > (BOTTOM - 60) * M);
    const mid = pathX(BOTTOM * M);
    deep.sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid));
    if (deep[0]) list.push({ kind: HEART, x: deep[0].x, y: deep[0].y - 30, vy: 0 });
    return list;
  }

  // 바위에 붙어 사는 것들: 얕은 곳은 해초와 산호, 깊은 곳은 빛나는 관벌레
  const decor = floors.filter(() => rnd() < 0.55).map((f) => ({
    x: f.x + (rnd() - 0.5) * 24, y: f.y + 4, size: 0.6 + rnd() * 0.9, hue: rnd(),
    type: f.y < 230 * M ? (rnd() < 0.6 ? 'kelp' : 'coral') : f.y > 1100 * M ? (rnd() < 0.5 ? 'worm' : 'none') : (rnd() < 0.35 ? 'coral' : 'none'),
  })).filter((d) => d.type !== 'none');

  // 물속 빈 자리 하나 고르기 (생물 배치용)
  function water(from, to) {
    for (let k = 0; k < 300; k++) {
      const x = 200 + rnd() * (WORLD_W - 400), y = (from + rnd() * (to - from)) * M;
      if (reachable(x, y) && density(x, y) < -0.6) return { x, y };
    }
    const y = ((from + to) / 2) * M;
    return { x: pathX(y), y };
  }

  return { COLS, ROWS, open, CELL, CHUNK, chunks, density, push, pathX, reachable, floors, decor, noise, rnd, water, placeTreasures };
})();
