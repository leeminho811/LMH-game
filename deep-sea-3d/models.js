// 모든 3D 모델. 파일 없이 코드로 만들어요.
// 나중에 진짜 모델 파일(GLB)이나 그림으로 바꾸고 싶으면 여기 함수만 바꾸면 돼요.

const Models = (() => {
  const T = THREE;
  const C = (hex) => new T.Color(hex);
  const time = { value: 0 };

  // ---------- 도구 ----------
  // 여러 도형을 하나로 합쳐요. part = [도형, 색, { p: 위치, r: 회전, s: 크기, lum: 스스로 내는 빛 }]
  function merge(parts) {
    const pos = [], nor = [], col = [], lum = [], idx = [];
    const m = new T.Matrix4(), nm = new T.Matrix3(), v = new T.Vector3();
    for (const [geo, color, o = {}] of parts) {
      const s = o.s === undefined ? [1, 1, 1] : Array.isArray(o.s) ? o.s : [o.s, o.s, o.s];
      m.compose(new T.Vector3(...(o.p || [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(o.r || [0, 0, 0]))), new T.Vector3(...s));
      nm.getNormalMatrix(m);
      const from = pos.length / 3, P = geo.attributes.position, Q = geo.attributes.normal, K = geo.attributes.color, L = geo.attributes.lum;
      const c = color && C(color);
      for (let i = 0; i < P.count; i++) {
        v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
        v.fromBufferAttribute(Q, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
        if (c) col.push(c.r, c.g, c.b); else col.push(K.getX(i), K.getY(i), K.getZ(i));
        lum.push(o.lum !== undefined ? o.lum : L ? L.getX(i) : 0);
      }
      const flip = s[0] * s[1] * s[2] < 0;
      const I = geo.index ? Array.from(geo.index.array) : Array.from({ length: P.count }, (_, i) => i);
      for (let i = 0; i < I.length; i += 3) idx.push(from + I[i], from + I[i + (flip ? 2 : 1)], from + I[i + (flip ? 1 : 2)]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setAttribute('lum', new T.Float32BufferAttribute(lum, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    return g;
  }

  // 고리를 이어 붙여 몸통 만들기. ring = [z, y, 반너비, 반높이, 아래쪽 배율]. 앞은 +z
  function loft(rings, top, bottom, { sides = 16, belly = -0.1, blur = 0.35, spots = 0, fine = 3 } = {}) {
    // 고리 사이를 부드럽게 채워요.
    const full = rings.map((r) => [r[0], r[1], r[2], r[3], r[4] === undefined ? 1 : r[4]]), at = (i) => full[Math.max(0, Math.min(full.length - 1, i))];
    rings = [full[0]];
    for (let i = 1; i < full.length; i++) for (let k = 1; k <= fine; k++) {
      const t = k / fine, a = at(i - 2), b = at(i - 1), c = at(i), d = at(i + 1);
      rings.push(b.map((v, q) => { const w = 0.5 * (2 * v + (c[q] - a[q]) * t + (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t + (3 * v - a[q] - 3 * c[q] + d[q]) * t * t * t); return q > 1 ? Math.max(0.01, w) : w; }));
    }
    const pos = [], col = [], idx = [], a = C(top), b = C(bottom), c = new T.Color();
    rings.forEach(([z, y, w, h, low = 1], j) => {
      for (let i = 0; i < sides; i++) {
        const t = (i / sides) * Math.PI * 2, s = Math.sin(t);
        pos.push(Math.cos(t) * w, y + s * h * (s < 0 ? low : 1), z);
        const k = Math.max(0, Math.min(1, (s - belly) / blur + 0.5));
        c.copy(b).lerp(a, k);
        if (spots) c.multiplyScalar(1 - spots * World.noise(i * 1.7, j * 1.3, 5));
        col.push(c.r, c.g, c.b);
      }
      if (j) for (let i = 0; i < sides; i++) {
        const n = (i + 1) % sides, p = (j - 1) * sides, q = j * sides;
        idx.push(p + i, p + n, q + i, p + n, q + n, q + i);
      }
    });
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }

  const ball = (n = 14, m = 10) => new T.SphereGeometry(1, n, m);
  const box = (w, h, d) => new T.BoxGeometry(w, h, d);
  const cyl = (a, b, h, n = 12, open = false) => new T.CylinderGeometry(a, b, h, n, 1, open);
  const cone = (r, h, n = 8) => new T.ConeGeometry(r, h, n);
  const lathe = (pts, n = 20) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n);
  const bend = (pts, r, n = 16, k = 6) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => new T.Vector3(...p))), n, r, k);

  // 물결치는 띠 (해초)
  function ribbon(h, w, seg, c0, c1, turn) {
    const pos = [], nor = [], col = [], idx = [], a = C(c0), b = C(c1), c = new T.Color();
    for (let i = 0; i <= seg; i++) {
      const u = i / seg, ang = turn + u * 1.9, half = w * Math.sin(Math.PI * (0.12 + u * 0.88)) * (i % 2 ? 1 : 0.7);
      for (const s of [-1, 1]) {
        pos.push(Math.cos(ang) * half * s + Math.sin(turn) * u * u * 1.2, u * h, Math.sin(ang) * half * s + Math.cos(turn) * u * u * 1.2);
        nor.push(-Math.sin(ang) * 0.6, 0.6, Math.cos(ang) * 0.6);
        c.copy(a).lerp(b, u); col.push(c.r, c.g, c.b);
      }
      if (i) { const p = i * 2; idx.push(p - 2, p - 1, p, p - 1, p + 1, p); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
  }

  // 모든 모델이 같이 쓰는 재질. move: 움직이는 방법
  const MOVES = {
    sway: 'float ph = instanceMatrix[3].x * 0.7 + instanceMatrix[3].z; float b = pow(max(0.0, position.y), 1.4); transformed.x += sin(time * 0.9 + ph + position.y * 0.35) * b * 0.05; transformed.z += cos(time * 0.7 + ph + position.y * 0.3) * b * 0.04;',
    swim: 'float ph = float(gl_InstanceID) * 1.7; transformed.x += sin(time * 13.0 + ph + position.z * 3.2) * 0.13 * (0.55 - position.z);',
    whale: 'float tail = max(0.0, 6.0 - position.z); transformed.y += sin(time * 1.15 + position.z * 0.16) * tail * tail * 0.0075;',
  };
  const cache = {};
  function skin(move = '', o = {}) {
    const key = move + JSON.stringify(o);
    if (cache[key]) return cache[key];
    const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05, side: T.DoubleSide, ...o });
    mat.onBeforeCompile = (s) => {
      s.uniforms.time = time;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float lum; varying float vLum; uniform float time;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvLum = lum;\n${MOVES[move] || ''}`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLum;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vColor.rgb * vLum;');
    };
    mat.customProgramCacheKey = () => key;
    return (cache[key] = mat);
  }
  const mesh = (geo, mat = skin()) => new T.Mesh(geo, mat);

  // ---------- 배와 잠수정 ----------
  function boat() {
    const parts = [
      [loft([[-11, 1.5, 0.1, 0.1], [-10.8, 0.6, 3.6, 2.6], [-6, 0, 4.4, 3.2], [2, 0, 4.4, 3.2], [7, 0.5, 3, 2.7], [10.5, 1.4, 0.7, 1.6], [11.4, 1.9, 0.05, 0.5]], '#1f4452', '#e8482a', { belly: -0.12, blur: 0.02, sides: 28, fine: 4 }), null, { lum: 0.16 }],
      [box(5, 3.2, 6), '#fbf3e2', { p: [0, 4.2, -3] }],
      [box(5.1, 1, 4.6), '#1d4a5e', { p: [0, 4.7, -3] }],
      [cyl(0.8, 0.9, 3, 14), '#e8482a', { p: [0, 7, -4] }],
      [cyl(0.25, 0.25, 6), '#33474c', { p: [0, 6, 4], r: [0.5, 0, 0] }],
      [box(0.35, 1.8, 3), '#a9371f', { p: [0, -3.1, -8.6] }],
      [cyl(0.2, 0.2, 1.4), '#c9a25a', { p: [0, -2.6, -10.8], r: [1.57, 0, 0] }],
    ];
    for (let k = 0; k < 4; k++) parts.push([box(0.5, 1.7, 0.14), '#d9ac58', { p: [Math.sin(k * 1.571) * 0.85, -2.6 + Math.cos(k * 1.571) * 0.85, -11.4], r: [0, 0.5, -k * 1.571] }]);
    return mesh(merge(parts), skin('', { roughness: 0.45 }));
  }

  function sub() {
    const g = new T.Group();
    const parts = [
      [loft([[-3.3, 0.15, 0.1, 0.1], [-3.0, 0.12, 0.55, 0.55], [-2, 0.05, 1.2, 1.2], [-0.8, 0, 1.55, 1.55], [0.7, 0, 1.6, 1.6], [1.5, 0, 1.42, 1.42]], '#e8482a', '#f7e9d2', { belly: -0.45, blur: 0.03, sides: 28 })],
      [new T.TorusGeometry(1.42, 0.17, 10, 36), '#c08a45', { p: [0, 0, 1.5] }],
      [cyl(0.72, 0.85, 0.95, 20), '#e8482a', { p: [0, 1.75, -0.6] }],
      [cyl(0.86, 0.86, 0.16, 20), '#f7e9d2', { p: [0, 2.26, -0.6] }],
      [bend([[0.35, 2.2, -0.8], [0.35, 3.2, -0.8], [0.35, 3.35, -0.5]], 0.07, 10), '#c08a45'],
      [box(0.12, 1.5, 1), '#b5331a', { p: [0, 1.1, -2.8] }], [box(0.12, 1.4, 1), '#b5331a', { p: [0, -0.95, -2.8] }],
      [box(3.1, 0.12, 0.9), '#b5331a', { p: [0, 0.1, -2.75] }],
      [new T.TorusGeometry(0.85, 0.08, 8, 24), '#c08a45', { p: [0, 0.15, -3.75] }],
      [ball(), '#fff0c0', { p: [-1.05, -1.25, 1.3], s: 0.28, lum: 2.5 }], [ball(), '#fff0c0', { p: [1.05, -1.25, 1.3], s: 0.28, lum: 2.5 }],
      [cyl(0.34, 0.24, 0.5, 14), '#33474c', { p: [-1.05, -1.25, 1.05], r: [1.57, 0, 0] }], [cyl(0.34, 0.24, 0.5, 14), '#33474c', { p: [1.05, -1.25, 1.05], r: [1.57, 0, 0] }],
      [ball(), '#26393d', { p: [0, -0.2, 1.1], s: [0.5, 0.62, 0.4] }], [ball(), '#f2c9a0', { p: [0, 0.55, 1.2], s: 0.38 }],
      [ball(), '#e8482a', { p: [0, 0.75, 1.15], s: [0.42, 0.28, 0.42] }],
    ];
    for (const x of [-1, 1]) for (const z of [-0.9, 0.5]) {
      parts.push([new T.TorusGeometry(0.34, 0.08, 8, 20), '#c08a45', { p: [x * 1.56, 0.25, z], r: [0, 1.57, 0] }]);
      parts.push([ball(), '#ffe9a8', { p: [x * 1.5, 0.25, z], s: [0.09, 0.3, 0.3], lum: 1.6 }]);
      parts.push([cyl(0.13, 0.13, 3.4, 8), '#33474c', { p: [x * 0.95, -1.9, -0.2], r: [1.57, 0, 0] }]);
      parts.push([cyl(0.09, 0.09, 0.9, 6), '#33474c', { p: [x * 0.9, -1.5, z] }]);
    }
    g.add(mesh(merge(parts), skin('', { roughness: 0.35, metalness: 0.15 })));
    const dome = new T.Mesh(new T.SphereGeometry(1.36, 28, 16, 0, 6.2832, 0, 1.6).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: '#bfeff5', roughness: 0.05, metalness: 0.3, transparent: true, opacity: 0.3 }));
    dome.position.z = 1.5;
    const blades = [];
    for (let k = 0; k < 3; k++) blades.push([box(0.24, 0.75, 0.06), '#d9ac58', { p: [Math.sin(k * 2.094) * 0.38, Math.cos(k * 2.094) * 0.38, 0], r: [0, 0.6, -k * 2.094] }]);
    const prop = mesh(merge(blades));
    prop.position.set(0, 0.15, -3.75);
    g.add(dome, prop);
    g.userData.prop = prop;
    return g;
  }

  const bolt = () => new T.CylinderGeometry(0.5, 0.5, 1.9, 8).translate(0, -0.6, 0);

  function charm() {
    const parts = [
      [cyl(0.0012, 0.0012, 0.07, 5), '#e9dcc0', { p: [0, -0.035, 0] }],
      [ball(18, 12), '#ff7a4d', { p: [0, -0.088, 0], s: [0.023, 0.025, 0.023] }],
      [ball(), '#ffffff', { p: [-0.009, -0.088, 0.019], s: 0.0062 }], [ball(), '#ffffff', { p: [0.009, -0.088, 0.019], s: 0.0062 }],
      [ball(), '#101010', { p: [-0.0085, -0.088, 0.0238], s: 0.0034 }], [ball(), '#101010', { p: [0.0085, -0.088, 0.0238], s: 0.0034 }],
    ];
    for (let k = 0; k < 8; k++) { const a = k * 0.785, c = Math.cos(a), s = Math.sin(a); parts.push([bend([[c * 0.012, -0.1, s * 0.012], [c * 0.022, -0.115, s * 0.022], [c * 0.02, -0.13, s * 0.02], [c * 0.029, -0.138, s * 0.029]], 0.0042, 8, 6), k % 2 ? '#ff7a4d' : '#f0633a']); }
    const m = mesh(merge(parts), skin('', { roughness: 0.8 }));
    m.frustumCulled = false;
    return m;
  }

  // ---------- 보물 (아래가 y=0) ----------
  const LOOT = {
    pearl: () => merge([
      [new T.SphereGeometry(1, 20, 8, 0, 6.2832, 0, 1.57), '#c98a96', { p: [0, 0.55, 0], r: [3.14, 0, 0], s: [1.2, 0.5, 1] }],
      [new T.SphereGeometry(1, 20, 8, 0, 6.2832, 0, 1.57), '#d89aa4', { p: [0, 1.42, -0.5], r: [-1.05, 0, 0], s: [1.2, 0.5, 1] }],
      [ball(), '#fff6ee', { p: [0, 0.75, 0.1], s: 0.42, lum: 0.5 }]]),
    vase: () => merge([[lathe([[0, 0], [0.42, 0], [0.5, 0.1], [0.95, 0.8], [0.95, 1.2], [0.5, 1.75], [0.34, 2], [0.36, 2.25], [0.58, 2.45], [0.5, 2.45], [0.28, 2.2]]), '#c26a3c'],
      [new T.TorusGeometry(0.955, 0.05, 6, 24), '#f2dfb4', { p: [0, 1.02, 0], r: [1.57, 0, 0] }], [new T.TorusGeometry(0.8, 0.04, 6, 24), '#274b5a', { p: [0, 1.4, 0], r: [1.57, 0, 0] }],
      [bend([[0.4, 2.1, 0], [0.95, 2.05, 0], [0.85, 1.4, 0]], 0.08), '#a85530'], [bend([[-0.4, 2.1, 0], [-0.95, 2.05, 0], [-0.85, 1.4, 0]], 0.08), '#a85530']]),
    coins: () => {
      const p = [[box(2.1, 1, 1.3), '#7a4a2a', { p: [0, 0.5, 0] }], [cyl(0.65, 0.65, 2.1, 18, false), '#8a5631', { p: [0, 1.35, -0.62], r: [0.0, 0, 1.57], s: [0.8, 1, 1] }]];
      for (const x of [-0.8, 0, 0.8]) p.push([box(0.16, 1.05, 1.36), '#e0b04a', { p: [x, 0.5, 0] }]);
      for (let i = 0; i < 26; i++) p.push([cyl(0.17, 0.17, 0.05, 10), '#ffd451', { p: [Math.sin(i * 2.4) * 0.8, 1.02 + (i % 5) * 0.06, Math.cos(i * 1.7) * 0.42 + 0.1], r: [Math.sin(i) * 0.7, 0, Math.cos(i * 3) * 0.7], lum: 0.45 }]);
      return merge(p);
    },
    bell: () => merge([[lathe([[0, 2], [0.4, 1.95], [0.62, 1.6], [0.72, 0.9], [0.95, 0.3], [1.25, 0], [1.15, 0], [0.8, 0.35], [0.6, 0.9], [0, 1.7]], 26), '#c9913f', { p: [0, 0.35, 0], r: [0.5, 0, 0.25] }],
      [new T.TorusGeometry(0.28, 0.08, 8, 16), '#a87530', { p: [-0.5, 2.25, 0.95] }], [ball(), '#7d5a28', { p: [0.1, 0.4, -0.1], s: 0.26 }]]),
    crystal: () => merge([[0, 2.6, 0.5, 0, 0], [0.55, 1.8, 0.38, 0.45, 0.3], [-0.5, 1.6, 0.36, -0.5, 0.2], [0.1, 1.4, 0.32, 0.2, -0.6], [-0.2, 1.2, 0.3, -0.15, 0.7]].flatMap(([x, h, r, tilt, z]) => [
      [cyl(r, r * 0.8, h, 6), '#3fc4ee', { p: [x, h * 0.45, z * 0.6], r: [z * 0.6, 0, -tilt], lum: 0.3 }],
      [cone(r, r * 1.5, 6), '#8feaff', { p: [x + Math.sin(tilt) * (h * 0.5 + r * 0.72), h * 0.45 + Math.cos(tilt) * Math.cos(z * 0.6) * (h * 0.5 + r * 0.72), z * 0.6 + Math.sin(z * 0.6) * (h * 0.5 + r * 0.7)], r: [z * 0.6, 0, -tilt], lum: 0.35 }]])),
    box: () => merge([[box(2, 1, 1.2), '#ff6a1f', { p: [0, 0.55, 0], r: [0.1, 0.3, 0.12] }], [box(2.03, 0.18, 1.23), '#f7efe0', { p: [0, 0.55, 0], r: [0.1, 0.3, 0.12] }],
      [cyl(0.36, 0.36, 0.9, 16), '#2b3236', { p: [1.15, 0.75, -0.35], r: [0.1, 0.3, 1.69] }], [ball(), '#ff3020', { p: [-0.6, 1.12, 0.25], s: 0.13, lum: 3 }]]),
    idol: () => merge([[loft([[0, 0, 0.9, 0.75], [0.7, 0, 0.85, 0.75], [1.4, 0.05, 0.8, 0.72], [2.4, 0, 0.78, 0.7], [3, -0.05, 0.7, 0.6], [3.1, -0.05, 0.05, 0.05]], '#8f8a78', '#6f6a5c', { spots: 0.3 }), null, { r: [-1.57, 0, 0] }],
      [box(0.32, 1.1, 0.5), '#9b9582', { p: [0, 1.75, 0.82] }], [box(1.5, 0.28, 0.4), '#9b9582', { p: [0, 2.32, 0.68] }], [box(0.85, 0.16, 0.3), '#5a5548', { p: [0, 0.95, 0.75] }],
      [ball(), '#6dffc4', { p: [-0.38, 2.05, 0.72], s: 0.13, lum: 2.4 }], [ball(), '#6dffc4', { p: [0.38, 2.05, 0.72], s: 0.13, lum: 2.4 }]]),
    heart: () => merge([[new T.IcosahedronGeometry(1.5, 0), '#ff3048', { lum: 1.5 }], [new T.IcosahedronGeometry(0.9, 0), '#ffd0c0', { r: [0.5, 0.5, 0], lum: 3 }],
      [new T.TorusGeometry(2.3, 0.1, 8, 48), '#ffcf70', { r: [1.2, 0.2, 0], lum: 0.6 }], [new T.TorusGeometry(2.7, 0.07, 8, 48), '#ffcf70', { r: [0.4, 0.9, 0], lum: 0.6 }]]),
  };
  const lootGeo = {};
  const loot = (id) => mesh(lootGeo[id] || (lootGeo[id] = LOOT[id]()), skin('', { roughness: 0.4, metalness: 0.2 }));

  // ---------- 바닥 장식 ----------
  const DECOR = {
    kelp: () => merge([0, 1, 2, 3].map((k) => [ribbon(8 + (k % 3) * 2.4, 0.42, 12, '#1d5a35', '#9bc24a', k * 1.7), null, { p: [Math.sin(k * 2) * 0.7, -0.3, Math.cos(k * 2) * 0.7] }])),
    grass: () => merge(Array.from({ length: 9 }, (_, k) => [ribbon(1.6 + (k % 4) * 0.5, 0.12, 5, '#2c6b4a', '#a5d06a', k * 0.9), null, { p: [Math.sin(k * 2.4) * 0.16 * k, -0.2, Math.cos(k * 2.4) * 0.16 * k] }])),
    coral: () => {
      const p = [];
      const grow = (x, y, z, a, b, len, r, n) => {
        const dx = Math.sin(a) * Math.cos(b), dy = Math.cos(a), dz = Math.sin(a) * Math.sin(b);
        p.push([cyl(r * 0.72, r, len, n > 1 ? 6 : 5, true), n ? '#f0513a' : '#ffc0a8', { p: [x + dx * len / 2, y + dy * len / 2, z + dz * len / 2], r: new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), new T.Vector3(dx, dy, dz))).toArray().slice(0, 3) }]);
        if (n) for (let k = 0; k < 3; k++) grow(x + dx * len, y + dy * len, z + dz * len, 0.35 + 0.25 * k + a * 0.3, b + k * 2.1 + n, len * 0.74, r * 0.7, n - 1);
      };
      grow(0, -0.2, 0, 0.1, 0, 1, 0.24, 3);
      return merge(p);
    },
    brain: () => merge([[new T.IcosahedronGeometry(1.1, 3), '#d9a24e', { s: [1, 0.72, 1], p: [0, 0.3, 0] }], [new T.IcosahedronGeometry(0.6, 2), '#b9677c', { p: [1.1, 0.15, 0.4] }]]),
    sponge: () => merge([[0, 0, 2.6, 0.42], [0.8, 0.2, 1.8, 0.34], [-0.6, 0.5, 2.1, 0.36], [0.1, -0.7, 1.4, 0.3]].map(([x, z, h, r]) => [lathe([[r * 0.6, 0], [r, h * 0.5], [r * 1.25, h], [r * 0.85, h], [r * 0.6, h * 0.5]], 12), '#c9b04c', { p: [x, -0.2, z], r: [z * 0.2, 0, -x * 0.25] }])),
    rock: () => { const g = new T.IcosahedronGeometry(1.2, 1), P = g.attributes.position; for (let i = 0; i < P.count; i++) { const k = 0.7 + 0.6 * World.noise(P.getX(i) * 1.3 + 9, P.getY(i) * 1.3, P.getZ(i) * 1.3); P.setXYZ(i, P.getX(i) * k * 1.2, P.getY(i) * k * 0.8, P.getZ(i) * k); } g.computeVertexNormals(); return merge([[g, '#5b625f']]); },
    worms: () => merge(Array.from({ length: 13 }, (_, k) => { const h = 1 + ((k * 7) % 5) * 0.5, x = Math.sin(k * 2.4) * 0.14 * k * 0.8, z = Math.cos(k * 2.4) * 0.14 * k * 0.8; return [[cyl(0.1, 0.12, h, 7), '#e9e2d2', { p: [x, h / 2 - 0.1, z] }], [ball(8, 6), '#ff3a35', { p: [x, h + 0.08, z], s: [0.15, 0.3, 0.15], lum: 0.35 }]]; }).flat()),
    bulbs: () => merge(Array.from({ length: 7 }, (_, k) => { const h = 0.9 + ((k * 5) % 4) * 0.6, x = Math.sin(k * 2.4) * 0.22 * k * 0.8, z = Math.cos(k * 2.4) * 0.22 * k * 0.8; return [[cyl(0.04, 0.07, h, 5), '#3b5a68', { p: [x, h / 2 - 0.1, z] }], [ball(10, 8), k % 3 ? '#49f0d0' : '#7ab4ff', { p: [x, h, z], s: 0.2, lum: 0.75 }]]; }).flat()),
    shard: () => merge([[0, 3, 0.4, 0], [0.7, 2, 0.3, 0.5], [-0.6, 2.2, 0.3, -0.45], [0.2, 1.4, 0.28, 0.2]].map(([x, h, r, tilt], k) => [cone(r, h, 5), '#a26bff', { p: [x, h * 0.4, k * 0.3 - 0.4], r: [k * 0.2 - 0.3, k, -tilt], lum: 0.55 }])),
  };
  const DECOR_RANGE = { kelp: [40, 230, 190], grass: [40, 420, 330], coral: [40, 340, 300], brain: [40, 380, 120], sponge: [250, 1300, 260], rock: [60, 3000, 520], worms: [900, 3000, 300], bulbs: [450, 3000, 560], shard: [1500, 3000, 300] };
  const PLANTS = ['kelp', 'grass', 'worms', 'bulbs'];
  // 종류마다, 깊이 구간마다 한 번에 그려요.
  function decor() {
    const g = new T.Group(), SLAB = 75, m = new T.Matrix4(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0);
    const lamps = [];
    for (const [id, [from, to, n]] of Object.entries(DECOR_RANGE)) {
      const spots = World.floors.filter((f) => -f.y * U > from && -f.y * U < to), slabs = {};
      for (let k = 0; k < n && spots.length; k++) {
        const f = spots[Math.floor(World.rnd() * spots.length)], s = 0.55 + World.rnd() * World.rnd() * (id === 'rock' ? 2.2 : 1.1) + (id === 'coral' ? 0.7 : 0);
        q.setFromAxisAngle(up, World.rnd() * 6.28);
        m.compose(new T.Vector3(f.x + World.rnd() - 0.5, f.y - 0.1, f.z + World.rnd() - 0.5), q, new T.Vector3(s, s, s));
        (slabs[Math.floor(-f.y / SLAB)] ||= []).push(m.clone());
        if (id === 'bulbs') lamps.push([f.x, f.y + 1.3 * s, f.z]);
      }
      const geo = DECOR[id]();
      for (const list of Object.values(slabs)) {
        const im = new T.InstancedMesh(geo, skin(PLANTS.includes(id) ? 'sway' : '', { roughness: 0.8 }), list.length);
        list.forEach((x, i) => im.setMatrixAt(i, x));
        im.computeBoundingSphere();
        g.add(im);
      }
    }
    g.userData.lamps = lamps;
    return g;
  }

  // 난파선: 부러진 늑골과 돛대
  function wreck() {
    const p = [[box(0.7, 0.8, 26), '#4d3a2c', { p: [0, 0, 0] }]];
    for (let k = 0; k < 11; k++) {
      const z = -11 + k * 2.2, w = 4.6 * Math.sqrt(Math.max(0.08, 1 - Math.pow((k - 4.6) / 7.2, 2))), h = 5 + Math.sin(k * 5) * 1.2;
      for (const s of [-1, 1]) if ((k * 3 + s) % 7) p.push([bend([[0, 0, z], [s * w * 0.75, 0.7, z], [s * w, 2.6, z], [s * w * 0.95, h * (0.6 + ((k * 5 + s) % 4) * 0.12), z]], 0.22, 10, 5), '#5c4634']);
    }
    for (let k = 0; k < 22; k++) { const s = k % 2 ? 1 : -1, y = 0.7 + (k % 5) * 0.55, z = -9 + ((k * 37) % 18); p.push([box(0.12, 0.46, 4 + (k % 3) * 2), k % 3 ? '#6a5240' : '#54402f', { p: [s * (3.4 + y * 0.42), y, z * 0.9], r: [0, 0, s * -0.3] }]); }
    p.push([cyl(0.22, 0.34, 15, 8), '#5c4634', { p: [1.5, 5.6, 1], r: [0.25, 0, -0.5] }], [cyl(0.13, 0.13, 7, 6), '#5c4634', { p: [4, 9.4, 2], r: [0.2, 0, 1.0] }]);
    return mesh(merge(p), skin('', { roughness: 0.95 }));
  }

  // ---------- 생물 ----------
  const fish = (lit) => merge(lit
    ? [[loft([[-0.75, 0, 0.03, 0.1], [-0.3, 0, 0.14, 0.24], [0.2, 0, 0.2, 0.36], [0.6, 0, 0.17, 0.27], [0.78, 0, 0.04, 0.08]], '#33475f', '#7f97a8', { sides: 8, fine: 1 })], [cone(0.34, 0.5, 4), '#33475f', { p: [0, 0, -0.95], r: [1.57, 0, 0], s: [0.18, 1, 1] }],
      [ball(8, 6), '#e6fbff', { p: [0.15, 0.08, 0.5], s: 0.11, lum: 0.6 }], [ball(8, 6), '#e6fbff', { p: [-0.15, 0.08, 0.5], s: 0.11, lum: 0.6 }],
      ...[-0.3, 0, 0.3].map((z) => [ball(6, 5), '#66e4ff', { p: [0, -0.3, z], s: 0.07, lum: 3 }])]
    : [[loft([[-0.8, 0, 0.02, 0.07], [-0.35, 0, 0.11, 0.17], [0.15, 0, 0.16, 0.24], [0.6, 0, 0.12, 0.17], [0.85, 0, 0.02, 0.04]], '#2f7a9a', '#eef8fb', { sides: 8, belly: 0.1, fine: 1 })], [cone(0.26, 0.45, 4), '#7fb6cb', { p: [0, 0, -0.98], r: [1.57, 0, 0], s: [0.15, 1, 1] }],
      [ball(6, 5), '#0b2a38', { p: [0.11, 0.05, 0.58], s: 0.045 }], [ball(6, 5), '#0b2a38', { p: [-0.11, 0.05, 0.58], s: 0.045 }]]);

  function whale() {
    const fin = (x) => [ball(12, 8), '#27475d', { p: [x * 4.6, -1.6, 3.4], r: [0.2, x * 0.55, x * -0.35], s: [3.4, 0.22, 1] }];
    const fluke = (x) => [ball(12, 8), '#27475d', { p: [x * 1.9, 0.2, -13.6], r: [0, x * 0.5, 0], s: [2.3, 0.16, 1] }];
    const parts = [[loft([[-14, 0.2, 0.15, 0.2], [-11, 0.2, 0.5, 0.6], [-7, 0.1, 1.4, 1.5], [-2, 0, 2.5, 2.5], [3, 0, 3, 2.8], [7, -0.1, 2.8, 2.5], [10, -0.4, 2.1, 1.7], [12, -0.6, 1.1, 0.9], [12.8, -0.7, 0.1, 0.1]], '#3f6a84', '#d3e4e8', { sides: 28, belly: -0.35, blur: 0.12, spots: 0.25 })],
      fin(1), fin(-1), fluke(1), fluke(-1), [cone(0.7, 1.3, 6), '#2f566e', { p: [0, 2.3, -4.5], r: [-0.7, 0, 0], s: [0.25, 1, 1] }],
      [ball(10, 8), '#0a141c', { p: [2.45, -0.5, 8.2], s: 0.24 }], [ball(10, 8), '#0a141c', { p: [-2.45, -0.5, 8.2], s: 0.24 }]];
    for (let k = -4; k <= 4; k++) parts.push([bend([[k * 0.48, -2.2 + Math.abs(k) * 0.12, 10], [k * 0.6, -2.62 + Math.abs(k) * 0.13, 6], [k * 0.55, -2.6 + Math.abs(k) * 0.12, 1.5]], 0.05, 10, 4), '#8ba9b5']);
    const m = mesh(merge(parts), skin('whale', { roughness: 0.5 }));
    m.frustumCulled = false;
    return m;
  }

  // 입 가장자리를 따라 난 이빨
  function teeth(n, wide, z, len, r, dir, y, color = '#f3ead2') {
    return Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n - 0.5) * 2.7; return [cone(r, len * (0.7 + ((k * 5) % 3) * 0.25), 5), color, { p: [Math.sin(a) * wide, y + dir * len * 0.35, z * Math.cos(a)], r: [dir > 0 ? 0 : 3.14, 0, Math.sin(k * 3) * 0.15] }]; });
  }

  function angler() {
    const g = new T.Group();
    const body = mesh(merge([
      [loft([[-2.5, 0.1, 0.1, 0.2], [-1.9, 0.1, 0.5, 0.65], [-1, 0.1, 1.15, 1.35], [0, 0.15, 1.5, 1.7], [0.8, 0.35, 1.45, 1.35, 0.55], [1.5, 0.55, 1.15, 0.9, 0.3], [1.9, 0.6, 0.6, 0.5, 0.2], [2, 0.6, 0.02, 0.02]], '#5a3c48', '#3a2632', { spots: 0.4 })],
      [ball(14, 10), '#1a0508', { p: [0, -0.05, 0.6], s: [1.1, 0.75, 1.05] }],
      ...teeth(13, 1.12, 1.75, 0.75, 0.07, -1, 0.42),
      [cone(0.9, 1.3, 5), '#4a313c', { p: [0, 0.1, -3], r: [1.57, 0, 0], s: [0.15, 1, 1] }], [cone(0.5, 1.2, 5), '#4a313c', { p: [0, 1.7, -0.8], r: [-0.5, 0, 0], s: [0.2, 1, 1] }],
      [ball(8, 6), '#4a313c', { p: [1.5, -0.1, -0.6], r: [0, 0.6, 0], s: [0.7, 0.35, 0.1] }], [ball(8, 6), '#4a313c', { p: [-1.5, -0.1, -0.6], r: [0, -0.6, 0], s: [0.7, 0.35, 0.1] }],
      [ball(), '#e9efc8', { p: [0.85, 1.2, 0.95], s: 0.24, lum: 0.35 }], [ball(), '#e9efc8', { p: [-0.85, 1.2, 0.95], s: 0.24, lum: 0.35 }],
      [ball(), '#08080a', { p: [0.92, 1.24, 1.13], s: 0.11 }], [ball(), '#08080a', { p: [-0.92, 1.24, 1.13], s: 0.11 }],
      [bend([[0, 1.5, 0.6], [0, 3, 1], [0, 3.2, 2.4], [0, 2.4, 3.3]], 0.06, 16), '#5a3c48'], [ball(), '#fff2b0', { p: [0, 2.3, 3.35], s: 0.26, lum: 4 }],
    ]));
    const jaw = mesh(merge([[loft([[-0.2, 0, 1.2, 0.35, 1.6], [0.7, 0, 1.3, 0.25, 2.2], [1.5, 0.05, 1.1, 0.2, 2], [2, 0.12, 0.55, 0.14, 1.6], [2.15, 0.15, 0.02, 0.02]], '#3a2632', '#4a313c')], ...teeth(13, 1.16, 1.95, 0.95, 0.075, 1, 0.12)]));
    jaw.position.set(0, -0.55, 0);
    g.add(body, jaw);
    g.userData.jaw = jaw;
    return g;
  }

  // '그것'의 머리
  function beast() {
    const g = new T.Group(), dark = '#40535c', low = '#8a9a9c';
    const head = mesh(merge([
      [loft([[-5, 0, 3.4, 3.2], [-2, 0.4, 3.7, 3.3, 0.8], [1, 0.8, 3.6, 2.7, 0.45], [4, 0.9, 2.9, 1.9, 0.25], [7, 0.8, 2.1, 1.3, 0.2], [9, 0.6, 1.2, 0.8, 0.2], [9.8, 0.5, 0.05, 0.05]], dark, low, { sides: 20, spots: 0.45 })],
      [ball(14, 10), '#160406', { p: [0, -0.4, 0.5], s: [2.7, 1.5, 3] }],
      ...teeth(19, 2.6, 9, 2, 0.17, -1, 0.35, '#e4dcc4'),
      [ball(), '#ff2a18', { p: [2.55, 2, 3.4], s: [0.42, 0.42, 0.5], lum: 4 }], [ball(), '#ff2a18', { p: [-2.55, 2, 3.4], s: [0.42, 0.42, 0.5], lum: 4 }],
      [ball(), '#ff2a18', { p: [2.95, 1.6, 1.9], s: 0.24, lum: 3 }], [ball(), '#ff2a18', { p: [-2.95, 1.6, 1.9], s: 0.24, lum: 3 }],
      ...[-1, 1].flatMap((s) => [0, 1, 2].map((k) => [cone(0.35, 4 - k * 0.7, 5), dark, { p: [s * (2 + k * 0.7), 3 - k * 1.1, -4], r: [-1.1, 0, s * (-0.5 - k * 0.35)] }])),
    ]), skin('', { roughness: 0.5 }));
    const jaw = mesh(merge([[loft([[-1, 0, 2.9, 0.6, 1.6], [2, -0.1, 2.9, 0.5, 2], [5, 0, 2.2, 0.35, 2], [8, 0.2, 1.3, 0.25, 1.6], [9, 0.3, 0.05, 0.05]], '#160406', low, { spots: 0.4 })], ...teeth(17, 2.4, 8.4, 1.8, 0.16, 1, 0.3, '#e4dcc4')]), skin('', { roughness: 0.5 }));
    jaw.position.set(0, -1.1, 0);
    g.add(head, jaw);
    g.userData.jaw = jaw;
    return g;
  }

  // 마디를 감싸는 긴 살가죽 ('그것'의 몸)
  function eel(count, radius) {
    const S = 12, geo = new T.BufferGeometry(), pos = new Float32Array(count * S * 3), nor = new Float32Array(count * S * 3), col = [], lum = [], idx = [];
    const a = C('#3a4c55'), b = C('#84959a'), c = new T.Color();
    for (let i = 0; i < count; i++) for (let k = 0; k < S; k++) {
      const s = Math.sin((k / S) * 6.2832);
      c.copy(a).lerp(b, Math.max(0, -s)).multiplyScalar(0.65 + 0.7 * World.noise(i * 0.9, k * 1.3, 3));
      const spot = i % 3 === 0 && (k === 1 || k === 5);
      if (spot) c.set('#ff3a26');
      col.push(c.r, c.g, c.b); lum.push(spot ? 1.4 : 0);
      if (i) { const n = (k + 1) % S, p = (i - 1) * S, q = i * S; idx.push(p + k, q + k, p + n, p + n, q + k, q + n); }
    }
    geo.setAttribute('position', new T.BufferAttribute(pos, 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('normal', new T.BufferAttribute(nor, 3).setUsage(T.DynamicDrawUsage));
    geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    geo.setAttribute('lum', new T.Float32BufferAttribute(lum, 1));
    geo.setIndex(idx);
    const m = mesh(geo, skin('', { roughness: 0.5 }));
    m.frustumCulled = false;
    const f = new T.Vector3(), r = new T.Vector3(), u = new T.Vector3(), up = new T.Vector3(0, 1, 0);
    m.userData.wrap = (nodes) => {
      for (let i = 0; i < count; i++) {
        const n = nodes[i];
        f.copy(nodes[Math.max(0, i - 1)]).sub(nodes[Math.min(count - 1, i + 1)]).normalize();
        r.crossVectors(up, f).normalize(); u.crossVectors(f, r);
        const R = radius * Math.pow(1 - i / count, 0.62);
        for (let k = 0; k < S; k++) {
          const t = (k / S) * 6.2832, cs = Math.cos(t), sn = Math.sin(t), at = (i * S + k) * 3;
          const w = R * (k === 3 ? (i % 2 ? 1.95 : 1.25) : 1); // 등지느러미
          for (let q = 0; q < 3; q++) { const d = r.getComponent(q) * cs + u.getComponent(q) * sn; nor[at + q] = d; pos[at + q] = n.getComponent(q) + d * w; }
        }
      }
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = true;
    };
    return m;
  }

  // 해파리: 반투명하게 빛나는 종과 촉수
  let jellyGeo;
  function jelly(hex, size) {
    if (!jellyGeo) {
      const bell = lathe([[0.02, 1.15], [0.45, 1.08], [0.82, 0.8], [1, 0.35], [1.02, 0], [0.92, 0.04], [0.7, 0.3], [0.02, 0.45]], 26);
      const parts = [[bell, '#ffffff', { lum: 0 }]];
      for (let k = 0; k < 10; k++) { const a = k * 0.6283, r = k % 2 ? 0.88 : 0.35; parts.push([ribbon(k % 2 ? 5 : 3.2, k % 2 ? 0.05 : 0.2, 14, '#ffffff', '#666666', a), null, { p: [Math.cos(a) * r, 0.1, Math.sin(a) * r], r: [3.14, 0, 0], lum: 1 }]); }
      jellyGeo = merge(parts);
    }
    const mat = new T.ShaderMaterial({
      transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, fog: false,
      uniforms: { ...Water.shared, tone: { value: C(hex) }, ph: { value: World.rnd() * 6 } },
      vertexShader: `attribute float lum; attribute vec3 color; varying vec3 n, v; varying float k, l; uniform float time, ph;
        void main(){ vec3 p = position; float beat = sin(time * 1.7 + ph); l = lum; k = color.r;
          if (lum < 0.5) { float open = 1.0 - smoothstep(0.2, 1.1, p.y); p.xz *= 1.0 - beat * 0.14 * open; p.y *= 1.0 + beat * 0.1; }
          else { float d = max(0.0, 0.1 - p.y); p.x += sin(time * 2.2 - d * 1.4 + ph + position.z * 3.0) * d * 0.13; p.z += cos(time * 1.9 - d * 1.2 + ph) * d * 0.12; p.xz *= 1.0 - beat * 0.1; }
          vec4 m = modelViewMatrix * vec4(p, 1.0); v = m.xyz; n = normalMatrix * normal; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec3 n, v; varying float k, l; uniform vec3 tone; uniform float fogD, time, ph;
        void main(){ float f = 1.0 - abs(dot(normalize(n), normalize(v))); float a = l > 0.5 ? 0.22 * k * k : 0.07 + 0.8 * pow(f, 2.2);
          float d = length(v) * fogD; a *= exp(-d * d) * (0.85 + 0.25 * sin(time * 1.7 + ph)); gl_FragColor = vec4(mix(tone, vec3(1.0), f * f * 0.35) * a, 1.0); 
          #include <colorspace_fragment>
        }`,
    });
    const m = new T.Mesh(jellyGeo, mat);
    m.scale.setScalar(size);
    return m;
  }

  // 관해파리의 마디
  const bead = () => merge([[ball(8, 6), '#6fc0ff', { s: [0.34, 0.34, 0.55], lum: 0.45 }], [ribbon(3, 0.05, 6, '#8fd8ff', '#335577', 0), null, { r: [3.14, 0, 0], lum: 0.6 }]]);

  // 깊이 표지판
  function sign(text) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 96;
    const g = c.getContext('2d');
    g.fillStyle = '#e8482a'; g.beginPath(); g.roundRect(4, 4, 248, 88, 14); g.fill();
    g.fillStyle = '#fff4e0'; g.font = '64px "Do Hyeon", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 52);
    const t = new T.CanvasTexture(c);
    t.colorSpace = T.SRGBColorSpace;
    const s = new T.Sprite(new T.SpriteMaterial({ map: t }));
    s.scale.set(5, 1.9, 1);
    return s;
  }

  return { time, merge, skin, mesh, boat, sub, bolt, charm, loot, decor, wreck, fish, whale, angler, beast, eel, jelly, bead, sign };
})();
