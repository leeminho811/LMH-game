// 사람의 몸 자료(person.js)를 풀어서, 면을 잘게 나누고, 화면에 그릴 모양으로 바꿔요.
// 좌표: 1칸 = 10cm. 등을 대고 누워서 머리는 -z, 발은 +z, 얼굴은 +y. R은 +x 쪽이에요.

const Flesh = (() => {
  const LITE = matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 700; // 폰에서는 면을 덜 나눠요
  const bin = atob(PERSON.bin), bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const TYPE = { i16: Int16Array, u16: Uint16Array, u8: Uint8Array, i8: Int8Array };
  const arr = ([o, n, t]) => new TYPE[t](bytes.buffer, o, n);

  // ---------- 풀기 ----------
  function open(name) {
    const p = PERSON.parts[name], n = p.n, pos = Float32Array.from(arr(p.pos), (v) => v / 2500), uv = Float32Array.from(arr(p.uv), (v) => v / 65535);
    const m = { n, pos, f: Array.from(arr(p.f)), u: Array.from(arr(p.u)), uv, morph: {}, bi: p.bi ? arr(p.bi) : null, bw: p.bw ? Float32Array.from(arr(p.bw), (v) => v / 255) : null, ao: p.ao ? Float32Array.from(arr(p.ao), (v) => v / 255) : null, x: p.x ? Float32Array.from(arr(p.x), (v) => v / 1000) : null };
    for (const k in p.m || {}) { const [ji, d] = p.m[k], a = arr(ji), b = arr(d), o = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) for (let c = 0; c < 3; c++) o[a[i] * 3 + c] = b[i * 3 + c] / 10000; m.morph[k] = o; }
    return m;
  }

  // ---------- 면 나누기 (캐트멀-클라크): 각진 곳을 둥글게 ----------
  function smooth(m) {
    const Q = m.f.length / 4, keys = Object.keys(m.morph), C = 3 + keys.length * 3 + 1; // 자리, 표정, 그늘을 한 번에
    const src = new Float32Array(m.n * C);
    for (let i = 0; i < m.n; i++) { for (let c = 0; c < 3; c++) { src[i * C + c] = m.pos[i * 3 + c]; keys.forEach((k, q) => { src[i * C + 3 + q * 3 + c] = m.morph[k][i * 3 + c]; }); } src[i * C + C - 1] = m.ao ? m.ao[i] : 1; }
    const edge = new Map(), eA = [], eB = [], eF = [], ue = new Map(), uvo = Array.from(m.uv), xo = m.x ? Array.from(m.x) : null, U0 = m.uv.length / 2;
    const side = (a, b, f) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let e = edge.get(k); if (e === undefined) { e = eA.length; edge.set(k, e); eA.push(a); eB.push(b); eF.push([f]); } else eF[e].push(f); return e; };
    const uvMid = (a, b) => { const k = a < b ? a * 65536 + b : b * 65536 + a; let e = ue.get(k); if (e === undefined) { e = uvo.length / 2; ue.set(k, e); uvo.push((m.uv[a * 2] + m.uv[b * 2]) / 2, (m.uv[a * 2 + 1] + m.uv[b * 2 + 1]) / 2); if (xo) xo.push((m.x[a] + m.x[b]) / 2); } return e; };
    const faces = [], fE = [];
    for (let i = 0; i < Q; i++) { const s = m.f[i * 4 + 3] === m.f[i * 4 + 2] ? 3 : 4, v = [], e = []; for (let k = 0; k < s; k++) v.push(m.f[i * 4 + k]); for (let k = 0; k < s; k++) e.push(side(v[k], v[(k + 1) % s], i)); faces.push(v); fE.push(e); }
    const E = eA.length, N = m.n + E + Q, out = new Float32Array(N * C), fo = (m.n + E) * C;
    for (let i = 0; i < Q; i++) { const v = faces[i]; for (let c = 0; c < C; c++) { let s = 0; for (const a of v) s += src[a * C + c]; out[fo + i * C + c] = s / v.length; } }
    for (let e = 0; e < E; e++) { const a = eA[e] * C, b = eB[e] * C, f = eF[e], o = (m.n + e) * C; for (let c = 0; c < C; c++) out[o + c] = f.length === 2 ? (src[a + c] + src[b + c] + out[fo + f[0] * C + c] + out[fo + f[1] * C + c]) / 4 : (src[a + c] + src[b + c]) / 2; }
    const cnt = new Uint16Array(m.n), fs = new Float32Array(m.n * C), es = new Float32Array(m.n * C), rim = new Uint8Array(m.n), rs = new Float32Array(m.n * C);
    for (let i = 0; i < Q; i++) for (const a of faces[i]) { cnt[a]++; for (let c = 0; c < C; c++) fs[a * C + c] += out[fo + i * C + c]; }
    const deg = new Uint16Array(m.n);
    for (let e = 0; e < E; e++) { const a = eA[e], b = eB[e], bd = eF[e].length !== 2; deg[a]++; deg[b]++; for (let c = 0; c < C; c++) { const h = (src[a * C + c] + src[b * C + c]) / 2; es[a * C + c] += h; es[b * C + c] += h; } if (bd) { rim[a]++; rim[b]++; for (let c = 0; c < C; c++) { rs[a * C + c] += src[b * C + c]; rs[b * C + c] += src[a * C + c]; } } }
    for (let i = 0; i < m.n; i++) for (let c = 0; c < C; c++) { const o = i * C + c, n = cnt[i]; out[o] = rim[i] ? (rim[i] === 2 ? (rs[o] + 6 * src[o]) / 8 : src[o]) : n ? (fs[o] / n + (2 * es[o]) / deg[i] + (n - 3) * src[o]) / n : src[o]; }
    // 뼈 무게는 그냥 평균
    const bi = m.bi && new Uint8Array(N * 4), bw = m.bw && new Float32Array(N * 4);
    if (bi) {
      const mix = (o, list) => { const t = new Map(); for (const a of list) for (let k = 0; k < 4; k++) { const w = m.bw[a * 4 + k]; if (w > 0) t.set(m.bi[a * 4 + k], (t.get(m.bi[a * 4 + k]) || 0) + w); } const s = [...t].sort((p, q) => q[1] - p[1]).slice(0, 4), sum = s.reduce((p, q) => p + q[1], 0); s.forEach(([b, w], k) => { bi[o * 4 + k] = b; bw[o * 4 + k] = w / sum; }); };
      for (let i = 0; i < m.n; i++) for (let k = 0; k < 4; k++) { bi[i * 4 + k] = m.bi[i * 4 + k]; bw[i * 4 + k] = m.bw[i * 4 + k]; }
      for (let e = 0; e < E; e++) mix(m.n + e, [eA[e], eB[e]]);
      for (let i = 0; i < Q; i++) mix(m.n + E + i, faces[i]);
    }
    const f = [], u = [];
    for (let i = 0; i < Q; i++) {
      const v = faces[i], s = v.length, U = m.u.slice(i * 4, i * 4 + s), mid = U.map((a, k) => uvMid(a, U[(k + 1) % s])), uc = uvo.length / 2;
      let ux = 0, uy = 0, xx = 0; for (const a of U) { ux += m.uv[a * 2]; uy += m.uv[a * 2 + 1]; if (xo) xx += m.x[a]; } uvo.push(ux / s, uy / s); if (xo) xo.push(xx / s);
      for (let k = 0; k < s; k++) { const p = (k + s - 1) % s; f.push(v[k], m.n + fE[i][k], m.n + E + i, m.n + fE[i][p]); u.push(U[k], mid[k], uc, mid[p]); }
    }
    void U0;
    const o = { n: N, pos: new Float32Array(N * 3), f, u, uv: Float32Array.from(uvo), morph: {}, bi, bw, ao: new Float32Array(N), x: xo && Float32Array.from(xo) };
    keys.forEach((k) => { o.morph[k] = new Float32Array(N * 3); });
    for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) { o.pos[i * 3 + c] = out[i * C + c]; keys.forEach((k, q) => { o.morph[k][i * 3 + c] = out[i * C + 3 + q * 3 + c]; }); } o.ao[i] = out[i * C + C - 1]; }
    return o;
  }

  function normals(pos, f) {
    const n = new Float32Array(pos.length);
    for (let i = 0; i < f.length; i += 4) { // 대각선 두 개의 곱 = 네모의 방향
      const a = f[i] * 3, b = f[i + 1] * 3, c = f[i + 2] * 3, d = f[i + 3] * 3, t = c === d;
      const x1 = pos[c] - pos[a], y1 = pos[c + 1] - pos[a + 1], z1 = pos[c + 2] - pos[a + 2], q = t ? a : d, x2 = t ? pos[b] - pos[a] : pos[d] - pos[b], y2 = t ? pos[b + 1] - pos[a + 1] : pos[d + 1] - pos[b + 1], z2 = t ? pos[b + 2] - pos[a + 2] : pos[d + 2] - pos[b + 2], s = t ? -1 : 1;
      void q;
      const nx = s * (y1 * z2 - z1 * y2), ny = s * (z1 * x2 - x1 * z2), nz = s * (x1 * y2 - y1 * x2);
      for (const v of t ? [a, b, c] : [a, b, c, d]) { n[v] += nx; n[v + 1] += ny; n[v + 2] += nz; }
    }
    for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; }
    return n;
  }

  // 화면용 모양. pick으로 면을 골라 여러 조각으로 나눌 수 있어요.
  function geometry(m, pick, withMorph = true) {
    const nor = m.nor || (m.nor = normals(m.pos, m.f)), seen = new Map(), P = [], U = [], idx = [];
    const vert = (p, u) => { const k = p * 262144 + u; let i = seen.get(k); if (i === undefined) { i = P.length; seen.set(k, i); P.push(p); U.push(u); } return i; };
    for (let i = 0; i < m.f.length; i += 4) {
      if (pick && !pick(m.f[i], m.f[i + 1], m.f[i + 2], m.f[i + 3])) continue;
      const a = vert(m.f[i], m.u[i]), b = vert(m.f[i + 1], m.u[i + 1]), c = vert(m.f[i + 2], m.u[i + 2]); idx.push(a, b, c);
      if (m.f[i + 3] !== m.f[i + 2]) idx.push(a, c, vert(m.f[i + 3], m.u[i + 3]));
    }
    const g = new THREE.BufferGeometry(), take = (src, s, from = P) => { const o = new Float32Array(from.length * s); for (let i = 0; i < from.length; i++) for (let c = 0; c < s; c++) o[i * s + c] = src[from[i] * s + c]; return new THREE.BufferAttribute(o, s); };
    g.setAttribute('position', take(m.pos, 3)); g.setAttribute('normal', take(nor, 3)); g.setAttribute('uv', take(m.uv, 2, U));
    if (m.bi) { const b = new Uint8Array(P.length * 4); P.forEach((p, i) => { for (let c = 0; c < 4; c++) b[i * 4 + c] = m.bi[p * 4 + c]; }); g.setAttribute('skinIndex', new THREE.BufferAttribute(b, 4)); g.setAttribute('skinWeight', take(m.bw, 4)); }
    g.setAttribute('shade', m.ao ? take(m.ao, 1) : new THREE.BufferAttribute(new Float32Array(P.length).fill(1), 1));
    if (m.x) g.setAttribute('stripe', take(m.x, 1, U));
    const keys = Object.keys(m.morph);
    if (withMorph && keys.length) {
      g.morphTargetsRelative = true; g.morphAttributes.position = []; g.morphAttributes.normal = [];
      for (const k of keys) { const moved = m.pos.map((v, i) => v + m.morph[k][i]), n2 = normals(moved, m.f).map((v, i) => v - nor[i]); g.morphAttributes.position.push(take(m.morph[k], 3)); g.morphAttributes.normal.push(take(n2, 3)); }
      g.userData.keys = keys;
    }
    g.setIndex(idx); g.userData.src = P;
    return g;
  }

  // ---------- 그림 ----------
  function picture(name, srgb = true) {
    const b = atob(PERSON.tex[name]), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    const t = new THREE.Texture(), img = new Image(); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8;
    img.onload = () => { t.image = img; t.needsUpdate = true; pending--; }; img.onerror = () => { pending--; }; pending++;
    img.src = `data:image/webp;base64,${PERSON.tex[name]}`; void a;
    return t;
  }
  let pending = 0;

  // ---------- 살까지의 거리 (모기가 부딪히고 앉는 데 써요) ----------
  const grids = {};
  for (const id in PERSON.grids) { const g = PERSON.grids[id]; grids[id] = { lo: g.lo, n: g.n, h: g.h, skin: arr(g.skin), cloth: g.cloth ? arr(g.cloth) : null, hi: g.lo.map((v, i) => v + (g.n[i] - 1) * g.h) }; }
  const res = { skin: 0, cloth: 0 };
  function field(g, x, y, z) {
    const cx = Math.min(Math.max(x, g.lo[0]), g.hi[0]), cy = Math.min(Math.max(y, g.lo[1]), g.hi[1]), cz = Math.min(Math.max(z, g.lo[2]), g.hi[2]);
    const out = Math.hypot(x - cx, y - cy, z - cz), fx = (cx - g.lo[0]) / g.h, fy = (cy - g.lo[1]) / g.h, fz = (cz - g.lo[2]) / g.h;
    const i = Math.min(fx | 0, g.n[0] - 2), j = Math.min(fy | 0, g.n[1] - 2), k = Math.min(fz | 0, g.n[2] - 2), a = fx - i, b = fy - j, c = fz - k, s1 = g.n[2], s0 = g.n[1] * s1, o = i * s0 + j * s1 + k;
    const mix = (q) => (((q[o] * (1 - c) + q[o + 1] * c) * (1 - b) + (q[o + s1] * (1 - c) + q[o + s1 + 1] * c) * b) * (1 - a) + ((q[o + s0] * (1 - c) + q[o + s0 + 1] * c) * (1 - b) + (q[o + s0 + s1] * (1 - c) + q[o + s0 + s1 + 1] * c) * b) * a) / 100;
    res.skin = mix(g.skin); res.cloth = g.cloth ? mix(g.cloth) : 9;
    if (out > 0) { res.skin = Math.max(out, res.skin * 0.6 + out * 0.8); res.cloth = g.cloth ? Math.max(out, res.cloth * 0.6 + out * 0.8) : 9; }
    return res;
  }

  return { LITE, open, smooth, normals, geometry, picture, grids, field, get pending() { return pending; }, J: PERSON.joints, B: PERSON.bones };
})();
