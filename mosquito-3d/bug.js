// 주인공 모기 (흰줄숲모기). 앞은 +z, 위는 +y. 피를 빨면 배가 빨갛게 부풀어요.

const Bug = (() => {
  const group = new THREE.Group(), body = new THREE.Group(); group.add(body);
  const V = (x, y, z) => new THREE.Vector3(x, y, z), rnd = Tex.seed(77), std = (o) => new THREE.MeshStandardMaterial(o);
  const add = (g, m, x = 0, y = 0, z = 0, to = body) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; to.add(o); return o; };
  const INK = [0.030, 0.024, 0.032], PALE = [0.80, 0.77, 0.72];

  // 가늘어지는 관: 다리, 더듬이, 주둥이. 흰 띠는 [시작, 끝]
  function limb(pts, radii, bands = [], n = 30, k = 7) {
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), F = c.computeFrenetFrames(n), P = [], N = [], C = [], X = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, p = c.getPointAt(t), q = t * (radii.length - 1), a = Math.min(q | 0, radii.length - 2), r = radii[a] + (radii[a + 1] - radii[a]) * (q - a), w = bands.some(([s, e]) => t >= s && t <= e) ? PALE : INK;
      for (let j = 0; j <= k; j++) { const b = (j / k) * 6.2832, d = F.normals[i].clone().multiplyScalar(Math.cos(b)).addScaledVector(F.binormals[i], Math.sin(b)); P.push(p.x + d.x * r, p.y + d.y * r, p.z + d.z * r); N.push(d.x, d.y, d.z); C.push(...w); if (i < n && j < k) { const o = i * (k + 1) + j; X.push(o, o + 1, o + k + 1, o + 1, o + k + 2, o + k + 1); } }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(X); return g;
  }
  const join = (l) => { const P = [], N = [], C = [], X = []; for (const g of l) { const o = P.length / 3, a = g.attributes; P.push(...a.position.array); N.push(...a.normal.array); if (a.color) C.push(...a.color.array); else for (let i = 0; i < a.position.count; i++) C.push(...INK); for (const i of g.index.array) X.push(i + o); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(X); return g; };
  function fur(list, n, L, w, lean = 0) { // 타원 [가운데, 반지름] 위에 짧은 털
    const P = [], N = [], C = [], X = []; for (let i = 0; i < n; i++) { const [c, r, pale] = list[i % list.length], z = rnd() * 2 - 1, a = rnd() * 6.283, s = Math.sqrt(1 - z * z), d = V(Math.cos(a) * s, Math.sin(a) * s, z), p = V(c[0] + d.x * r[0], c[1] + d.y * r[1], c[2] + d.z * r[2]), e = d.clone().multiply(V(1 / r[0], 1 / r[1], 1 / r[2])).normalize(), t = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).cross(e).normalize().multiplyScalar(w), q = p.clone().addScaledVector(e, L * (0.5 + rnd() * 0.7)); q.z -= lean * L; q.y -= L * 0.2; const o = P.length / 3; for (const v of [p.clone().add(t), p.clone().sub(t), q]) { P.push(v.x, v.y, v.z); N.push(e.x, e.y, e.z); C.push(...(pale && rnd() < pale ? PALE : INK)); } X.push(o, o + 1, o + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(X); return g;
  }
  const shell = std({ vertexColors: true, roughness: 0.42 }), hairM = std({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide });

  // ---------- 가슴: 가운데 흰 줄 하나 ----------
  const chitin = Tex.surf(std({ color: '#ffffff', roughness: 0.4 }), { tex: 'skin', scale: 9, amp: 0.0035, color: `vec3 ink=vec3(${INK})*1.4;float st=smoothstep(.013,.007,abs(r.x))*step(.02,r.y);float sd=smoothstep(.018,.01,abs(distance(r.yz,vec2(.0,-.01))-.055))*step(.09,abs(r.x))+smoothstep(.02,.012,distance(r.yz,vec2(-.05,.05)))*step(.07,abs(r.x))+smoothstep(.02,.012,distance(r.yz,vec2(-.06,-.05)))*step(.07,abs(r.x));diffuseColor.rgb=mix(ink,vec3(.80,.77,.72),clamp(st+sd,0.,1.)*(.75+.5*vn(r*160.)));` });
  const cg = new THREE.SphereGeometry(0.13, 36, 26); { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); p.setXYZ(i, p.getX(i) * 0.94, y * (y > 0 ? 1.08 : 0.86) + 0.02 - z * z * 1.2, z * 1.28); } cg.computeVertexNormals(); }
  add(cg, chitin); add(fur([[[0, 0.02, 0], [0.12, 0.14, 0.165], 0.25]], 420, 0.045, 0.0014, 0.7), hairM).castShadow = false;
  for (const s of [-1, 1]) add(new THREE.SphereGeometry(0.02, 12, 8), std({ color: '#e6dcc4', roughness: 0.5 }), s * 0.1, 0.06, -0.13); // 평균곤

  // ---------- 머리: 겹눈, 털 더듬이, 주둥이 ----------
  const head = new THREE.Group(); head.position.set(0, -0.005, 0.205); body.add(head);
  add(limb([V(0, 0, -0.08), V(0, 0.005, -0.03), V(0, 0, 0)], [0.05, 0.03, 0.045]), shell, 0, 0, 0, head);
  add(new THREE.SphereGeometry(0.074, 26, 18), chitin, 0, 0, 0, head); add(fur([[[0, 0.015, -0.005], [0.066, 0.075, 0.066], 0.45]], 170, 0.035, 0.0013, 0.2), hairM, 0, 0, 0, head).castShadow = false;
  const eyes = [], eyeM = Tex.surf(std({ color: '#ffffff', roughness: 0.13, envMapIntensity: 1.8 }), {
    color: 'vec3 nr=normalize(vN0);float v=dot(nr,normalize(vec3(.3,.5,.8)));diffuseColor.rgb=mix(vec3(.10,.012,.02),vec3(.34,.05,.035),smoothstep(-.4,.9,v));vec2 h=vec2(atan(nr.x,nr.z),asin(clamp(nr.y,-1.,1.)))*15.;h.x+=.5*mod(floor(h.y),2.);float hx=length(fract(h)-.5),sh=1.-smoothstep(.1,.5,length(fwidth(h)));float cell=mix(.8,1.45*smoothstep(.62,.2,hx),sh);diffuseColor.rgb*=cell;rough=mix(1.,.6+1.2*smoothstep(.3,.55,hx),sh);',
    glow: 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.2);vec3 nn=normalize(vN0);outgoingLight+=(.5+.5*cos(6.283*(vec3(.0,.33,.62)+fr*1.2+nn.y*.5)))*fr*.16;',
  });
  for (const s of [-1, 1]) { const e = add(new THREE.SphereGeometry(0.063, 32, 24), eyeM, s * 0.05, 0.018, 0.024, head); e.scale.set(0.82, 1.1, 1); eyes.push(e); }
  const ant = []; for (const s of [-1, 1]) { // 더듬이: 마디마다 돌려난 털
    const c = new THREE.CatmullRomCurve3([V(s * 0.022, 0.05, 0.05), V(s * 0.06, 0.11, 0.13), V(s * 0.115, 0.125, 0.22), V(s * 0.18, 0.1, 0.3)]); ant.push(limb(c.points, [0.0055, 0.004, 0.0022], [], 20, 5)); const ball = new THREE.SphereGeometry(0.016, 12, 8); ball.translate(s * 0.022, 0.045, 0.05); ant.push(ball);
    for (let i = 1; i < 11; i++) { const p = c.getPointAt(i / 11), t = c.getTangentAt(i / 11), u = V(0, 1, 0).cross(t).normalize(), w = u.clone().cross(t); for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283 + i, d = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a)).addScaledVector(t, 0.8).normalize(), L = 0.055 * (1 - i / 16); ant.push(limb([p, p.clone().addScaledVector(d, L * 0.5), p.clone().addScaledVector(d, L)], [0.0013, 0.0006], [], 2, 3)); } }
  }
  add(join(ant), shell, 0, 0, 0, head).castShadow = false;
  const beak = new THREE.Group(); beak.position.set(0, -0.034, 0.05); head.add(beak);
  add(limb([V(0, 0, 0), V(0, -0.002, 0.13), V(0, 0, 0.27)], [0.0125, 0.0085, 0.0105, 0.006], [[0.42, 0.58]], 26, 9), shell, 0, 0, 0, beak);
  add(limb([V(0, 0, 0.2), V(0, 0, 0.29), V(0, 0, 0.36)], [0.0036, 0.0028, 0.0008], [], 10, 6), std({ color: '#8a3b2c', roughness: 0.25 }), 0, 0, 0, beak); // 바늘
  add(join([-1, 1].map((s) => limb([V(s * 0.012, 0.012, 0), V(s * 0.02, 0.022, 0.05), V(s * 0.02, 0.016, 0.085)], [0.006, 0.007, 0.004], [[0.7, 1]], 10, 6))), shell, 0, 0, 0, beak);

  // ---------- 배: 마디 사이가 늘어나면서 피가 비쳐요 ----------
  const tail = new THREE.Group(); tail.position.set(0, 0.0, -0.13); body.add(tail);
  const U = { uFull: { value: 0 }, uThrob: { value: 1 } }, SEG = 7;
  const prof = [], NP = 84; for (let i = 0; i <= NP; i++) { const t = i / NP, seg = Math.abs(Math.sin(t * SEG * Math.PI)); prof.push(new THREE.Vector2(0.066 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + t * 0.9)), 0.55) * (1 - t * 0.35) * (0.93 + 0.07 * Math.pow(seg, 0.6)) + (i === 0 || i === NP ? 0 : 0.002), t)); }
  prof[0].x = 0; prof[NP].x = 0; const tg = new THREE.LatheGeometry(prof, 34); tg.rotateX(-Math.PI / 2); // 길이 1이 -z 쪽
  const tailM = Tex.surf(std({ color: '#ffffff', roughness: 0.3 }), {
    uniforms: U, vhead: 'uniform float uFull,uThrob;', head: 'uniform float uFull;',
    vert: 'float tt=-position.z,bl=pow(max(sin(3.1416*clamp(tt*.92+.06,0.,1.)),0.),.8);float gw=1.+uFull*1.75*bl;transformed.xy*=gw*mix(1.,uThrob,bl);transformed.y-=uFull*.05*bl;transformed.z=-tt*(.40+uFull*.16);',
    color: `float t=-r.z,sg=fract(t*${SEG}.),up=r.y/max(length(r.xy),1e-4);float plate=smoothstep(-.05,.35,up)*smoothstep(${'.02,.1'},sg)*smoothstep(.98-.36*uFull,.93-.36*uFull,sg);plate=max(plate,smoothstep(.9,.97,t));float band=smoothstep(.02,.06,sg)*smoothstep(.24,.2,sg)*smoothstep(.1,.4,up);
      vec3 blood=mix(vec3(.17,.10,.085),mix(vec3(.62,.012,.02),vec3(.33,.0,.012),smoothstep(-.2,.8,up)),smoothstep(.02,.35,uFull));vec3 c=mix(blood,vec3(${INK})*1.3,plate);c=mix(c,vec3(.80,.77,.72)*(.8+.35*vn(r*vec3(260.,260.,200.))),band*(1.-uFull*.15));diffuseColor.rgb=c;rough=mix(.45,1.4,max(plate,band));
      totalEmissiveRadiance=vec3(.55,.008,.015)*(1.-max(plate,band))*uFull*.4;`,
    glow: 'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),2.);outgoingLight+=vec3(.9,.06,.05)*fr*uFull*.22;',
  });
  const sac = add(tg, tailM, 0, 0, 0, tail); sac.frustumCulled = false;

  // ---------- 다리: 여섯 개, 흰 띠 ----------
  const legs = [], knees = std({ vertexColors: true, roughness: 0.5 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    const h = new THREE.Group(); h.position.set(s * 0.062, -0.075, 0.085 - i * 0.085); body.add(h);
    const f = [0.8, 0.12, -0.95][i], L = [0.95, 1, 1.2][i], a = V(0, 0, 0), k = V(s * 0.2 * L, 0.19 * L, f * 0.17), b = V(s * 0.34 * L, -0.03, f * 0.38), e = V(s * 0.43 * L, -0.205, f * 0.56);
    const up = (p, q, t, y) => p.clone().lerp(q, t).add(V(0, y, 0)); const lift = i === 2 ? V(s * 0.03, 0.12, -0.06) : V(0, 0, 0); e.add(lift.clone().multiplyScalar(0)); const parts = [
      limb([a, up(a, k, 0.5, 0.012), k], [0.009, 0.0125, 0.0085, 0.006], [[0.94, 1]], 18, 7), limb([k, up(k, b, 0.5, 0.006), b], [0.0068, 0.0058, 0.0062], [[0, 0.06], [0.94, 1]], 16, 6),
      limb([b, up(b, e, 0.35, -0.004), up(b, e, 0.75, -0.012), e, e.clone().add(V(s * 0.035, 0.001, f * 0.02))], [0.0058, 0.0042, 0.0034, 0.0026], [[0, 0.1], [0.27, 0.37], [0.52, 0.62], [0.74, 0.88]], 40, 6)];
    for (let q = 0; q < 26; q++) { const t = rnd(), [p0, p1] = q % 2 ? [k, b] : [b, e], p = p0.clone().lerp(p1, t), d = V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize(); parts.push(limb([p, p.clone().addScaledVector(d, 0.01), p.clone().addScaledVector(d, 0.022)], [0.0011, 0.0005], [], 2, 3)); }
    add(join(parts), knees, 0, 0, 0, h); legs.push({ h, s, i });
  }

  // ---------- 날개: 시맥과 가장자리 털 ----------
  const wt = (() => {
    const c = document.createElement('canvas'); c.width = 1024; c.height = 320; const g = c.getContext('2d'), path = () => { g.beginPath(); g.moveTo(10, 176); g.bezierCurveTo(170, 46, 640, 8, 940, 74); g.bezierCurveTo(1030, 100, 1020, 176, 930, 222); g.bezierCurveTo(740, 306, 330, 290, 150, 226); g.bezierCurveTo(90, 206, 40, 196, 10, 176); g.closePath(); };
    path(); g.save(); g.clip(); const a = g.createLinearGradient(0, 0, 1024, 300); a.addColorStop(0, 'rgba(214,206,190,.30)'); a.addColorStop(0.5, 'rgba(206,222,238,.22)'); a.addColorStop(1, 'rgba(226,214,232,.26)'); g.fillStyle = a; g.fillRect(0, 0, 1024, 320);
    for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(60,48,44,${0.05 + rnd() * 0.1})`; g.fillRect(rnd() * 1024, rnd() * 320, 3, 1); } g.restore();
    g.strokeStyle = 'rgba(58,44,40,.92)'; g.lineCap = 'round'; const vein = (w, ...p) => { g.lineWidth = w; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 4) g.quadraticCurveTo(p[i], p[i + 1], p[i + 2], p[i + 3]); g.stroke(); };
    path(); g.lineWidth = 5; g.stroke(); vein(6, 14, 174, 300, 74, 700, 52); vein(5, 30, 178, 330, 112, 620, 100, 700, 96, 780, 74, 900, 72); vein(4, 620, 100, 760, 100, 960, 112); vein(5, 40, 182, 300, 150, 560, 146, 700, 142, 990, 150); vein(4, 700, 144, 820, 160, 978, 186); vein(5, 60, 188, 300, 190, 520, 196, 700, 206, 900, 232); vein(4, 520, 196, 640, 226, 800, 262); vein(4, 90, 200, 260, 236, 470, 276); vein(3, 420, 108, 424, 128, 428, 148); vein(3, 470, 148, 474, 170, 470, 194); vein(3, 640, 100, 642, 122, 640, 144);
    g.lineWidth = 1.6; g.strokeStyle = 'rgba(58,44,40,.6)'; for (let i = 0; i < 230; i++) { const t = i / 230, x = 930 - t * 800, y = t < 0.05 ? 222 : 222 + Math.sin(Math.min(1, t * 1.05) * Math.PI) * 58 - t * 6; g.beginPath(); g.moveTo(x, y - 3); g.lineTo(x + 9 - t * 6, Math.min(316, y + 20)); g.stroke(); } // 뒤쪽 털
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
  })();
  const film = (o) => new THREE.MeshPhysicalMaterial({ map: wt, transparent: true, side: THREE.DoubleSide, roughness: 0.18, depthWrite: false, iridescence: 1, iridescenceIOR: 1.5, iridescenceThicknessRange: [180, 420], envMapIntensity: 1.6, opacity: o }), wm = film(1), gm = film(0.42), wings = [];
  const wg = new THREE.PlaneGeometry(0.68, 0.212, 16, 5); wg.translate(0.34, 0, 0); { const p = wg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin((p.getX(i) / 0.68) * 3) * 0.012 - p.getY(i) * 0.06); wg.computeVertexNormals(); }
  for (const s of [-1, 1]) {
    const h = new THREE.Group(); h.position.set(s * 0.055, 0.1, 0.015); body.add(h);
    const ghosts = []; for (let k = 0; k < 3; k++) { const p = new THREE.Mesh(wg, k ? gm : wm), q = new THREE.Group(); p.rotation.x = -Math.PI / 2; if (s < 0) p.scale.x = -1; q.add(p); h.add(q); ghosts.push(q); }
    wings.push({ h, s, ghosts });
  }

  let t = 0, swell = 0;
  return {
    group,
    // full 0~1, sit: 앉음, drink: 빠는 중, speed 0~1, scare: 겁남
    update(dt, { full, sit, drink, speed, scare }) {
      t += dt; swell += (full - swell) * Math.min(1, dt * 8);
      U.uFull.value = swell; U.uThrob.value = drink ? 1 + Math.sin(t * 13) * 0.035 : 1;
      tail.rotation.x = sit ? 0.06 - swell * 0.02 : -0.62 + speed * 0.35; body.position.y = sit ? 0.265 + swell * 0.02 : Math.sin(t * 7) * 0.02; body.rotation.x = sit ? (drink ? 0.24 : 0.05) : 0.1 + speed * 0.25;
      beak.rotation.x = sit ? (drink ? 0.72 + Math.sin(t * 11) * 0.05 : 0.45) : 0.25; head.rotation.y = sit && !drink ? Math.sin(t * 1.7) * 0.22 : 0;
      wings.forEach(({ h, s, ghosts }) => ghosts.forEach((q, k) => {
        if (sit) { q.visible = k === 0; h.rotation.set(0.1, s * (Math.PI / 2 - 0.12), 0); q.rotation.z = s * (scare ? 0.12 + Math.abs(Math.sin(t * 40)) * 0.3 : 0.07); }
        else { q.visible = true; h.rotation.set(0, s * 0.42, 0); q.rotation.z = s * (Math.sin(t * 95 + k * 2.1) * 0.85 + 0.25); }
      }));
      for (const g of legs) { const d = sit ? 0 : Math.sin(t * 5 + g.i * 1.4 + g.s) * 0.06; g.h.rotation.set(sit ? 0 : (g.i - 0.6) * -0.42 + d, 0, sit ? g.s * -0.05 : g.s * -0.42); if (sit && g.i === 2 && !drink) g.h.rotation.z = g.s * (0.28 + Math.sin(t * 2.2 + g.s) * 0.06); } // 뒷다리는 치켜들어요
      const n = scare ? 0.9 : 1; eyes.forEach((e) => e.scale.set(0.82 * n, 1.1 * n, n));
    },
  };
})();
