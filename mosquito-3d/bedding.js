// 이불, 베개, 요. 자세마다 미리 계산해 둔 천 모양(bed.js) 사이를 움직이고, 움직이는 동안에는 몸에 밀려나요.

const Bedding = (() => {
  const group = new THREE.Group(), { min, max, hypot } = Math, clamp = THREE.MathUtils.clamp;
  const i16 = (s) => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return Float32Array.from(new Int16Array(a.buffer), (v) => v / 2000); };
  const u8 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const Q = BED.quilt, L = BED.pillow, SH = BED.shade, UP = Flesh.LITE ? 1 : 2;
  const QP = Q.P.map(i16), LP = L.P.map(i16), SA = SH.a.map(u8);
  const breath = { value: 0.5 }, belly = { value: new THREE.Vector4(0, 0, 0, 1) };
  let aim = 0, from = null, fromL = null, fromS = null, settled = true;
  const P = QP[0].slice(), B = LP[0].slice(), S = SA[0].slice();

  // ---------- 성긴 점을 매끈한 천으로 ----------
  function sheetOf(nx, nz, at, both) { // at(k, c): k번째 점의 좌표
    const mx = (nx - 1) * UP + 1, mz = (nz - 1) * UP + 1, n = mx * mz, D = new Float32Array(n * 3), N = new Float32Array(n * 3), K = new Float32Array(n);
    const w = [0, 0, 0, 0], cat = (t) => { w[0] = ((2 - t) * t - 1) * t / 2; w[1] = ((3 * t - 5) * t * t + 2) / 2; w[2] = ((4 - 3 * t) * t + 1) * t / 2; w[3] = ((t - 1) * t * t) / 2; return w; };
    return { mx, mz, n, D, N, K, run() {
      const tmp = new Float32Array(mx * nz * 3);
      for (let j = 0; j < nz; j++) for (let i = 0; i < mx; i++) { const a = min((i / UP) | 0, nx - 2), c = cat(i / UP - a); for (let q = 0; q < 3; q++) { let s = 0; for (let k = 0; k < 4; k++) s += c[k] * at(j * nx + clamp(a + k - 1, 0, nx - 1), q); tmp[(j * mx + i) * 3 + q] = s; } }
      for (let j = 0; j < mz; j++) { const a = min((j / UP) | 0, nz - 2), c = cat(j / UP - a).slice(); for (let i = 0; i < mx * 3; i++) { let s = 0; for (let k = 0; k < 4; k++) s += c[k] * tmp[clamp(a + k - 1, 0, nz - 1) * mx * 3 + i]; D[j * mx * 3 + i] = s; } }
      for (let j = 0; j < mz; j++) for (let i = 0; i < mx; i++) {
        const o = (j * mx + i) * 3, l = (j * mx + max(i - 1, 0)) * 3, r = (j * mx + min(i + 1, mx - 1)) * 3, u = (max(j - 1, 0) * mx + i) * 3, d = (min(j + 1, mz - 1) * mx + i) * 3;
        const x1 = D[r] - D[l], y1 = D[r + 1] - D[l + 1], z1 = D[r + 2] - D[l + 2], x2 = D[d] - D[u], y2 = D[d + 1] - D[u + 1], z2 = D[d + 2] - D[u + 2]; let a = y2 * z1 - z2 * y1, b = z2 * x1 - x2 * z1, c = x2 * y1 - y2 * x1; const h = hypot(a, b, c) || 1; N[o] = a /= h; N[o + 1] = b /= h; N[o + 2] = c /= h;
        const s = 2 * UP, L2 = (j * mx + max(i - s, 0)) * 3, R2 = (j * mx + min(i + s, mx - 1)) * 3, U2 = (max(j - s, 0) * mx + i) * 3, D2 = (min(j + s, mz - 1) * mx + i) * 3; // 골짜기일수록 어두워요
        K[o / 3] = clamp(1 - ((D[L2] + D[R2] + D[U2] + D[D2] - 4 * D[o]) * a + (D[L2 + 1] + D[R2 + 1] + D[U2 + 1] + D[D2 + 1] - 4 * D[o + 1]) * b + (D[L2 + 2] + D[R2 + 2] + D[U2 + 2] + D[D2 + 2] - 4 * D[o + 2]) * c) * 0.42, 0.25, 1);
      }
      void both;
    } };
  }
  function shell(sh, sides) { // 앞면(과 뒷면)을 그릴 모양
    const g = new THREE.BufferGeometry(), n = sh.n * sides, pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3), sd = new THREE.BufferAttribute(new Float32Array(n), 1), uv = new Float32Array(n * 2), X = [];
    for (let f = 0; f < sides; f++) for (let j = 0; j < sh.mz; j++) for (let i = 0; i < sh.mx; i++) { const o = f * sh.n + j * sh.mx + i; uv[o * 2] = i / (sh.mx - 1); uv[o * 2 + 1] = j / (sh.mz - 1); if (i < sh.mx - 1 && j < sh.mz - 1) { const a = o, b = o + 1, c = o + sh.mx + 1, d = o + sh.mx; f ? X.push(a, b, c, a, c, d) : X.push(a, c, b, a, d, c); } }
    g.setAttribute('position', pos); g.setAttribute('normal', nor); g.setAttribute('shade', sd); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(X);
    return { g, fill(thick) { for (let f = 0; f < sides; f++) for (let i = 0; i < sh.n; i++) { const o = (f * sh.n + i) * 3, s = f ? -1 : 1, a = i % sh.mx, b = (i / sh.mx) | 0, e = min(a, b, sh.mx - 1 - a, sh.mz - 1 - b) / UP, t = e === 0 ? 0 : thick * (e < 1 ? 0.85 : 1); for (let c = 0; c < 3; c++) { pos.array[o + c] = sh.D[i * 3 + c] + sh.N[i * 3 + c] * t * s; nor.array[o + c] = sh.N[i * 3 + c] * s; } sd.array[f * sh.n + i] = f ? 0.5 : sh.K[i]; } pos.needsUpdate = nor.needsUpdate = sd.needsUpdate = true; } };
  }
  const qs = sheetOf(Q.nx, Q.nz, (k, c) => P[k * 3 + c]), qg = shell(qs, 2), panels = [0, 1].map((f) => { const s = sheetOf(L.nu, L.nv, (k, c) => B[L.id[f][k] * 3 + c]); return { s, g: shell(s, 1) }; });
  const rimAt = []; for (let i = 0; i < L.nu; i++) rimAt.push(L.id[0][i]); for (let j = 1; j < L.nv; j++) rimAt.push(L.id[0][j * L.nu + L.nu - 1]); for (let i = L.nu - 2; i >= 0; i--) rimAt.push(L.id[0][(L.nv - 1) * L.nu + i]); for (let j = L.nv - 2; j > 0; j--) rimAt.push(L.id[0][j * L.nu]);
  const rimV = rimAt.map(() => new THREE.Vector3()), curve = new THREE.CatmullRomCurve3(rimV, true); let piping;

  // ---------- 모기가 부딪히는 높이 ----------
  const G = { x: -12, z: -5, h: 0.3, nx: 88, nz: 64 }, top = new Float32Array(G.nx * G.nz), LG = { x: -4.2, z: -10.2, h: 0.2, nx: 43, nz: 32 }, ltop = new Float32Array(LG.nx * LG.nz);
  function raster(g, t, D) { t.fill(-99); for (let i = 0; i < D.length; i += 3) { const x = Math.round((D[i] - g.x) / g.h), z = Math.round((D[i + 2] - g.z) / g.h); if (x < 0 || z < 0 || x >= g.nx || z >= g.nz) continue; const o = z * g.nx + x; if (D[i + 1] > t[o]) t[o] = D[i + 1]; } if (UP === 1) for (let q = 1; q < t.length - 1; q++) if (t[q] < -90 && t[q - 1] > -90 && t[q + 1] > -90) t[q] = (t[q - 1] + t[q + 1]) / 2; }
  function height(g, t, x, z) { const u = (x - g.x) / g.h, v = (z - g.z) / g.h, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= g.nx - 1 || j >= g.nz - 1) return -99; const o = j * g.nx + i; let s = 0, w = 0; for (const [k, a] of [[o, (1 - u + i) * (1 - v + j)], [o + 1, (u - i) * (1 - v + j)], [o + g.nx, (1 - u + i) * (v - j)], [o + g.nx + 1, (u - i) * (v - j)]]) if (t[k] > -90) { s += t[k] * a; w += a; } return w > 0.3 ? s / w : -99; }
  const quiltAt = (x, z) => { const h = height(G, top, x, z); return h < -90 ? h : h + 0.1 + swell(x, z); };
  const swell = (x, z) => { const b = belly.value, d = hypot(x - b.x, z - b.z) / b.w; return (breath.value - 0.5) * 0.14 * Math.exp(-d * d); };
  function pillowD(x, y, z) { const h = height(LG, ltop, x, z); if (h > -90) return (y - h) * 0.85; return hypot(max(Math.abs(x) - 3.4, 0), max(y - 0.6, 0), max(Math.abs(z + 7.25) - 2.2, 0)) + 0.1; }

  // ---------- 재질 ----------
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const shadeTex = new THREE.DataTexture(S, SH.w, SH.h, THREE.RedFormat); shadeTex.magFilter = shadeTex.minFilter = THREE.LinearFilter;
  const sheet = Tex.surf(std({ color: '#ffffff', roughness: 0.92 }), {
    tex: 'weave', scale: 5, amp: 0.004, uniforms: { uSh: { value: shadeTex } }, head: 'uniform sampler2D uSh;',
    ao: 'mix(1.,texture2D(uSh,(vR.xz-vec2(-6.8,-9.9))/vec2(13.6,22.2)).r*.8+.2,smoothstep(.4,.9,vN0.y))*mix(smoothstep(-1.15,-.6,vR.y)*.5+.5,1.,smoothstep(.2,.8,vN0.y))',
    color: 'float ln=abs(fract(r.x*.62)-.5);diffuseColor.rgb=mix(vec3(.80,.83,.88),vec3(.36,.47,.66),(1.-smoothstep(.012,.02,abs(ln-.07)))*.75+(1.-smoothstep(.02,.03,ln))*.5);diffuseColor.rgb*=.9+.14*vn(r*3.);',
    head2: 'float fold(vec2 p,float a,vec2 s,float k){p=mat2(cos(a),-sin(a),sin(a),cos(a))*p*s;p+=.35*vec2(vn(vec3(p*.9,k)),vn(vec3(p*.7,k+5.)));float n=(vn(vec3(p,k+9.))-.5)*7.;return exp(-n*n)*smoothstep(.45,.75,vn(vec3(p*vec2(.5,.35),k+20.)));}',
    height: 'vec2 p=vR.xz;float nr=1.-smoothstep(.5,.98,texture2D(uSh,(vR.xz-vec2(-6.8,-9.9))/vec2(13.6,22.2)).r);hh=.10*fold(p,.5,vec2(.22,1.1),1.)+.10*fold(p,-.6,vec2(.25,1.2),2.)+.07*fold(p,1.3,vec2(.3,1.6),3.);hh*=.45+nr*1.1;hh+=.1*vn(vR*.45);',
  });
  const JOBS = [() => {
    const qm = Tex.surf(std({ roughness: 0.88, side: THREE.DoubleSide }), {
      tex: 'weave', plane: 'vQ', scale: 5, amp: 0.004, shade: true, uniforms: { uB: breath, uBelly: belly },
      vhead: 'varying vec2 vQ;varying float vF;uniform float uB;uniform vec4 uBelly;', head: 'varying vec2 vQ;varying float vF;',
      vert: `vQ=uv*vec2(13.2,11.2);vF=float(gl_VertexID<${qs.n});vec2 bd=(position.xz-uBelly.xz)/uBelly.w;transformed.y+=(uB-.5)*.14*exp(-dot(bd,bd));`,
      color: `vec2 c=vQ*.8;vec2 k=vec2(c.x+c.y,c.x-c.y)*.5;vec2 id=floor(k),f=fract(k)-.5;float ang=atan(f.y,f.x),rr=length(f);
        float aa=fwidth(c.x+c.y)*.7+.004,fl=smoothstep(aa,-aa,rr-.15-.055*cos(ang*5.+id.x*2.)),ct=smoothstep(aa,-aa,rr-.055),odd=mod(id.x+id.y,2.);
        vec3 base=mix(vec3(.66,.36,.075),vec3(.72,.42,.10),vn(vec3(vQ*2.,1.)));vec3 pat=mix(base,odd<.5?vec3(.85,.78,.62):vec3(.09,.25,.30),fl);pat=mix(pat,vec3(.62,.16,.06),ct*fl);
        vec2 ed=min(vQ,vec2(13.2,11.2)-vQ);float e=min(ed.x,ed.y);pat=mix(pat,vec3(.09,.25,.30),1.-smoothstep(.34,.37,e));
        diffuseColor.rgb=mix(vec3(.80,.74,.62)*(.9+.1*vn(vec3(vQ*3.,2.))),pat,step(.5,vF));`,
      height: 'vec2 c2=vQ*.8;vec2 g2=abs(fract(vec2(c2.x+c2.y,c2.x-c2.y)*.5)-.5);float st=min(.5-g2.x,.5-g2.y);hh=.11*(1.-exp(-st*9.))+.02*vn(vec3(vQ*vec2(2.2,2.2),0.));vec2 e2=min(vQ,vec2(13.2,11.2)-vQ);hh-=.03*(1.-smoothstep(0.,.1,abs(min(e2.x,e2.y)-.36)));',
    });
    const q = new THREE.Mesh(qg.g, qm); q.castShadow = q.receiveShadow = true; q.frustumCulled = false; group.add(q);
  }, () => {
    const pm = Tex.surf(std({ roughness: 0.9 }), {
      tex: 'weave', plane: 'vQ', scale: 5, amp: 0.004, shade: true, vhead: 'varying vec2 vQ;', head: 'varying vec2 vQ;', vert: 'vQ=uv*vec2(7.,4.6);',
      color: 'float s=abs(fract(vQ.x*.9)-.5);diffuseColor.rgb=mix(vec3(.80,.78,.74),vec3(.30,.42,.62),1.-smoothstep(.07,.085,s))*(.92+.1*vn(vec3(vQ*4.,1.)));',
      height: 'vec2 e=min(vQ,vec2(7.,4.6)-vQ);float n=vn(vec3(vQ*4.,4.));hh=.05*n*(exp(-e.x*2.)*sin(vQ.y*11.+n*4.)+exp(-e.y*2.)*sin(vQ.x*11.+n*4.))+.09*vn(vec3(vQ*vec2(1.1,1.7),9.));',
    });
    for (const p of panels) { const m = new THREE.Mesh(p.g.g, pm); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; group.add(m); }
    piping = new THREE.Mesh(new THREE.BufferGeometry(), Tex.surf(std({ color: '#4a6897', roughness: 0.85 }), { tex: 'weave', scale: 3, amp: 0.01 })); piping.castShadow = piping.receiveShadow = true; piping.frustumCulled = false; group.add(piping);
    show(true);
  }];
  function show(all) {
    qs.run(); qg.fill(0.075); raster(G, top, qs.D);
    panels.forEach((p) => { p.s.run(); p.g.fill(0); }); raster(LG, ltop, panels[0].s.D);
    if (piping && all) { rimAt.forEach((v, i) => rimV[i].fromArray(B, v * 3)); piping.geometry.dispose(); piping.geometry = new THREE.TubeGeometry(curve, 160, 0.055, 7, true); }
    shadeTex.needsUpdate = true;
  }

  // ---------- 움직이기 ----------
  const edges = []; for (let j = 0; j < Q.nz; j++) for (let i = 0; i < Q.nx; i++) { const a = j * Q.nx + i; if (i < Q.nx - 1) edges.push(a * 3, (a + 1) * 3, 13.2 / (Q.nx - 1)); if (j < Q.nz - 1) edges.push(a * 3, (a + Q.nx) * 3, 11.2 / (Q.nz - 1)); }
  const pt = new THREE.Vector3(), gr = new THREE.Vector3();
  function update() {
    breath.value = Sleeper.face.breath; Sleeper.bone('spine', pt); belly.value.set(pt.x, 0, pt.z - 0.4, 2.6);
    if (Sleeper.aim !== aim) { aim = Sleeper.aim; from = P.slice(); fromL = B.slice(); fromS = S.slice(); settled = false; }
    if (settled) return;
    const k = Sleeper.progress, T = QP[aim], U = LP[aim], A = SA[aim];
    if (k >= 1) { P.set(T); B.set(U); S.set(A); settled = true; show(true); return; }
    const e = k * k * (3 - 2 * k);
    for (let i = 0; i < P.length; i += 3) { // 끝자락은 조금 늦게 따라와요
      const u = ((i / 3) % Q.nx) / (Q.nx - 1), v = ((i / 3 / Q.nx) | 0) / (Q.nz - 1), d = 0.35 * (0.5 + 0.5 * Math.sin(u * 5 + v * 4)), s = clamp((k - d * 0.6) / (1 - d * 0.6 - 0.02), 0, 1), w = s * s * (3 - 2 * s);
      P[i] = from[i] + (T[i] - from[i]) * w; P[i + 1] = from[i + 1] + (T[i + 1] - from[i + 1]) * w + Math.sin(w * Math.PI) * (0.5 + 0.35 * Math.sin(u * 9 + v * 6)); P[i + 2] = from[i + 2] + (T[i + 2] - from[i + 2]) * w;
    }
    const soft = Math.sin(e * Math.PI);
    for (let n = 0; n < 3; n++) for (let q = 0; q < edges.length; q += 3) { const a = edges[q], b = edges[q + 1], x = P[b] - P[a], y = P[b + 1] - P[a + 1], z = P[b + 2] - P[a + 2], d = hypot(x, y, z) || 1, m = d > edges[q + 2] ? ((d - edges[q + 2]) / d) * 0.45 * soft : 0; if (!m) continue; P[a] += x * m; P[a + 1] += y * m; P[a + 2] += z * m; P[b] -= x * m; P[b + 1] -= y * m; P[b + 2] -= z * m; }
    for (let i = 0; i < P.length; i += 3) { // 몸에 밀려나요
      if (P[i + 1] > 5.5 || P[i + 1] < -0.6) continue; pt.set(P[i], P[i + 1], P[i + 2]); const d = Sleeper.dist(pt); if (d > 0.17) continue;
      const E = 0.05; gr.set(-d, -d, -d); pt.x += E; gr.x += Sleeper.dist(pt); pt.x -= E; pt.y += E; gr.y += Sleeper.dist(pt); pt.y -= E; pt.z += E; gr.z += Sleeper.dist(pt); gr.normalize(); if (gr.y < 0) gr.y *= 0.3; const m = min(0.17 - d, 0.7); P[i] += gr.x * m; P[i + 1] += gr.y * m; P[i + 2] += gr.z * m;
    }
    for (let i = 0; i < B.length; i++) B[i] = fromL[i] + (U[i] - fromL[i]) * e; for (let i = 0; i < S.length; i++) S[i] = fromS[i] + (A[i] - fromS[i]) * e;
    show(true);
  }
  function reset() { aim = Sleeper.aim; P.set(QP[aim]); B.set(LP[aim]); S.set(SA[aim]); settled = true; if (piping) show(true); update(); }

  return { group, JOBS, sheet, update, reset, quiltAt, pillowD };
})();
