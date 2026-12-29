// 침실. 1칸 = 10cm, 침대 윗면이 y = 0이에요. 창문은 발 쪽(+z), 머리맡은 -z.

const Room = (() => {
  const FLOOR = -4.6, CEIL = 17, X = 16, BACK = -11.6, FRONT = 20;
  const WIN = { x: 0.8, y: 7.2, w: 9.6, h: 8.4 };
  const WINDOW = new THREE.Vector3(WIN.x, WIN.y - 0.6, FRONT - 0.6);
  const group = new THREE.Group(), out = new THREE.Group(), time = { value: 0 };
  // 부딪히는 상자들: [가운데 x, y, z, 반너비 x, y, z, 이름]
  const SOLID = [[0, -1.05, 1.2, 6.7, 1.05, 11, 'bed'], [0, 0.4, -10.7, 7.2, 5.0, 0.42, 'wood'], [9.7, -2.2, -8.3, 2.1, 2.4, 2.1, 'wood'], [0, -2.9, 1.2, 7.1, 0.9, 11.4, 'wood']];
  const HIDE = []; // 숨을 수 있는 까만 물건: { p, r, d(거리 식), name }

  function canvas(w, h, draw, rx = 1, ry = 1) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rx, ry); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  }
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const std = (color, rough = 0.8, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...more });
  function add(geo, mat, x = 0, y = 0, z = 0, cast = true, to = group) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; to.add(m); return m; }
  function soft(w, h, d, r, seg = 4) { // 모서리가 둥근 상자
    const g = new THREE.BoxGeometry(w, h, d, seg * 2, seg * 2, seg * 2), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3(), H = new THREE.Vector3(w / 2 - r, h / 2 - r, d / 2 - r);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      // 칸을 모서리 쪽으로 몰아서 둥글게
      const f = (q, half, inner) => { const t = q / half, k = Math.abs(t); return Math.sign(t) * (k > 0.5 ? inner + ((k - 0.5) / 0.5) * (half - inner) : (k / 0.5) * inner); };
      v.set(f(v.x, w / 2, H.x), f(v.y, h / 2, H.y), f(v.z, d / 2, H.z));
      c.copy(v).clamp(H.clone().negate(), H); v.sub(c).normalize(); n.setXYZ(i, v.x, v.y, v.z); v.multiplyScalar(r).add(c); p.setXYZ(i, v.x, v.y, v.z);
    }
    return g;
  }
  function blob(f, lo, hi, h, mat, cast = true) { // 식으로 빚은 물건
    const m = Flesh.mesh(f, lo, hi, h), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3)); g.setIndex(m.tri);
    return add(g, mat, 0, 0, 0, cast);
  }
  const wood = (base, line, w = 512, h = 512, planks = 6) => (g) => {
    for (let i = 0; i < planks; i++) {
      const y = (i * h) / planks, H = h / planks, k = 0.86 + rnd() * 0.28;
      g.fillStyle = base; g.fillRect(0, y, w, H); g.fillStyle = `rgba(${k > 1 ? '255,220,170' : '30,10,0'},${Math.abs(k - 1) * 0.9})`; g.fillRect(0, y, w, H);
      for (let j = 0; j < 26; j++) { g.strokeStyle = `rgba(50,22,8,${0.05 + rnd() * 0.13})`; g.lineWidth = 0.6 + rnd() * 1.8; const q = y + rnd() * H, a = rnd() * 5; g.beginPath(); for (let x = 0; x <= w; x += 32) g.lineTo(x, Math.min(y + H - 1, Math.max(y + 1, q + Math.sin(x * 0.012 + a) * 5))); g.stroke(); }
      g.fillStyle = line; g.fillRect(0, y, w, 3); g.fillRect(rnd() * w, y, 3, H);
    }
  };

  const JOBS = [
    () => { // 벽과 바닥
      const floor = add(new THREE.PlaneGeometry(X * 2, FRONT - BACK), std('#ffffff', 0.55, { map: canvas(1024, 1024, wood('#9a6238', '#4d2c17', 1024, 1024, 8), 1.5, 1.6) }), 0, FLOOR, (FRONT + BACK) / 2, false); floor.rotation.x = -Math.PI / 2;
      const paper = canvas(256, 256, (g) => { g.fillStyle = '#4d7f95'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#467689'; g.fillRect(0, 0, 128, 256); g.fillStyle = '#e9d9b0'; for (const [x, y] of [[64, 60], [192, 190]]) { for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(x + Math.cos(i * 1.257) * 9, y + Math.sin(i * 1.257) * 9, 6, 6, 0, 0, 7); g.fill(); } } g.fillStyle = '#d9793f'; g.beginPath(); g.arc(64, 60, 5, 0, 7); g.arc(192, 190, 5, 0, 7); g.fill(); }, 1, 1);
      const wall = (w, h, x, y, z, ry, sh) => { const t = paper.clone(); t.repeat.set(w / 5, h / 5); const g = sh ? new THREE.ShapeGeometry(sh) : new THREE.PlaneGeometry(w, h); if (sh) { t.repeat.set(1 / 5, 1 / 5); } const m = add(g, std('#ffffff', 0.92, { map: t, side: sh ? THREE.DoubleSide : THREE.FrontSide }), x, y, z, !!sh); m.rotation.y = ry; return m; };
      const H = CEIL - FLOOR, my = (CEIL + FLOOR) / 2, L = FRONT - BACK, mz = (FRONT + BACK) / 2;
      wall(X * 2, H, 0, my, BACK, 0); wall(L, H, -X, my, mz, Math.PI / 2); wall(L, H, X, my, mz, -Math.PI / 2);
      const s = new THREE.Shape([[-X - 3, FLOOR - 2], [X + 3, FLOOR - 2], [X + 3, CEIL + 9], [-X - 3, CEIL + 9]].map((p) => new THREE.Vector2(...p))), o = new THREE.Path([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => new THREE.Vector2(-WIN.x + (a * WIN.w) / 2, WIN.y + (b * WIN.h) / 2)));
      s.holes.push(o); wall(0, 0, 0, 0, FRONT, Math.PI, s);
      const c = add(new THREE.PlaneGeometry(X * 2, L), std('#cfd2dc', 0.95), 0, CEIL, mz, false); c.rotation.x = Math.PI / 2;
      const trim = std('#efe6d3', 0.6);
      add(new THREE.BoxGeometry(X * 2, 1.1, 0.25), trim, 0, FLOOR + 0.55, BACK + 0.12); for (const q of [-1, 1]) add(new THREE.BoxGeometry(0.25, 1.1, L), trim, q * (X - 0.12), FLOOR + 0.55, mz, false);
      // 창틀
      const f = (w, h, x, y, d = 0.7) => add(new THREE.BoxGeometry(w, h, d), trim, WIN.x + x, WIN.y + y, FRONT - 0.1);
      f(WIN.w + 1, 0.55, 0, WIN.h / 2 + 0.2); f(WIN.w + 1.8, 0.45, 0, -WIN.h / 2 - 0.15, 1.7); f(0.55, WIN.h, -WIN.w / 2 - 0.2, 0); f(0.55, WIN.h, WIN.w / 2 + 0.2, 0); f(0.3, WIN.h, 0, 0, 0.35); f(WIN.w, 0.3, 0, 1.1, 0.35);
      // 바깥: 달, 별, 지붕들
      const sky = canvas(1024, 512, (g, w, h) => {
        const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#0b1440'); a.addColorStop(0.7, '#2b3f8f'); a.addColorStop(1, '#5a62ab'); g.fillStyle = a; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(255,255,240,${0.2 + rnd() * 0.8})`; g.beginPath(); g.arc(rnd() * w, rnd() * h * 0.75, 0.5 + rnd() * 1.4, 0, 7); g.fill(); }
        const mo = g.createRadialGradient(420, 150, 20, 420, 150, 190); mo.addColorStop(0, 'rgba(255,250,220,.9)'); mo.addColorStop(0.25, 'rgba(200,215,255,.35)'); mo.addColorStop(1, 'rgba(160,190,255,0)'); g.fillStyle = mo; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fffbe6'; g.beginPath(); g.arc(420, 150, 44, 0, 7); g.fill(); g.fillStyle = 'rgba(200,190,160,.45)'; for (const [x, y, r] of [[405, 140, 10], [435, 165, 13], [430, 130, 6]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
        for (let x = 0, i = 0; x < w; i++) { const b = 50 + rnd() * 90, t = h - 60 - rnd() * 110; g.fillStyle = i % 2 ? '#141a45' : '#1b2150'; g.fillRect(x, t, b, h); g.beginPath(); g.moveTo(x - 8, t); g.lineTo(x + b / 2, t - 26); g.lineTo(x + b + 8, t); g.fill(); g.fillStyle = '#ffd98a'; for (let q = 0; q < 6; q++) if (rnd() > 0.62) g.fillRect(x + 10 + (q % 2) * 24, t + 14 + Math.floor(q / 2) * 24, 9, 12); x += b; }
      });
      const m = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshBasicMaterial({ map: sky, fog: false })); m.position.set(0, 9, 42); m.rotation.y = Math.PI; group.add(m);
    },
    () => { // 침대, 협탁
      const grain = canvas(512, 512, wood('#7a4526', '#4a2512', 512, 512, 2)), oak = std('#ffffff', 0.5, { map: grain });
      const sheet = std('#dfe3ee', 0.95);
      add(soft(13.4, 2.1, 22, 0.42, 5), sheet, 0, -1.05, 1.2);
      add(soft(14.2, 1.7, 22.8, 0.25), oak, 0, -2.75, 1.2);
      const hb = new THREE.Shape(); hb.moveTo(-7.2, -4.6); hb.lineTo(-7.2, 3.6); hb.bezierCurveTo(-7.2, 5.4, -4, 4.7, -2.6, 5.4); hb.bezierCurveTo(-1, 6.3, 1, 6.3, 2.6, 5.4); hb.bezierCurveTo(4, 4.7, 7.2, 5.4, 7.2, 3.6); hb.lineTo(7.2, -4.6);
      const g = new THREE.ExtrudeGeometry(hb, { depth: 0.55, bevelSize: 0.16, bevelThickness: 0.16, bevelSegments: 4, curveSegments: 16 }), uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.12, uv.getY(i) * 0.12);
      add(g, oak, 0, 0, -11.2);
      for (const [x, z] of [[-6.6, 12], [6.6, 12]]) { add(new THREE.CylinderGeometry(0.42, 0.34, 3.4, 16), oak, x, -2.9, z); add(new THREE.SphereGeometry(0.55, 20, 14), oak, x, -1, z); }
      // 협탁
      add(soft(4.2, 0.4, 4.2, 0.14), oak, 9.7, 0, -8.3); add(soft(3.8, 3.2, 3.8, 0.12), oak, 9.7, -1.75, -8.3);
      for (const y of [-1, -2.5]) { add(soft(3.2, 1.15, 0.2, 0.08), std('#8f5630', 0.45), 9.7, y, -6.35); add(new THREE.SphereGeometry(0.2, 14, 10), std('#e8c36a', 0.25, { metalness: 0.8 }), 9.7, y, -6.12); }
      for (const [x, z] of [[8, -10], [11.4, -10], [8, -6.7], [11.4, -6.7]]) add(new THREE.CylinderGeometry(0.2, 0.13, 1.4, 10), oak, x, -3.95, z);
    },
    () => { // 버섯 모양 수면등, 시계, 물컵, 책
      const cap = add(new THREE.SphereGeometry(1.05, 28, 16, 0, 7, 0, 1.62), new THREE.MeshStandardMaterial({ color: '#e8502e', emissive: '#ff5a1e', emissiveIntensity: 0.75, roughness: 0.5 }), 10.4, 1.35, -9.1, false); cap.scale.y = 0.8;
      for (const [a, b, r] of [[0.3, 0.5, 0.2], [1.6, 0.75, 0.24], [2.7, 0.45, 0.16], [4, 0.8, 0.22], [5.2, 0.55, 0.19], [0.2, 1.15, 0.15], [2.2, 1.2, 0.18]]) { const d = add(new THREE.SphereGeometry(r, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffe6b8' }), 10.4 + Math.sin(b) * Math.cos(a) * 1.03, 1.35 + Math.cos(b) * 0.83, -9.1 + Math.sin(b) * Math.sin(a) * 1.03, false); d.scale.y = 0.6; }
      add(new THREE.CylinderGeometry(0.36, 0.48, 1.3, 18), new THREE.MeshBasicMaterial({ color: '#ffdf9e' }), 10.4, 0.8, -9.1, false);
      add(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 20), std('#7a4526', 0.6), 10.4, 0.25, -9.1);
      const box = add(soft(1.9, 0.95, 0.75, 0.16), std('#20222c', 0.4), 8.8, 0.68, -7.2); box.rotation.y = -0.45;
      clockTex = canvas(256, 112, () => {}); const face = new THREE.Mesh(new THREE.PlaneGeometry(1.62, 0.7), new THREE.MeshBasicMaterial({ map: clockTex })); face.position.set(0, 0, 0.385); box.add(face);
      const pts = [[0, 0], [0.42, 0], [0.5, 1.5], [0.47, 1.5], [0.4, 0.08], [0, 0.08]].map((p) => new THREE.Vector2(...p));
      const cup = add(new THREE.LatheGeometry(pts, 28), new THREE.MeshStandardMaterial({ color: '#cfe6ff', roughness: 0.05, transparent: true, opacity: 0.32, side: THREE.DoubleSide }), 11, 0.2, -7.2, false); cup.renderOrder = 2;
      const wtr = add(new THREE.CylinderGeometry(0.44, 0.4, 0.85, 24), new THREE.MeshStandardMaterial({ color: '#8fc1ee', roughness: 0.02, transparent: true, opacity: 0.4 }), 11, 0.72, -7.2, false); wtr.renderOrder = 1;
      // 벽 그림과 선반
      const poster = canvas(256, 340, (g) => { g.fillStyle = '#f3e3bd'; g.fillRect(0, 0, 256, 340); g.fillStyle = '#d9593b'; g.beginPath(); g.arc(128, 128, 74, 0, 7); g.fill(); g.fillStyle = '#23304f'; for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, 215 + i * 30); for (let x = 0; x <= 256; x += 8) g.lineTo(x, 208 + i * 32 + Math.sin(x * 0.045 + i * 1.7) * 13); g.lineTo(256, 340); g.lineTo(0, 340); g.globalAlpha = 0.45; g.fill(); } g.globalAlpha = 1; });
      const pic = (w, h, x, y, z, ry, map) => { const q = new THREE.Group(); q.position.set(x, y, z); q.rotation.y = ry; group.add(q); add(soft(w + 0.6, h + 0.6, 0.3, 0.08), std('#2a2230', 0.5), 0, 0, 0, true, q); add(new THREE.PlaneGeometry(w, h), std('#ffffff', 0.8, { map }), 0, 0, 0.17, false, q); };
      pic(5, 6.6, -10.5, 8, BACK + 0.2, 0, poster);
      pic(4.2, 3.2, X - 0.2, 6.5, 4, -Math.PI / 2, canvas(256, 200, (g) => { g.fillStyle = '#9ccfd8'; g.fillRect(0, 0, 256, 200); g.fillStyle = '#4e8f5a'; g.beginPath(); g.ellipse(70, 210, 130, 80, 0, 0, 7); g.fill(); g.fillStyle = '#3b7350'; g.beginPath(); g.ellipse(210, 215, 120, 95, 0, 0, 7); g.fill(); g.fillStyle = '#ffe08a'; g.beginPath(); g.arc(190, 50, 22, 0, 7); g.fill(); }));
      add(soft(7, 0.35, 2, 0.1), std('#7a4526', 0.5), 9.8, 7.2, BACK + 1);
      const cols = ['#d9593b', '#2f8f86', '#f0b93f', '#f6ead0', '#5b6fb5', '#8a3f5b', '#e58b5a']; let bx = 7;
      for (let i = 0; i < 9; i++) { const w = 0.34 + rnd() * 0.3, h = 2 + rnd() * 0.9, b = add(new THREE.BoxGeometry(w, h, 1.5), std(cols[i % 7], 0.7), bx + w / 2, 7.4 + h / 2, BACK + 1); if (i === 8) { b.rotation.z = -0.22; b.position.x += 0.35; } bx += w + 0.03; }
      add(new THREE.CylinderGeometry(0.62, 0.46, 0.95, 18), std('#e58b5a', 0.8), 12.2, 7.85, BACK + 1); for (let i = 0; i < 9; i++) { const l = add(new THREE.ConeGeometry(0.17, 1.5, 6), std('#4e9a63', 0.7), 12.2 + Math.cos(i * 0.7) * 0.3, 8.8, BACK + 1 + Math.sin(i * 0.7) * 0.3); l.rotation.set(Math.sin(i * 0.7) * 0.55, 0, -Math.cos(i * 0.7) * 0.55); }
    },
    () => { // 러그, 슬리퍼
      const rug = canvas(512, 512, (g) => { g.fillStyle = '#c9543a'; g.fillRect(0, 0, 512, 512); for (const [r, c] of [[250, '#c9543a'], [225, '#f3dfb4'], [205, '#2f8f86'], [160, '#f3dfb4'], [145, '#d98a3d'], [92, '#f3dfb4'], [78, '#c9543a']]) { g.fillStyle = c; g.beginPath(); g.arc(256, 256, r, 0, 7); g.fill(); } g.globalAlpha = 0.16; for (let i = 0; i < 9000; i++) { g.fillStyle = rnd() > 0.5 ? '#fff' : '#000'; g.fillRect(rnd() * 512, rnd() * 512, 2, 5); } });
      add(new THREE.CylinderGeometry(6.4, 6.5, 0.18, 56), [std('#8f3a28', 0.95), std('#ffffff', 0.98, { map: rug }), std('#8f3a28')], 1, FLOOR + 0.09, 15.2);
      shoe = new THREE.Group();
      const sm = Flesh.mesh((x, y, z) => { // 슬리퍼
        const e = Math.hypot(Math.max(Math.abs(x + 0.08 * z) - 0.42 - 0.1 * (z < 0 ? 1 : 0), 0), Math.max(Math.abs(z) - 1.05, 0)) - 0.42, sole = Math.hypot(Math.max(e, 0), Math.max(Math.abs(y) - 0.1, 0)) + Math.min(Math.max(e, Math.abs(y) - 0.1), 0) - 0.1;
        const k0 = Math.hypot(x / 1.0, (y - 0.05) / 0.85, (z + 0.72) / 1.05), top = Math.max(Math.abs((k0 - 1) * 0.85) - 0.09, z + 0.15 - 0.25 * Math.cos(x * 1.6), -y);
        return Flesh.smin(sole, top, 0.1);
      }, [-1.4, -0.4, -2], [1.4, 1.2, 1.8], 0.1), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sm.pos, 3)); sg.setAttribute('normal', new THREE.BufferAttribute(sm.nor, 3)); sg.setIndex(sm.tri);
      const sma = std('#f0a03c', 0.9);
      const mk = () => { const m = new THREE.Mesh(sg, sma); m.castShadow = m.receiveShadow = true; return m; };
      shoe.add(mk()); shoe.visible = false; group.add(shoe);
      const a = mk(), b = mk(); a.position.set(9.4, FLOOR + 0.2, -1.4); a.rotation.y = 1.2; b.position.set(9.9, FLOOR + 0.2, 1.2); b.rotation.y = 1.75; group.add(a, b);
    },
    () => { // 검은 가방: 숨는 곳
      const c = [10.6, -2.5, 6.4], { smin } = Flesh;
      const bag = (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const q = Math.hypot(Math.max(Math.abs(x) - 0.55, 0), Math.max(Math.abs(y) - 1.35, 0), Math.max(Math.abs(z) - 0.9, 0)) - 0.75; const p = Math.hypot(Math.max(Math.abs(x + 1.25) - 0.1, 0), Math.max(Math.abs(y + 0.75) - 0.45, 0), Math.max(Math.abs(z) - 0.55, 0)) - 0.38; return smin(q + 0.03 * Math.sin(y * 4 + z * 2), p, 0.12); };
      blob(bag, [8.2, -4.7, 4.2], [12.6, 0, 8.6], 0.15, std('#15131d', 0.85)); const h = add(new THREE.TorusGeometry(0.55, 0.13, 8, 20, Math.PI), std('#15131d', 0.8), c[0], c[1] + 2.05, c[2]); h.rotation.y = Math.PI / 2;
      add(new THREE.TorusGeometry(0.16, 0.05, 6, 14), std('#e8c36a', 0.3, { metalness: 0.8 }), c[0] - 1.68, c[1] - 0.2, c[2]);
      HIDE.push({ p: new THREE.Vector3(...c), r: 2.6, d: bag, name: '가방' });
    },
    () => { // 검은 고양이와 걸상: 숨는 곳
      const c = [-9.6, -0.9, 9.6], { smin } = Flesh;
      add(new THREE.CylinderGeometry(2.35, 2.35, 0.5, 40), std('#d98a3d', 0.95), c[0], c[1] - 0.25, c[2]); add(new THREE.CylinderGeometry(2.2, 2.2, 0.3, 40), std('#6d3f23', 0.5), c[0], c[1] - 0.62, c[2]);
      for (let i = 0; i < 4; i++) { const a = 0.785 + i * 1.571, l = add(new THREE.CylinderGeometry(0.17, 0.12, 3.2, 10), std('#6d3f23', 0.5), c[0] + Math.cos(a) * 1.7, c[1] - 2.2, c[2] + Math.sin(a) * 1.7); l.rotation.set(Math.sin(a) * 0.1, 0, -Math.cos(a) * 0.1); }
      const el = (x, y, z, a, r) => { const k0 = Math.hypot((x - a[0]) / r[0], (y - a[1]) / r[1], (z - a[2]) / r[2]), k1 = Math.hypot((x - a[0]) / r[0] ** 2, (y - a[1]) / r[1] ** 2, (z - a[2]) / r[2] ** 2); return k1 < 1e-5 ? -1 : (k0 * (k0 - 1)) / k1; };
      const cat = (x, y, z) => {
        x -= c[0]; y -= c[1]; z -= c[2];
        let d = el(x, y, z, [-0.25, 0.62, -0.1], [1.65, 0.85, 1.35]);
        d = smin(d, el(x, y, z, [1.05, 0.72, 0.85], [0.68, 0.58, 0.62]), 0.25);
        for (const q of [-1, 1]) { const ex = x - (1.05 + q * 0.34), ey = y - 1.28, ez = z - 0.8 + q * 0.05; d = smin(d, Math.max(Math.hypot(ex, ez * 1.5) - 0.24 + ey * 0.42, Math.abs(ey) - 0.36) * 0.8, 0.08); }
        const a = Math.atan2(z, x), R = Math.hypot(x, z); d = smin(d, a > -2.6 && a < 0.7 ? Math.hypot(R - 1.62, y - 0.26) - 0.2 : 9, 0.12); // 꼬리
        d = smin(d, el(x, y, z, [0.55, 0.22, 1.35], [0.55, 0.2, 0.25]), 0.12);
        return d;
      };
      catMesh = blob(cat, [-12.2, -1.1, 7.2], [-7, 1, 12], 0.11, std('#17141f', 0.72)); catMesh.userData.y = 0;
      const pink = std('#d98a94', 0.6); add(new THREE.SphereGeometry(0.07, 10, 8), pink, c[0] + 1.42, c[1] + 0.68, c[2] + 1.34, false);
      const ink = std('#4a4458', 0.6); for (const q of [-1, 1]) { const e = add(new THREE.TorusGeometry(0.12, 0.022, 6, 14, Math.PI), ink, c[0] + 1.32 + (q > 0 ? 0.24 : -0.16), c[1] + 0.82, c[2] + 1.3 + (q > 0 ? -0.16 : 0.12), false); e.rotation.set(0, 0.6, Math.PI); }
      HIDE.push({ p: new THREE.Vector3(c[0], c[1] + 0.6, c[2]), r: 2.6, d: cat, name: '고양이' });
      SOLID.push([c[0], c[1] - 0.4, c[2], 2.2, 0.4, 2.2, 'stool']);
    },
    () => { // 검은 옷이 걸린 옷걸이: 숨는 곳
      const c = [-11.8, 2.6, -5.5], { smin } = Flesh;
      add(new THREE.CylinderGeometry(0.17, 0.2, 13, 12), std('#7a4526', 0.5), c[0] - 0.4, 1.9, c[2]); add(new THREE.CylinderGeometry(1.5, 1.7, 0.35, 24), std('#7a4526', 0.5), c[0] - 0.4, FLOOR + 0.18, c[2]);
      for (let i = 0; i < 4; i++) { const a = i * 1.571, p = add(new THREE.CylinderGeometry(0.1, 0.13, 1.5, 8), std('#7a4526', 0.5), c[0] - 0.4 + Math.cos(a) * 0.55, 7.7, c[2] + Math.sin(a) * 0.55); p.rotation.set(Math.sin(a) * 0.9, 0, -Math.cos(a) * 0.9); }
      const coat = (x, y, z) => {
        x -= c[0]; y -= c[1]; z -= c[2];
        const w = 1.0 + (3.8 - y) * 0.11, q = Math.hypot(Math.max(Math.abs(z) - w * 0.72, 0), Math.max(Math.abs(y - 0.2) - 3.3, 0), Math.max(Math.abs(x) - 0.28, 0)) - 0.5;
        const s = (k) => { const t = Math.min(1, Math.max(0, (3.1 - y) / 4.6)); return Math.hypot(x - 0.15, z - k * (1.25 + t * 0.55), y - (3.1 - t * 4.6)) - 0.52; };
        return smin(smin(q, Math.min(s(1), s(-1)), 0.25), Math.hypot(x - 0.1, y - 3.7, z) - 0.85, 0.35) + 0.07 * Math.sin(z * 5 + y * 0.6) * Math.min(1, Math.max(0, 3 - y) * 0.4);
      };
      blob(coat, [-13.5, -1.8, -8.6], [-10, 7.4, -2.4], 0.17, std('#191722', 0.95));
      for (let i = 0; i < 4; i++) { const b = add(new THREE.CylinderGeometry(0.13, 0.13, 0.08, 12), std('#e8c36a', 0.3, { metalness: 0.7 }), c[0] + 0.83, c[1] + 2 - i * 1.3, c[2]); b.rotation.z = Math.PI / 2; }
      HIDE.push({ p: new THREE.Vector3(...c), r: 3.8, d: coat, name: '검은 옷' });
    },
    () => { // 커튼, 달빛 줄기, 먼지, 선풍기
      const cm = std('#e9b44c', 0.9, { side: THREE.DoubleSide, emissive: '#5a6fd0', emissiveIntensity: 0.12 });
      cm.onBeforeCompile = (s) => { s.uniforms.uT = time; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat dn=1.-uv.y;transformed.z+=(sin(uT*1.1+position.x*.5+dn*2.)*.55+.75)*dn*dn;transformed.x+=sin(uT*.8+dn*3.)*dn*.25;'); };
      for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(4.6, 13, 60, 14), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 6.2) * 0.26 + Math.sin(p.getX(i) * 2.7) * 0.14); g.computeVertexNormals(); const m = add(g, cm, WIN.x + s * 6.4, 6.4, FRONT - 1.3, false); m.rotation.y = Math.PI; }
      const rod = add(new THREE.CylinderGeometry(0.14, 0.14, 18.5, 12), std('#e8c36a', 0.3, { metalness: 0.8 }), WIN.x, 13, FRONT - 1.3); rod.rotation.z = Math.PI / 2;
      const pos = [], col = [], n = 9; // 달빛 줄기
      for (let i = 0; i < n; i++) { const x = WIN.x + ((i + 0.5) / n - 0.5) * WIN.w, dx = -1.9; for (const [a, y, z, k] of [[0, 3.2, 19.8, 1], [0, 11.2, 19.8, 1], [dx * 1.6, 1.5, -2, 0], [0, 3.2, 19.8, 1], [dx * 1.6, 1.5, -2, 0], [dx * 0.6, 0, 12.5, 0]]) { pos.push(x + a, y, z); col.push(k * 0.010, k * 0.016, k * 0.034); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      beam = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.renderOrder = 3; group.add(beam);
      const dp = []; for (let i = 0; i < 240; i++) { const t = rnd(); dp.push(WIN.x + (rnd() - 0.5) * 9 - t * 3, 1 + rnd() * 9 * (1 - t * 0.6), 19 - t * 22); }
      const dg = new THREE.BufferGeometry(); dg.setAttribute('position', new THREE.Float32BufferAttribute(dp, 3));
      dust = new THREE.Points(dg, new THREE.PointsMaterial({ map: canvas(32, 32, (g) => { const a = g.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = a; g.fillRect(0, 0, 32, 32); }), color: '#cfe0ff', size: 0.075, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending })); group.add(dust);
      // 선풍기
      fan = new THREE.Group(); fan.position.set(-12.2, FLOOR, 2.2); group.add(fan);
      const wh = std('#e8ecf2', 0.4), bl = std('#4fa3c7', 0.35, { transparent: true, opacity: 0.82 });
      add(new THREE.CylinderGeometry(1.7, 1.9, 0.5, 30), wh, 0, 0.25, 0, true, fan); add(new THREE.CylinderGeometry(0.2, 0.26, 6.4, 14), wh, 0, 3.5, 0, true, fan);
      const hd = new THREE.Group(); hd.position.y = 7; fan.add(hd); fan.userData.head = hd; // 바람은 +x 쪽
      const mo = add(new THREE.SphereGeometry(0.7, 20, 14), wh, -0.5, 0, 0, true, hd); mo.scale.set(1.3, 1, 1);
      const sp = new THREE.Group(); sp.position.x = 0.45; hd.add(sp); fan.userData.spin = sp;
      for (let i = 0; i < 3; i++) { const s = new THREE.Shape(); s.moveTo(0, 0.2); s.bezierCurveTo(-0.9, 0.9, -0.9, 1.9, 0, 2.1); s.bezierCurveTo(0.7, 1.9, 0.55, 0.9, 0, 0.2); const b = add(new THREE.ShapeGeometry(s), bl, 0, 0, 0, true, sp); b.material.side = THREE.DoubleSide; const h = new THREE.Group(); h.add(b); b.rotation.y = Math.PI / 2 + 0.35; h.rotation.x = i * 2.094; sp.add(h); }
      add(new THREE.SphereGeometry(0.34, 14, 10), wh, 0.1, 0, 0, false, sp);
      const wire = std('#dfe5ee', 0.35, { metalness: 0.4 }); for (const x of [0.15, 0.8]) { const r = add(new THREE.TorusGeometry(2.35, 0.06, 6, 44), wire, x, 0, 0, false, hd); r.rotation.y = Math.PI / 2; }
      for (let i = 0; i < 18; i++) { const h = new THREE.Group(); h.rotation.x = (i / 18) * 6.283; hd.add(h); const c = add(new THREE.TorusGeometry(2.35, 0.022, 4, 14, 1.45), wire, 0.8 - 2.35 * 0.26, 0, 0, false, h); c.scale.x = 0.26; c.position.x = 0.8; c.scale.x = 0.18; }
    },
  ];
  let clockTex, shoe, catMesh, beam, dust, fan, lastTime = '';

  // ---------- 빛 ----------
  const key = new THREE.DirectionalLight('#9db8ff', 2.6), sky = new THREE.HemisphereLight('#4a63c4', '#2a1c3c', 1.0), lamp = new THREE.PointLight('#ff8a3c', 90, 26, 1.9), bulb = new THREE.PointLight('#ffe2b0', 0, 60, 1.2);
  key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.normalBias = 0.05; Object.assign(key.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 2, far: 60 });
  lamp.position.set(9.3, 2.7, -7.7); bulb.position.set(0, 14, 2);
  function light(on) { // 불을 켜면 달빛 대신 천장 불빛이 그림자를 만들어요
    if (on) { key.color.set('#ffe9c8'); key.intensity = 2.3; key.position.set(4, 24, 9); key.target.position.set(0, 0, 1.5); sky.color.set('#ffe9cf'); sky.groundColor.set('#a8795a'); sky.intensity = 1.5; lamp.intensity = 25; bulb.intensity = 22; }
    else { key.color.set('#a9c0ff'); key.intensity = 3.4; key.position.set(2.7, 12.6, 25); key.target.position.set(-1.1, 0, 3); sky.color.set('#5670d8'); sky.groundColor.set('#33204a'); sky.intensity = 1.6; lamp.intensity = 80; bulb.intensity = 0; }
    if (beam) beam.visible = dust.visible = !on;
    key.target.updateMatrixWorld();
  }
  group.add(key, key.target, sky, lamp, bulb);

  // ---------- 부딪힘 ----------
  const hit = { d: 0, tag: '' };
  function dist(p) {
    let d = p.y - FLOOR, tag = 'wall';
    const put = (v, t) => { if (v < d) { d = v; tag = t; } };
    put(CEIL - p.y, 'wall'); put(X - Math.abs(p.x), 'wall'); put(p.z - BACK, 'wall'); put(FRONT - 0.3 - p.z, 'wall');
    for (const [x, y, z, a, b, c, t] of SOLID) { const qx = Math.abs(p.x - x) - a, qy = Math.abs(p.y - y) - b, qz = Math.abs(p.z - z) - c; put(Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0), t); }
    if (Math.hypot(p.x, p.z + 7) < 7) put(Sleeper.pillowD(p.x, p.y, p.z), 'pillow');
    for (const h of HIDE) if (p.distanceTo(h.p) < h.r + 3) put(h.d(p.x, p.y, p.z), 'hide');
    hit.d = d; hit.tag = tag;
    return d;
  }

  return {
    group, JOBS, HIDE, WINDOW, WIN, dist, hit, light, time, key, FLOOR, BACK, X, FRONT, CEIL,
    get shoe() { return shoe; }, get fan() { return fan; }, get cat() { return catMesh; },
    setClock(text, soon) {
      if (text === lastTime) return; lastTime = text;
      const g = clockTex.image.getContext('2d'); g.fillStyle = '#0a0c12'; g.fillRect(0, 0, 256, 112); g.fillStyle = soon ? '#ffb13d' : '#ff5a4a'; g.font = 'bold 84px "Courier New", monospace'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 128, 60); clockTex.needsUpdate = true;
    },
    update(dt, on) {
      time.value += dt;
      if (dust) { dust.rotation.z = Math.sin(time.value * 0.13) * 0.02; dust.position.y = Math.sin(time.value * 0.3) * 0.25; }
      catMesh.scale.y = 1 + Math.sin(time.value * 1.9) * 0.012;
      fan.visible = on; if (on) fan.userData.spin.rotation.x += dt * 21;
    },
  };
})();
