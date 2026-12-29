// 주인공 모기. 앞은 +z, 위는 +y. 배에 피가 차면 빨간 풍선이 돼요.

const Bug = (() => {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const std = (color, rough = 0.5, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...more });
  const dark = std('#2a2140', 0.42), pale = std('#efe6d8', 0.5), glow = std('#ff2a3c', 0.12, { emissive: '#ff0a22', emissiveIntensity: 0.35, transparent: true, opacity: 0.94 }), eyeW = std('#fffdf5', 0.12), pupil = std('#130d1c', 0.08), shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const add = (g, m, x = 0, y = 0, z = 0, to = body) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; to.add(o); return o; };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const tube = (pts, r, m, to = body) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 14, r, 6), m, 0, 0, 0, to);

  const chest = add(new THREE.SphereGeometry(0.13, 22, 16), dark, 0, 0.02, 0); chest.scale.set(1, 1.05, 1.25);
  for (const [x, z] of [[-0.045, 0.02], [0.045, 0.02]]) { const l = add(new THREE.SphereGeometry(0.028, 8, 6), pale, x, 0.145, z); l.scale.set(0.5, 0.35, 3.2); }
  const head = new THREE.Group(); head.position.set(0, 0.0, 0.2); body.add(head);
  add(new THREE.SphereGeometry(0.088, 20, 14), dark, 0, 0, 0, head);
  const eyes = [];
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.078, 20, 14), eyeW, s * 0.07, 0.045, 0.045, head);
    const p = add(new THREE.SphereGeometry(0.043, 16, 12), pupil, s * 0.092, 0.057, 0.09, head); eyes.push(p);
    add(new THREE.SphereGeometry(0.013, 8, 6), shine, s * 0.1 - 0.01, 0.085, 0.122, head);
    tube([V(s * 0.03, 0.05, 0.07), V(s * 0.08, 0.12, 0.19), V(s * 0.16, 0.13, 0.27)], 0.007, dark, head); // 더듬이
    for (let i = 0; i < 4; i++) { const t = 0.35 + i * 0.18; add(new THREE.SphereGeometry(0.014, 6, 5), dark, s * (0.03 + 0.13 * t), 0.05 + 0.1 * Math.sqrt(t), 0.07 + 0.2 * t, head); }
  }
  const beak = new THREE.Group(); beak.position.set(0, -0.03, 0.06); head.add(beak);
  const needle = add(new THREE.CylinderGeometry(0.007, 0.016, 0.34, 8), std('#4d3a6e', 0.35), 0, 0, 0.17, beak); needle.rotation.x = Math.PI / 2;

  const tail = new THREE.Group(); tail.position.set(0, 0.0, -0.1); body.add(tail);
  const sac = add(new THREE.SphereGeometry(0.1, 26, 18), glow, 0, 0, -0.2, tail);
  const rings = []; for (let i = 0; i < 5; i++) { const r = add(new THREE.TorusGeometry(0.1, 0.011, 8, 26), dark, 0, 0, -0.06 - i * 0.075, tail); rings.push(r); }
  const tip = add(new THREE.ConeGeometry(0.036, 0.1, 12), dark, 0, 0, -0.45, tail); tip.rotation.x = -Math.PI / 2;

  const legs = [];
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const h = new THREE.Group(); h.position.set(s * 0.07, -0.07, 0.09 - i * 0.09); body.add(h);
    const f = [0.75, 0.05, -0.85][i], a = [V(0, 0, 0), V(s * 0.2, 0.17, f * 0.16), V(s * 0.33, -0.02, f * 0.34), V(s * 0.42, -0.2, f * 0.5)];
    tube(a.slice(0, 2).concat([a[2]]), 0.0115, dark, h); tube([a[2], a[2].clone().lerp(a[3], 0.5).add(V(s * 0.02, 0, 0)), a[3]], 0.009, dark, h);
    for (const [p, q, t] of [[1, 2, 0.45], [2, 3, 0.25], [2, 3, 0.75]]) add(new THREE.SphereGeometry(0.0175, 8, 6), pale, ...a[p].clone().lerp(a[q], t).toArray(), h);
    legs.push({ h, s, i });
  }

  const wt = (() => { // 날개 무늬
    const c = document.createElement('canvas'); c.width = 256; c.height = 96; const g = c.getContext('2d');
    g.beginPath(); g.moveTo(4, 50); g.bezierCurveTo(60, 0, 190, -4, 250, 40); g.bezierCurveTo(240, 92, 90, 100, 4, 50); g.closePath();
    g.fillStyle = 'rgba(205,228,255,.42)'; g.fill(); g.strokeStyle = 'rgba(240,248,255,.95)'; g.lineWidth = 3; g.stroke(); g.lineWidth = 1.6;
    for (const [y, e] of [[46, 20], [50, 42], [52, 62], [54, 80]]) { g.beginPath(); g.moveTo(8, 50); g.quadraticCurveTo(110, y - 6, 232 - Math.abs(e - 42) * 0.7, e); g.stroke(); } for (const x of [90, 140, 185]) { g.beginPath(); g.moveTo(x, 22); g.lineTo(x + 10, 76); g.stroke(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  })();
  const wm = new THREE.MeshStandardMaterial({ map: wt, transparent: true, side: THREE.DoubleSide, roughness: 0.15, depthWrite: false, emissive: '#7f9be0', emissiveIntensity: 0.22 }), wings = [];
  for (const s of [-1, 1]) {
    const h = new THREE.Group(); h.position.set(s * 0.05, 0.11, 0); body.add(h);
    const ghosts = []; for (let k = 0; k < 3; k++) { const g = new THREE.PlaneGeometry(0.66, 0.25), m = k ? wm.clone() : wm; if (k) m.opacity = 0.4; const p = new THREE.Mesh(g, m), q = new THREE.Group(); g.translate(0.33, 0, 0); p.rotation.x = -Math.PI / 2; if (s < 0) p.scale.x = -1; q.add(p); h.add(q); ghosts.push(q); }
    wings.push({ h, s, ghosts });
  }

  let t = 0, swell = 0;
  return {
    group,
    // full 0~1, sit: 앉음, drink: 빠는 중, speed 0~1, scare: 겁남
    update(dt, { full, sit, drink, speed, scare }) {
      t += dt; swell += (full - swell) * Math.min(1, dt * 8);
      const w = 1 + swell * 1.75, l = 2.0 + swell * 1.0, throb = drink ? 1 + Math.sin(t * 13) * 0.03 : 1;
      sac.scale.set(w * throb, w * throb, l); sac.position.z = -0.17 - swell * 0.1; glow.color.setRGB(0.28 + swell * 0.72, 0.13 - swell * 0.1, 0.24 - swell * 0.18); glow.emissiveIntensity = swell * 0.55;
      rings.forEach((r, i) => { const z = -0.02 - i * 0.075 * (1 + swell * 0.55), q = Math.max(0.12, 1 - ((z - sac.position.z) / (0.1 * l)) ** 2); r.position.z = z; r.scale.setScalar(Math.sqrt(q) * w * throb); r.scale.z = 1; });
      tip.position.z = sac.position.z - 0.1 * l - 0.02;
      tail.rotation.x = sit ? 0.1 : -0.72 + speed * 0.4; body.position.y = sit ? 0.11 : Math.sin(t * 7) * 0.02; body.rotation.x = sit ? (drink ? 0.24 : 0.05) : 0.1 + speed * 0.25;
      beak.rotation.x = sit ? (drink ? 0.85 + Math.sin(t * 11) * 0.05 : 0.5) : 0.25;
      wings.forEach(({ h, s, ghosts }) => ghosts.forEach((q, k) => {
        if (sit) { q.visible = k === 0; h.rotation.set(0.1, s * (Math.PI / 2 + 0.95) * 1, 0); q.rotation.z = s * (scare ? 0.12 + Math.abs(Math.sin(t * 40)) * 0.3 : 0.1); }
        else { q.visible = true; h.rotation.set(0, s * 0.42, 0); q.rotation.z = s * (Math.sin(t * 95 + k * 2.1) * 0.85 + 0.25); }
      }));
      for (const g of legs) { const d = sit ? 0 : Math.sin(t * 5 + g.i * 1.4 + g.s) * 0.06; g.h.rotation.set(sit ? 0 : (g.i - 0.6) * -0.42 + d, 0, sit ? g.s * -0.05 : g.s * -0.42); }
      const n = scare ? 0.72 : 1; eyes.forEach((e) => e.scale.setScalar(n));
    },
  };
})();
