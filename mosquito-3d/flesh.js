// 사람의 살. 둥근 덩어리들을 매끈하게 이어 붙인 모양을 식으로 적고, 그 겉면을 삼각형으로 바꿔요.
// 기준 자세: 등을 대고 누워서 머리는 -z, 발은 +z, 앞(배, 얼굴)은 +y. 1칸 = 10cm.
// 같은 식을 충돌 계산에도 써서, 모기는 눈에 보이는 살에 정확히 앉아요.

const Flesh = (() => {
  const { min, max, abs, sqrt, exp, sin, cos, hypot } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const ball = (x, y, z, cx, cy, cz, r) => hypot(x - cx, y - cy, z - cz) - r;
  function cone(x, y, z, a, b, ra, rb) { // 양끝 굵기가 다른 막대
    const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
    const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    return hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
  }
  function egg(x, y, z, cx, cy, cz, rx, ry, rz) {
    x -= cx; y -= cy; z -= cz;
    const k0 = hypot(x / rx, y / ry, z / rz), k1 = hypot(x / (rx * rx), y / (ry * ry), z / (rz * rz));
    return k1 < 1e-6 ? -min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
  }

  // ---------- 관절 ----------
  const S = [1.9, 0.05, -3.15], ad = [0.766, 0, 0.643];            // 어깨, 팔 방향
  const go = (a, d, l) => [a[0] + d[0] * l, a[1] + d[1] * l, a[2] + d[2] * l];
  const E = go(S, ad, 2.9), W = go(E, ad, 2.7), K1 = go(W, ad, 1.25);
  const G = [0.95, -0.05, 2.1], ld = [0.12, 0, 0.9928];
  const KN = go(G, ld, 4.1), AN = go(KN, ld, 3.9);
  const HC = [0, 0.25, -6.25];                                      // 머리 가운데
  // 뼈: a에서 b로, n은 굽히는 쪽 (팔은 손바닥 쪽, 다리는 종아리 쪽)
  const BONES = [
    { id: 'hips', a: [0, 0, 1.6], b: [0, 0, 3], n: [0, 1, 0], up: null },
    { id: 'spine', a: [0, 0, 1.2], b: [0, 0, -1.2], n: [0, 1, 0], up: 'hips' },
    { id: 'chest', a: [0, 0, -1.2], b: [0, 0, -3.7], n: [0, 1, 0], up: 'spine' },
    { id: 'neck', a: [0, 0, -3.7], b: [0, 0.1, -4.8], n: [0, 1, 0], up: 'chest' },
    { id: 'head', a: [0, 0.1, -4.8], b: [0, 0.1, -7], n: [0, 1, 0], up: 'neck' },
    { id: 'jaw', a: [0, 0.2, -6.0], b: [0, 1.4, -5.3], n: [0, 0, 1], up: 'head' },
  ];
  for (const [q, s] of [['R', 1], ['L', -1]]) {
    const f = (p) => [p[0] * s, p[1], p[2]];
    BONES.push(
      { id: 'arm' + q, a: f(S), b: f(E), n: [0, 1, 0], up: 'chest', side: s }, { id: 'fore' + q, a: f(E), b: f(W), n: [0, 1, 0], up: 'arm' + q, side: s },
      { id: 'hand' + q, a: f(W), b: f(K1), n: [0, 1, 0], up: 'fore' + q, side: s }, { id: 'fing' + q, a: f(K1), b: f(go(K1, ad, 1)), n: [0, 1, 0], up: 'hand' + q, side: s },
      { id: 'thigh' + q, a: f(G), b: f(KN), n: [0, -1, 0], up: 'hips', side: s }, { id: 'shin' + q, a: f(KN), b: f(AN), n: [0, -1, 0], up: 'thigh' + q, side: s },
      { id: 'foot' + q, a: f(AN), b: f([AN[0] + 0.1, 1.9, AN[2] + 0.25]), n: [0, 0, 1], up: 'shin' + q, side: s });
  }
  const at = {}; BONES.forEach((b, i) => { at[b.id] = i; });

  // ---------- 덩어리 (뼈마다 하나씩, 기준 자세의 자리로 계산) ----------
  const hl = (x, y, z) => (x - W[0]) * ad[0] + (z - W[2]) * ad[2], hw = (x, y, z) => (x - W[0]) * ad[2] - (z - W[2]) * ad[0];
  const FING = [[0.56, 0.98, 0.205], [0.19, 1.14, 0.215], [-0.19, 1.06, 0.205], [-0.54, 0.8, 0.18]]; // 옆자리, 길이, 굵기
  const TOES = [[-0.42, 1.98, 0.27], [-0.06, 1.98, 0.19], [0.2, 1.88, 0.175], [0.43, 1.74, 0.165], [0.63, 1.58, 0.15]];
  const half = { // 오른쪽(+x) 팔다리. 왼쪽은 거울로
    arm: (x, y, z) => smin(cone(x, y, z, S, E, 0.74, 0.5), egg(x, y, z, S[0] + 1.0, 0.2, S[2] + 0.85, 0.85, 0.66, 0.8), 0.4),
    fore: (x, y, z) => smin(cone(x, y, z, E, W, 0.5, 0.34), ball(x, y, z, E[0] + 0.62, 0.08, E[2] + 0.52, 0.55), 0.5),
    hand(x, y, z) {
      const l = hl(x, y, z), w = hw(x, y, z), n = y - S[1];
      let d = smin(cone(l, w, n, [0.1, 0, 0], [0.5, 0, 0], 0.33, 0.36), hypot(max(abs(l - 0.82) - 0.42, 0), max(abs(w) - 0.5, 0), max(abs(n) - 0.08, 0)) - 0.22, 0.3);
      d = smin(d, egg(l, w, n, 0.55, 0.46, 0.14, 0.52, 0.32, 0.28), 0.18);  // 엄지 두덩
      d = smin(d, egg(l, w, n, 0.62, -0.42, 0.12, 0.55, 0.26, 0.25), 0.18); // 새끼 쪽 두덩
      d = smin(d, cone(l, w, n, [0.45, 0.62, 0.08], [0.95, 1.12, 0.16], 0.26, 0.22), 0.14);
      return smin(d, cone(l, w, n, [0.95, 1.12, 0.16], [1.42, 1.3, 0.14], 0.22, 0.19), 0.06);
    },
    fing(x, y, z) {
      const l = hl(x, y, z), w = hw(x, y, z), n = y - S[1];
      let d = 9;
      FING.forEach(([o, L, r], i) => {
        const e = o * 1.28, a = [1.18 - (i === 3 ? 0.1 : 0), o, 0], m = [a[0] + L * 0.52, (o + e) / 2, 0.02], b = [a[0] + L, e, 0];
        d = smin(d, smin(cone(l, w, n, a, m, r, r * 0.94), cone(l, w, n, m, b, r * 0.97, r * 0.84), 0.05), 0.05);
      });
      return d;
    },
    thigh: (x, y, z) => smin(cone(x, y, z, G, KN, 1.02, 0.68), egg(x, y, z, KN[0], 0.32, KN[2] - 0.05, 0.5, 0.45, 0.6), 0.3),
    shin: (x, y, z) => smin(smin(cone(x, y, z, KN, AN, 0.64, 0.37), egg(x, y, z, KN[0] + 0.12, -0.38, KN[2] + 1.35, 0.62, 0.58, 1.3), 0.4), ball(x, y, z, AN[0] + 0.3, 0, AN[2] - 0.05, 0.2), 0.2),
    foot(x, y, z) { // 발바닥은 +z, 발가락은 +y
      const u = x - AN[0], f = z - AN[2];
      let d = smin(ball(u, y, f, 0, -0.42, 0.12, 0.47), cone(u, y, f, [0, 0, 0.02], [0.06, 1.15, 0.28], 0.42, 0.36), 0.4);
      d = smin(d, egg(u, y, f, 0.08, 1.3, 0.34, 0.66, 0.5, 0.3), 0.35);
      for (const [o, h, r] of TOES) d = smin(d, cone(u, y, f, [o * 0.9 + 0.02, h - 0.42, 0.34], [o + 0.03, h, 0.32], r * 0.85, r), 0.07);
      return d;
    },
  };
  const EYE = [0.56, 0.98, 0.2, 0.4]; // 옆, 앞, 위, 크기 (머리 가운데 기준)
  const MOUTH = [0, 1.3, -0.9];
  function headD(x, y, z) {
    const f = y - HC[1], t = HC[2] - z, u = abs(x);
    let d = smin(egg(x, f, t, 0, -0.12, 0.32, 1.45, 1.5, 1.42), egg(x, f, t, 0, 0.3, -0.72, 1.12, 1.08, 1.0), 0.6);
    d = smin(d, ball(u, f, t, 0.74, 0.78, -0.45, 0.56), 0.4);                 // 볼
    d = smin(d, egg(x, f, t, 0, 1.12, -1.38, 0.42, 0.34, 0.3), 0.35);         // 턱
    d = smin(d, egg(u, f, t, 0.55, 1.12, 0.62, 0.52, 0.24, 0.17), 0.3);       // 눈썹 뼈
    d = smax(d, -ball(u, f, t, EYE[0], EYE[1] + 0.2, EYE[2], EYE[3] - 0.05), 0.12);
    d = smin(d, cone(x, f, t, [0, 1.24, 0.42], [0, 1.72, -0.22], 0.15, 0.31), 0.22); // 코
    d = smin(d, ball(u, f, t, 0.27, 1.5, -0.3, 0.2), 0.1);
    d = smax(d, -egg(u, f, t, 0.14, 1.72, -0.5, 0.085, 0.12, 0.12), 0.05);
    const ml = hypot(x / 1.35, (t - MOUTH[2]) * 1.35);                        // 입술
    d = smin(d, hypot(ml - 0.29, f - 1.36 + x * x * 0.25) - 0.115, 0.12);
    d = smax(d, -egg(x, f, t, 0, 1.35, MOUTH[2], 0.34, 0.75, 0.17), 0.06);
    let e = egg(u - (f + 0.1) * -0.18, f, t, 1.52, -0.16, -0.02, 0.17, 0.42, 0.56); // 귀
    e = smax(e, -egg(u, f, t, 1.72, -0.1, 0.03, 0.16, 0.25, 0.37), 0.1);
    e = smin(e, ball(u, f, t, 1.5, 0.12, -0.12, 0.13), 0.08);
    return smin(d, e, 0.12);
  }
  const body = {
    hips: (x, y, z) => egg(x, y, z, 0, -0.02, 1.75, 1.8, 1.12, 1.25),
    spine: (x, y, z) => egg(x, y, z, 0, 0.26, 0.2, 1.78, 1.32, 1.95),
    chest: (x, y, z) => smin(smin(egg(x, y, z, 0, 0.06, -1.9, 1.98, 1.2, 2.1), cone(abs(x), y, z, [0.4, 0, -3.1], [1.7, 0.02, -3.05], 0.72, 0.68), 0.5), egg(abs(x), y, z, 0.85, 0.75, -2.3, 0.9, 0.5, 0.75), 0.5),
    neck: (x, y, z) => smin(cone(x, y, z, [0, -0.05, -3.5], [0, 0.05, -5.1], 0.72, 0.64), cone(abs(x), y, z, [0.9, -0.2, -3.5], [0.2, -0.15, -4.5], 0.45, 0.5), 0.4),
    head: headD, jaw: headD,
  };
  const parts = BONES.map((b) => (b.side ? ((f, s) => (s > 0 ? f : (x, y, z) => f(-x, y, z)))(half[b.id.slice(0, -1)], b.side) : body[b.id]));

  // ---------- 옷 ----------
  const fold = (x, y, z) => 0.035 * sin(x * 2.1 + z * 3.3 + sin(z * 1.7) * 1.4) + 0.03 * sin(z * 4.6 - x * 1.9 + y * 2.3);
  const SLEEVE = 1.85, LEG = 2.45;
  const along = (x, z, a, d) => (abs(x) - a[0]) * d[0] + (z - a[2]) * d[2];
  const cloth = {
    chest: (x, y, z) => smax(smin(body.chest(x, y, z), body.neck(x, y, z) + 0.12, 0.4) - 0.17 - fold(x, y, z) * 0.6, -4.02 - z + abs(x) * -0.12 - y * 0.22, 0.12),
    spine: (x, y, z) => smax(smin(body.spine(x, y, z), body.hips(x, y, z), 0.6) - 0.22 - fold(x, y, z), z - 1.95 - 0.09 * sin(x * 3 + y * 2), 0.14),
    hips: (x, y, z) => smax(body.hips(x, y, z) - 0.17, 0.9 - z, 0.1),
    arm: (x, y, z) => smax(half.arm(x, y, z) - 0.17 - max(along(x, z, S, ad) - 0.6, 0) * 0.13 - fold(x, y, z) * 0.8, along(x, z, S, ad) - SLEEVE - 0.05 * sin(y * 5), 0.12),
    thigh: (x, y, z) => smax(half.thigh(x, y, z) - 0.15 - max(along(x, z, G, ld) - 0.4, 0) * 0.13 - fold(x, y, z), along(x, z, G, ld) - LEG - 0.05 * sin(y * 4 + x * 3), 0.12),
  };
  const wear = BONES.map((b) => { const k = b.side ? b.id.slice(0, -1) : b.id, f = cloth[k]; return f ? (b.side < 0 ? (x, y, z) => f(-x, y, z) : f) : null; });
  const SHIRT = ['chest', 'spine', 'armR', 'armL'].map((n) => at[n]), SHORTS = ['hips', 'thighR', 'thighL'].map((n) => at[n]);

  // 머리카락: 곱슬 덩어리
  const curls = [];
  for (let i = 0, n = 150; i < n; i++) {
    const t = 1 - (i + 0.5) / n * 1.45, r = sqrt(max(0, 1 - t * t)), a = i * 2.39996, u = cos(a) * r, f = sin(a) * r;
    if (f > 0.05 && t < 0.9 + f * 0.06 - abs(u) * 0.5) continue; // 얼굴
    if (abs(u) > 0.72 && t < 0.2 && f > -0.45) continue;           // 귀
    if (t < -0.32) continue;
    const w = 0.36 + 0.13 * sin(i * 7.3);
    curls.push([u * 1.42, -0.12 + f * 1.47, 0.34 + t * 1.42, w]);
  }
  function hairD(x, y, z) {
    const f = y - HC[1], t = HC[2] - z;
    let d = 9;
    for (const c of curls) { const q = hypot(x - c[0], f - c[1], t - c[2]) - c[3]; if (q < d + 0.1) d = smin(d, q, 0.09); }
    const a = Math.atan2(f, x);
    return d + 0.03 * sin(x * 13 + sin(t * 9)) * sin(f * 13 + a) * sin(t * 12);
  }

  const join = (list, k, src) => { const fs = list.map((i) => src[i]); return (x, y, z) => { let d = fs[0](x, y, z); for (let i = 1; i < fs.length; i++) d = smin(d, fs[i](x, y, z), k); return d; }; };
  const ids = (...n) => n.map((q) => at[q]);

  // ---------- 겉면을 삼각형으로 (surface nets) ----------
  function mesh(f, lo, hi, h) {
    const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / h) + 1), nx = n[0], nxy = n[0] * n[1];
    const val = new Float32Array(nxy * n[2]).fill(9), B = 6, near = B * h * 0.95;
    // 겉면에서 먼 칸은 건너뛰어요
    for (let k = 0; k < n[2]; k += B) for (let j = 0; j < n[1]; j += B) for (let i = 0; i < nx; i += B) {
      const d = f(lo[0] + (i + B / 2) * h, lo[1] + (j + B / 2) * h, lo[2] + (k + B / 2) * h);
      if (abs(d) > near * 1.25) { if (d < 0) for (let c = k; c < min(k + B, n[2]); c++) for (let b = j; b < min(j + B, n[1]); b++) for (let a = i; a < min(i + B, nx); a++) val[a + b * nx + c * nxy] = -9; continue; }
      for (let c = k; c < min(k + B, n[2]); c++) for (let b = j; b < min(j + B, n[1]); b++) for (let a = i; a < min(i + B, nx); a++) val[a + b * nx + c * nxy] = f(lo[0] + a * h, lo[1] + b * h, lo[2] + c * h);
    }
    const id = new Int32Array(val.length).fill(-1), pos = [], tri = [], step = [1, nx, nxy];
    for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const o = i + j * nx + k * nxy;
      let m = 0, sx = 0, sy = 0, sz = 0, c = 0;
      for (let q = 0; q < 8; q++) if (val[o + (q & 1) + ((q >> 1) & 1) * nx + (q >> 2) * nxy] < 0) m |= 1 << q;
      if (m === 0 || m === 255) continue;
      for (let q = 0; q < 8; q++) for (let ax = 0; ax < 3; ax++) {
        if (q & (1 << ax)) continue;
        const r = q | (1 << ax);
        if (((m >> q) & 1) === ((m >> r) & 1)) continue;
        const v0 = val[o + (q & 1) + ((q >> 1) & 1) * nx + (q >> 2) * nxy], v1 = val[o + (r & 1) + ((r >> 1) & 1) * nx + (r >> 2) * nxy], t = v0 / (v0 - v1);
        sx += (q & 1) + (ax === 0 ? t : 0); sy += ((q >> 1) & 1) + (ax === 1 ? t : 0); sz += (q >> 2) + (ax === 2 ? t : 0); c++;
      }
      id[o] = pos.length / 3;
      pos.push(lo[0] + (i + sx / c) * h, lo[1] + (j + sy / c) * h, lo[2] + (k + sz / c) * h);
    }
    for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const o = i + j * nx + k * nxy;
      for (let ax = 0; ax < 3; ax++) {
        const a = val[o] < 0, b = val[o + step[ax]] < 0;
        if (a === b) continue;
        const u = step[(ax + 1) % 3], v = step[(ax + 2) % 3], q = [id[o], id[o - u], id[o - u - v], id[o - v]];
        if (min(...q) < 0) continue;
        if (a) tri.push(q[0], q[1], q[2], q[0], q[2], q[3]); else tri.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    }
    // 겉면에 딱 붙이고, 매끈한 법선을 구해요
    const nor = new Float32Array(pos.length), e = h * 0.35;
    for (let i = 0; i < pos.length; i += 3) {
      for (let pass = 0; pass < 2; pass++) {
        const x = pos[i], y = pos[i + 1], z = pos[i + 2];
        let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e);
        const L = hypot(a, b, c) || 1; a /= L; b /= L; c /= L;
        if (pass) { nor[i] = a; nor[i + 1] = b; nor[i + 2] = c; break; }
        const d = clamp(f(x, y, z), -h * 0.5, h * 0.5) * 0.9;
        pos[i] -= a * d; pos[i + 1] -= b * d; pos[i + 2] -= c * d;
      }
    }
    return { pos: new Float32Array(pos), nor, tri };
  }

  // 가까운 뼈 셋까지 따라 움직이게 무게를 정해요
  const kin = BONES.map((b, i) => { const s = new Set([i]); if (b.up) s.add(at[b.up]); BONES.forEach((c, j) => { if (c.up === b.id) s.add(j); }); return [...s]; });
  function weigh(m, src, soft) {
    const n = m.pos.length / 3, bi = new Uint16Array(n * 4), bw = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const x = m.pos[i * 3], y = m.pos[i * 3 + 1], z = m.pos[i * 3 + 2];
      let best = 9, who = 0;
      const d = src.map((f, j) => { if (!f || j === at.jaw) return 9; const v = f(x, y, z); if (v < best) { best = v; who = j; } return v; });
      const w = kin[who].filter((j) => src[j] && j !== at.jaw).map((j) => [j, exp(-(d[j] - best) * soft)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
      if (who === at.head) { // 턱
        const f = y - HC[1], t = HC[2] - z, q = clamp((MOUTH[2] + 0.03 - t) / 0.12, 0, 1) * clamp((f + 0.1) / 0.9, 0, 1) * clamp((t + 2.1) / 0.5, 0, 1);
        if (q > 0.01) { w.length = min(w.length, 3); const all = w.reduce((s, c) => s + c[1], 0); w.forEach((c) => { c[1] *= 1 - q; }); w.push([at.jaw, q * all]); }
      }
      const sum = w.reduce((s, c) => s + c[1], 0);
      w.forEach((c, j) => { bi[i * 4 + j] = c[0]; bw[i * 4 + j] = c[1] / sum; });
    }
    m.bi = bi; m.bw = bw;
    return m;
  }
  const only = (m, keep) => { const t = []; for (let i = 0; i < m.tri.length; i += 3) if (keep(m.tri[i]) || keep(m.tri[i + 1]) || keep(m.tri[i + 2])) t.push(m.tri[i], m.tri[i + 1], m.tri[i + 2]); m.tri = t; return m; };
  function flip(m) { // 거울
    const p = m.pos.slice(), q = m.nor.slice(), t = m.tri.slice(), b = m.bi.slice();
    for (let i = 0; i < p.length; i += 3) { p[i] = -p[i]; q[i] = -q[i]; }
    for (let i = 0; i < t.length; i += 3) { const a = t[i]; t[i] = t[i + 1]; t[i + 1] = a; }
    for (let i = 0; i < b.length; i++) { const n = BONES[b[i]]; if (n.side) b[i] = at[n.id.slice(0, -1) + (n.side > 0 ? 'L' : 'R')]; }
    return { pos: p, nor: q, tri: t, bi: b, bw: m.bw };
  }

  // 만드는 순서. 하나씩 돌려주면 화면이 멈추지 않아요.
  const limb = ids('armR', 'foreR', 'handR'), leg = ids('hips', 'thighR', 'shinR', 'footR');
  const JOBS = [
    ['skin', () => { const m = mesh(join(limb, 0.35, parts), [2.2, -1, -3.2], [7.3, 1.2, 1.4], 0.115); return pair(weigh(only(m, (i) => hl(m.pos[i * 3], 0, m.pos[i * 3 + 2]) < 0.12), parts, 9)); }],
    ['skin', () => { const m = mesh(join(ids('foreR', 'handR', 'fingR'), 0.12, parts), [5.4, -0.7, -1.4], [9.6, 0.9, 3.3], 0.066); return pair(weigh(only(m, (i) => hl(m.pos[i * 3], 0, m.pos[i * 3 + 2]) > 0.02), parts, 12)); }],
    ['skin', () => { const m = mesh(join(leg, 0.35, parts), [0.2, -1.4, 3.8], [3.2, 1.2, 10.4], 0.135); return pair(weigh(only(m, (i) => m.pos[i * 3 + 2] < AN[2] - 0.35), parts, 8)); }],
    ['skin', () => { const m = mesh(join(ids('shinR', 'footR'), 0.3, parts), [1, -1.1, 9.1], [3.1, 2.5, 11.1], 0.082); return pair(weigh(only(m, (i) => m.pos[i * 3 + 2] > AN[2] - 0.45), parts, 9)); }],
    ['skin', () => [weigh(mesh((x, y, z) => smin(smin(headD(x, y, z), body.neck(x, y, z), 0.25), body.chest(x, y, z) + 0.05, 0.3), [-1.95, -1.6, -8.1], [1.95, 2.45, -2.7], 0.084), parts, 7)]],
    ['hair', () => [weigh(mesh(hairD, [-2.1, -2.2, -8.7], [2.1, 1.9, -5.2], 0.12), BONES.map((b) => (b.id === 'head' ? hairD : null)), 5)]],
    ['shirt', () => [weigh(mesh(join(SHIRT, 0.3, wear), [-4.3, -1.7, -4.4], [4.3, 2, 2.3], 0.135), wear.map((f, i) => (SHIRT.includes(i) ? f : null)), 6)]],
    ['shorts', () => [weigh(mesh(join(SHORTS, 0.25, wear), [-2.9, -1.6, 0.7], [2.9, 1.6, 5.1], 0.14), wear.map((f, i) => (SHORTS.includes(i) ? f : null)), 6)]],
  ];
  function pair(m) { return [m, flip(m)]; }

  return { mesh, BONES, at, parts, wear, JOBS, HC, EYE, MOUTH, SLEEVE, S, E, W, K1, G, KN, AN, ad, ld, smin, half, curls };
})();
if (typeof module !== 'undefined') module.exports = Flesh;
