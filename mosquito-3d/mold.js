// 식으로 빚는 도구: 둥근 덩어리를 매끈하게 이어 붙인 모양을 삼각형으로 바꿔요. (고양이, 가방에 써요)

const Mold = (() => {
  const { min, max, abs, hypot } = Math;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smin = (a, b, k) => { const h = max(k - abs(a - b), 0) / k; return min(a, b) - h * h * k * 0.25; };
  const smax = (a, b, k) => -smin(-a, -b, k);
  const egg = (x, y, z, a, r) => { x -= a[0]; y -= a[1]; z -= a[2]; const k0 = hypot(x / r[0], y / r[1], z / r[2]), k1 = hypot(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k1 < 1e-6 ? -min(...r) : (k0 * (k0 - 1)) / k1; };
  function rod(x, y, z, a, b, ra, rb = ra) { const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2], t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1); return hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t); }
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
  }  return { mesh, smin, smax, egg, rod, clamp };
})();
