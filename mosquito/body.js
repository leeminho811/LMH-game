// 자는 사람. 관절에 팔다리를 달고, 손발을 원하는 곳으로 뻗을 수 있어요.

const Body = (() => {
  // 손과 발은 [x, y, 접히는 쪽]. bl은 이불 네 귀퉁이.
  const POSES = [
    { head: [360, 246, 0], chest: [360, 356], hip: [360, 600], hL: [172, 236, 1], hR: [574, 452, -1], fL: [262, 918, 1], fR: [470, 902, -1], bl: [[168, 566], [566, 604], [596, 772], [150, 742]] },
    { head: [330, 250, -0.35], chest: [346, 362], hip: [384, 596], hL: [190, 470, -1], hR: [505, 268, 1], fL: [214, 846, 1], fR: [414, 926, 1], bl: [[300, 520], [590, 560], [600, 800], [330, 760]] },
    { head: [376, 262, 0.25], chest: [364, 372], hip: [350, 612], hL: [232, 172, 1], hR: [520, 180, -1], fL: [300, 944, 1], fR: [522, 846, -1], bl: [[140, 600], [430, 560], [410, 800], [128, 860]] },
    { head: [392, 252, 0.5], chest: [372, 366], hip: [340, 602], hL: [262, 560, 1], hR: [578, 330, -1], fL: [196, 900, 1], fR: [384, 934, -1], bl: [[250, 640], [590, 540], [600, 720], [330, 830]] },
  ];
  const LIMBS = {
    aL: { l1: 112, l2: 112, r: 48, side: -1 }, aR: { l1: 112, l2: 112, r: 48, side: 1 },
    gL: { l1: 172, l2: 172, r: 46, side: -1 }, gR: { l1: 172, l2: 172, r: 46, side: 1 },
  };
  const HEAD = 66;
  const lerp = (a, b, t) => a + (b - a) * t;
  let from = POSES[0], to = POSES[0], k = 1, which = 0;
  let J = {};                       // 지금 관절 자리
  const over = {};                  // 때리는 중인 손발: { x, y, w(0~1), h(높이) }
  const mix = (n) => from[n].map((v, i) => (i === 2 && n !== 'head' ? (k < 0.5 ? v : to[n][2]) : lerp(v, to[n][i], ease(k))));
  const ease = (t) => t * t * (3 - 2 * t);

  function reach(root, tip, L, bend) {
    let dx = tip[0] - root[0], dy = tip[1] - root[1], d = Math.hypot(dx, dy) || 1;
    let { l1, l2 } = L;
    if (d > l1 + l2 - 2) { const s = d / (l1 + l2 - 2); l1 *= s; l2 *= s; } // 급하면 팔이 늘어나요
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))) * bend, b = Math.atan2(dy, dx) + a;
    return [root[0] + Math.cos(b) * l1, root[1] + Math.sin(b) * l1];
  }

  function solve(breath) {
    const head = mix('head'), chest = mix('chest'), hip = mix('hip');
    const a = Math.atan2(hip[1] - chest[1], hip[0] - chest[0]) - Math.PI / 2, c = Math.cos(a), s = Math.sin(a), w = 80 + breath * 3;
    J = { head, chest, hip, bl: from.bl.map((p, i) => [lerp(p[0], to.bl[i][0], ease(k)), lerp(p[1], to.bl[i][1], ease(k)) + breath * 3]) };
    const root = { aL: [chest[0] - c * w, chest[1] - s * w], aR: [chest[0] + c * w, chest[1] + s * w], gL: [hip[0] - c * 44, hip[1] - s * 44 + 14], gR: [hip[0] + c * 44, hip[1] + s * 44 + 14] };
    for (const [n, L] of Object.entries(LIMBS)) {
      const rest = mix((n[0] === 'a' ? 'h' : 'f') + n[1]), o = over[n];
      const tip = o ? [lerp(rest[0], o.x, o.w), lerp(rest[1], o.y, o.w)] : rest;
      J[n] = { a: root[n], b: reach(root[n], tip, L, rest[2]), c: tip, h: o ? o.h : 0, on: !!o };
    }
  }

  // 점 p가 선분 a-b에서 얼마나 떨어졌는지: t(따라간 비율), off(옆으로 벗어난 거리)
  function along(p, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return { t: ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / (L * L), off: ((p.y - a[1]) * dx - (p.x - a[0]) * dy) / L, L };
  }
  const inside = (p, q) => { let r = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i], b = q[j]; if (a[1] > p.y !== b[1] > p.y && p.x < ((b[0] - a[0]) * (p.y - a[1])) / (b[1] - a[1]) + a[0]) r = !r; } return r; };

  // 여기를 물 수 있는지. 옷, 이불, 머리카락은 안 돼요.
  function skinAt(p) {
    const seg = (n, up, r, t0, t1, rate, name) => { const l = J[n]; if (l.on) return null; const q = up ? along(p, l.a, l.b) : along(p, l.b, l.c); return q.t > t0 && q.t < t1 && Math.abs(q.off) < r ? { limb: n, up, t: q.t, off: q.off, rate, name } : null; };
    for (const n of ['aL', 'aR']) { const s = seg(n, 0, 24, 0.75, 1.22, 1.15, '손') || seg(n, 0, 23, 0, 0.8, 1, '팔') || seg(n, 1, 25, 0.55, 1.05, 1, '팔'); if (s) return s; }
    const h = J.head, dx = p.x - h[0], dy = p.y - h[1];
    if (Math.hypot(dx, dy) < HEAD) { const c = Math.cos(-h[2]), s = Math.sin(-h[2]), x = dx * c - dy * s, y = dx * s + dy * c; return y > -26 ? { limb: 'head', x, y, rate: 2.1, name: '얼굴' } : null; }
    if (inside(p, J.bl)) return null;
    for (const n of ['gL', 'gR']) { const s = seg(n, 0, 27, 0.8, 1.2, 0.85, '발') || seg(n, 0, 27, -0.05, 0.85, 0.95, '종아리') || seg(n, 1, 31, 0.55, 1.05, 1, '허벅지'); if (s) return s; }
    return null;
  }
  // 살에 붙은 점의 지금 자리 (몸이 움직이면 같이 움직여요)
  function where(s) {
    if (s.limb === 'head') { const h = J.head, c = Math.cos(h[2]), q = Math.sin(h[2]); return { x: h[0] + s.x * c - s.y * q, y: h[1] + s.x * q + s.y * c }; }
    const l = J[s.limb], a = s.up ? l.a : l.b, b = s.up ? l.b : l.c, dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
    return { x: a[0] + dx * s.t - (dy / L) * s.off, y: a[1] + dy * s.t + (dx / L) * s.off };
  }

  // ---------- 그리기 ----------
  const SKIN = '#f4b98f', SHADE = '#dd9a70', SHIRT = '#4fa59b', SHORT = '#e8704a', HAIR = '#33263a';
  const bar = (g, a, b, w, color) => { g.strokeStyle = color; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke(); };
  const at = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

  function limb(g, n) {
    const l = J[n], arm = n[0] === 'a', w = arm ? 46 : 58, big = 1 + l.h * 0.35, side = LIMBS[n].side;
    if (l.h > 0.02) { g.save(); g.translate(l.h * 14, l.h * 20); g.globalAlpha = 0.28; for (const [a, b] of [[l.a, l.b], [l.b, l.c]]) bar(g, a, b, w, '#1a1030'); g.restore(); }
    bar(g, l.a, l.b, w + 6, SHADE); bar(g, l.b, l.c, w + 4, SHADE);
    bar(g, l.a, l.b, w, SKIN); bar(g, l.b, l.c, w - 2, SKIN);
    const dir = Math.atan2(l.c[1] - l.b[1], l.c[0] - l.b[0]);
    g.save();
    g.translate(l.c[0], l.c[1]); g.rotate(dir); g.scale(big, big);
    g.lineCap = 'round';
    for (const [color, x] of [[SHADE, 4], [SKIN, 0]]) {
      g.strokeStyle = g.fillStyle = color;
      if (arm) {
        g.beginPath(); g.ellipse(10, 0, 26 + x / 2, 24 + x / 2, 0, 0, 7); g.fill();
        g.lineWidth = 12 + x;
        for (let i = 0; i < 4; i++) { const y = -17 + i * 11.4, L = [40, 47, 46, 37][i]; g.beginPath(); g.moveTo(18, y); g.lineTo(L, y * 1.25); g.stroke(); }
        g.lineWidth = 13 + x; g.beginPath(); g.moveTo(4, -14 * side); g.lineTo(20, -33 * side); g.stroke();
      } else {
        g.beginPath(); g.ellipse(10, 0, 36 + x / 2, 23 + x / 2, 0, 0, 7); g.fill();
        for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(42 - Math.abs(i - 1) * 2.5, -17 + i * 8.6, (i ? 5.6 : 8) + x / 2, 0, 7); g.fill(); }
      }
    }
    g.restore();
    if (arm) { bar(g, l.a, at(l.a, l.b, 0.44), w + 12, SHIRT); } else { bar(g, l.a, at(l.a, l.b, 0.46), w + 14, SHORT); }
  }

  function torso(g) {
    const { chest: c, hip: h, aL, aR, gL, gR } = J;
    g.lineJoin = 'round';
    g.fillStyle = g.strokeStyle = SHORT; g.lineWidth = 46;
    g.beginPath(); g.moveTo(...at(c, h, 0.75)); g.lineTo(...gL.a); g.lineTo(...gR.a); g.closePath(); g.fill(); g.stroke();
    g.fillStyle = g.strokeStyle = SHIRT; g.lineWidth = 50;
    const hl = at(aL.a, gL.a, 0.84), hr = at(aR.a, gR.a, 0.84);
    g.beginPath(); g.moveTo(...aL.a); g.lineTo(...aR.a); g.lineTo(...hr); g.lineTo(...hl); g.closePath(); g.fill(); g.stroke();
    for (let i = 0; i < 5; i++) bar(g, at(at(aL.a, hl, i / 4.4 + 0.06), at(aR.a, hr, i / 4.4 + 0.06), 0.0), at(at(aL.a, hl, i / 4.4 + 0.06), at(aR.a, hr, i / 4.4 + 0.06), 1), 12, '#f3ecd8');
  }

  function head(g, mood, breath, look) {
    const h = J.head;
    bar(g, [h[0], h[1] + 40], J.chest, 46, SHADE); bar(g, [h[0], h[1] + 40], J.chest, 41, SKIN);
    g.save();
    g.translate(h[0], h[1]); g.rotate(h[2]);
    g.fillStyle = HAIR; g.beginPath(); g.arc(0, -10, HEAD + 7, 0, 7); g.fill();
    for (let i = 0; i < 7; i++) { g.beginPath(); g.arc(Math.cos(3.5 + i * 0.45) * 66, -12 + Math.sin(3.5 + i * 0.45) * 66, 17, 0, 7); g.fill(); }
    g.fillStyle = SHADE; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 65, 10, 13, 17, 0, 0, 7); g.fill(); }
    g.fillStyle = SKIN; g.beginPath(); g.ellipse(0, 8, 61, 60, 0, 0, 7); g.fill();
    g.fillStyle = HAIR; g.beginPath(); g.moveTo(-62, 0); g.quadraticCurveTo(-54, -36, -20, -28); g.quadraticCurveTo(0, -40, 22, -28); g.quadraticCurveTo(54, -36, 62, 0); g.quadraticCurveTo(56, -66, 0, -68); g.quadraticCurveTo(-56, -66, -62, 0); g.fill();
    g.fillStyle = 'rgba(236,110,90,.4)'; for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 38, 26, 12, 8, 0, 0, 7); g.fill(); }
    g.strokeStyle = HAIR; g.lineCap = 'round'; g.lineWidth = 5;
    for (const s of [-1, 1]) {
      if (mood > 0.98) { // 눈 부릅
        g.fillStyle = '#fff'; g.beginPath(); g.arc(s * 23, 9, 13, 0, 7); g.fill();
        g.fillStyle = HAIR; g.beginPath(); g.arc(s * 23 + look.x * 6, 9 + look.y * 6, 6, 0, 7); g.fill();
        g.beginPath(); g.moveTo(s * 38, -14); g.lineTo(s * 10, -6); g.stroke();
      } else { // 감은 눈. 깰수록 찡그려요.
        g.beginPath(); g.moveTo(s * 34, 10 - mood * 3); g.quadraticCurveTo(s * 23, 18 - mood * 8, s * 12, 10 + mood * 3); g.stroke();
        if (mood > 0.4) { g.beginPath(); g.moveTo(s * 36, -8 - mood * 4); g.lineTo(s * 14, -8 + mood * 5); g.stroke(); }
      }
    }
    g.lineWidth = 4; g.beginPath(); g.arc(0, 21, 5, 0.3, 2.8); g.stroke();
    g.fillStyle = '#8d2f3a';
    g.beginPath(); if (mood > 0.98) g.ellipse(0, 44, 15, 7, 0, 0, 7); else g.ellipse(0, 43, 9 + breath * 3, 4 + breath * 7, 0, 0, 7); g.fill();
    g.restore();
  }

  function blanket(g) {
    const q = J.bl;
    const path = (d) => { g.beginPath(); for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4], n = q[(i + 2) % 4]; const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2; if (!i) g.moveTo(mx + d, my + d); g.quadraticCurveTo(b[0] + d + (b[0] - mx) * 0.12, b[1] + d + (b[1] - my) * 0.12, (b[0] + n[0]) / 2 + d, (b[1] + n[1]) / 2 + d); } g.closePath(); };
    const grown = q.map((p) => p.slice());
    const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
    for (let i = 0; i < 4; i++) { q[i] = [cx + (q[i][0] - cx) * 1.13, cy + (q[i][1] - cy) * 1.13]; }
    g.fillStyle = 'rgba(30,20,60,.25)'; path(9); g.fill();
    g.fillStyle = '#f0b93f'; path(0); g.fill();
    g.save(); path(0); g.clip();
    g.fillStyle = '#fbe3a6';
    for (let y = -6; y < 7; y++) for (let x = -7; x < 8; x++) { g.beginPath(); g.arc(cx + x * 46 + (y & 1) * 23, cy + y * 40, 8, 0, 7); g.fill(); }
    g.restore();
    J.bl = grown;
  }

  return {
    LIMBS, HEAD, over, solve, skinAt, where, limb, torso, head, blanket,
    get J() { return J; }, get pose() { return which; },
    roll() { const n = (which + 1 + Math.floor(Math.random() * (POSES.length - 1))) % POSES.length; from = POSES[which]; to = POSES[n]; which = n; k = 0; },
    move(dt) { k = Math.min(1, k + dt / 0.55); return k < 1; },
    reset(n = 0) { which = n; from = to = POSES[n]; k = 1; for (const q in over) delete over[q]; solve(0); },
  };
})();
