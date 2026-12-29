// 침실. 1칸 = 10cm, 침대 윗면이 y = 0이에요. 창문은 발 쪽(+z), 머리맡은 -z.

const Room = (() => {
  const FLOOR = -4.6, CEIL = 17, X = 16, BACK = -11.6, FRONT = 20;
  const WIN = { x: 0.8, y: 7.2, w: 9.6, h: 8.4 };
  const WINDOW = new THREE.Vector3(WIN.x, WIN.y - 0.6, FRONT - 0.6);
  const group = new THREE.Group(), time = { value: 0 }, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp;
  // 부딪히는 상자들: [가운데 x, y, z, 반너비 x, y, z, 이름]
  const SOLID = [[0, -1.05, 1.2, 6.7, 1.05, 11, 'bed'], [0, 0.4, -10.7, 7.2, 5.0, 0.42, 'wood'], [9.7, -2.2, -8.3, 2.1, 2.4, 2.1, 'wood'], [0, -2.9, 1.2, 7.1, 0.9, 11.4, 'wood']];
  const HIDE = []; // 숨을 수 있는 까만 물건: { p, r, d(거리 식), name }

  const rnd = Tex.seed(7), LITE = Flesh.LITE;
  function canvas(w, h, draw, rx = 1, ry = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const std = (color, rough = 0.8, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...more });
  function add(geo, mat, x = 0, y = 0, z = 0, cast = true, to = group) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m; }
  function soft(w, h, d, r, seg = 4) { // 모서리가 둥근 상자
    const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2), p = g.attributes.position, n = g.attributes.normal, v = V(), c = V(), H = V(w / 2 - r, h / 2 - r, d / 2 - r), L = H.clone().negate();
    const f = (q, half, inner) => { const t = q / half, k = Math.abs(t); return Math.sign(t) * (k > 0.5 ? inner + ((k - 0.5) / 0.5) * (half - inner) : (k / 0.5) * inner); }; // 칸을 모서리 쪽으로 몰아요
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.set(f(v.x, w / 2, H.x), f(v.y, h / 2, H.y), f(v.z, d / 2, H.z)); c.copy(v).clamp(L, H); v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); p.setXYZ(i, v.x, v.y, v.z); }
    return g;
  }
  function join(list) { // 여러 모양을 하나로 (그리는 횟수를 줄여요)
    const P = [], N = [], U = [], X = []; for (const g of list) { const o = P.length / 3, a = g.attributes; P.push(...a.position.array); N.push(...a.normal.array); U.push(...(a.uv ? a.uv.array : new Float32Array(a.position.count * 2))); if (g.index) for (const i of g.index.array) X.push(i + o); else for (let i = 0; i < a.position.count; i++) X.push(i + o); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(X); return g;
  }
  const put = (g, x, y, z, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z));
  const cyl = (r1, r2, h, n = 16) => new THREE.CylinderGeometry(r1, r2, h, n), ball = (r, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b), tube = (pts, r, n = 24, k = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed), n, r, k, closed);
  const moldGeo = (f, lo, hi, h) => { const m = Mold.mesh(f, lo, hi, h), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(m.tri); return g; };

  // 나무판 그림: 옹이와 결
  const wood = (rgb, planks, across = 1, gap = 0.55) => (g, w, h) => {
    const H = h / planks;
    for (let i = 0; i < planks; i++) {
      let x = -rnd() * w; while (x < w) { const L = across ? w * (0.45 + rnd() * 0.4) : w * 2, k = 0.78 + rnd() * 0.4, y = i * H; g.save(); g.beginPath(); g.rect(x, y, L, H); g.clip(); g.fillStyle = `rgb(${rgb.map((v) => Math.min(255, v * k) | 0)})`; g.fillRect(x, y, L, H);
        const ky = y + rnd() * H, kx = x + L * (0.2 + rnd() * 0.6), knot = rnd() < 0.4 ? H * (0.1 + rnd() * 0.12) : 0, a = rnd() * 9, b = rnd() * 9;
        for (let j = 0; j < H / 2.2; j++) { const q = y - H * 0.2 + rnd() * H * 1.4; g.strokeStyle = rnd() > 0.35 ? `rgba(38,16,6,${0.04 + rnd() * 0.16})` : `rgba(255,214,160,${0.03 + rnd() * 0.08})`; g.lineWidth = 0.5 + rnd() * rnd() * 3; g.beginPath(); for (let u = 0; u <= L; u += 14) { const d = (x + u - kx) / (H * 0.9), e = knot ? Math.sign(q - ky) * knot * Math.exp(-d * d) * 1.6 : 0; g.lineTo(x + u, q + Math.sin((x + u) * 0.006 + a) * H * 0.05 + Math.sin((x + u) * 0.017 + b) * H * 0.02 + e); } g.stroke(); }
        if (knot) { for (let r = 5; r > 0; r--) { g.fillStyle = `rgba(48,20,8,${0.16})`; g.beginPath(); g.ellipse(kx, ky, knot * 1.5 * (r / 5), knot * 0.8 * (r / 5), 0, 0, 7); g.fill(); } }
        g.restore(); g.fillStyle = `rgba(20,8,3,${gap})`; g.fillRect(x, y, 2, H); x += L; }
      g.fillStyle = `rgba(20,8,3,${gap})`; g.fillRect(0, i * H, w, 2);
    }
  };
  const oak = () => (oak.m ||= Tex.surf(std('#ffffff', 0.5, { map: canvas(1024, 512, wood([116, 66, 38], 2, 0, 0)) }), { tex: 'grain', scale: 0.32, amp: 0.012, color: 'rough=.8+.5*vn(r*3.);', ao: 'mix(.35,1.,smoothstep(-4.6,-1.4,vR.y))' }));
  const metal = std('#d8b56a', 0.28, { metalness: 0.9 }), steel = std('#c9ced8', 0.3, { metalness: 0.85 });
  // 벽과 물건 사이의 그늘: 바닥에 닿는 물건들 [x, z, 반너비, 반너비, 퍼짐]
  const REST = [[0, 1.2, 7.1, 11.3, 1.7], [9.7, -8.3, 1.9, 1.9, 1], [-9.6, 9.6, 1.5, 1.5, 1.2], [10.6, 6.2, 1.6, 1.3, 0.8], [-12.2, 2.2, 1.7, 1.7, 0.5], [-12.4, -5.6, 1.3, 1.3, 0.6]];
  const corner = `(1.-.42*exp(-max(vR.y+4.6,0.)*.8)*step(.5,1.-abs(vN0.y)))*(1.-.42*exp(-max(17.-vR.y,0.)*.6)*step(.5,1.-abs(vN0.y)))*(1.-.42*exp(-(16.-abs(vR.x))*.8)*step(.5,1.-abs(vN0.x)))*(1.-.42*exp(-max(vR.z+11.6,0.)*.8)*step(.5,1.-abs(vN0.z)))*(1.-.42*exp(-max(20.-vR.z,0.)*.8)*step(.5,1.-abs(vN0.z)))`;
  const under = REST.map(([x, z, a, b, s]) => `(1.-.86*smoothstep(${s.toFixed(2)},-${s.toFixed(2)},length(max(abs(vR.xz-vec2(${x.toFixed(2)},${z.toFixed(2)}))-vec2(${(a - s * 0.4).toFixed(2)},${(b - s * 0.4).toFixed(2)}),0.))-${(s * 0.4).toFixed(2)}))`).join('*');

  let clockTex, shoe, cat, beam, dust, fan, glow, lastTime = ''; const dim = { value: 1 };
  const JOBS = [
    () => { // 벽과 바닥
      const L = FRONT - BACK, mz = (FRONT + BACK) / 2, H = CEIL - FLOOR, my = (CEIL + FLOOR) / 2;
      const fl = put(new THREE.PlaneGeometry(X * 2, L), 0, FLOOR, mz, -Math.PI / 2);
      add(fl, Tex.surf(std('#ffffff', 0.42, { map: canvas(LITE ? 1024 : 2048, LITE ? 1024 : 2048, wood([150, 100, 62], 7), 1.35, 1.35) }), { tex: 'grain', scale: 0.22, amp: 0.02, color: 'rough=.75+.6*vn(r*.9)+.25*vn(r*5.);', ao: `(${corner})*${under}` }), 0, 0, 0, false);
      // 벽지: 가는 줄무늬와 작은 나뭇잎
      const paper = canvas(512, 512, (g) => {
        g.fillStyle = '#5f8792'; g.fillRect(0, 0, 512, 512); for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#58808c' : '#638b95'; g.fillRect(i * 64, 0, 64, 512); g.fillStyle = 'rgba(233,221,190,.32)'; g.fillRect(i * 64, 0, 2, 512); }
        const leaf = (x, y, a) => { g.save(); g.translate(x, y); g.rotate(a); g.strokeStyle = g.fillStyle = '#d9cfae'; g.globalAlpha = 0.62; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 26); g.quadraticCurveTo(4, 0, 0, -26); g.stroke(); for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 9, 14 - i * 11, 9.5 - i, 3.6, -s * 0.55, 0, 7); g.fill(); } g.beginPath(); g.ellipse(0, -30, 3.4, 7, 0, 0, 7); g.fill(); g.restore(); };
        for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) leaf(64 + i * 128, 64 + j * 128 + (i % 2) * 64 - (i % 2 && j === 3 ? 0 : 0), (i + j) % 2 ? 0.25 : -0.25);
      });
      const wallMat = Tex.surf(std('#ffffff', 0.94, { map: paper, side: THREE.DoubleSide }), { tex: 'paper', scale: 0.55, amp: 0.009, color: 'diffuseColor.rgb*=.93+.1*vn(r*.5);', ao: corner });
      const wall = (w, h, x, y, z, ry) => { const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 6, uv.getY(i) * h / 6); add(put(g, x, y, z, 0, ry), wallMat, 0, 0, 0, false); };
      wall(X * 2, H, 0, my, BACK, 0); wall(L, H, -X, my, mz, Math.PI / 2); wall(L, H, X, my, mz, -Math.PI / 2);
      const s = new THREE.Shape([[-X - 3, FLOOR - 2], [X + 3, FLOOR - 2], [X + 3, CEIL + 9], [-X - 3, CEIL + 9]].map((p) => new THREE.Vector2(...p))); s.holes.push(new THREE.Path([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector2(-WIN.x + (a * WIN.w) / 2, WIN.y + (b * WIN.h) / 2))));
      const sg = new THREE.ShapeGeometry(s), su = sg.attributes.uv; for (let i = 0; i < su.count; i++) su.setXY(i, su.getX(i) / 6, su.getY(i) / 6); add(put(sg, 0, 0, FRONT, 0, Math.PI), wallMat);
      add(put(new THREE.PlaneGeometry(X * 2, L), 0, CEIL, mz, Math.PI / 2), Tex.surf(std('#d9d6cf', 0.96), { tex: 'paper', scale: 0.4, amp: 0.03, ao: corner }), 0, 0, 0, false);
      // 천장 등
      const glass = add(put(cyl(2.3, 2.5, 0.5, 40), 0, CEIL - 0.3, 3), std('#fff6e2', 0.4, { emissive: '#ffe3b0', emissiveIntensity: 0 }), 0, 0, 0, false); glow = glass.material; add(put(new THREE.TorusGeometry(2.5, 0.12, 10, 48), 0, CEIL - 0.5, 3, Math.PI / 2), metal, 0, 0, 0, false);
      const trim = std('#e9e1cf', 0.55), bx = (w, h, d, x, y, z) => put(soft(w, h, d, 0.05, 2), x, y, z);
      add(join([bx(X * 2, 1.15, 0.24, 0, FLOOR + 0.57, BACK + 0.12), bx(X * 2, 0.16, 0.34, 0, FLOOR + 1.15, BACK + 0.14), ...[-1, 1].flatMap((q) => [bx(0.24, 1.15, L, q * (X - 0.12), FLOOR + 0.57, mz), bx(0.34, 0.16, L, q * (X - 0.14), FLOOR + 1.15, mz)]), bx(X * 2, 0.5, 0.3, 0, CEIL - 0.25, BACK + 0.15), bx(0.3, 0.5, L, X - 0.15, CEIL - 0.25, mz), bx(0.3, 0.5, L, -X + 0.15, CEIL - 0.25, mz)]), trim, 0, 0, 0, false);
      const f = (w, h, x, y, d = 0.7, z = 0) => bx(w, h, d, WIN.x + x, WIN.y + y, FRONT - 0.1 + z); // 창틀
      add(join([f(WIN.w + 1.1, 0.6, 0, WIN.h / 2 + 0.25), f(WIN.w + 2, 0.4, 0, -WIN.h / 2 - 0.15, 1.8), f(0.6, WIN.h + 1, -WIN.w / 2 - 0.25, 0), f(0.6, WIN.h + 1, WIN.w / 2 + 0.25, 0), f(0.26, WIN.h, 0, 0, 0.3, 0.2), f(WIN.w, 0.22, 0, 1.3, 0.26, 0.2)]), trim);
      // 바깥: 달과 아파트 불빛
      const sky = canvas(1024, 512, (g, w, h) => {
        const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#0a1233'); a.addColorStop(0.6, '#22356f'); a.addColorStop(1, '#5a6494'); g.fillStyle = a; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(255,255,245,${0.1 + rnd() * rnd() * 0.9})`; g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.7, 0.4 + rnd() * 1.1, 0, 7); g.fill(); }
        const mo = g.createRadialGradient(420, 150, 20, 420, 150, 210); mo.addColorStop(0, 'rgba(255,250,225,.85)'); mo.addColorStop(0.2, 'rgba(190,208,255,.3)'); mo.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = mo; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fbf6e2'; g.beginPath(); g.arc(420, 150, 40, 0, 7); g.fill(); for (let i = 0; i < 26; i++) { const r = Math.sqrt(rnd()) * 32, t = rnd() * 6.3; g.fillStyle = `rgba(176,168,150,${0.12 + rnd() * 0.2})`; g.beginPath(); g.arc(420 + Math.cos(t) * r, 150 + Math.sin(t) * r, 2 + rnd() * 7, 0, 7); g.fill(); }
        for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(150,168,215,${0.05 + rnd() * 0.06})`; const y = 60 + rnd() * 260, x = rnd() * w; for (let k = 0; k < 9; k++) { g.beginPath(); g.ellipse(x + (rnd() - 0.5) * 220, y + (rnd() - 0.5) * 22, 50 + rnd() * 60, 9 + rnd() * 9, 0, 0, 7); g.fill(); } }
        for (const [d, c, lo] of [[0, '#2c3a69', 70], [1, '#172046', 40]]) for (let x = -20; x < w; ) { const b = 58 + rnd() * 52, t = h - lo - 70 - rnd() * (d ? 120 : 190); g.fillStyle = c; g.fillRect(x, t, b, h); g.fillRect(x + b * 0.3, t - 9, b * 0.3, 10); if (d) for (let yy = t + 10; yy < h - 8; yy += 11) for (let xx = x + 6; xx < x + b - 8; xx += 10) { const q = rnd(); g.fillStyle = q > 0.84 ? ['#ffdf9c', '#ffeccb', '#cfe2ff'][Math.floor(rnd() * 3)] : 'rgba(70,86,140,.35)'; g.fillRect(xx, yy, 6, 6); } x += b + rnd() * 26; }
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ map: sky, fog: false })); m.position.set(0, 9, 42); m.rotation.y = Math.PI; group.add(m);
    },
    () => { // 침대, 협탁
      add(put(soft(13.4, 2.1, 22, 0.42, 7), 0, -1.05, 1.2), Bedding.sheet);
      const rim = (y) => { const w = 6.7, a = [], r = 0.45; for (const [sx, sz, t] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let i = 0; i < 4; i++) { const q = (t + i / 3) * Math.PI / 2; a.push(V(sx * (w - r) + Math.cos(q) * r, y, 1.2 + sz * (11 - r) + Math.sin(q) * r)); } return tube(a, 0.055, 220, 6, true); };
      add(join([rim(-0.42), rim(-1.72)]), std('#c9d2e2', 0.9), 0, 0, 0, false);
      add(put(soft(14.2, 1.5, 22.8, 0.2), 0, -2.85, 1.2), oak()); add(put(soft(13.6, 0.3, 22.2, 0.1), 0, -2.05, 1.2), oak());
      const hb = new THREE.Shape(); hb.moveTo(-7.2, -4.6); hb.lineTo(-7.2, 3.6); hb.bezierCurveTo(-7.2, 5.4, -4, 4.7, -2.6, 5.4); hb.bezierCurveTo(-1, 6.3, 1, 6.3, 2.6, 5.4); hb.bezierCurveTo(4, 4.7, 7.2, 5.4, 7.2, 3.6); hb.lineTo(7.2, -4.6);
      const g = new THREE.ExtrudeGeometry(hb, { depth: 0.5, bevelSize: 0.16, bevelThickness: 0.16, bevelSegments: 4, curveSegments: 20 }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.09, uv.getY(i) * 0.09); add(g, oak(), 0, 0, -11.2);
      for (const x of [-4.6, 0, 4.6]) add(soft(x ? 3.6 : 4.2, x ? 3.4 : 4, 0.16, 0.07, 3), oak(), x, 2.0, -10.5); // 머리판 장식
      for (const x of [-6.6, 6.6]) add(join([put(cyl(0.42, 0.34, 3.4), x, -2.9, 12), put(ball(0.52), x, -1, 12), put(new THREE.TorusGeometry(0.42, 0.07, 8, 24), x, -1.35, 12, Math.PI / 2)]), oak());
      add(join([put(soft(4.2, 0.36, 4.2, 0.12), 9.7, 0, -8.3), put(soft(3.8, 3.2, 3.8, 0.1), 9.7, -1.75, -8.3), ...[[8, -10], [11.4, -10], [8, -6.7], [11.4, -6.7]].map(([x, z]) => put(cyl(0.2, 0.12, 1.4, 12), x, -3.95, z)), ...[-1, -2.5].map((y) => put(soft(3.2, 1.2, 0.2, 0.07), 9.7, y, -6.35))]), oak());
      add(join([-1, -2.5].flatMap((y) => [put(tube([V(-0.4, 0, 0), V(-0.36, -0.02, 0.16), V(0, -0.05, 0.2), V(0.36, -0.02, 0.16), V(0.4, 0, 0)], 0.05), 9.7, y, -6.24)])), metal);
    },
    () => { // 버섯 모양 수면등, 시계, 물컵, 전화기
      const pts = []; for (let i = 0; i <= 18; i++) { const a = (i / 18) * 1.62; pts.push(new THREE.Vector2(Math.sin(a) * 1.05, Math.cos(a) * 0.82)); } for (const [x, y] of [[0.98, -0.1], [0.7, -0.04], [0.4, 0.02]]) pts.push(new THREE.Vector2(x, y)); pts.reverse();
      const cap = add(put(new THREE.LatheGeometry(pts, 44), 10.4, 1.35, -9.1), Tex.surf(std('#d8431f', 0.32, { emissive: '#ff4a12', emissiveIntensity: 0.9, side: THREE.DoubleSide }), { color: 'vec3 q=(r-vec3(10.4,1.35,-9.1))/vec3(1.05,.82,1.05);float sp=0.;' + [[0.3, 0.5, 0.2], [1.6, 0.75, 0.24], [2.7, 0.45, 0.16], [4, 0.8, 0.22], [5.2, 0.55, 0.19], [0.2, 1.15, 0.15], [2.2, 1.2, 0.18], [3.3, 1.2, 0.13], [5.5, 1.15, 0.16], [1.1, 1.3, 0.1], [4.6, 1.3, 0.12]].map(([a, b, r]) => `sp=max(sp,smoothstep(${(r + 0.02).toFixed(3)},${(r - 0.02).toFixed(3)},distance(q,vec3(${(Math.sin(b) * Math.cos(a)).toFixed(3)},${Math.cos(b).toFixed(3)},${(Math.sin(b) * Math.sin(a)).toFixed(3)}))));`).join('') + 'diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.9,.72),sp);totalEmissiveRadiance=mix(totalEmissiveRadiance*(.55+.7*smoothstep(.9,.1,q.y)),vec3(1.1,.72,.36),sp*.8);' }), 0, 0, 0, false); void cap;
      add(put(cyl(0.34, 0.5, 1.25, 28), 10.4, 0.8, -9.1), std('#fff0d0', 0.6, { emissive: '#ffb765', emissiveIntensity: 0.8 }), 0, 0, 0, false); add(put(cyl(0.72, 0.76, 0.1, 32), 10.4, 0.23, -9.1), oak());
      const box = add(soft(1.9, 0.95, 0.75, 0.16), std('#23252e', 0.35), 8.8, 0.68, -7.2); box.rotation.y = -0.45; clockTex = canvas(256, 112, () => {}); const face = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.7), new THREE.MeshBasicMaterial({ map: clockTex })); face.position.set(0, 0, 0.385); box.add(face);
      const wall = [[0, 0], [0.4, 0], [0.42, 0.03], [0.5, 1.5], [0.485, 1.52], [0.47, 1.5], [0.4, 0.1], [0, 0.1]].map((p) => new THREE.Vector2(...p));
      const cup = add(new THREE.LatheGeometry(wall, 40), new THREE.MeshPhysicalMaterial({ color: '#dff0ff', roughness: 0.03, transparent: true, opacity: 0.28, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 2 }), 11, 0.19, -7.1, false); cup.renderOrder = 2;
      const wtr = add(cyl(0.45, 0.41, 0.85, 32), std('#9cc7ea', 0.02, { transparent: true, opacity: 0.4, envMapIntensity: 1.6 }), 11, 0.73, -7.1, false); wtr.renderOrder = 1;
      const ph = add(join([put(soft(0.78, 0.09, 1.6, 0.04), 9.75, 0.24, -7.0, 0, 0.35)]), std('#15161c', 0.12)); void ph; // 충전 중인 전화기와 줄
      add(tube([V(9.45, 0.25, -7.78), V(9.2, 0.22, -8.4), V(8.6, 0.21, -9.2), V(8.2, 0.21, -10.1), V(7.8, -0.6, -10.6), V(7.7, -3, -11)], 0.035, 40, 6), std('#eceff4', 0.5));
      // 벽 그림과 선반
      const poster = canvas(512, 680, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#f2d9a8'); a.addColorStop(0.5, '#e8a878'); a.addColorStop(1, '#6d6a8a'); g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = '#d5512f'; g.beginPath(); g.arc(256, 236, 104, 0, 7); g.fill(); for (let i = 0; i < 6; i++) { g.fillStyle = ['#8a7f95', '#6b6f8f', '#4d5b80', '#36496f', '#24395c', '#152743'][i]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 4) g.lineTo(x, 330 + i * 56 + Math.sin(x * 0.012 + i * 2.1) * 34 + Math.sin(x * 0.031 + i) * 14 + Math.sin(x * 0.09 + i * 5) * 3); g.lineTo(w, h); g.fill(); } g.globalAlpha = 0.07; for (let i = 0; i < 14000; i++) { g.fillStyle = rnd() > 0.5 ? '#fff' : '#000'; g.fillRect(rnd() * w, rnd() * h, 2, 2); } });
      const pic = (w, h, x, y, z, ry, map) => { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = ry; group.add(q); const b = 0.32; add(join([put(soft(w + b * 2, b, 0.36, 0.06, 3), 0, h / 2 + b / 2, 0), put(soft(w + b * 2, b, 0.36, 0.06, 3), 0, -h / 2 - b / 2, 0), put(soft(b, h, 0.36, 0.06, 3), w / 2 + b / 2, 0, 0), put(soft(b, h, 0.36, 0.06, 3), -w / 2 - b / 2, 0, 0)]), oak(), 0, 0, 0, true, q); add(new THREE.PlaneGeometry(w, h), std('#f4efe4', 0.9), 0, 0, 0.02, false, q); add(new THREE.PlaneGeometry(w - 0.8, h - 0.8), std('#ffffff', 0.85, { map }), 0, 0, 0.04, false, q); };
      pic(5, 6.6, -10.5, 8, BACK + 0.2, 0, poster);
      pic(4.4, 3.4, X - 0.2, 6.5, 4, -Math.PI / 2, canvas(512, 384, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#86bcd0'); a.addColorStop(1, '#e8efd8'); g.fillStyle = a; g.fillRect(0, 0, w, h); for (let i = 0; i < 4; i++) { g.fillStyle = ['#8fb39a', '#6b9a78', '#4c805d', '#356647'][i]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 6) g.lineTo(x, 190 + i * 46 + Math.sin(x * 0.01 + i * 1.9) * 32); g.lineTo(w, h); g.fill(); } for (let i = 0; i < 130; i++) { const x = rnd() * w, y = 270 + rnd() * 110, s = 5 + rnd() * 9; g.fillStyle = '#2f5a3e'; g.beginPath(); g.moveTo(x - s, y); g.lineTo(x, y - s * 3); g.lineTo(x + s, y); g.fill(); } }));
      add(put(soft(7, 0.32, 2, 0.08), 9.8, 7.2, BACK + 1), oak()); add(join([7.2, 12.4].map((x) => put(soft(0.24, 1.1, 1.5, 0.08, 3), x, 6.6, BACK + 0.8))), oak());
      const cols = ['#b34a30', '#2d7a73', '#d59f38', '#e5d8bd', '#4c5f9c', '#74354c', '#c97a4e', '#3c4a3e']; let bx = 6.7;
      for (let i = 0; i < 11; i++) { // 책: 겉장, 종이, 등에 금줄
        const w = 0.3 + rnd() * 0.34, h = 1.9 + rnd() * 0.9, d = 1.35 + rnd() * 0.15, q = new THREE.Group(); q.position.set(bx + w / 2, 7.36, BACK + 1); if (i === 10) { q.rotation.z = -0.24; q.position.x += 0.35; } group.add(q);
        const cm = std(cols[i % 8], 0.72); add(join([put(soft(w, h, 0.07, 0.03, 2), 0, h / 2, d / 2), put(soft(0.05, h, d, 0.02, 2), -w / 2 + 0.025, h / 2, 0), put(soft(0.05, h, d, 0.02, 2), w / 2 - 0.025, h / 2, 0)]), cm, 0, 0, 0, true, q); add(put(new THREE.BoxGeometry(w - 0.1, h - 0.1, d - 0.08), 0, h / 2, -0.03), std('#e9e0cb', 0.95), 0, 0, 0, false, q);
        add(join([0.82, 0.76, 0.2].map((k) => put(new THREE.BoxGeometry(w * 0.86, 0.035, 0.02), 0, h * k, d / 2 + 0.04))), metal, 0, 0, 0, false, q); bx += w + 0.02;
      }
      add(new THREE.LatheGeometry([[0, 0], [0.44, 0], [0.62, 0.95], [0.68, 0.95], [0.68, 1.1], [0.58, 1.1], [0.52, 0.9], [0, 0.88]].map((p) => new THREE.Vector2(...p)), 32), Tex.surf(std('#c4714a', 0.85), { tex: 'paper', scale: 1.2, amp: 0.02 }), 12.2, 7.36, BACK + 1);
      const lg = []; for (let i = 0; i < 16; i++) { const a = i * 2.4, L = 1.2 + (i % 5) * 0.28, g = new THREE.PlaneGeometry(0.2, L, 2, 8), p = g.attributes.position; for (let k = 0; k < p.count; k++) { const t = p.getY(k) / L + 0.5, w = Math.sin(Math.min(1, t * 1.15 + 0.12) * Math.PI) * 1.1; p.setXYZ(k, p.getX(k) * w, t * L * (1 - t * 0.22), t * t * L * 0.55 + Math.abs(p.getX(k)) * 0.35); } g.computeVertexNormals(); lg.push(put(g, 12.2 + Math.sin(a) * 0.14, 8.25, BACK + 1 + Math.cos(a) * 0.14, 0, a)); } add(join(lg), std('#4f8a55', 0.55, { side: THREE.DoubleSide }));
    },
    () => { // 러그, 삼선 슬리퍼
      const rug = canvas(1024, 1024, (g) => { for (const [r, c] of [[512, '#a34a35'], [470, '#e4d3a8'], [444, '#2c6a66'], [350, '#e4d3a8'], [326, '#bd7d3c'], [210, '#e4d3a8'], [186, '#a34a35']]) { g.fillStyle = c; g.beginPath(); g.arc(512, 512, r, 0, 7); g.fill(); } for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; g.save(); g.translate(512 + Math.cos(a) * 397, 512 + Math.sin(a) * 397); g.rotate(a + 0.785); g.fillStyle = i % 2 ? '#e4d3a8' : '#d08a42'; g.fillRect(-17, -17, 34, 34); g.restore(); } for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; g.save(); g.translate(512 + Math.cos(a) * 268, 512 + Math.sin(a) * 268); g.rotate(a); g.fillStyle = '#5a2c22'; g.beginPath(); g.ellipse(0, 0, 34, 13, 0, 0, 7); g.fill(); g.restore(); } });
      const rm = Tex.surf(std('#ffffff', 0.98, { map: rug }), { tex: 'fuzz', scale: 1.1, amp: 0.09, color: 'diffuseColor.rgb*=.7+.55*tri3(vec3(0.,1.,0.),r*1.1);' }); add(put(cyl(6.4, 6.45, 0.22, 72), 1, FLOOR + 0.11, 15), [std('#8f3a28', 0.95), rm, std('#8f3a28')]);
      const fr = []; for (let i = 0; i < 150; i++) { const a = (i / 150) * 6.283; fr.push(put(new THREE.BoxGeometry(0.5, 0.05, 0.09), 1 + Math.cos(a) * 6.6, FLOOR + 0.05, 15 + Math.sin(a) * 6.6, 0, -a + (rnd() - 0.5) * 0.5)); } add(join(fr), std('#e4d3a8', 0.95), 0, 0, 0, false);
      // 발바닥 모양 밑창 + 줄 세 개 그려진 띠
      const o = new THREE.Shape(); o.moveTo(0, 1.42); o.bezierCurveTo(0.52, 1.42, 0.62, 0.8, 0.5, 0.2); o.bezierCurveTo(0.42, -0.3, 0.5, -0.8, 0.42, -1.1); o.bezierCurveTo(0.3, -1.48, -0.34, -1.48, -0.42, -1.1); o.bezierCurveTo(-0.5, -0.7, -0.4, -0.2, -0.54, 0.4); o.bezierCurveTo(-0.62, 1.0, -0.46, 1.42, 0, 1.42);
      const sole = new THREE.ExtrudeGeometry(o, { depth: 0.16, bevelSize: 0.06, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 20 }); put(sole, 0, 0.05, 0, Math.PI / 2); { const p = sole.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, -p.getY(i) + 0.1 + Math.max(0, -p.getZ(i) - 0.3) * 0.08); sole.index || 0; sole.scale(1, 1, 1); sole.computeVertexNormals(); }
      const band = (() => { const P = [], N = [], U = [], X = [], nu = 28, nv = 10; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const a = Math.PI * (i / nu), v = j / nv, w = 0.6 - 0.05 * v, h = 0.52 + 0.14 * v; P.push(Math.cos(a) * w, 0.08 + Math.pow(Math.sin(a), 0.75) * h, 0.95 - v * 1.05 - Math.sin(a) * 0.08); N.push(0, 1, 0); U.push(i / nu, v); if (i < nu && j < nv) { const q = j * (nu + 1) + i; X.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(X); g.computeVertexNormals(); return g; })();
      const stripes = canvas(512, 256, (g, w, h) => { g.fillStyle = '#1b2547'; g.fillRect(0, 0, w, h); g.fillStyle = '#eef0ee'; for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(120 + i * 96, h - 18); g.lineTo(168 + i * 96, h - 18); g.lineTo(200 + i * 96, 18); g.lineTo(152 + i * 96, 18); g.fill(); } g.strokeStyle = 'rgba(255,255,255,.35)'; g.setLineDash([9, 7]); g.lineWidth = 2; for (const y of [9, h - 9]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } });
      const sm = Tex.surf(std('#26315c', 0.7), { tex: 'skin', scale: 1.4, amp: 0.02, color: 'diffuseColor.rgb*=mix(.7,1.15,smoothstep(.1,.25,r.y));' }), bm = std('#ffffff', 0.45, { map: stripes, side: THREE.DoubleSide });
      const mk = () => { const q = new THREE.Group(); add(sole, sm, 0, 0, 0, true, q); add(band, bm, 0, 0, 0, true, q); return q; };
      shoe = new THREE.Group(); shoe.add(mk()); shoe.visible = false; group.add(shoe);
      const a = mk(), b = mk(); a.position.set(9.0, FLOOR, -1.2); a.rotation.y = 1.25; b.position.set(9.5, FLOOR + 0.04, 1.3); b.rotation.set(0, 1.9, 0); group.add(a, b);
    },
    () => { // 검은 배낭: 숨는 곳
      const c = [10.6, -2.45, 6.2], { smin, smax } = Mold, rb = (x, y, z, a, b, d, r) => Math.hypot(Math.max(Math.abs(x) - a + r, 0), Math.max(Math.abs(y) - b + r, 0), Math.max(Math.abs(z) - d + r, 0)) + Math.min(Math.max(Math.abs(x) - a + r, Math.abs(y) - b + r, Math.abs(z) - d + r), 0) - r;
      const bag = (x, y, z) => { // 앞은 -x (침대 쪽)
        x -= c[0]; y -= c[1]; z -= c[2]; x -= y * -0.1; const top = (y + 2.1) / 4.2, w = 1 - Math.max(0, top - 0.6) * 0.5;
        let d = rb(x, y, z / w, 0.95, 2.05, 1.45, 0.7); d = smin(d, rb(x + 1.15, y + 0.75, z, 0.42, 1.0, 1.12, 0.32), 0.08); d = smin(d, rb(x + 1.0, y - 0.72, z, 0.25, 0.36, 0.95, 0.2), 0.07);
        for (const s of [-1, 1]) d = smin(d, rb(x + 0.1, y + 1.05, z - s * 1.5, 0.6, 0.85, 0.28, 0.24), 0.07);
        return d + 0.022 * Math.sin(y * 5 + z * 2.3) * Math.sin(z * 3.1 - y);
      }; void smax;
      const m = add(moldGeo(bag, [8, -4.75, 3.9], [12.4, 0.1, 8.6], LITE ? 0.15 : 0.11), Tex.surf(std('#3a3a48', 0.66), { tex: 'weave', scale: 2.0, amp: 0.02, color: `vec3 q=r-vec3(${c});float pk=smoothstep(.05,.0,abs(q.y+.75-.98))*step(q.x,-.95)*step(abs(q.z),1.1);diffuseColor.rgb*=1.-.55*pk;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.03,.03,.04),smoothstep(-1.6,-2.0,q.y));`, ao: 'mix(.3,1.,smoothstep(-4.6,-3.4,vR.y))' })); void m;
      const zip = std('#8b8f9c', 0.35, { metalness: 0.7 }), arc = (y, h, w, x) => { const p = []; for (let i = 0; i <= 14; i++) { const a = Math.PI * (i / 14); p.push(V(c[0] + x + Math.sin(a) * 0.02, c[1] + y + Math.sin(a) * h, c[2] + Math.cos(a) * w)); } return tube(p, 0.035, 40, 6); };
      const onBag = (y, z, off = 0.0) => { let x = 8.2; for (let i = 0; i < 60; i++) { const d = bag(x, c[1] + y, c[2] + z); if (d < off + 0.01) break; x += Math.max(d - off, 0.01) * 0.9; } return V(x, c[1] + y, c[2] + z); };
      const seam = (pts, r) => tube(pts.map(([y, z]) => onBag(y, z, r * 0.3)), r, pts.length * 5, 6); void arc;
      add(join([seam([...Array(17)].map((_, i) => { const a = Math.PI * (i / 16); return [0.55 + Math.sin(a) * 1.15, Math.cos(a) * 1.12]; }), 0.035), seam([[0.12, -0.98], [0.15, -0.5], [0.15, 0], [0.15, 0.5], [0.12, 0.98]], 0.035), seam([[0.82, -0.8], [0.84, 0], [0.82, 0.8]], 0.03)]), zip);
      const pull = (y, z) => { const p = onBag(y, z, 0.06); return [put(new THREE.TorusGeometry(0.07, 0.02, 6, 14), p.x, p.y, p.z, 0, Math.PI / 2), put(soft(0.05, 0.3, 0.09, 0.02, 2), p.x - 0.02, p.y - 0.22, p.z)]; }; add(join([...pull(1.45, 0.72), ...pull(0.1, -0.7), ...pull(0.8, 0.5)]), metal);
      add(join([put(tube([V(0, 0, -0.5), V(-0.05, 0.42, -0.35), V(-0.05, 0.5, 0), V(-0.05, 0.42, 0.35), V(0, 0, 0.5)], 0.1, 24, 8), c[0] + 0.25, c[1] + 1.98, c[2]), ...[-0.62, 0.62].map((z) => put(tube([V(0.7, 1.75, 0), V(1.35, 1.4, 0), V(1.6, 0.2, 0), V(1.35, -1.2, 0), V(0.8, -1.85, 0)], 0.15, 30, 8).scale(1, 1, 1.6), c[0], c[1], c[2] + z))]), Tex.surf(std('#2c2c39', 0.8), { tex: 'weave', scale: 1.4, amp: 0.03 }));
      const tag = add(new THREE.PlaneGeometry(0.62, 0.34), std('#ffffff', 0.8, { map: canvas(128, 72, (g) => { g.fillStyle = '#b5472e'; g.fillRect(0, 0, 128, 72); g.strokeStyle = '#f2e2c4'; g.lineWidth = 3; g.setLineDash([6, 4]); g.strokeRect(6, 6, 116, 60); g.setLineDash([]); g.beginPath(); g.moveTo(28, 52); g.lineTo(52, 22); g.lineTo(66, 42); g.lineTo(78, 28); g.lineTo(100, 52); g.stroke(); }) })); tag.position.copy(onBag(-0.75, 0, 0.012)); tag.rotation.y = -Math.PI / 2;
      HIDE.push({ p: V(...c), r: 2.6, d: bag, name: '가방' });
    },
    () => { // 고양이와 걸상: 숨는 곳. 고양이는 눈으로 모기를 따라봐요.
      const c = [-9.6, -0.9, 9.6], { smin, smax, egg, rod } = Mold;
      const cu = std('#d99a4e', 0.95); add(put(soft(4.7, 0.5, 4.7, 0.24, 5), c[0], c[1] - 0.25, c[2]), Tex.surf(cu, { tex: 'weave', scale: 1.8, amp: 0.016, color: 'vec2 k=abs(fract(r.xz*.75)-.5);diffuseColor.rgb*=.8+.2*smoothstep(.02,.1,min(k.x,k.y));', height: 'vec2 k=abs(fract(vR.xz*.75)-.5);hh=.05*smoothstep(0.,.2,min(k.x,k.y));' }));
      add(join([put(cyl(2.2, 2.2, 0.3, 48), c[0], c[1] - 0.62, c[2]), ...[0, 1, 2, 3].map((i) => { const a = 0.785 + i * 1.571; return put(cyl(0.19, 0.12, 3.3, 12), c[0] + Math.cos(a) * 1.72, c[1] - 2.2, c[2] + Math.sin(a) * 1.72, Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1); }), ...[0, 1].map((i) => put(cyl(0.1, 0.1, 3.3, 10), c[0], c[1] - 2.6, c[2], Math.PI / 2, 0, i * Math.PI / 2 + 0.785))]), oak());
      // 식빵 굽는 자세: 앞은 +x. 배는 쿠션에 눌려요.
      const H = [1.32, 1.38, -0.12]; // 머리 자리
      const face = (x, y, z) => { const a = -0.12, k = Math.cos(a), s = Math.sin(a); return [x - H[0], (y - H[1]) * k - (x - H[0]) * s, z - H[2]]; };
      const shape = (x, y, z) => {
        x -= c[0]; y -= c[1]; z -= c[2]; if (y < -0.4) return 0.5 - y;
        let d = egg(x, y, z, [-0.55, 0.72, 0.05], [1.35, 0.95, 1.0]);           // 엉덩이와 등
        d = smin(d, egg(x, y, z, [0.45, 0.78, -0.02], [0.98, 0.82, 0.78]), 0.5);   // 가슴
        for (const s of [-1, 1]) { d = smin(d, egg(x, y, z, [-0.75, 0.42, 0.05 + s * 0.78], [0.78, 0.52, 0.38]), 0.18); d = smin(d, rod(x, y, z, [0.55, 0.24, s * 0.36], [1.42, 0.17, s * 0.27], 0.23, 0.19), 0.14); d = smin(d, egg(x, y, z, [-0.02, 0.16, 0.05 + s * 0.95], [0.42, 0.17, 0.2]), 0.12); }
        d = smin(d, rod(x, y, z, [0.75, 0.95, -0.05], [H[0] - 0.15, H[1] - 0.1, H[2]], 0.55, 0.42), 0.25);
        const [u, v, w] = face(x, y, z); let h = egg(u, v, w, [0, 0, 0], [0.52, 0.47, 0.56]);
        for (const s of [-1, 1]) { h = smin(h, egg(u, v, w, [0.34, -0.17, s * 0.13], [0.2, 0.14, 0.16]), 0.07); h = smin(h, egg(u, v, w, [0.18, -0.12, s * 0.34], [0.26, 0.22, 0.2]), 0.1);
          // 귀: 뒤가 둥근 세모
          const ex = u + 0.06, ey = v - 0.3, ez = w * s - 0.33, t = Math.max(0, Math.min(1, ey / 0.52)); let ear = Math.max(Math.hypot(ex * 2.4, (ez - 0.06 * t) * 1.12) - 0.3 * (1 - t) - 0.02, ey - 0.52, -ey - 0.12) * 0.7; ear = smax(ear, -(Math.hypot((ex - 0.12) * 2.2, (ez - 0.06 * t) * 1.25) - 0.215 * (1 - t)) * 0.7, 0.03); h = smin(h, ear, 0.05); h = smax(h, -egg(u, v, w, [0.49, 0.07, s * 0.215], [0.115, 0.1, 0.125]), 0.05); }
        h = smin(h, egg(u, v, w, [0.3, -0.28, 0], [0.17, 0.1, 0.17]), 0.06); d = smin(d, h, 0.07);
        const a = Math.atan2(z - 0.05, x + 0.25), R = Math.hypot(x + 0.25, z - 0.05); let tl = a > -2.9 && a < 1.0 ? Math.hypot(R - (1.42 + 0.12 * Math.cos(a)), y - 0.2) - 0.19 - 0.03 * Math.sin(a * 2) : 9; if (a >= 1.0) tl = Math.hypot(x + 0.25 - Math.cos(1) * 1.48, y - 0.2, z - 0.05 - Math.sin(1) * 1.48) - 0.2; d = smin(d, tl, 0.06); // 앞발을 감싼 꼬리
        return smax(d, -y - 0.02, 0.06);
      };
      const g = moldGeo(shape, [-12.2, -1.05, 7.6], [-7.4, 1.65, 11.6], LITE ? 0.105 : 0.075); cat = new THREE.Group(); group.add(cat); cat.position.y = c[1]; cat.userData.y = c[1]; g.translate(0, -c[1], 0);
      const P = `vec3 q=r-vec3(${c[0].toFixed(2)},0.,${c[2].toFixed(2)});vec3 f=q-vec3(${H});float wz=0.;wz=max(wz,smoothstep(.02,-.05,length((f-vec3(.42,-.19,0.))/vec3(.9,.75,1.25))-.3));wz=max(wz,smoothstep(.06,-.04,abs(f.z)-.05-.0*f.y)*smoothstep(.34,.3,f.y)*step(.25,f.x));wz=max(wz,smoothstep(.05,-.06,length((q-vec3(1.18,.72,-.08))/vec3(.8,1.1,1.))-.4)*step(.7,q.x));wz=max(wz,step(1.22,q.x+.04*vn(q*20.))*step(q.y,.4));wz=max(wz,smoothstep(.1,0.,distance(q,vec3(.55,.2,1.25))-.27));float ear=smoothstep(.2,.32,f.y)*step(-.02,f.x)*smoothstep(.2,.1,abs(abs(f.z)-.36));vec3 furc=mix(vec3(.050,.045,.056),vec3(.74,.70,.65),wz);furc=mix(furc,vec3(.42,.2,.18),ear*.75*step(.0,vN0.x));`;
      const skin = Tex.surf(std('#ffffff', 0.9), { color: P + 'diffuseColor.rgb=furc*.55;' }); const base = add(g, skin, 0, 0, 0, true, cat); void base;
      // 털: 얇은 껍질을 여러 겹 겹쳐서 만들어요
      const N = LITE ? 7 : 16, layers = { value: N }, fur = new THREE.InstancedMesh(g, Tex.surf(std('#ffffff', 0.75, { alphaToCoverage: false }), {
        tex: 'fur', scale: 1.05, amp: 0, uniforms: { uLn: layers }, vhead: 'uniform float uLn;varying float vL;', head: 'varying float vL;',
        vert: `float layer=(float(gl_InstanceID)+1.)/uLn;vL=layer;vec3 cq=position-vec3(${c[0].toFixed(2)},0.,${c[2].toFixed(2)});float hd=smoothstep(.75,.45,distance(cq,vec3(${H})));float len=mix(.15,.06,hd)*mix(.45,1.,smoothstep(.15,.6,cq.y));vec3 comb=normalize(vec3(-1.,-.45,.0)-normal*dot(vec3(-1.,-.45,.0),normal)+1e-4);transformed+=normal*layer*len+comb*layer*layer*len*.75;`,
        color: 'vec3 w=pow(abs(vN0),vec3(4.));w/=w.x+w.y+w.z;float hh=tri3(w,r*uHS);if(hh<vL*.92+.06)discard;' + P + 'diffuseColor.rgb=furc*(.45+.95*vL)*(.8+.4*vn(r*7.));',
        glow: 'float fr=pow(1.-saturate(abs(dot(normal,normalize(vViewPosition)))),2.5);outgoingLight+=(reflectedLight.indirectDiffuse+reflectedLight.directDiffuse+vec3(.004))*fr*2.2*vL;',
      }), N); for (let i = 0; i < N; i++) fur.setMatrixAt(i, new THREE.Matrix4()); fur.receiveShadow = true; cat.add(fur);
      const cp = V(), mid = V(...c); fur.onBeforeRender = (r, s, cam) => { layers.value = fur.count; }; cat.userData.near = (cam) => { const D = cam.getWorldPosition(cp).distanceTo(mid); fur.count = Math.max(3, Math.round(N * clamp(1.25 - D / 14, 0.22, 1))); }; // 멀면 털 겹을 줄여요
      // 눈, 코, 수염
      const eyes = []; for (const s of [-1, 1]) { const e = new THREE.Group(); e.position.set(c[0] + H[0] + 0.43, H[1] + 0.09, c[2] + H[2] + s * 0.205); cat.add(e); eyes.push(e); add(ball(0.112, 28, 20), Tex.surf(std('#ffffff', 0.05, { envMapIntensity: 1.5 }), { color: 'vec2 q=r.zy/.112;float a=length(q);float slit=smoothstep(.05,-.02,abs(q.x)-.26*sqrt(max(0.,1.-q.y*q.y*1.4)));vec3 iris=mix(vec3(.62,.72,.12),vec3(.22,.42,.05),smoothstep(.2,.85,a))*(.8+.4*vn(vec3(atan(q.y,q.x)*9.,a*3.,1.)));diffuseColor.rgb=mix(iris,vec3(.004),max(slit,smoothstep(.8,.92,a)));if(r.x<0.)diffuseColor.rgb=vec3(.004);totalEmissiveRadiance=iris*(1.-max(slit,smoothstep(.75,.9,a)))*step(0.,r.x)*.35;' }), 0, 0, 0, false, e); }
      cat.userData.eyes = eyes; const nose = add(ball(0.055, 14, 10), std('#c97b7d', 0.4), c[0] + H[0] + 0.545, H[1] - 0.115, c[2] + H[2], false, cat); nose.scale.set(0.7, 0.7, 1.15);
      const wh = []; for (const s of [-1, 1]) for (let i = 0; i < 5; i++) wh.push(put(tube([V(0, 0, 0), V(0.08, 0.02 + i * 0.012, s * 0.3), V(-0.05, -0.02 + (i - 2) * 0.07, s * 0.66)], 0.0055, 10, 4), c[0] + H[0] + 0.46, H[1] - 0.17 + (i % 3) * 0.035, c[2] + H[2] + s * 0.14)); add(join(wh), std('#e9e6e0', 0.4), 0, 0, 0, false, cat);
      HIDE.push({ p: V(c[0], c[1] + 0.7, c[2]), r: 2.8, d: (x, y, z) => shape(x, y, z) - 0.07, name: '고양이' });
      SOLID.push([c[0], c[1] - 0.4, c[2], 2.3, 0.38, 2.3, 'stool']);
    },
    () => { // 검은 웃옷이 걸린 옷걸이: 숨는 곳
      const c = [-12.0, 2.55, -5.6];
      add(join([put(cyl(0.17, 0.2, 13, 14), c[0] - 0.75, 1.9, c[2]), put(cyl(1.5, 1.7, 0.32, 36), c[0] - 0.75, FLOOR + 0.16, c[2]), put(ball(0.27), c[0] - 0.75, 8.5, c[2]), ...[0, 1, 2, 3].map((i) => put(tube([V(0, 0, 0), V(0.45, 0.1, 0), V(0.95, 0.5, 0), V(1.05, 0.85, 0)], 0.1, 20, 8), c[0] - 0.75, 7.55, c[2], 0, i * 1.571))]), oak());
      const j = Flesh.open('jacket'), J = Flesh.smooth(j), g = Flesh.geometry(J), place = new THREE.Matrix4().makeRotationY(Math.PI / 2).setPosition(c[0], c[1], c[2]);
      g.applyMatrix4(place);
      add(g, Tex.surf(std('#ffffff', 0.86, { normalMap: Flesh.picture('jacketN', false), normalScale: new THREE.Vector2(1.2, 1.2), side: THREE.DoubleSide }), { tex: 'weave', scale: 1.6, amp: 0.02, shade: true, color: 'diffuseColor.rgb=vec3(.085,.082,.105)*(.8+.4*vn(r*4.));if(!gl_FrontFacing)diffuseColor.rgb=vec3(.12,.05,.06);' }));
      const ny = c[1] + 4.55; add(join([put(tube([V(0, -0.35, -1.7), V(0, 0.05, -0.8), V(0, 0.28, 0), V(0, 0.05, 0.8), V(0, -0.35, 1.7)], 0.12, 30, 8), c[0], ny, c[2])]), oak());
      add(put(tube([V(0, 0.25, 0), V(0, 0.75, 0), V(0, 0.95, 0.2), V(0, 1.25, 0.12), V(0, 1.3, -0.14), V(0, 1.1, -0.24)], 0.045, 30, 6), c[0], ny, c[2]), steel);
      // 가까운 꼭짓점의 면으로 거리를 재요
      const n0 = j.nor || Flesh.normals(j.pos, j.f), A = [], B = [], v = V(), w = V(), nm = new THREE.Matrix3().setFromMatrix4(place); for (let i = 0; i < j.n; i++) { v.fromArray(j.pos, i * 3).applyMatrix4(place); w.fromArray(n0, i * 3).applyMatrix3(nm); A.push(v.x, v.y, v.z); B.push(w.x, w.y, w.z); }
      const d = (x, y, z) => { let b = 1e9, k = 0; for (let i = 0; i < A.length; i += 3) { const p = A[i] - x, q = A[i + 1] - y, r = A[i + 2] - z, e = p * p + q * q + r * r; if (e < b) { b = e; k = i; } } const s = (x - A[k]) * B[k] + (y - A[k + 1]) * B[k + 1] + (z - A[k + 2]) * B[k + 2], q = Math.sqrt(b); return q > 0.6 ? q - 0.1 : Math.max(s, q - 0.45) - 0.03; };
      HIDE.push({ p: V(c[0], c[1] + 1.8, c[2]), r: 3.6, d, name: '검은 옷' });
    },
    () => { // 커튼, 달빛 줄기, 먼지, 선풍기
      const cm = Tex.surf(std('#cfc4ae', 0.92, { side: THREE.DoubleSide }), { tex: 'weave', scale: 0.8, amp: 0.02, uniforms: { uT: time }, vhead: 'uniform float uT;', vert: 'float dn=1.-uv.y;transformed.z+=(sin(uT*1.1+position.x*.5+dn*2.)*.3+.35)*dn*dn;transformed.x+=sin(uT*.8+dn*3.)*dn*.2;', color: 'float hem=smoothstep(.03,.0,abs(r.y+7.9));diffuseColor.rgb*=(1.-.25*hem)*(.9+.12*vn(r*2.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.22,.36,.42),smoothstep(-7.2,-7.24,r.y)*smoothstep(-7.5,-7.46,r.y)*.7);', glow: 'outgoingLight+=diffuseColor.rgb*vec3(.10,.13,.22)*uDim;', head: 'uniform float uDim;' });
      const old = cm.onBeforeCompile; cm.onBeforeCompile = (s) => { s.uniforms.uDim = dim; old(s); };
      for (const s of [-1, 1]) { // 주름은 위에서 촘촘하고 아래로 갈수록 넓어져요
        const nx = 150, g = new THREE.PlaneGeometry(4.8, 17.3, nx, 36), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 4.8 + 0.5, dn = 0.5 - p.getY(i) / 17.3, a = u * 7 * Math.PI * 2 + Math.sin(u * 9) * 0.7; p.setZ(i, (Math.sin(a) * (0.26 + 0.12 * dn) + Math.sin(a * 0.5 + 1) * 0.12 * dn)); p.setX(i, p.getX(i) * (0.92 + 0.12 * dn) + Math.cos(a) * 0.07); }
        g.computeVertexNormals(); const m = add(g, cm, WIN.x + s * 6.6, 4.3, FRONT - 1.35, false); m.rotation.y = Math.PI;
      }
      add(join([put(cyl(0.13, 0.13, 19, 16), WIN.x, 13.05, FRONT - 1.35, 0, 0, Math.PI / 2), ...[-1, 1].map((s) => put(ball(0.3), WIN.x + s * 9.6, 13.05, FRONT - 1.35)), ...[-1, 1].flatMap((s) => [...Array(8)].map((_, i) => put(new THREE.TorusGeometry(0.2, 0.035, 8, 20), WIN.x + s * 6.6 + (i - 3.5) * 0.6, 12.98, FRONT - 1.35, 0, Math.PI / 2)))]), metal);
      const pos = [], col = [], n = 9; // 달빛 줄기
      for (let i = 0; i < n; i++) { const x = WIN.x + ((i + 0.5) / n - 0.5) * WIN.w, dx = -1.9; for (const [a, y, z, k] of [[0, 3.2, 19.8, 1], [0, 11.2, 19.8, 1], [dx * 1.6, 1.5, -2, 0], [0, 3.2, 19.8, 1], [dx * 1.6, 1.5, -2, 0], [dx * 0.6, 0, 12.5, 0]]) { pos.push(x + a, y, z); col.push(k * 0.004, k * 0.006, k * 0.011); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.renderOrder = 3; group.add(beam);
      const dp = []; for (let i = 0; i < 240; i++) { const t = rnd(); dp.push(WIN.x + (rnd() - 0.5) * 9 - t * 3, 1 + rnd() * 9 * (1 - t * 0.6), 19 - t * 22); }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
      dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: canvas(32, 32, (g) => { const a = g.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 32, 32); }), color: '#cfe0ff', size: 0.06, transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending })); group.add(dust);
      // 선풍기
      fan = new THREE.Group(); fan.position.set(-12.2, FLOOR, 2.2); group.add(fan);
      const wh = std('#dfe3e8', 0.38), bl = std('#5a9fbe', 0.3, { transparent: true, opacity: 0.8, side: THREE.DoubleSide });
      add(join([put(new THREE.LatheGeometry([[0, 0], [1.75, 0], [1.8, 0.12], [1.7, 0.34], [0.6, 0.52], [0.32, 0.8], [0.27, 1.2], [0, 1.2]].map((p) => new THREE.Vector2(...p)), 44), 0, 0, 0), put(cyl(0.2, 0.24, 5.8, 18), 0, 3.6, 0)]), wh, 0, 0, 0, true, fan); add(join([0, 1, 2, 3].map((i) => put(cyl(0.13, 0.13, 0.08, 16), 1.0 + (i === 0 ? 0 : 0), 0.5, -0.45 + i * 0.3))), std('#4d7f95', 0.4), 0, 0, 0, false, fan);
      const hd = new THREE.Group(); hd.position.y = 7; fan.add(hd); fan.userData.head = hd; // 바람은 +x 쪽
      const mo = add(ball(0.7, 28, 20), wh, -0.55, 0, 0, true, hd); mo.scale.set(1.35, 1, 1);
      const sp = new THREE.Group(); sp.position.x = 0.45; hd.add(sp); fan.userData.spin = sp;
      for (let i = 0; i < 3; i++) { const s = new THREE.Shape(); s.moveTo(0, 0.2); s.bezierCurveTo(-0.9, 0.9, -0.9, 1.9, 0, 2.1); s.bezierCurveTo(0.7, 1.9, 0.55, 0.9, 0, 0.2); const b = add(new THREE.ShapeGeometry(s, 16), bl, 0, 0, 0, true, sp), h = new THREE.Group(); h.add(b); b.rotation.y = Math.PI / 2 + 0.35; h.rotation.x = i * 2.094; sp.add(h); }
      add(ball(0.34), wh, 0.1, 0, 0, false, sp);
      const cage = [0.15, 0.8].map((x) => put(new THREE.TorusGeometry(2.35, 0.055, 8, 56), x, 0, 0, 0, Math.PI / 2)); cage.push(put(cyl(0.55, 0.55, 0.05, 28), 1.0, 0, 0, 0, 0, Math.PI / 2));
      for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283, k = (r, x) => V(x, Math.cos(a) * r, Math.sin(a) * r); cage.push(tube([k(0.5, 1.0), k(1.4, 1.02), k(2.1, 0.94), k(2.35, 0.8), k(2.36, 0.15), k(2.0, -0.05), k(0.7, -0.1)], 0.018, 18, 4)); }
      add(join(cage), steel, 0, 0, 0, false, hd);
    },
  ];

  // ---------- 빛 ----------
  const key = new THREE.DirectionalLight('#9db8ff', 2.6), sky = new THREE.HemisphereLight('#4a63c4', '#2a1c3c', 1.0), lamp = new THREE.PointLight('#ff9a4c', 60, 26, 1.9), bulb = new THREE.PointLight('#ffe2b0', 0, 60, 1.2);
  key.castShadow = true; key.shadow.mapSize.set(LITE ? 1024 : 2048, LITE ? 1024 : 2048); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.035; key.shadow.radius = 2.2; Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 2, far: 60 });
  lamp.position.set(9.3, 2.7, -7.7); bulb.position.set(0, 14, 3);
  const env = { night: null, day: null }; let scene0 = null;
  function light(on) { // 불을 켜면 달빛 대신 천장 불빛이 그림자를 만들어요
    if (on) { key.color.set('#ffeed6'); key.intensity = 1.9; key.position.set(4, 24, 9); key.target.position.set(0, 0, 1.5); sky.color.set('#fff1dc'); sky.groundColor.set('#9a7760'); sky.intensity = env.day ? 0.55 : 1.4; lamp.intensity = 16; bulb.intensity = 16; }
    else { key.color.set('#c3d0ff'); key.intensity = 3.9; key.position.set(1.6, 10.9, 25); key.target.position.set(-0.2, 1, -1); sky.color.set('#8c9fe0'); sky.groundColor.set('#54425c'); sky.intensity = env.night ? 1.35 : 1.8; lamp.intensity = 62; bulb.intensity = 0; }
    dim.value = on ? 0.2 : 1; if (glow) glow.emissiveIntensity = on ? 2.2 : 0;
    if (beam) beam.visible = dust.visible = !on;
    if (scene0) { scene0.environment = on ? env.day : env.night; scene0.environmentIntensity = on ? 0.75 : 1.5; }
    key.target.updateMatrixWorld();
  }
  group.add(key, key.target, sky, lamp, bulb);
  function bake(renderer, scene, hide) { // 방을 한 번 둘러보고, 벽과 바닥에서 되비친 빛을 모든 물건에 얹어요
    const gen = new THREE.PMREMGenerator(renderer), size = LITE ? 128 : 256; for (const o of hide) o.visible = false; cat.visible = false;
    for (const on of [true, false]) { light(on); sky.intensity = on ? 1.1 : 1.3; renderer.shadowMap.needsUpdate = true; env[on ? 'day' : 'night'] = gen.fromScene(scene, 0.03, 0.1, 100, { size, position: V(0, 4.5, 3) }).texture; }
    for (const o of hide) o.visible = true; cat.visible = true; scene0 = scene; gen.dispose(); light(false);
  }

  // ---------- 부딪힘 ----------
  const hit = { d: 0, tag: '' }, ev = V();
  function dist(p) {
    let d = p.y - FLOOR, tag = 'wall';
    const put = (v, t) => { if (v < d) { d = v; tag = t; } };
    put(CEIL - p.y, 'wall'); put(X - Math.abs(p.x), 'wall'); put(p.z - BACK, 'wall'); put(FRONT - 0.3 - p.z, 'wall');
    for (const [x, y, z, a, b, c, t] of SOLID) { const qx = Math.abs(p.x - x) - a, qy = Math.abs(p.y - y) - b, qz = Math.abs(p.z - z) - c; put(Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0), t); }
    if (Math.hypot(p.x, p.z + 7) < 7) put(Bedding.pillowD(p.x, p.y, p.z), 'pillow');
    for (const h of HIDE) if (p.distanceTo(h.p) < h.r + 3) put(h.d(p.x, p.y, p.z), 'hide');
    hit.d = d; hit.tag = tag;
    return d;
  }

  return {
    group, JOBS, HIDE, WINDOW, WIN, dist, hit, light, bake, time, key, FLOOR, BACK, X, FRONT, CEIL,
    get shoe() { return shoe; }, get fan() { return fan; }, get cat() { return cat; },
    setClock(text, soon) {
      if (text === lastTime) return; lastTime = text;
      const g = clockTex.image.getContext('2d'); g.fillStyle = '#0a0c12'; g.fillRect(0, 0, 256, 112); g.fillStyle = soon ? '#ffb13d' : '#ff5a4a'; g.font = 'bold 84px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 60); clockTex.needsUpdate = true;
    },
    lod(cam) { cat.userData.near(cam); },
    update(dt, on, bug) {
      time.value += dt;
      if (dust) { dust.rotation.z = Math.sin(time.value * 0.13) * 0.02; dust.position.y = Math.sin(time.value * 0.3) * 0.25; }
      cat.scale.y = 1 + Math.sin(time.value * 1.9) * 0.008; for (const e of cat.userData.eyes) { e.getWorldPosition(ev); const a = Math.atan2(-(bug.z - ev.z), Math.max(bug.x - ev.x, 0.5)), b = Math.atan2(bug.y - ev.y, Math.hypot(bug.x - ev.x, bug.z - ev.z)); e.rotation.set(0, clamp(a, -0.55, 0.55), clamp(b, -0.4, 0.4), 'YZX'); }
      fan.visible = on; if (on) fan.userData.spin.rotation.x += dt * 21;
    },
  };
})();
