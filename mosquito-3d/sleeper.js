// 자는 사람. 뼈대를 움직이고, 손발을 원하는 곳으로 뻗고, 표정을 바꾸고, 살에 닿는 곳을 알려줘요.
// 침대 윗면이 y = 0, 머리는 -z 쪽이에요. R은 화면에서 +x 쪽.

const Sleeper = (() => {
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
  const ease = (t) => t * t * (3 - 2 * t), J = Flesh.J, SIDES = ['R', 'L'], SG = { R: 1, L: -1 };
  // MakeHuman 자료의 L이 +x 쪽이라 우리 R이에요
  const jt = (n, s, end = 'head') => V(...J[`${n}${s ? (s === 'R' ? '.L' : '.R') : ''}____${end}`]);

  // ---------- 뼈 ----------
  const BONES = Flesh.B.map((b) => ({ ...b })), at = {}; BONES.forEach((b, i) => { at[b.id] = i; });
  const set = (id, a, b, n) => Object.assign(BONES[at[id]], { a, b, n });
  set('hips', V(0, -0.1, 0.95), V(0, -0.1, -0.35)); set('spine', jt('spine04'), jt('spine02')); set('chest', jt('spine02'), jt('neck01')); set('neck', jt('neck01'), jt('head')); set('head', jt('head'), jt('head', '', 'tail')); set('jaw', jt('jaw'), jt('jaw', '', 'tail'));
  const HC = V(0, 0.42, -6.2), FIN = [1, 2, 3, 4, 5], rest = {};
  for (const s of SIDES) {
    const S = jt('upperarm01', s), E = jt('lowerarm01', s), W = jt('wrist', s), K = jt('finger3-1', s), I = jt('finger2-1', s), P = jt('finger5-1', s);
    const d = W.clone().sub(S).normalize(), pole = E.clone().sub(S); pole.addScaledVector(d, -pole.dot(d)).normalize();
    const palm = I.clone().sub(W).cross(P.clone().sub(W)).normalize().multiplyScalar(-SG[s]);                    // 손바닥이 보는 쪽
    set('clav' + s, jt('clavicle', s), S); set('arm1' + s, S, E); set('arm' + s, S, E, pole.clone().negate()); set('fore' + s, E, W, pole.clone().negate()); set('fore2' + s, E, W); set('hand' + s, W, K, palm);
    const G = jt('upperleg01', s), N = jt('lowerleg01', s), A = jt('foot', s), T = jt('toe2-1', s);
    set('thigh1' + s, G, N); set('thigh' + s, G, N, V(0, -1, 0)); set('shin' + s, N, A, V(0, -1, 0)); set('foot' + s, A, T, A.clone().sub(N).normalize()); set('toe' + s, T, jt('toe2-3', s, 'tail')); set('eye' + s, jt('eye', s), jt('eye', s, 'tail'));
    for (const f of FIN) for (let k = 1; k <= 3; k++) set(`f${f}${k}${s}`, jt(`finger${f}-${k}`, s), jt(`finger${f}-${k}`, s, 'tail'));
    // 손가락마다 굽히는 축과, 자료에서 이미 굽어 있는 정도
    rest[s] = {}; const hd = K.clone().sub(W).normalize();
    for (const f of FIN) {
      let prev = f === 1 ? jt('finger1-1', s).sub(W).normalize() : jt(`finger${f}-1`, s).sub(W).normalize(); const list = [];
      const axis0 = f === 1 ? V().crossVectors(jt('finger1-2', s).sub(jt('finger1-1', s)), palm.clone().multiplyScalar(0.5).add(P.clone().sub(I).normalize())).normalize() : hd.clone().cross(palm).normalize();
      for (let k = 1; k <= 3; k++) { const b = BONES[at[`f${f}${k}${s}`]], dr = b.b.clone().sub(b.a).normalize(), c = prev.clone().cross(dr); list.push({ ax: axis0, bend: Math.atan2(c.dot(axis0), prev.dot(dr)) }); prev = dr; }
      rest[s][f] = list;
    }
    rest[s].palm = palm; rest[s].spread = palm;
  }
  // 관절 이름을 큰 덩어리로: 모기가 앉은 곳을 말할 때 써요
  const PART = ['hips', 'spine', 'chest', 'neck', 'head', ...SIDES.flatMap((s) => ['arm', 'fore', 'hand', 'thigh', 'shin', 'foot'].map((n) => n + s))];
  const FAT = { hips: 2.3, spine: 2.3, chest: 2.5, neck: 1.25, head: 1.75, arm: 1.25, fore: 0.95, hand: 1.0, thigh: 1.6, shin: 1.2, foot: 2.4 };

  // ---------- 자세 ----------
  // roll: 옆으로 눕기, sit: 일으키기, turn: 고개, nod: 끄덕임. 손: [자리, 팔꿈치 쪽, 손가락 쪽, 손바닥이 보는 쪽, 오므림]
  // 발: [발목 자리, 무릎 쪽, 발가락 쪽]. quilt: 이불 [x, z, 각도, 가로 펴짐, 세로 펴짐] (tools/bake.js가 미리 계산할 때 써요)
  const POSES = [
    { root: [0, 1.18, -0.3], roll: 0, sit: 0, turn: 0.32, nod: 0.3, tilt: 0,
      handR: [[3.55, 0.62, -6.7], [1, -0.05, 0.25], [-0.25, 0.12, -1], [0, 1, 0.1], 0.55], handL: [[-1.15, 3.12, -0.9], [-1, -0.35, 0.3], [1, 0.02, 0.35], [0, -1, 0], 0.22],
      footR: [[2.35, 0.62, 8.2], [0.3, 1, 0], [0.5, 1, 0.25]], footL: [[-1.2, 0.62, 6.5], [-1, 0.55, 0], [-0.85, 0.65, 0.35]], quilt: [4.3, 5.0, 0.12, 0.96, 0.82] },
    { root: [-0.6, 2.0, -0.2], roll: 1.2, sit: 0.12, turn: 0.1, nod: 0.25, tilt: -0.45,
      handR: [[3.9, 0.55, -5.4], [0.4, -0.2, 1], [0.8, 0.08, -0.7], [0, 1, 0], 0.5], handL: [[3.7, 0.75, -2.2], [0.2, 0.9, 0.5], [1, -0.12, -0.2], [0, -1, 0], 0.28],
      footR: [[-0.2, 0.62, 8.0], [1, 0.1, 0], [1, 0.3, 0.4]], footL: [[1.7, 0.8, 6.3], [1, 0.5, -0.3], [1, 0.15, 0.7]], quilt: [-3.4, 3.5, -0.15, 0.95, 0.62] },
    { root: [0, 1.18, -0.2], roll: 0, sit: 0, turn: -0.4, nod: 0.28, tilt: 0,
      handR: [[5.5, 0.5, -5.9], [0.5, -0.1, 1], [0.35, 0.12, -1], [0, 1, 0.1], 0.5], handL: [[-6.2, 0.5, -4.4], [-0.3, -0.1, 1], [-0.9, 0.1, -0.6], [0, 1, 0.1], 0.65],
      footR: [[3.1, 0.62, 7.6], [0.7, 1, 0], [0.8, 0.8, 0.25]], footL: [[-2.7, 0.62, 7.9], [-0.5, 1, 0], [-0.6, 0.9, 0.25]], quilt: [-3.0, 4.4, -0.22, 0.72, 0.62] },
    { root: [0.6, 2.0, -0.2], roll: -1.2, sit: 0.12, turn: -0.1, nod: 0.2, tilt: 0.45,
      handR: [[-3.6, 0.75, -2.8], [-0.2, 0.9, 0.5], [-1, -0.12, -0.1], [0, -1, 0], 0.3], handL: [[-4.0, 0.55, -5.0], [-0.4, -0.2, 1], [-1, 0.08, -0.5], [0, 1, 0], 0.55],
      footR: [[-1.6, 0.8, 6.6], [-1, 0.5, -0.2], [-1, 0.2, 0.7]], footL: [[0.4, 0.62, 8.1], [-1, 0.1, 0], [-1, 0.3, 0.4]], quilt: [3.5, 3.4, 0.14, 0.95, 0.62] },
  ];
  const SIT = { root: [0, 1.12, 0.6], roll: 0, sit: 1.32, turn: 0, nod: 0.05, tilt: 0,
    handR: [[3.0, 4.9, 3.1], [1, -0.7, -0.2], [-0.1, 1, 0.25], [-1, 0.1, 0.35], 0.15], handL: [[-3.0, 4.9, 3.1], [-1, -0.7, -0.2], [0.1, 1, 0.25], [1, 0.1, 0.35], 0.15],
    footR: [[1.7, 0.62, 8.3], [0.4, 1, 0], [0.4, 1, 0.15]], footL: [[-1.7, 0.62, 8.1], [-0.4, 1, 0], [-0.4, 1, 0.15]], quilt: [0.2, 6.2, 0.03, 0.95, 0.72] };
  const mixN = (a, b, k) => (typeof a === 'number' ? lerp(a, b, k) : a.map((v, i) => mixN(v, b[i], k)));
  const mixPose = (a, b, k) => { const o = {}; for (const n in a) o[n] = mixN(a[n], b[n], k); return o; };

  let from = POSES[0], to = POSES[0], k = 1, span = 1, which = 0, now = POSES[0], stamp = 1;
  const over = {};                     // 때리는 손발: { p, n, w, h }
  const M = BONES.map(() => new THREE.Matrix4()), I = BONES.map(() => new THREE.Matrix4()); // 기준 자세 → 지금, 그 반대
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
  const look = V(0, 6, 10);
  const face = { mood: 0, open: 0, jaw: 0, breath: 0, peek: 0 };

  // ---------- 뼈 맞추기 ----------
  const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), qa = new THREE.Quaternion();
  function basis(m, o, d, n) { // d 방향과 n 쪽으로 좌표계 만들기
    const x = d.clone().normalize(), y = n.clone().addScaledVector(x, -n.dot(x));
    if (y.lengthSq() < 1e-6) y.set(0.31, 0.9, 0.29).addScaledVector(x, -(0.31 * x.x + 0.9 * x.y + 0.29 * x.z));
    y.normalize();
    return m.makeBasis(x, y, x.clone().cross(y)).setPosition(o);
  }
  const restInv = BONES.map((b) => (b.n ? basis(new THREE.Matrix4(), b.a, b.b.clone().sub(b.a), b.n).invert() : null));
  const size = BONES.map((b) => b.a.distanceTo(b.b));
  function put(id, a, d, n, stretch = 1) { const i = at[id]; basis(M[i], a, d, n); if (stretch !== 1) M[i].multiply(m1.makeScale(stretch, 1, 1)); M[i].multiply(restInv[i]); }
  function joint(id, up, rx, ry, rz) { // 윗뼈에 매달린 채 돌리기
    const i = at[id], a = BONES[i].a;
    M[i].copy(M[at[up]]).multiply(m1.makeTranslation(a)).multiply(m2.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))).multiply(m1.makeTranslation(-a.x, -a.y, -a.z));
  }
  function turn(id, up, ax, ang, ax2, ang2) {
    const i = at[id], a = BONES[i].a; M[i].copy(M[typeof up === 'string' ? at[up] : up]).multiply(m1.makeTranslation(a)).multiply(m2.makeRotationAxis(ax, ang)); if (ang2) M[i].multiply(m2.makeRotationAxis(ax2, ang2)); M[i].multiply(m1.makeTranslation(-a.x, -a.y, -a.z));
  }
  function reach(up, low, root, tip, pole) { // 두 마디 뻗기. 멀면 조금 늘어나요.
    let l1 = size[at[up]], l2 = size[at[low]];
    const d = tip.clone().sub(root), L = Math.max(d.length(), 0.9), s = Math.max(1, L / ((l1 + l2) * 0.992));
    l1 *= s; l2 *= s; d.normalize();
    const p = pole.clone().addScaledVector(d, -pole.dot(d));
    if (p.lengthSq() < 1e-4) p.set(0.2, 1, 0.1).addScaledVector(d, -(0.2 * d.x + d.y + 0.1 * d.z));
    p.normalize();
    const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1);
    const mid = root.clone().addScaledVector(d, l1 * c).addScaledVector(p, l1 * Math.sqrt(1 - c * c));
    return { mid, s, n: p.negate() };
  }
  const nl = (a, b, w) => a.clone().lerp(b, w).normalize();
  const angle = (ax, a, b) => { const p = a.clone().addScaledVector(ax, -a.dot(ax)), q = b.clone().addScaledVector(ax, -b.dot(ax)); return Math.atan2(p.clone().cross(q).dot(ax), p.dot(q)); };
  function rollAbout(id, src, o, ax, ang) { M[at[id]].makeTranslation(o).multiply(m1.makeRotationAxis(ax, ang)).multiply(m2.makeTranslation(-o.x, -o.y, -o.z)).multiply(M[at[src]]); }
  // 위쪽 마디: 비틀림을 어깨(엉덩이)와 나눠 가져서 꽈배기가 되지 않게
  function share(first, whole, up, root, dir, stretch) {
    const i = at[whole], d0 = BONES[i].b.clone().sub(BONES[i].a).normalize().transformDirection(M[at[up]]), d = dir.clone().normalize(), n0 = BONES[i].n.clone().transformDirection(M[at[up]]);
    n0.applyQuaternion(qa.setFromUnitVectors(d0, d)); const n1 = BONES[i].n.clone().transformDirection(M[i]);
    rollAbout(first, whole, root, d, -angle(d, n0, n1) * 0.55); void stretch;
  }
  const tw0 = {}; for (const s of SIDES) { const b = BONES[at['fore' + s]]; tw0[s] = angle(b.b.clone().sub(b.a).normalize(), b.n, BONES[at['hand' + s]].n); }

  function solve() {
    const q = now, b = face.breath;
    M[at.hips].makeTranslation(...q.root).multiply(m1.makeRotationZ(-q.roll)).multiply(m2.makeTranslation(0, 0, 0.4)).multiply(m1.makeRotationX(q.sit * 0.62)).multiply(m2.makeTranslation(0, 0, -0.4));
    joint('spine', 'hips', q.sit * 0.2, 0, 0); joint('chest', 'spine', q.sit * 0.16 + b * 0.012, 0, 0);
    { const a = BONES[at.spine].a; M[at.spine].multiply(m1.makeTranslation(a.x, a.y, a.z)).multiply(m2.makeScale(1 + b * 0.02, 1 + b * 0.07, 1)).multiply(m1.makeTranslation(-a.x, -a.y, -a.z)); } // 배가 부풀어요
    // 고개. 깨면 모기를 쳐다봐요.
    let tn = q.turn, nod = q.nod - q.sit * 0.15;
    if (face.open > 0.01) {
      const l = look.clone().applyMatrix4(m1.copy(M[at.chest]).invert()).sub(HC), ty = clamp(Math.atan2(l.x, l.y), -1.1, 1.1), tx = clamp(Math.atan2(l.z, Math.hypot(l.x, l.y)), -0.75, 0.6);
      tn = lerp(tn, ty, face.open); nod = lerp(nod, tx, face.open);
    }
    const tl = (q.tilt || 0) * (1 - face.open); joint('neck', 'chest', nod * 0.45, tl * 0.5, -tn * 0.4); joint('head', 'neck', nod * 0.55, tl * 0.5, -tn * 0.6); joint('jaw', 'head', face.jaw * 0.42, 0, 0); // 목뼈는 z 방향
    for (const s of SIDES) {
      // 팔
      const sg = SG[s], h = q['hand' + s], C = at['clav' + s], A = BONES[at['arm' + s]], S0 = A.a;
      let tip = V(...h[0]), pole = V(...h[1]).normalize(), fd = V(...h[2]).normalize(), pn = V(...h[3]).normalize(), curl = h[4];
      if (b && q.sit < 0.5 && tip.y > 2) tip.y += b * 0.14;
      const root0 = S0.clone().applyMatrix4(M[at.chest]), o = over['hand' + s];
      if (o && o.w > 0) {
        const far = o.p.clone().sub(root0), d = (o.fd ? o.fd.clone() : far.clone()).addScaledVector(o.n, -(o.fd || far).dot(o.n)).normalize(), L = o.h * o.h * 4.0 + o.h * 0.6;
        const fl = d.clone().addScaledVector(o.n, o.h * 0.75).normalize(), nn = o.n.clone().negate().addScaledVector(d, o.h * 0.7).normalize();
        const goal = o.p.clone().addScaledVector(o.n, 0.2 + L).addScaledVector(fl, -1.0);
        tip.lerp(goal, o.w); tip.y += Math.sin(o.w * Math.PI) * 1.1; fd = nl(fd, fl, o.w); pn = nl(pn, nn, o.w); pole = nl(pole, V(sg * 0.9, 0.25, 0.35), o.w); curl = lerp(curl, -0.05, o.w);
      }
      { // 어깨: 팔을 드는 쪽으로 조금 따라가요
        const c0 = BONES[C].a.clone().applyMatrix4(M[at.chest]), d0 = root0.clone().sub(c0).normalize(), d1 = d0.clone().lerp(tip.clone().sub(c0).normalize(), 0.2).normalize();
        M[C].makeTranslation(c0).multiply(m1.makeRotationFromQuaternion(qa.setFromUnitVectors(d0, d1))).multiply(m2.makeTranslation(-c0.x, -c0.y, -c0.z)).multiply(M[at.chest]);
      }
      const root = S0.clone().applyMatrix4(M[C]), r = reach('arm' + s, 'fore' + s, root, tip, pole), ud = r.mid.clone().sub(root), fdir = tip.clone().sub(r.mid), fx = fdir.clone().normalize();
      put('arm' + s, root, ud, r.n, r.s); share('arm1' + s, 'arm' + s, 'clav' + s, root, ud);
      put('fore' + s, r.mid, fdir, r.n, r.s);
      let tw = angle(fx, r.n, pn) - tw0[s]; tw = Math.atan2(Math.sin(tw), Math.cos(tw)); // 아래팔이 손목까지 차츰 비틀려요
      rollAbout('fore2' + s, 'fore' + s, r.mid, fx, tw * 0.66);
      put('hand' + s, tip, fd, pn);
      for (const f of FIN) for (let j = 1; j <= 3; j++) {
        const R = rest[s][f][j - 1], flat = curl < 0.06, base = f === 1 ? [0.1, 0.12, 0.16][j - 1] : [0.12, 0.16, 0.1][j - 1] * (flat ? 0.35 : 1), more = (f === 1 ? [0.35, 0.5, 0.6] : [0.75, 1.15, 0.75])[j - 1] * (0.75 + f * 0.09);
        const goal = base + Math.max(curl, 0) * more, spr = j === 1 && f > 1 ? (f - 3.4) * (0.05 - Math.max(curl, 0) * 0.04 + (flat ? 0.07 : 0)) * -sg : 0;
        turn(`f${f}${j}${s}`, j === 1 ? 'hand' + s : `f${f}${j - 1}${s}`, R.ax, f === 1 ? (goal - 0.12) * 0.9 : goal - R.bend, rest[s].palm, spr);
      }
      // 다리
      const f = q['foot' + s], hip = BONES[at['thigh' + s]].a.clone().applyMatrix4(M[at.hips]), ank = V(...f[0]);
      let kp = V(...f[1]).normalize(), td = V(...f[2]).normalize(), sn = null;
      const g = over['foot' + s];
      if (g && g.w > 0) {
        const far = g.p.clone().sub(hip), d = far.addScaledVector(g.n, -far.dot(g.n)).normalize(), L = g.h * g.h * 3.4 + g.h * 0.5;
        ank.lerp(g.p.clone().addScaledVector(g.n, 0.5 + L).addScaledVector(d, -0.75), g.w); td = nl(td, d, g.w); sn = g.n.clone().negate(); kp = nl(kp, V(sg * 0.3, 1, 0), g.w);
      }
      const u = reach('thigh' + s, 'shin' + s, hip, ank, kp), td0 = u.mid.clone().sub(hip), sd = ank.clone().sub(u.mid);
      put('thigh' + s, hip, td0, u.n, u.s); share('thigh1' + s, 'thigh' + s, 'hips', hip, td0); put('shin' + s, u.mid, sd, u.n, u.s);
      put('foot' + s, ank, td, sn ? nl(sd.clone().normalize(), sn, g.w) : sd); joint('toe' + s, 'foot' + s, Math.sin(clock * 0.9 + sg) * 0.06, 0, 0);
      // 눈알
      const e = at['eye' + s], c = BONES[e].a, l = look.clone().applyMatrix4(m1.copy(M[at.head]).invert()).sub(c).normalize(), on = Math.max(face.open, face.peek);
      joint('eye' + s, 'head', on * clamp(Math.asin(clamp(l.z, -1, 1)), -0.5, 0.45), 0, on * clamp(-Math.atan2(l.x, Math.max(l.y, 0.2)), -0.6, 0.6));
    }
    for (let i = 0; i < M.length; i++) { bones[i].matrixWorld.copy(M[i]); I[i].copy(M[i]).invert(); }
    stamp++; tipStamp = 0;
  }

  // ---------- 모기가 닿는 곳 ----------
  const tmp = V(), hit = { d: 0, i: -1, cloth: false }, tips = []; let tipStamp = 0;
  const G = PART.map((id) => { const i = at[id], b = BONES[i], key = id.replace(/[RL]$/, ''); return { id, i, g: Flesh.grids[id], a: b.a, ab: b.b.clone().sub(b.a), l2: b.a.distanceToSquared(b.b), r: FAT[key], mid: b.a.clone().lerp(b.b, 0.5), reach: b.a.distanceTo(b.b) / 2 + FAT[key] }; });
  const FR = [0.115, 0.095, 0.08];
  function fingers(p, best) { // 손가락은 가는 막대로 재요
    if (!tipStamp) { tipStamp = 1; let n = 0; for (const s of SIDES) for (const f of FIN) for (let j = 1; j <= 3; j++) { const i = at[`f${f}${j}${s}`], t = tips[n++] ||= { a: V(), b: V(), s, r: FR[j - 1] * (f === 1 ? 1.2 : f === 5 ? 0.85 : 1) }; t.a.copy(BONES[i].a).applyMatrix4(M[i]); t.b.copy(BONES[i].b).applyMatrix4(M[i]); } }
    for (const t of tips) { const bx = t.b.x - t.a.x, by = t.b.y - t.a.y, bz = t.b.z - t.a.z, px = p.x - t.a.x, py = p.y - t.a.y, pz = p.z - t.a.z, u = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1), d = Math.hypot(px - bx * u, py - by * u, pz - bz * u) - t.r; if (d < best.d && !(best.skip && best.skip.includes('hand' + t.s))) { best.d = d; best.i = at['hand' + t.s]; best.cloth = false; } }
  }
  // p에서 살이나 옷까지의 거리. skip은 빼고 재는 곳 (때리는 손 자신), only는 그것만
  function dist(p, skip, only) {
    hit.d = 99; hit.i = -1; hit.cloth = false; let nearHand = false;
    for (const q of G) {
      if ((skip && skip.includes(q.id)) || (only && !only.includes(q.id))) continue;
      tmp.copy(p).applyMatrix4(I[q.i]);
      const far = tmp.distanceTo(q.mid) - q.reach; if (far > hit.d + 0.3) continue;
      if (far > 2.5) { if (far < hit.d) { hit.d = far; hit.i = q.i; hit.cloth = false; } continue; }
      if (q.id[0] === 'h' && q.id[1] === 'a') nearHand = true;
      const t = clamp(((tmp.x - q.a.x) * q.ab.x + (tmp.y - q.a.y) * q.ab.y + (tmp.z - q.a.z) * q.ab.z) / q.l2, 0, 1), cap = Math.hypot(tmp.x - q.a.x - q.ab.x * t, tmp.y - q.a.y - q.ab.y * t, tmp.z - q.a.z - q.ab.z * t) - q.r;
      const f = Flesh.field(q.g, tmp.x, tmp.y, tmp.z), a = Math.max(f.skin, cap), b = Math.max(f.cloth, cap);
      if (b < a && b < hit.d) { hit.d = b; hit.i = q.i; hit.cloth = true; } else if (a < hit.d) { hit.d = a; hit.i = q.i; hit.cloth = false; }
    }
    if (nearHand) { hit.skip = skip; fingers(p, hit); }
    return hit.d;
  }
  const NAME = { head: '얼굴', neck: '목', arm: '팔', fore: '팔', hand: '손', thigh: '허벅지', shin: '종아리', foot: '발', chest: '가슴' };
  const RATE = { head: 2, neck: 1.7, hand: 1.15, foot: 0.85 };
  const kind = (i) => BONES[i].id.replace(/[RL]$/, '');

  // 눈에 보이는 살 위의 정확한 한 점을 찾아서 매달려요
  const sets = [], w4 = V();
  function skinned(m, i, out, nor) { // 꼭짓점 하나를 지금 자세로
    const src = nor ? m.nor : m.pos, x = src[i * 3], y = src[i * 3 + 1], z = src[i * 3 + 2]; let X = 0, Y = 0, Z = 0;
    for (let k = 0; k < 4; k++) { const w = m.bw[i * 4 + k]; if (!w) continue; const e = M[m.bi[i * 4 + k]].elements, t = nor ? 0 : 1; X += w * (e[0] * x + e[4] * y + e[8] * z + e[12] * t); Y += w * (e[1] * x + e[5] * y + e[9] * z + e[13] * t); Z += w * (e[2] * x + e[6] * y + e[10] * z + e[14] * t); }
    return out.set(X, Y, Z);
  }
  const T3 = new THREE.Triangle(), cp = V(), bc = V();
  function touch(p, range = 0.9) { // p에서 제일 가까운 살(옷)의 점
    let best = range, res = null;
    for (const { m, cloth } of sets) {
      const P = new Float32Array(m.n * 3); for (let i = 0; i < m.n; i++) { skinned(m, i, w4); P[i * 3] = w4.x; P[i * 3 + 1] = w4.y; P[i * 3 + 2] = w4.z; }
      for (let f = 0; f < m.f.length; f += 4) {
        const a = m.f[f], x = P[a * 3] - p.x, y = P[a * 3 + 1] - p.y, z = P[a * 3 + 2] - p.z; if (x * x + y * y + z * z > (best + 0.75) ** 2) continue;
        for (const [u, v] of [[1, 2], [2, 3]]) {
          const b = m.f[f + u], c = m.f[f + v]; if (b === c) continue;
          T3.a.fromArray(P, a * 3); T3.b.fromArray(P, b * 3); T3.c.fromArray(P, c * 3); T3.closestPointToPoint(p, cp); const d = cp.distanceTo(p);
          if (d < best && T3.getBarycoord(cp, bc)) { best = d; res = { m, cloth, v: [a, b, c], w: [bc.x, bc.y, bc.z] }; }
        }
      }
    }
    if (!res) return null;
    res.rest = V(); res.v.forEach((v, q) => { res.rest.x += res.m.pos[v * 3] * res.w[q]; res.rest.y += res.m.pos[v * 3 + 1] * res.w[q]; res.rest.z += res.m.pos[v * 3 + 2] * res.w[q]; });
    return res;
  }
  const u1 = V();
  function where(s, p, n) { // 매달린 점의 지금 자리와 방향
    p.set(0, 0, 0); s.v.forEach((v, q) => p.addScaledVector(skinned(s.m, v, u1), s.w[q]));
    if (n) { n.set(0, 0, 0); s.v.forEach((v, q) => n.addScaledVector(skinned(s.m, v, u1, true).normalize(), s.w[q])); n.normalize(); }
    return p;
  }

  // ---------- 겉모습 ----------
  const group = new THREE.Group(), faces = [];
  const SPOTS = 22, spots = [...Array(SPOTS)].map(() => new THREE.Vector4(0, -99, 0, 0)); // 기준 자세의 자리, w: 크기(+ 물림, - 맞음)
  let spotAt = 0;
  function spot(pin, w) { const v = spots[spotAt++ % SPOTS]; v.set(pin.rest.x, pin.rest.y, pin.rest.z, w); return v; }
  function clearSpots() { spotAt = 0; for (const v of spots) v.set(0, -99, 0, 0); }
  const skeleton = new THREE.Skeleton(bones, BONES.map(() => new THREE.Matrix4()));
  function mesh(g, mat, cast = true) {
    const o = new THREE.SkinnedMesh(g, mat); o.bindMode = 'detached'; o.bind(skeleton, new THREE.Matrix4()); o.frustumCulled = false; o.castShadow = cast; o.receiveShadow = true; group.add(o);
    if (g.userData.keys) { o.morphTargetInfluences = g.userData.keys.map(() => 0); o.morphTargetDictionary = Object.fromEntries(g.userData.keys.map((n, i) => [n, i])); faces.push(o); }
    return o;
  }
  const std = (o) => new THREE.MeshStandardMaterial(o), smp = (n, srgb) => Flesh.picture(n, srgb);
  let body, shirt, scalp, hairOf = [];
  const SKIN = {
    tex: 'skin', scale: 2.6, amp: 0.0042, shade: true, sss: true, uniforms: { uSpot: { value: spots } },
    vhead: `uniform vec4 uSpot[${SPOTS}];`, head: `uniform vec4 uSpot[${SPOTS}];`,
    vert: `for(int i=0;i<${SPOTS};i++){vec4 k=uSpot[i];if(k.w==0.)break;if(k.w>0.){float e=distance(position,k.xyz)/k.w;transformed+=normal*k.w*.36*exp(-e*e*1.8);}}`,
    color: `float ax=abs(r.x);diffuseColor.rgb=pow(diffuseColor.rgb,vec3(1.12))*vec3(1.06,.93,.85);diffuseColor.rgb*=.92+.14*vn(r*2.6)+.05*vn(r*11.);
      float b=0.,pale=0.;
      b+=smoothstep(.34,.04,distance(vec3(ax,r.yz),vec3(.52,1.12,-5.72)))*.3+smoothstep(.3,.05,distance(r,vec3(0.,1.62,-5.72)))*.34;
      for(int i=0;i<${SPOTS};i++){vec4 k=uSpot[i];if(k.w==0.)break;float e=distance(r,k.xyz)/abs(k.w);if(k.w>0.){b+=smoothstep(1.9,.3,e)*1.1;pale=max(pale,smoothstep(.7,.15,e));}else b+=smoothstep(1.15,.7,e+.2*vn(r*5.))*.85;}
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.68,.13,.09),min(b,1.3)*.55);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.55,.42),pale*.5);
      float bz=smoothstep(-5.66,-5.5,r.z)*smoothstep(-4.72,-4.95,r.z)*smoothstep(-.25,.1,r.y),lip=smoothstep(.42,.3,length(vec2(ax*.86,(r.z+5.33)*1.75)))*smoothstep(1.,1.25,r.y);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(.62,.66,.74),bz*(1.-lip)*(.5+.4*vn(r*vec3(30.))));
      rough=.92+.25*vn(r*14.)-.22*smoothstep(.5,.05,distance(vec3(ax*.6,r.yz),vec3(0.,1.55,-5.9)));`,
    height: `for(int i=0;i<${SPOTS};i++){vec4 k=uSpot[i];if(k.w==0.)break;if(k.w>0.){float e=distance(vR,k.xyz)/k.w;hh+=k.w*.36*exp(-e*e*1.8);}}`,
    glow: 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);outgoingLight+=diffuseColor.rgb*vec3(1.,.5,.4)*fr*(.05+dot(reflectedLight.directDiffuse+reflectedLight.indirectDiffuse,vec3(.3)));',
  };
  const JOBS = [
    () => { body = Flesh.open('body'); if (!Flesh.LITE) body = Flesh.smooth(body); },
    () => {
      // 옷 속에 있어서 안 보이는 살은 빼요 (옷을 뚫고 나오지 않게)
      const hid = new Uint8Array(body.n), of = PART.map((id) => [id, at[id]]);
      for (let i = 0; i < body.n; i++) { let c = 9, b = -1, bw = 0; for (let k = 0; k < 4; k++) if (body.bw[i * 4 + k] > bw) { bw = body.bw[i * 4 + k]; b = body.bi[i * 4 + k]; } const id = BONES[b].id.replace(/^(clav|arm1)/, 'arm').replace('thigh1', 'thigh'), g = Flesh.grids[id]; if (!g || !/^(hips|spine|chest|arm|thigh)/.test(id)) continue; c = Flesh.field(g, body.pos[i * 3], body.pos[i * 3 + 1], body.pos[i * 3 + 2]).cloth; const x = Math.abs(body.pos[i * 3]), z = body.pos[i * 3 + 2]; if (c < 0.35 && (id.startsWith('arm') ? V().fromArray(body.pos, i * 3).sub(BONES[at[id]].a).dot(BONES[at[id]].b.clone().sub(BONES[at[id]].a).normalize()) < 0.95 : z > -4.05 + x * 0.25 && z < 0.55)) hid[i] = 1; } void of;
      const f2 = [], u2 = []; for (let i = 0; i < body.f.length; i += 4) { if (hid[body.f[i]] && hid[body.f[i + 1]] && hid[body.f[i + 2]] && hid[body.f[i + 3]]) continue; for (let k = 0; k < 4; k++) { f2.push(body.f[i + k]); u2.push(body.u[i + k]); } }
      body.nor = Flesh.normals(body.pos, body.f); body.f = f2; body.u = u2;
      for (let i = 0; i < body.n; i++) { const z = body.pos[i * 3 + 2]; if (Math.abs(body.pos[i * 3]) < 2.4 && z > -0.5 && z < 2.3) for (let k = 0; k < 3; k++) body.pos[i * 3 + k] -= body.nor[i * 3 + k] * 0.07 * clamp((2.3 - z) / 0.7, 0, 1); } // 바지 속 허벅지는 살짝 가늘게: 바지를 뚫지 않아요
      const mv = new Uint8Array(body.n); for (const n in body.morph) { const d = body.morph[n]; for (let i = 0; i < body.n; i++) if (Math.abs(d[i * 3]) + Math.abs(d[i * 3 + 1]) + Math.abs(d[i * 3 + 2]) > 0.0006) mv[i] = 1; }
      const map = smp('skin'), moved = (a, b, c, d) => mv[a] || mv[b] || mv[c] || mv[d];
      const mat = () => Tex.surf(std({ map, roughness: 0.6 }), SKIN);
      mesh(Flesh.geometry(body, moved), mat()); mesh(Flesh.geometry(body, (...a) => !moved(...a), false), mat()); sets.push({ m: body, cloth: false });
    },
    () => { // 티셔츠: 뜨개 결과 줄무늬. 줄무늬는 재봉선에서 끊겨요.
      shirt = Flesh.smooth(Flesh.open('shirt'));
      const n = smp('shirtN', false), m = Tex.surf(std({ normalMap: n, normalScale: new THREE.Vector2(1.5, 1.5), roughness: 0.92, side: THREE.DoubleSide }), {
        tex: 'knit', scale: 2.3, amp: 0.014, shade: true, vhead: 'attribute float stripe;varying float vS;', vert: 'vS=stripe;', head: 'varying float vS;',
        color: `float sl=step(5.6,vS),s=mix(vS,vS-20.,sl);float w=fract(s*1.35+.12);float st=smoothstep(.49,.47,abs(w-.5)*1.25+.12);
          float hem=max(max(step(s,-.80)*(1.-sl),step(4.72,s)*(1.-sl)),step(1.27,s)*sl);vec3 cream=vec3(.80,.74,.60),teal=vec3(.03,.22,.22);
          diffuseColor.rgb=mix(mix(cream,teal,max(st,hem)),mix(teal,cream,smoothstep(.02,.012,abs(s-1.2))),sl);diffuseColor.rgb*=.84+.2*vn(r*7.)+.08*vn(r*30.);if(!gl_FrontFacing)diffuseColor.rgb*=.55;`,
      });
      m.userData = {}; mesh(Flesh.geometry(shirt), m); sets.push({ m: shirt, cloth: true });
    },
    () => { // 반바지
      const w = Flesh.open('shorts'), g = V(), e = 0.05, at3 = (x, y, z) => Math.min(...['hips', 'thighR', 'thighL'].map((q) => Flesh.field(Flesh.grids[q], x, y, z).skin));
      for (let i = 0; i < w.n; i++) for (let k = 0; k < 2; k++) { const o = i * 3, x = w.pos[o], y = w.pos[o + 1], z = w.pos[o + 2], d = at3(x, y, z), want = 0.06 + Math.max(0, d) * 0.22; g.set(at3(x + e, y, z) - at3(x - e, y, z), at3(x, y + e, z) - at3(x, y - e, z), at3(x, y, z + e) - at3(x, y, z - e)).normalize(); w.pos[o] += g.x * (want - d) * 0.75; w.pos[o + 1] += g.y * (want - d) * 0.75; }
      const s = Flesh.smooth(w);
      mesh(Flesh.geometry(s), Tex.surf(std({ roughness: 0.95, side: THREE.DoubleSide }), { tex: 'weave', scale: 3, amp: 0.007, shade: true, color: `vec2 c=abs(fract(vec2(r.x+r.y*.3,r.z)*.9)-.5);float g=smoothstep(.46,.47,max(c.x,c.y))+.5*smoothstep(.2,.19,min(c.x,c.y));diffuseColor.rgb=mix(vec3(.05,.07,.2),vec3(.35,.4,.62),clamp(g,0.,1.)*.55)*(.85+.2*vn(r*6.));`, height: 'hh=vn(vR*vec3(3.4,3.4,1.2))*.09;' })); sets.push({ m: s, cloth: true });
    },
    () => { // 머리카락, 눈썹, 속눈썹, 눈, 이, 혀
      const hm = Tex.surf(std({ map: smp('hair'), roughness: 0.62, side: THREE.DoubleSide, alphaTest: 0.42, alphaToCoverage: true }), { color: 'diffuseColor.rgb*=vec3(1.5,1.25,1.15)*(.7+.6*vn(r*vec3(9.,9.,4.)));' });
      const h = scalp = Flesh.open('hair'); mesh(Flesh.geometry(h), hm); sets.push({ m: h, cloth: true });
      mesh(Flesh.geometry(Flesh.open('lashes')), std({ map: smp('lashes'), color: '#443a3a', roughness: 0.8, transparent: true, depthWrite: false, side: THREE.DoubleSide }), false).renderOrder = 2;
      mesh(Flesh.geometry(Flesh.open('eyes')), std({ map: smp('eyes'), roughness: 0.06, envMapIntensity: 1.6 }), false);
      mesh(Flesh.geometry(Flesh.open('teeth')), Tex.surf(std({ map: smp('teeth'), color: '#d8cfc0', roughness: 0.28 }), { shade: true }), false);
      mesh(Flesh.geometry(Flesh.smooth(Flesh.open('tongue'))), Tex.surf(std({ map: smp('tongue'), color: '#e08a86', roughness: 0.35 }), { tex: 'skin', scale: 4, amp: 0.02, shade: true }), false);
    },
    () => { // 팔다리 털과 수염: 모기 눈에는 다 보여요
      const r = Tex.seed(31), want = Flesh.LITE ? 5000 : 15000, m = body, tri = [], acc = []; let sum = 0;
      const browAt = (x, z) => { const t = (x - 0.13) / 0.42, m = -6.19 - Math.sin(clamp(t, 0, 1) * 2.6 + 0.1) * 0.045 + clamp(t - 0.6, 0, 1) * 0.09; return t > 0 && t < 1 && Math.abs(z - m) < 0.046 * Math.min(1, 0.55 + t * 2) * (1 - t * t * 0.8); };
      const wt = (v, ids) => { let s = 0; for (let k = 0; k < 4; k++) if (ids.includes(m.bi[v * 4 + k])) s += m.bw[v * 4 + k]; return s; };
      const ID = (n) => SIDES.map((s) => at[n + s]), F = [...ID('fore'), ...ID('fore2')], SH = ID('shin'), TH = ID('thigh'), UA = ID('arm'), HD = ID('hand'), JW = [at.jaw, at.head], a = V(), b = V(), c = V(), n = V();
      for (let f = 0; f < m.f.length; f += 4) {
        const v = m.f[f]; let den = wt(v, F) * 1.0 + wt(v, SH) * 1.25 + wt(v, TH) * 0.45 + wt(v, UA) * 0.12 + wt(v, HD) * 0.22; const y = m.pos[v * 3 + 1], z = m.pos[v * 3 + 2], x = Math.abs(m.pos[v * 3]);
        n.fromArray(m.nor, v * 3); const sd = m.pos[v * 3] > 0 ? 'R' : 'L';
        if (wt(v, F) + wt(v, HD) > 0.4) den *= clamp(0.35 - n.dot(rest[sd].palm) * 0.9, 0, 1); // 손바닥 쪽은 매끈해요
        const beard = wt(v, JW) > 0.6 && z > -5.62 && z < -4.75 && y > -0.1 && !(x < 0.34 && y > 1.12 && z < -5.17 && z > -5.52); if (beard) den = 62; const brow = !beard && wt(v, JW) > 0.6 && y > 0.9 && browAt(x, z); if (brow) den = 150;
        if (den < 0.02) continue;
        a.fromArray(m.pos, v * 3); b.fromArray(m.pos, m.f[f + 1] * 3); c.fromArray(m.pos, m.f[f + 2] * 3); const ar = b.sub(a).cross(c.sub(a)).length() * den; sum += ar; tri.push([f, beard ? 1 : brow ? 2 : 0]); acc.push(sum);
      }
      const P = [], N = [], BI = [], BW = [], X = [], p = V(), d = V(), side = V();
      for (let i = 0; i < want; i++) {
        const q = r() * sum; let lo = 0, hi = acc.length - 1; while (lo < hi) { const k = (lo + hi) >> 1; if (acc[k] < q) lo = k + 1; else hi = k; }
        const [f, beard] = tri[lo], u = r(), w = r(), va = m.f[f], vb = m.f[f + 1], vc = m.f[f + 2], vd = m.f[f + 3], bl = (o, s) => { for (let k = 0; k < 3; k++) o.setComponent(k, (s[va * 3 + k] * (1 - u) + s[vb * 3 + k] * u) * (1 - w) + (s[vd * 3 + k] * (1 - u) + s[vc * 3 + k] * u) * w); return o; };
        bl(p, m.pos); bl(n, m.nor).normalize(); const sd = p.x > 0 ? 'R' : 'L', leg = p.z > 1, bn = BONES[at[(leg ? 'shin' : 'fore') + sd]];
        d.copy(bn.b).sub(bn.a).normalize(); if (beard === 1) d.set(0, -0.3, 0.8); if (beard === 2) { if (!browAt(Math.abs(p.x), p.z)) continue; d.set(p.x > 0 ? 1 : -1, 0, -0.75 + Math.abs(p.x) * 1.5); }
        d.addScaledVector(n, -d.dot(n)).normalize().addScaledVector(n, beard === 1 ? 0.9 : beard ? 0.4 : 0.45 + r() * 0.35); d.x += (r() - 0.5) * 0.7; d.y += (r() - 0.5) * 0.5; d.z += (r() - 0.5) * 0.7; d.normalize();
        const L = beard === 1 ? 0.012 + r() * 0.02 : beard ? 0.06 + r() * 0.05 : (0.09 + r() * 0.17) * (leg ? 1.2 : 0.9), wd = beard === 1 ? 0.0024 : beard ? 0.0034 : 0.0027; side.crossVectors(d, n).normalize().multiplyScalar(wd);
        const mid = p.clone().addScaledVector(d, L * 0.55), end = p.clone().addScaledVector(d, L).addScaledVector(n, -L * 0.22), v = [p.clone().add(side), p.clone().sub(side), mid.clone().addScaledVector(side, 0.7), mid.clone().addScaledVector(side, -0.7), end], o = P.length / 3;
        for (const e of v) { P.push(e.x, e.y, e.z); N.push(n.x, n.y, n.z); for (let k = 0; k < 4; k++) { BI.push(m.bi[va * 4 + k]); BW.push(m.bw[va * 4 + k]); } } X.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4);
      }
      { // 머리카락 가닥: 이마에서 정수리 쪽으로
        const h = scalp, hn = Flesh.normals(h.pos, h.f), head = at.head, cnt = Flesh.LITE ? 900 : 2600;
        for (let i = 0; i < cnt; i++) {
          const f = Math.floor(r() * (h.f.length / 4)) * 4, u = r(), w = r(), [va, vb, vc, vd] = [0, 1, 2, 3].map((k) => h.f[f + k]); for (const [o, s] of [[p, h.pos], [n, hn]]) for (let k = 0; k < 3; k++) o.setComponent(k, (s[va * 3 + k] * (1 - u) + s[vb * 3 + k] * u) * (1 - w) + (s[vd * 3 + k] * (1 - u) + s[vc * 3 + k] * u) * w);
          n.normalize(); if (n.dot(a.set(p.x, p.y - 0.3, p.z + 6.1)) < 0) n.negate(); const front = clamp((p.y - 0.5) / 0.7, 0, 1);
          d.set(-0.35 * front + (p.x > 0 ? 0.25 : -0.25) * (1 - front), -0.75 + front * 0.2, -1.0 * front + 0.5 * (1 - front)); d.addScaledVector(n, -d.dot(n)).normalize().addScaledVector(n, 0.12 + r() * 0.3); d.x += (r() - 0.5) * 0.35; d.y += (r() - 0.5) * 0.35; d.z += (r() - 0.5) * 0.35; d.normalize();
          const L = 0.2 + r() * 0.2; side.crossVectors(d, n).normalize().multiplyScalar(0.0042); const mid = p.clone().addScaledVector(d, L * 0.55), end = p.clone().addScaledVector(d, L).addScaledVector(n, -L * 0.25), v = [p.clone().add(side), p.clone().sub(side), mid.clone().add(side), mid.clone().sub(side), end], o = P.length / 3;
          for (const e of v) { P.push(e.x, e.y, e.z); N.push(n.x, n.y, n.z); BI.push(head, 0, 0, 0); BW.push(1, 0, 0, 0); } X.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4);
        }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(BI, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(BW, 4)); g.setIndex(X);
      hairOf = [mesh(g, std({ color: '#1c1210', roughness: 0.55, side: THREE.DoubleSide }), false)];
    },
  ];

  let blink = 3, clock = 0;
  function drawFace(dt) {
    blink -= dt; if (blink < 0) blink = 1.6 + Math.random() * 2.4;
    const o = Math.max(face.open, face.peek), mad = Math.max(face.open, face.mood * 0.6), bl = face.open > 0.8 && blink < 0.13 ? Math.sin((blink / 0.13) * Math.PI) : 0;
    const v = { close: clamp(1 - o * 1.15 + bl, 0, 1), wide: face.open * 0.75, mad: mad * 0.9, up: 0, open: face.jaw * 0.25, grit: face.open * 0.45 * (1 - Math.min(1, face.jaw * 1.6)), pucker: (1 - o) * (1 - face.breath) * 0.35 };
    for (const f of faces) for (const n in f.morphTargetDictionary) f.morphTargetInfluences[f.morphTargetDictionary[n]] = v[n] || 0;
  }

  // ---------- 매 순간 ----------
  function update(dt) {
    clock += dt; face.breath = Math.sin(clock * 1.6) * 0.5 + 0.5;
    k = Math.min(1, k + dt / span); now = k < 1 ? mixPose(from, to, ease(k)) : to;
    if (k < 1) now.root[1] += Math.sin(k * Math.PI) * 0.3;
    solve(); drawFace(dt);
  }
  function go(pose, time) { from = k < 1 ? now : to; to = pose; k = 0; span = time; }

  return {
    group, over, face, look, spot, clearSpots, POSES, BONES, at, M, I, dist, hit, kind, NAME, RATE, touch, where, update, JOBS, HC, SIDES,
    build() { update(0); }, sets, skinned, get now() { return now; }, get goal() { return to; }, get stamp() { return stamp; },
    get moving() { return k < 1; }, get progress() { return k; }, get aim() { return to === SIT ? 4 : POSES.indexOf(to); }, get pose() { return which; },
    bone: (id, p) => p.copy(BONES[at[id]].a).applyMatrix4(M[at[id]]), tip: (id, p) => p.copy(BONES[at[id]].b).applyMatrix4(M[at[id]]), head: (p) => p.copy(HC).applyMatrix4(M[at.head]),
    roll() { which = (which + 1 + Math.floor(Math.random() * (POSES.length - 1))) % POSES.length; go(POSES[which], 0.95); },
    sitUp() { go(SIT, 0.6); }, lieDown() { go(POSES[which], 1.3); },
    reset(n = 0) { which = n % POSES.length; from = to = POSES[which]; k = 1; for (const q in over) delete over[q]; Object.assign(face, { mood: 0, open: 0, jaw: 0, peek: 0 }); update(0); },
  };
})();
