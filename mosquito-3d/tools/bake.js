// 이불과 베개를 미리 계산해서 bed.js로 저장해요.  쓰는 법: node tools/bake.js  (playwright 필요, 1분쯤)
// 천을 점과 끈으로 만들고(PBD), 몸 위에 떨어뜨려서 자연스럽게 흘러내린 모양을 자세마다 하나씩 얻어요.
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), ROOT = path.join(__dirname, '..');
const only = [0, 1, 2, 3, 4];

function sim(q) { // 브라우저 안에서 돌아요
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), { abs, max, min, hypot, sin, cos, sqrt, PI, ceil } = Math;
  Sleeper.reset(q % 4); Sleeper.face.breath = 0.5; if (q === 4) { Sleeper.sitUp(); for (let i = 0; i < 40; i++) Sleeper.update(0.05); }
  const FLOOR = -4.6;
  const box = (x, y, z, c, h, r) => { const a = abs(x - c[0]) - h[0] + r, b = abs(y - c[1]) - h[1] + r, d = abs(z - c[2]) - h[2] + r; return hypot(max(a, 0), max(b, 0), max(d, 0)) + min(max(a, b, d), 0) - r; };
  const bed = (x, y, z) => min(y - FLOOR, box(x, y, z, [0, -1.05, 1.2], [6.7, 1.05, 11], 0.42), box(x, y, z, [0, -2.75, 1.2], [7.1, 0.85, 11.4], 0.25), box(x, y, z, [0, 0.4, -10.8], [7.3, 5.2, 0.5], 0.1));
  const pt = V(), grad = V(), UP = V(0, 1, 0);
  function push(P, i, thick, extra, hold) { // 몸과 침대 밖으로 밀어내기
    const x = P[i], y = P[i + 1], z = P[i + 2];
    let hit = 0;
    for (const f of extra) { const d = f(x, y, z); if (d >= thick) continue; const e = 0.03; grad.set(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z), f(x, y, z + e) - f(x, y, z - e)).normalize(); if (d < 0 && f.up) grad.multiplyScalar(0.3).add(UP).normalize(); const k = min(thick - d, f.up && d < 0 ? 0.6 : 0.25); P[i] += grad.x * k; P[i + 1] += grad.y * k; P[i + 2] += grad.z * k; hit = 1; }
    void hold; return hit;
  }
  const noArms = q === 4 ? ['armR', 'foreR', 'handR', 'armL', 'foreL', 'handL'] : null, body = (x, y, z) => Sleeper.dist(pt.set(x, y, z), noArms); // 앉을 때 이불은 무릎에만
  function solve(n, links, P, { steps, thick, extra, self, tick, damp = 0.985, iter = 14, grav = 9, slip = 0.35 }) {
    const O = P.slice(), W = P.slice(), dt = 1 / 60;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < n * 3; i++) { W[i] = P[i]; const v = (P[i] - O[i]) * damp; O[i] = P[i]; P[i] += max(-0.14, min(0.14, v)) - (i % 3 === 1 ? grav * dt * dt : 0); }
      if (tick) tick(P, s);
      for (let k = 0; k < iter; k++) for (let c = s % 2 ? links.length - 1 : 0; c >= 0 && c < links.length; c += s % 2 ? -1 : 1) {
        const [a, b, L, w, only1] = links[c], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = sqrt(x * x + y * y + z * z) || 1e-6; if (only1 && d > L) continue; const m = ((d - L) / d) * 0.5 * w;
        P[a] += x * m; P[a + 1] += y * m; P[a + 2] += z * m; P[b] -= x * m; P[b + 1] -= y * m; P[b + 2] -= z * m;
      }
      if (self && s % 2 === 0) { // 천끼리 안 겹치게
        const H = new Map(), g = self, key = (a, b, c) => (a + 200) * 160000 + (b + 200) * 400 + c + 200;
        for (let i = 0; i < n; i++) { const k = key(Math.floor(P[i * 3] / g), Math.floor(P[i * 3 + 1] / g), Math.floor(P[i * 3 + 2] / g)); let l = H.get(k); if (!l) H.set(k, (l = [])); l.push(i); }
        for (let i = 0; i < n; i++) { const a = Math.floor(P[i * 3] / g), b = Math.floor(P[i * 3 + 1] / g), c = Math.floor(P[i * 3 + 2] / g); for (let p = -1; p < 2; p++) for (let r = -1; r < 2; r++) for (let t = -1; t < 2; t++) { const l = H.get(key(a + p, b + r, c + t)); if (l) for (const j of l) if (j > i) { const x = P[j * 3] - P[i * 3], y = P[j * 3 + 1] - P[i * 3 + 1], z = P[j * 3 + 2] - P[i * 3 + 2], d = hypot(x, y, z); if (d > g || d < 1e-5) continue; const m = ((g - d) / d) * 0.45; P[i * 3] -= x * m; P[i * 3 + 1] -= y * m; P[i * 3 + 2] -= z * m; P[j * 3] += x * m; P[j * 3 + 1] += y * m; P[j * 3 + 2] += z * m; } } }
      }
      for (let i = 0; i < n; i++) if (push(P, i * 3, thick, extra)) { for (let c = 0; c < 3; c++) { P[i * 3 + c] += (W[i * 3 + c] - P[i * 3 + c]) * slip; O[i * 3 + c] = P[i * 3 + c]; } push(P, i * 3, thick, extra); } // 비비면 멈춰요
    }
    return P;
  }
  const rnd = Tex.seed(5 + q), out = {};
  { // ---------- 베개: 앞뒤 두 장을 꿰매고 바람을 넣어요 ----------
    const nu = 37, nv = 25, W = 7.0, D = 4.6, C = [0, 0.75, -7.25], id = [], P = []; let n = 0;
    for (let f = 0; f < 2; f++) { id[f] = []; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const rim = !i || !j || i === nu - 1 || j === nv - 1; if (f && rim) { id[f].push(id[0][j * nu + i]); continue; } id[f].push(n++); const u = i / (nu - 1) - 0.5, v = j / (nv - 1) - 0.5; P.push(C[0] + u * W * 0.97, C[1] + 2.6 + (f ? -0.3 : 0.3) * (rim ? 0 : 1) + rnd() * 0.02, C[2] + v * D * 0.97); } }
    const links = [], lk = (a, b, w, o) => links.push([a * 3, b * 3, 0, w, o]), du = W / (nu - 1), dv = D / (nv - 1), add = (f, i, j, k, l, w, o) => { if (k < 0 || l < 0 || k >= nu || l >= nv) return; lk(id[f][j * nu + i], id[f][l * nu + k], w, o); links[links.length - 1][2] = hypot((k - i) * du, (l - j) * dv); };
    for (let f = 0; f < 2; f++) for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { add(f, i, j, i + 1, j, 1); add(f, i, j, i, j + 1, 1); add(f, i, j, i + 1, j + 1, 0.55); add(f, i, j, i + 1, j - 1, 0.55); add(f, i, j, i + 2, j, 0.12, 1); add(f, i, j, i, j + 2, 0.12, 1); }
    const quads = []; for (let f = 0; f < 2; f++) for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = id[f][j * nu + i], b = id[f][j * nu + i + 1], c = id[f][(j + 1) * nu + i + 1], d = id[f][(j + 1) * nu + i]; quads.push(f ? [a, b, c, d] : [d, c, b, a]); }
    const vol = (P) => { let v = 0; for (const [a, b, c, d] of quads) for (const [p, r, s] of [[a, b, c], [a, c, d]]) { const x = p * 3, y = r * 3, z = s * 3; v += (P[x] * (P[y + 1] * P[z + 2] - P[y + 2] * P[z + 1]) - P[x + 1] * (P[y] * P[z + 2] - P[y + 2] * P[z]) + P[x + 2] * (P[y] * P[z + 1] - P[y + 1] * P[z])) / 6; } return v; };
    const V0 = 25, sg = Math.sign(vol(P));
    const lift = q === 4 ? 0 : 1; // 베개를 머리 밑으로 밀어 넣어요: 처음엔 머리를 무시하다가 차츰
    const blow = (P, s) => { const k = max(0, min(1.6, 0.35 + (V0 - vol(P) * sg) / V0 * 4)) * 0.062 * sg; for (const [a, b, c, d] of quads) { const A = a * 3, B = b * 3, E = c * 3, F = d * 3, x1 = P[E] - P[A], y1 = P[E + 1] - P[A + 1], z1 = P[E + 2] - P[A + 2], x2 = P[F] - P[B], y2 = P[F + 1] - P[B + 1], z2 = P[F + 2] - P[B + 2], nx = (y1 * z2 - z1 * y2) * k, ny = (z1 * x2 - x1 * z2) * k, nz = (x1 * y2 - y1 * x2) * k; for (const v of [A, B, E, F]) { P[v] += nx; P[v + 1] += ny; P[v + 2] += nz; } } void s; };
    let head = 3.2; const lowered = (x, y, z) => (lift ? body(x, y - head, z) : 9);
    solve(n, links, P, { steps: 260, thick: 0.05, extra: [bed, (x, y, z) => (y < 4 ? lowered(x, y, z) : 9)], tick: (P, s) => { blow(P, s); head = max(0, 3.2 - max(0, s - 60) * 0.018); }, iter: 10, grav: 14, slip: 0.5 });
    solve(n, links, P, { steps: 220, thick: 0.05, extra: [bed, lowered], tick: (P, s) => { blow(P, s); head = 0; }, iter: 14, grav: 14, damp: 0.96, slip: 0.6 });
    out.pillow = { n, nu, nv, id, P, vol: vol(P) * sg };
  }
  { // ---------- 이불 ----------
    const nx = 53, nz = 45, W = 13.2, D = 11.2, [cx, cz, an, sx, sz] = Sleeper.now.quilt, n = nx * nz, P = [], dx = W / (nx - 1), dz = D / (nz - 1);
    const wob = Tex.value(5, rnd), wave = (s) => (s < 1 ? sqrt(1 / (s * s) - 1) : 0); // 덜 펴진 만큼 물결로 접어요
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const u = (i / (nx - 1) - 0.5) * W * sx, v = (j / (nz - 1) - 0.5) * D * sz, w = wob(i / nx, j / nz), y = 5.2 + sin(v * 4.2 + w * 5 + u * 0.35) * wave(sz) * 0.26 + sin(u * 2 + w * 4) * wave(sx) * 0.4 + rnd() * 0.03; P.push(cx + u * cos(an) + v * sin(an) + (w - 0.5) * 0.7, y, cz - u * sin(an) + v * cos(an) + (wob(j / nz + 0.4, i / nx) - 0.5) * 0.7); }
    const links = [], add = (i, j, k, l, w, o) => { if (k < 0 || l < 0 || k >= nx || l >= nz) return; links.push([(j * nx + i) * 3, (l * nx + k) * 3, hypot((k - i) * dx, (l - j) * dz), w, o]); };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { add(i, j, i + 1, j, 1); add(i, j, i, j + 1, 1); add(i, j, i + 1, j + 1, 0.4); add(i, j, i + 1, j - 1, 0.4); add(i, j, i + 2, j, 0.3, 1); add(i, j, i, j + 2, 0.3, 1); add(i, j, i + 4, j, 0.05, 1); add(i, j, i, j + 4, 0.05, 1); }
    // 발가락은 천보다 가늘어서 뚫고 나오니까, 발마다 양말 같은 덩어리를 씌워요
    const sock = ['R', 'L'].map((t) => { const a = Sleeper.bone('toe' + t, V()), b = Sleeper.tip('toe' + t, V()), h = Sleeper.bone('foot' + t, V()); b.addScaledVector(b.clone().sub(a).normalize(), 0.12); return [h, a, b]; });
    const rod = (x, y, z, a, b, r) => { const p = pt.set(x, y, z).sub(a), d = b.clone().sub(a), k = max(0, min(1, p.dot(d) / d.lengthSq())); return p.addScaledVector(d, -k).length() - r; };
    const feel = (x, y, z) => { if (z < -6 || y < -0.5 || y > 6) return 9; let d = body(x, y, z); if (z > 4) for (const [h, a, b] of sock) d = min(d, rod(x, y, z, a, b, 0.42), rod(x, y, z, h, a, 0.4)); return d; }; feel.up = 1; // 파묻힌 천은 위로 꺼내요
    solve(n, links, P, { steps: 260, thick: 0.17, extra: [bed, feel], self: 0.24, iter: 8, grav: 10, damp: 0.98, slip: 0.8 });
    solve(n, links, P, { steps: 240, thick: 0.17, extra: [bed, feel], self: 0.24, iter: 12, grav: 10, damp: 0.94, slip: 0.9 });
    out.quilt = { n, nx, nz, P };
  }
  { // ---------- 요 위의 그늘 ----------
    const w = 68, h = 110, a = new Uint8Array(w * h), H = [0.12, 0.3, 0.7, 1.5, 3], wt = [0.3, 0.26, 0.22, 0.17, 0.12], cell = new Map(), put = (P) => { for (let i = 0; i < P.length; i += 3) { const k = Math.floor(P[i] / 0.6) * 1000 + Math.floor(P[i + 2] / 0.6); let l = cell.get(k); if (!l) cell.set(k, (l = [])); l.push([P[i], P[i + 1], P[i + 2]]); } }; put(out.quilt.P); put(out.pillow.P);
    const cloth = (x, y, z) => { let d = 9; const a = Math.floor(x / 0.6), b = Math.floor(z / 0.6); for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) for (const p of cell.get((a + i) * 1000 + b + j) || []) d = min(d, hypot(p[0] - x, p[1] - y, p[2] - z)); return d - 0.18; };
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = -6.8 + (13.6 * (i + 0.5)) / w, z = -9.9 + (22.2 * (j + 0.5)) / h; let o = 0; H.forEach((y, k) => { o += wt[k] * max(0, min(1, (y - min(body(x, y, z), cloth(x, y, z), z + 10.2)) / y)); }); a[j * w + i] = 255 * (1 - min(1, o)) ; }
    out.shade = { w, h, a: Array.from(a) };
  }
  return out;
}

(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const run = async (q) => {
    const p = await b.newPage(); p.on('pageerror', (e) => console.log('ERR', e.message)); await p.goto('about:blank'); await p.setContent('<canvas></canvas>');
    for (const f of ['lib/three.min.js', 'person.js', 'tex.js', 'flesh.js', 'sleeper.js']) await p.addScriptTag({ path: path.join(ROOT, f) });
    await p.evaluate(() => { for (const j of Sleeper.JOBS.slice(0, 1)) j(); Sleeper.build(); });
    const t = Date.now(), r = await p.evaluate(`(${sim})(${q})`); await p.close();
    const lo = [9, 9, 9], hi = [-9, -9, -9]; for (let i = 0; i < r.quilt.P.length; i++) { lo[i % 3] = Math.min(lo[i % 3], r.quilt.P[i]); hi[i % 3] = Math.max(hi[i % 3], r.quilt.P[i]); }
    let top = 0; for (let i = 1; i < r.pillow.P.length; i += 3) top = Math.max(top, r.pillow.P[i]);
    console.log(q, ((Date.now() - t) / 1000).toFixed(1) + '초', '이불', lo.map((v) => v.toFixed(1)).join(), hi.map((v) => v.toFixed(1)).join(), '베개 높이', top.toFixed(2), '부피', r.pillow.vol.toFixed(1)); return r;
  };
  const rs = await Promise.all(only.map(run)); await b.close();
  const i16 = (P) => Buffer.from(Int16Array.from(P, (v) => Math.round(v * 2000)).buffer).toString('base64'), u8 = (a) => Buffer.from(Uint8Array.from(a)).toString('base64');
save(rs.map((r) => ({ quilt: { ...r.quilt, P: i16(r.quilt.P) }, pillow: { ...r.pillow, P: i16(r.pillow.P) }, shade: { ...r.shade, a: u8(r.shade.a) } })));
})();
function save(rs) { const { quilt: k, pillow: p, shade: s } = rs[0]; fs.writeFileSync(path.join(ROOT, 'bed.js'), `// 자세마다 미리 계산한 이불과 베개 (tools/bake.js가 만들어요)\nwindow.BED=${JSON.stringify({ quilt: { nx: k.nx, nz: k.nz, P: rs.map((r) => r.quilt.P) }, pillow: { n: p.n, nu: p.nu, nv: p.nv, id: p.id, P: rs.map((r) => r.pillow.P) }, shade: { w: s.w, h: s.h, a: rs.map((r) => r.shade.a) } })};\n`); }
