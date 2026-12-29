// 자는 사람. 뼈대를 움직이고, 손발을 원하는 곳으로 뻗고, 얼굴과 이불을 다뤄요.
// 침대 윗면이 y = 0, 머리는 -z 쪽이에요.

const Sleeper = (() => {
  const { BONES, at, parts, wear } = Flesh;
  const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp;
  const ease = (t) => t * t * (3 - 2 * t);
  const SKIN = '#e9a377', TEAL = '#2f8f86', CREAM = '#f6ead0', CORAL = '#d9593b', HAIR = '#2b1d26';

  // ---------- 자세 ----------
  // roll: 옆으로 눕기, sit: 일으키기, turn: 고개. 손: [자리, 팔꿈치 쪽, 손가락 쪽, 손바닥이 보는 쪽, 오므림]
  // 발: [발목 자리, 무릎 쪽, 발가락 쪽]. quilt: [x, z, 각도]
  const POSES = [
    { root: [0, 1.15, 0], roll: 0, sit: 0, turn: 0.25, nod: 0.44,
      handR: [[4.9, 0.5, -6.1], [1, -0.1, 0.3], [0.35, 0.1, -1], [0, 1, 0.1], 0.6], handL: [[-0.9, 2.95, 0.3], [-1, -0.1, 0.4], [1, -0.12, -0.25], [0, -1, 0], 0.25],
      footR: [[2.1, 0.6, 9.9], [0.3, 1, 0], [0.45, 1, 0.2]], footL: [[-1.7, 0.62, 8.5], [-0.8, 0.9, 0], [-0.7, 0.8, 0.3]], quilt: [0.3, 3.6, 0.12] },
    { root: [-0.5, 1.75, 0], roll: 1.15, sit: 0.05, turn: 0.1, nod: 0.2,
      handR: [[4.6, 0.5, -5.2], [0.3, -0.2, 1], [1, 0.05, -0.5], [0, 1, 0], 0.5], handL: [[4.1, 0.72, -1.3], [0.3, 0.9, 0.5], [1, -0.1, 0.1], [0, -1, 0], 0.3],
      footR: [[-0.3, 0.6, 9.8], [1, 0.1, 0], [1, 0.35, 0.4]], footL: [[2.6, 0.75, 7.9], [1, 0.5, -0.3], [1, 0.2, 0.7]], quilt: [-0.4, 3.0, -0.2] },
    { root: [0, 1.15, 0.2], roll: 0, sit: 0, turn: -0.35, nod: 0.42,
      handR: [[3.9, 0.55, -7.4], [1, -0.1, 0.1], [-0.35, 0.1, -1], [0, 1, 0], 0.55], handL: [[-4.0, 0.55, -7.1], [-1, -0.1, 0.1], [0.2, 0.1, -1], [0, 1, 0], 0.7],
      footR: [[3.3, 0.6, 9.4], [0.6, 1, 0], [0.8, 0.8, 0.2]], footL: [[-2.9, 0.6, 9.7], [-0.5, 1, 0], [-0.6, 0.9, 0.2]], quilt: [-0.7, 2.9, -0.1] },
    { root: [0.5, 1.75, 0], roll: -1.15, sit: 0.08, turn: -0.1, nod: 0.1,
      handR: [[-4.0, 0.72, -1.9], [-0.3, 0.9, 0.5], [-1, -0.1, -0.2], [0, -1, 0], 0.35], handL: [[-4.9, 0.5, -4.9], [-0.3, -0.2, 1], [-1, 0.05, -0.3], [0, 1, 0], 0.6],
      footR: [[-2.4, 0.75, 8.3], [-1, 0.5, -0.2], [-1, 0.25, 0.7]], footL: [[0.6, 0.6, 10], [-1, 0.1, 0], [-1, 0.35, 0.4]], quilt: [0.5, 3.4, 0.16] },
  ];
  const SIT = { root: [0, 1.15, 0], roll: 0, sit: 1.25, turn: 0, nod: 0.1,
    handR: [[3.4, 4.6, 3.6], [1, -0.6, -0.2], [-0.2, 1, 0.35], [-1, 0.1, 0.4], 0.12], handL: [[-3.4, 4.6, 3.6], [-1, -0.6, -0.2], [0.2, 1, 0.35], [1, 0.1, 0.4], 0.12],
    footR: [[2.0, 0.6, 9.8], [0.4, 1, 0], [0.4, 1, 0.1]], footL: [[-2.0, 0.6, 9.6], [-0.4, 1, 0], [-0.4, 1, 0.1]], quilt: [0, 4.6, 0.02] };
  const mixN = (a, b, k) => (typeof a === 'number' ? lerp(a, b, k) : a.map((v, i) => mixN(v, b[i], k)));
  const mixPose = (a, b, k) => { const o = {}; for (const n in a) o[n] = mixN(a[n], b[n], k); return o; };

  let from = POSES[0], to = POSES[0], k = 1, span = 1, which = 0, now = POSES[0], stamp = 1;
  const over = {};                     // 때리는 손발: { p, n, w, h, spread }
  const M = BONES.map(() => new THREE.Matrix4()), I = BONES.map(() => new THREE.Matrix4()); // 기준 자세 → 지금, 그 반대
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; return b; });
  const look = V(0, 6, 10);
  let face = { mood: 0, open: 0, jaw: 0, breath: 0, peek: 0 };

  // ---------- 뼈 맞추기 ----------
  const m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4();
  function basis(m, o, d, n) { // d 방향과 n 쪽으로 좌표계 만들기
    const x = d.clone().normalize(), y = n.clone().addScaledVector(x, -n.dot(x));
    if (y.lengthSq() < 1e-6) y.set(0.31, 0.9, 0.29).addScaledVector(x, -(0.31 * x.x + 0.9 * x.y + 0.29 * x.z));
    y.normalize();
    const z = x.clone().cross(y);
    return m.makeBasis(x, y, z).setPosition(o);
  }
  const restInv = BONES.map((b) => basis(new THREE.Matrix4(), V(...b.a), V(...b.b).sub(V(...b.a)), V(...b.n)).invert());
  const size = BONES.map((b) => V(...b.b).distanceTo(V(...b.a)));
  function put(id, a, d, n, stretch = 1) { const i = at[id]; basis(M[i], a, d, n); if (stretch !== 1) M[i].multiply(m1.makeScale(stretch, 1, 1)); M[i].multiply(restInv[i]); }
  function joint(id, up, rx, ry, rz) { // 몸통: 윗뼈에 매달린 채 돌리기
    const i = at[id], a = BONES[i].a;
    M[i].copy(M[at[up]]).multiply(m1.makeTranslation(...a)).multiply(m2.makeRotationFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ'))).multiply(m1.makeTranslation(-a[0], -a[1], -a[2]));
  }
  function reach(up, low, root, tip, pole) { // 두 마디 뻗기. 멀면 조금 늘어나요.
    let l1 = size[at[up]], l2 = size[at[low]];
    const d = tip.clone().sub(root), L = Math.max(d.length(), 0.6), s = Math.max(1, L / ((l1 + l2) * 0.995));
    l1 *= s; l2 *= s; d.normalize();
    const p = pole.clone().addScaledVector(d, -pole.dot(d));
    if (p.lengthSq() < 1e-4) p.set(0.2, 1, 0.1).addScaledVector(d, -(0.2 * d.x + d.y + 0.1 * d.z));
    p.normalize();
    const c = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1);
    const mid = root.clone().addScaledVector(d, l1 * c).addScaledVector(p, l1 * Math.sqrt(1 - c * c));
    return { mid, s, n: p.negate() };
  }
  const nl = (a, b, w) => a.clone().lerp(b, w).normalize();

  function solve() {
    const q = now, b = face.breath;
    M[at.hips].makeTranslation(...q.root).multiply(m1.makeRotationZ(-q.roll));
    joint('spine', 'hips', q.sit * 0.55, 0, 0);
    M[at.spine].multiply(m1.makeTranslation(0, -0.6, 0)).multiply(m2.makeScale(1 + b * 0.02, 1 + b * 0.075, 1)).multiply(m1.makeTranslation(0, 0.6, 0));
    joint('chest', 'hips', 0, 0, 0);
    { // 가슴은 배가 부푸는 것과 따로
      const a = BONES[at.spine].a, i = at.chest;
      M[i].copy(M[at.hips]).multiply(m1.makeTranslation(...a)).multiply(m2.makeRotationX(q.sit * 0.55)).multiply(m1.makeTranslation(-a[0], -a[1], -a[2]));
      const c = BONES[i].a;
      M[i].multiply(m1.makeTranslation(...c)).multiply(m2.makeRotationX(q.sit * 0.45 + b * 0.015)).multiply(m1.makeTranslation(-c[0], -c[1], -c[2]));
    }
    // 고개. 깨면 모기를 쳐다봐요.
    let turn = q.turn, nod = q.nod - q.sit * 0.2;
    if (face.open > 0.01) {
      const l = look.clone().applyMatrix4(m1.copy(M[at.chest]).invert()).sub(V(0, 0.3, -6));
      const ty = clamp(Math.atan2(l.x, l.y), -1.15, 1.15), tx = clamp(Math.atan2(l.z, Math.hypot(l.x, l.y)), -0.7, 0.75);
      turn = lerp(turn, ty, face.open); nod = lerp(nod, tx, face.open);
    }
    // 목뼈는 z 방향이라, 고개 돌리기는 z축, 끄덕이기는 x축
    joint('neck', 'chest', nod * 0.4, 0, -turn * 0.35);
    joint('head', 'neck', nod * 0.6, 0, -turn * 0.65);
    joint('jaw', 'head', -face.jaw * 0.32, 0, 0);
    for (const s of ['R', 'L']) {
      // 팔
      const h = q['hand' + s], root = V(...Flesh.S); if (s === 'L') root.x *= -1;
      root.applyMatrix4(M[at.chest]);
      let tip = V(...h[0]), pole = V(...h[1]).normalize(), fd = V(...h[2]).normalize(), pn = V(...h[3]).normalize(), curl = h[4];
      if (b && q.sit < 0.5 && tip.y > 2) tip.y += b * 0.16;
      const o = over['hand' + s];
      if (o && o.w > 0) {
        const far = o.p.clone().sub(root), d = (o.fd ? o.fd.clone() : far.clone()).addScaledVector(o.n, -(o.fd || far).dot(o.n)).normalize();
        const lift = o.h * o.h * 4.2 + o.h * 0.6;
        const fl = d.clone().addScaledVector(o.n, o.h * 0.55).normalize(), nn = o.n.clone().negate().addScaledVector(d, o.h * 0.5).normalize();
        const goal = o.p.clone().addScaledVector(o.n, 0.26 + lift).addScaledVector(fl, -1.05);
        const side = s === 'R' ? 1 : -1;
        tip.lerp(goal, o.w); tip.y += Math.sin(o.w * Math.PI) * 1.2; fd = nl(fd, fl, o.w); pn = nl(pn, nn, o.w); pole = nl(pole, V(side * 0.9, 0.25, 0.35), o.w); curl = lerp(curl, -0.12, o.w);
      }
      const r = reach('arm' + s, 'fore' + s, root, tip, pole);
      put('arm' + s, root, r.mid.clone().sub(root), r.n, r.s);
      const fdir = tip.clone().sub(r.mid), twist = nl(r.n, pn, 0.5);
      put('fore' + s, r.mid, fdir, twist, r.s);
      put('hand' + s, tip, fd, pn);
      const a = BONES[at['fing' + s]].a, i = at['fing' + s], ax = V(0, 1, 0).cross(V(Flesh.ad[0] * (s === 'R' ? 1 : -1), 0, Flesh.ad[2]));
      M[i].copy(M[at['hand' + s]]).multiply(m1.makeTranslation(...a)).multiply(m2.makeRotationAxis(ax, -curl)).multiply(m1.makeTranslation(-a[0], -a[1], -a[2]));
      // 다리
      const f = q['foot' + s], hip = V(...Flesh.G); if (s === 'L') hip.x *= -1;
      hip.applyMatrix4(M[at.hips]);
      const ank = V(...f[0]); let kp = V(...f[1]).normalize(), td = V(...f[2]).normalize(), sn = null;
      const g = over['foot' + s];
      if (g && g.w > 0) {
        const far = g.p.clone().sub(hip), d = far.addScaledVector(g.n, -far.dot(g.n)).normalize(), lift = g.h * g.h * 3.4 + g.h * 0.5;
        const goal = g.p.clone().addScaledVector(g.n, 0.62 + lift).addScaledVector(d, -0.75);
        ank.lerp(goal, g.w); td = nl(td, d, g.w); sn = g.n.clone().negate(); kp = nl(kp, V(s === 'R' ? 0.3 : -0.3, 1, 0), g.w);
      }
      const u = reach('thigh' + s, 'shin' + s, hip, ank, kp);
      put('thigh' + s, hip, u.mid.clone().sub(hip), u.n, u.s);
      const sd = ank.clone().sub(u.mid);
      put('shin' + s, u.mid, sd, u.n, u.s);
      put('foot' + s, ank, td, sn ? nl(sd.clone().normalize(), sn, g.w) : sd);
    }
    for (let i = 0; i < M.length; i++) { bones[i].matrixWorld.copy(M[i]); I[i].copy(M[i]).invert(); }
    stamp++;
  }

  // ---------- 모기가 닿는 곳 ----------
  const tmp = V();
  const reachOf = BONES.map((b, i) => size[i] / 2 + ({ head: 1.7, chest: 1.6, spine: 1.3, hips: 1.3 }[b.id] || (b.id.startsWith('hand') || b.id.startsWith('fing') || b.id.startsWith('foot') ? 1.1 : 1)));
  const midOf = BONES.map((b) => V(...b.a).lerp(V(...b.b), 0.5)), ONLY = BONES.map((b) => b.id !== 'jaw');
  // p에서 살이나 옷까지의 거리. skip은 빼고 재는 뼈들 (때리는 손 자신)
  const hit = { d: 0, i: -1, cloth: false };
  function dist(p, skip) {
    hit.d = 99; hit.i = -1; hit.cloth = false;
    for (let i = 0; i < parts.length; i++) {
      if (!ONLY[i] || (skip && skip.includes(BONES[i].id))) continue;
      tmp.copy(p).applyMatrix4(I[i]);
      const far = tmp.distanceTo(midOf[i]) - reachOf[i];
      if (far > hit.d + 0.4 || far > 5) continue;
      const w = wear[i], a = parts[i](tmp.x, tmp.y, tmp.z), b = w ? w(tmp.x, tmp.y, tmp.z) : 99;
      if (b < a && b < hit.d) { hit.d = b; hit.i = i; hit.cloth = true; } else if (a < hit.d) { hit.d = a; hit.i = i; hit.cloth = false; }
    }
    if (hit.i === at.head) { // 머리카락
      tmp.copy(p).applyMatrix4(I[at.head]);
      const f = tmp.y - Flesh.HC[1], t = Flesh.HC[2] - tmp.z;
      for (const c of Flesh.curls) { const q = Math.hypot(tmp.x - c[0], f - c[1], t - c[2]) - c[3]; if (q < hit.d) { hit.d = q; hit.cloth = true; } }
    }
    return hit.d;
  }
  const NAME = { head: '얼굴', neck: '목', arm: '팔', fore: '팔', hand: '손', fing: '손', thigh: '허벅지', shin: '종아리', foot: '발', chest: '가슴' };
  const RATE = { head: 2, neck: 1.7, hand: 1.15, fing: 1.15, foot: 0.85 };
  const kind = (i) => BONES[i].id.replace(/[RL]$/, '');
  // 붙은 자리를 뼈에 매달아 기억해요
  const pin = (p, n, i) => ({ i, p: p.clone().applyMatrix4(I[i]), n: n.clone().transformDirection(I[i]) });
  const where = (s, p, n) => { p.copy(s.p).applyMatrix4(M[s.i]); if (n) n.copy(s.n).transformDirection(M[s.i]); return p; };

  // ---------- 겉모습 ----------
  const group = new THREE.Group(), headG = new THREE.Group(), eyes = [], brows = [];
  headG.matrixAutoUpdate = false;
  const NOISE = `
    float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
    vec3 bump(vec3 n,vec3 pos,float h){vec3 dx=dFdx(pos),dy=dFdy(pos);float a=dFdx(h),b=dFdy(h);vec3 r1=cross(dy,n),r2=cross(n,dx);float t=dot(dx,r1);return normalize(abs(t)*n-sign(t)*(a*r1+b*r2));}`;
  // 살, 옷에 색을 칠하는 짧은 그림 규칙. r은 기준 자세에서의 자리예요.
  function paint(mat, color, height, glow = '') {
    mat.customProgramCacheKey = () => color + height + glow;
    mat.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvR=position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vR;${NOISE}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 r=vR;float ax=abs(r.x);float rough=1.;${color}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=roughness*rough;')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n{float hh=0.;${height}normal=bump(normal,-vViewPosition,hh);}`)
        .replace('#include <opaque_fragment>', `${glow}\n#include <opaque_fragment>`);
    };
    return mat;
  }
  const vec = (a) => `vec3(${a.map((v) => v.toFixed(3)).join(',')})`;
  const HCs = vec(Flesh.HC), Ws = vec(Flesh.W), As = vec(Flesh.AN);
  const SPOTS = 22, spots = [...Array(SPOTS)].map(() => new THREE.Vector4(0, -99, 0, 0)); // 기준 자세의 자리, w: 크기(+ 물림, - 맞음)
  const skin = paint(new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.62 }), `
    vec3 red=vec3(.80,.23,.16),h=vec3(ax,r.y,r.z)-${HCs};float t=-h.z,f=h.y;
    float m=vn(r*2.3)*.5+vn(r*6.)*.5;diffuseColor.rgb*=.93+.13*m;
    float pale=0.;float b=smoothstep(.62,.1,distance(vec3(ax,f,t),vec3(.8,1.12,-.42)))*.5+smoothstep(.5,.1,distance(vec3(0.,f,t),vec3(0.,1.75,-.2)))*.42*step(ax,.8)+smoothstep(.62,.2,distance(vec3(ax,f,t),vec3(1.62,-.1,0.)))*.4;
    b+=smoothstep(.75,.2,distance(vec3(ax,r.yz),${vec(Flesh.E)}+vec3(0.,-.4,0.)))*.35+smoothstep(.9,.2,distance(vec3(ax,r.yz),${vec(Flesh.KN)}+vec3(0.,.5,0.)))*.35;
    vec3 w=vec3(ax,r.y,r.z)-${Ws};float l=w.x*${Flesh.ad[0]}+w.z*${Flesh.ad[2]},o=w.x*${Flesh.ad[2]}-w.z*${Flesh.ad[0]},n=r.y-${Flesh.S[1]};
    if(ax>5.4){b+=smoothstep(.0,.3,n)*smoothstep(.1,.6,l)*(.18+.2*smoothstep(1.7,2.2,l));
      float cr=min(abs(l-.95+o*.25-.25*o*o),min(abs(l-.72+o*.12+.2*o*o),abs(length(vec2(l-.35,o-.62))-.52)));b+=smoothstep(.035,.0,cr)*step(.12,n)*step(l,1.25)*.35;}
    vec3 a=vec3(ax,r.y,r.z)-${As};if(r.z>9.)b+=smoothstep(1.1,1.9,r.y)*.3+smoothstep(.35,.6,a.z)*.22;
    for(int i=0;i<${SPOTS};i++){vec4 k=uSpot[i];if(k.w==0.)continue;float e=distance(r,k.xyz)/abs(k.w);if(k.w>0.){b+=smoothstep(1.7,.4,e)*.95;pale=max(pale,smoothstep(.75,.2,e));}else b+=smoothstep(1.15,.75,e+.18*vn(r*4.))*.9;}
    diffuseColor.rgb=mix(diffuseColor.rgb,red,min(b,1.35)*.62);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.62,.5),pale*.55);
    if(ax<.7&&f>.2&&abs(t+.9)<.7&&r.z<-4.){float q=length(vec2(ax/1.35,(t+.9)*1.35));float lip=smoothstep(.47,.38,q);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62,.16,.15),lip*.75);rough=mix(rough,.55,lip);
      float in_=smoothstep(.28,.2,q)*smoothstep(1.52,1.3,f);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.13,.01,.02),vec3(.5,.1,.11),smoothstep(-.93,-1.02,t)*smoothstep(.6,1.2,f)),in_);
      float no=smoothstep(.11,.06,length(vec3((ax-.14)*1.,(t+.52)*.8,(f-1.72)*.4)));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.2,.04,.04),no);}
    float nail=0.;
    if(ax>7.&&n<-.02){${[[0.56, 0.98], [0.19, 1.14], [-0.19, 1.06], [-0.54, 0.8]].map(([c, L], i) => `nail=max(nail,smoothstep(1.,.86,length(vec2((l-${(1.18 - (i === 3 ? 0.1 : 0) + L - 0.05).toFixed(2)})/.2,(o-(${(c * 1.28).toFixed(3)}))/.135))));`).join('')}nail*=smoothstep(-.04,-.1,n);}
    if(r.z>9.&&r.y>1.3&&a.z<.33){${[[-0.42, 1.98, 0.27], [-0.06, 1.98, 0.19], [0.2, 1.88, 0.175], [0.43, 1.74, 0.165], [0.63, 1.58, 0.15]].map(([c, h, q]) => `nail=max(nail,smoothstep(1.,.86,length(vec2((a.x-(${(c + 0.03).toFixed(2)}))/${(q * 0.66).toFixed(3)},(a.y-${(h + 0.03).toFixed(2)})/${(q * 0.72).toFixed(3)}))));`).join('')}}
    diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.72,.62),nail*.8);rough=mix(rough,.4,nail);`,
  'float dd=length(vViewPosition);hh=vn(vR*19.)*.006*smoothstep(9.,2.,dd)+vn(vR*3.)*.016;',
  'float fr=pow(1.-saturate(dot(normal,normalize(vViewPosition))),3.);outgoingLight+=diffuseColor.rgb*vec3(1.,.42,.3)*fr*(.12+dot(reflectedLight.directDiffuse,vec3(.4)));');
  { // 물린 자리는 진짜로 부풀어요
    const base = skin.onBeforeCompile;
    skin.onBeforeCompile = (s) => {
      base(s);
      s.uniforms.uSpot = { value: spots };
      s.vertexShader = s.vertexShader.replace('varying vec3 vR;', `varying vec3 vR;uniform vec4 uSpot[${SPOTS}];`).replace('vR=position;', `vR=position;for(int i=0;i<${SPOTS};i++){vec4 k=uSpot[i];if(k.w>0.){float e=distance(position,k.xyz)/k.w;transformed+=normal*k.w*.42*exp(-e*e*1.6);}}`);
      s.fragmentShader = s.fragmentShader.replace('varying vec3 vR;', `varying vec3 vR;uniform vec4 uSpot[${SPOTS}];`)
        .replace('{float hh=0.;', `{float hh=0.;for(int i=0;i<${SPOTS};i++){vec4 k=uSpot[i];if(k.w>0.){float e=distance(vR,k.xyz)/k.w;hh+=k.w*.42*exp(-e*e*1.6);}}`);
    };
  }
  let spotAt = 0;
  function spot(pinned, w) { const v = spots[spotAt++ % SPOTS]; v.set(pinned.p.x, pinned.p.y, pinned.p.z, w); return v; }
  const shirt = paint(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95 }), `
    vec3 q=vec3(ax,r.y,r.z)-${vec(Flesh.S)};float al=q.x*${Flesh.ad[0]}+q.z*${Flesh.ad[2]};
    float arm=smoothstep(.35,.6,al)*step(1.2,ax)*step(r.z,.4);float s=mix(r.z*1.12+.35,al*1.12+.1,step(.5,arm));
    float st=smoothstep(.30,.27,abs(fract(s)-.5));float edge=max(smoothstep(1.62,1.66,r.z),max(smoothstep(${(Flesh.SLEEVE - 0.24).toFixed(2)},${(Flesh.SLEEVE - 0.2).toFixed(2)},al)*step(.5,arm),step(r.z,-3.72-ax*.05)*step(ax,1.2)));
    diffuseColor.rgb=mix(${vec(new THREE.Color(CREAM).toArray())},${vec(new THREE.Color(TEAL).toArray())},max(st,edge));diffuseColor.rgb*=.86+.2*vn(r*9.);`,
  'float dd=length(vViewPosition);hh=(sin(vR.x*60.)+sin(vR.z*60.+vR.y*40.))*.003*smoothstep(4.,1.2,dd)+vn(vR*2.4)*.05;');
  const shorts = paint(new THREE.MeshStandardMaterial({ color: CORAL, roughness: 0.95 }), 'diffuseColor.rgb*=.85+.22*vn(r*8.);', 'hh=vn(vR*3.)*.05;');
  const hair = paint(new THREE.MeshStandardMaterial({ color: HAIR, roughness: 0.55 }), 'diffuseColor.rgb*=.7+.7*vn(r*5.);', 'hh=vn(vec3(vR.x*9.,vR.y*9.,vR.z*9.))*.05;');
  const MAT = { skin, hair, shirt, shorts };
  const skeleton = new THREE.Skeleton(bones, BONES.map(() => new THREE.Matrix4()));

  function addMesh(name, m) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(m.nor, 3));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(m.bi, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(m.bw, 4));
    g.setIndex(m.tri);
    const o = new THREE.SkinnedMesh(g, MAT[name]);
    o.bindMode = 'detached'; o.bind(skeleton, new THREE.Matrix4());
    o.frustumCulled = false; o.castShadow = o.receiveShadow = true;
    group.add(o);
  }

  function makeFace() {
    const [u, f, t, r] = Flesh.EYE, lidM = paint(new THREE.MeshStandardMaterial({ color: SKIN, roughness: 0.6 }), 'diffuseColor.rgb*=vec3(.95,.84,.82);', 'hh=vn(vR*17.)*.008;');
    const dark = new THREE.MeshStandardMaterial({ color: HAIR, roughness: 0.7 }), white = new THREE.MeshStandardMaterial({ color: '#fffaf2', roughness: 0.18 }), iris = new THREE.MeshStandardMaterial({ color: '#4a2c1a', roughness: 0.15 }), ink = new THREE.MeshBasicMaterial({ color: '#0a0508' }), spark = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    for (const s of [1, -1]) {
      const e = new THREE.Group(); e.position.set(s * u, Flesh.HC[1] + f - 0.03, Flesh.HC[2] - t); // 앞은 +y
      const ballG = new THREE.Group();
      ballG.add(new THREE.Mesh(new THREE.SphereGeometry(r, 28, 20), white));
      const disc = (rad, m, h) => { const d = new THREE.Mesh(new THREE.SphereGeometry(r + h, 24, 8, 0, 6.283, 0, rad), m); ballG.add(d); return d; }; // 위(+y)를 보는 뚜껑
      disc(0.52, iris, 0.006); disc(0.28, ink, 0.01);
      const sp = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), spark); sp.position.set(-0.1, r - 0.02, -0.12); ballG.add(sp);
      // 눈꺼풀: 위쪽 반구. 뜰 때 뒤로 넘어가요.
      const lid = new THREE.Group(), cap = new THREE.Mesh(new THREE.SphereGeometry(r + 0.045, 30, 18, 0, Math.PI), lidM); cap.castShadow = false;
      const lash = new THREE.Mesh(new THREE.TorusGeometry(r + 0.045, 0.024, 8, 30, Math.PI), dark); lash.rotation.z = Math.PI;
      lid.add(cap, lash);
      for (let i = 0; i < 6; i++) { const a = -0.5 - i * 0.42, l = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.15, 5), dark); l.position.set(Math.cos(a) * (r + 0.1), Math.sin(a) * (r + 0.1), 0.02); l.rotation.set(-0.5, 0, a - Math.PI / 2); lid.add(l); }
      const low = new THREE.Mesh(new THREE.SphereGeometry(r + 0.03, 28, 14, 0, Math.PI), lidM);
      e.add(ballG, lid, low); headG.add(e);
      eyes.push({ ball: ballG, lid, low, s });
      const pts = [], n = 5; for (let i = 0; i < n; i++) { const a = i / (n - 1); pts.push(V((a - 0.5) * 0.92, 0.09 * Math.sin(a * 3.1), -0.13 * Math.sin(a * 3.1) + 0.02)); }
      const bg = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 18, 0.075, 9), pa = bg.attributes.position; // 양끝이 가는 눈썹
      for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), w = 1 - Math.pow(Math.abs(x) / 0.5, 3) * 0.75, a = clamp(x / 0.92 + 0.5, 0, 1), cy = 0.09 * Math.sin(a * 3.1), cz = -0.13 * Math.sin(a * 3.1) + 0.02; pa.setY(i, cy + (pa.getY(i) - cy) * w * 0.8); pa.setZ(i, cz + (pa.getZ(i) - cz) * w * 1.25); }
      bg.computeVertexNormals();
      const br = new THREE.Mesh(bg, dark), hold = new THREE.Group(); hold.add(br); br.rotation.z = -s * 0.32;
      hold.position.set(s * 0.6, Flesh.HC[1] + 1.36, Flesh.HC[2] - 0.62); headG.add(hold); brows.push({ o: hold, s, y: hold.position.y, z: hold.position.z });
    }
    headG.traverse((o) => { if (o.isMesh) o.receiveShadow = true; });
    group.add(headG);
  }
  function drawFace(p) {
    headG.matrix.copy(M[at.head]);
    const o = Math.max(face.open, face.peek), mad = Math.max(face.open, face.mood * 0.7);
    const l = look.clone().applyMatrix4(I[at.head]);
    for (const e of eyes) {
      // 감기면 두 꺼풀이 가운데보다 조금 아래에서 만나요
      e.lid.rotation.x = lerp(-2.76, -3.86, o);
      e.low.rotation.x = lerp(0.36, 0.72, o);
      e.ball.children[3].visible = o > 0.3;
      const d = l.clone().sub(V(e.s * Flesh.EYE[0], Flesh.HC[1] + Flesh.EYE[1], Flesh.HC[2] - Flesh.EYE[2])).normalize();
      e.ball.rotation.set(clamp(Math.asin(clamp(d.z, -1, 1)), -0.55, 0.55), 0, clamp(-Math.atan2(d.x, Math.max(d.y, 0.2)), -0.6, 0.6));
    }
    for (const b of brows) { b.o.rotation.y = b.s * lerp(-0.05, 0.42, mad); b.o.position.z = b.z + lerp(0, 0.17, mad); }
    void p;
  }

  // ---------- 이불 ----------
  const QX = 58, QZ = 50, QW = 14.6, QL = 7.6, EDGE = 6.55; // 칸 수, 너비, 길이, 침대 가장자리
  const quiltPos = new Float32Array((QX + 1) * (QZ + 1) * 3), cloth = new Float32Array((QX + 1) * (QZ + 1)), soft = new Float32Array(cloth.length);
  let quilt, quiltBreath = new Float32Array(cloth.length), quiltStamp = 0;
  function makeQuilt() {
    const g = new THREE.BufferGeometry(), uv = new Float32Array(cloth.length * 2), idx = [];
    for (let j = 0; j <= QZ; j++) for (let i = 0; i <= QX; i++) { uv[(i + j * (QX + 1)) * 2] = i / QX; uv[(i + j * (QX + 1)) * 2 + 1] = j / QZ; }
    for (let j = 0; j < QZ; j++) for (let i = 0; i < QX; i++) { const a = i + j * (QX + 1), b = a + 1, c = a + QX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setAttribute('position', new THREE.BufferAttribute(quiltPos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.96, side: THREE.DoubleSide });
    m.defines = { USE_UV: '' };
    m.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}`).replace('#include <color_fragment>', `#include <color_fragment>
        vec2 q=vUv*vec2(${QW.toFixed(1)},${QL.toFixed(1)});vec2 c=q*1.12;c.x+=.5*mod(floor(c.y),2.);vec2 f=fract(c)-.5;
        float dot_=smoothstep(.25,.23,length(f));vec3 base=vec3(.83,.45,.06),cream=vec3(.98,.86,.6);
        float hem=step(q.y,.95);vec3 k=mix(base,cream,dot_);k=mix(k,vec3(.95,.9,.8)*(1.-.12*step(.5,fract(q.x*1.6))),hem);
        float seam=smoothstep(.05,.0,abs(q.y-.95));k*=1.-.3*seam;diffuseColor.rgb=k*(.86+.2*vn(vec3(q*8.,0.)));`)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{vec2 q=vUv*vec2(14.6,7.6);float hh=vn(vec3(q*1.7,1.))*.10+vn(vec3(q*4.,4.))*.03+(sin(q.x*70.)+sin(q.y*70.))*.003*smoothstep(4.,1.2,length(vViewPosition));normal=bump(normal,-vViewPosition,hh);}');
    };
    quilt = new THREE.Mesh(g, m); quilt.castShadow = quilt.receiveShadow = true; quilt.frustumCulled = false;
    group.add(quilt);
  }
  let pillow, pillowRest;
  const pillowD = (x, y, z) => { // 둥글납작한 상자
    const qx = Math.abs(x) - 3.3, qz = Math.abs(z + 7.1) - 1.6, e = Math.hypot(Math.max(qx, 0), Math.max(qz, 0)), h = 0.62 - 0.05 * e * e;
    const a = Math.abs(y - 0.5) - Math.max(h, 0.05) * 0.55, b = e - 0.62;
    return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - 0.24;
  };
  function makePillow() {
    const m = Flesh.mesh(pillowD, [-4.4, -0.4, -9.4], [4.4, 1.5, -4.8], 0.17), g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(m.pos, 3)); g.setIndex(m.tri); pillowRest = m.pos.slice();
    pillow = new THREE.Mesh(g, paint(new THREE.MeshStandardMaterial({ color: '#f1ece2', roughness: 0.95 }), 'diffuseColor.rgb*=.95+.06*vn(r*3.);', 'hh=vn(vR*vec3(1.2,1.,2.2))*.06;'));
    pillow.castShadow = pillow.receiveShadow = true; group.add(pillow);
  }
  function press() {
    const p = pillow.geometry.attributes.position, h = V(0, Flesh.HC[1] - 0.1, Flesh.HC[2] - 0.25).applyMatrix4(M[at.head]), n = V(0, -0.1, -4.7).applyMatrix4(M[at.neck]);
    for (let i = 0; i < p.count; i++) {
      const x = pillowRest[i * 3], y0 = pillowRest[i * 3 + 1], z = pillowRest[i * 3 + 2]; let y = y0;
      for (const [c, r] of [[h, 1.62], [n, 0.75]]) { const e = Math.hypot(x - c.x, z - c.z); const low = c.y - (e < r ? Math.sqrt(r * r - e * e) : -(e - r) * 1.4); if (y0 > 0.4) y = Math.min(y, Math.max(low + 0.03, 0.12)); }
      p.array[i * 3 + 1] = y;
    }
    p.needsUpdate = true; pillow.geometry.computeVertexNormals();
  }
  const CHAIN = [['hips', 1.5, 1.62, 5], ['spine', 1.62, 1.6, 3], ['thighR', 1.45, 1.05, 9], ['shinR', 0.82, 0.5, 7], ['footR', 0.5, 0.46, 3], ['thighL', 1.45, 1.05, 9], ['shinL', 0.78, 0.5, 7], ['footL', 0.5, 0.46, 3]];
  const balls = [];
  function drape(full) {
    const [cx, cz, ang] = now.quilt, c = Math.cos(ang), s = Math.sin(ang), W1 = QX + 1;
    if (full) {
      balls.length = 0;
      for (const [id, r0, r1, n] of CHAIN) { const i = at[id], a = V(...BONES[i].a).applyMatrix4(M[i]), b = V(...BONES[i].b).applyMatrix4(M[i]); for (let q = 0; q < n; q++) { const t = q / (n - 1); balls.push([lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t), lerp(r0, r1, t) + 0.22]); } }
    }
    for (let j = 0; j <= QZ; j++) for (let i = 0; i <= QX; i++) {
      const o = i + j * W1, u = (i / QX - 0.5) * QW, v = (j / QZ - 0.5) * QL, x = cx + u * c + v * s + 0.12 * Math.sin(v * 1.3 + u * 0.4), z = cz - u * s + v * c + 0.16 * Math.sin(u * 0.9);
      const out = Math.max(0, Math.abs(x) - EDGE), wx = Math.sign(x) * (Math.min(Math.abs(x), EDGE) + 0.34 * (1 - Math.exp(-out * 2)) + 0.12 * Math.sin(z * 2.2) * Math.min(1, out));
      if (full) {
        let y = 0.13;
        if (out < 0.01) for (const b of balls) { const dx = x - b[0], dz = z - b[2], d2 = dx * dx + dz * dz, r = b[3]; if (d2 < r * r) y = Math.max(y, b[1] + Math.sqrt(r * r - d2)); }
        cloth[o] = out > 0 ? 0.13 - out * 0.98 : y;
      }
      quiltPos[o * 3] = wx; quiltPos[o * 3 + 2] = z;
    }
    if (full) {
      // 천이 팽팽하게 당겨져서 골짜기를 메우고 비탈을 만들어요
      soft.set(cloth);
      for (let pass = 0; pass < 16; pass++) for (let j = 0; j <= QZ; j++) for (let i = 1; i < QX; i++) {
        const o = i + j * W1; if (cloth[o] < 0.1) continue;
        const up = soft[Math.max(j - 1, 0) * W1 + i], dn = soft[Math.min(j + 1, QZ) * W1 + i];
        soft[o] = Math.max(cloth[o], (soft[o - 1] + soft[o + 1] + up + dn) * 0.25 - 0.012);
      }
      for (let pass = 0; pass < 2; pass++) for (let j = 1; j < QZ; j++) for (let i = 1; i < QX; i++) { const o = i + j * W1; if (cloth[o] > 0.1) soft[o] = soft[o] * 0.5 + (soft[o - 1] + soft[o + 1] + soft[o - W1] + soft[o + W1]) * 0.125; }
      for (let o = 0; o < soft.length; o++) quiltBreath[o] = clamp((soft[o] - 1.6) / 1.4, 0, 1) * 0.12 * clamp((3.4 - quiltPos[o * 3 + 2]) / 2.5, 0, 1);
    }
    for (let j = 0; j <= QZ; j++) for (let i = 0; i <= QX; i++) { const o = i + j * W1, rim = Math.min(i, QX - i, j, QZ - j); quiltPos[o * 3 + 1] = soft[o] + quiltBreath[o] * face.breath + 0.02 - (rim === 0 ? 0.12 : 0) + (rim === 1 ? 0.03 : 0); }
    quilt.geometry.attributes.position.needsUpdate = true;
    quilt.geometry.computeVertexNormals();
  }
  function quiltAt(x, z) { // 이불 윗면 높이. 이불이 없는 곳은 -99
    if (Math.abs(x) > EDGE) return -99;
    const [cx, cz, ang] = now.quilt, c = Math.cos(ang), s = Math.sin(ang), dx = x - cx, dz = z - cz, u = dx * c - dz * s, v = dx * s + dz * c, i = Math.round((u / QW + 0.5) * QX), j = Math.round((v / QL + 0.5) * QZ);
    return i < 0 || j < 0 || i > QX || j > QZ ? -99 : quiltPos[(i + j * (QX + 1)) * 3 + 1];
  }

  // ---------- 매 순간 ----------
  let clock = 0, still = 0;
  function update(dt) {
    clock += dt;
    face.breath = Math.sin(clock * 1.6) * 0.5 + 0.5;
    const moving = k < 1;
    k = Math.min(1, k + dt / span);
    now = k < 1 ? mixPose(from, to, ease(k)) : to;
    if (k < 1) now.root[1] += Math.sin(k * Math.PI) * 0.35;
    solve(); drawFace();
    const legs = moving || over.footR || over.footL;
    still = legs ? 0 : still + 1;
    if (still < 2) { drape(true); press(); quiltStamp = stamp; } else if (still % 3 === 0) drape(false);
  }
  function go(pose, time) { from = k < 1 ? now : to; to = pose; k = 0; span = time; }

  return {
    group, pillowD, over, face, look, spot, spots, POSES, BONES, at, M, I, dist, hit, kind, NAME, RATE, pin, where, quiltAt, update,
    JOBS: Flesh.JOBS.map(([name, job]) => () => job().forEach((m) => addMesh(name, m))),
    build() { makeFace(); makeQuilt(); makePillow(); update(0); },
    get moving() { return k < 1; }, get pose() { return which; },
    bone: (id, p) => p.set(...BONES[at[id]].a).applyMatrix4(M[at[id]]),
    tip: (id, p) => p.set(...BONES[at[id]].b).applyMatrix4(M[at[id]]),
    ear: (s, p) => p.set(s * 1.6, Flesh.HC[1], Flesh.HC[2]).applyMatrix4(M[at.head]),
    head: (p) => p.set(...Flesh.HC).applyMatrix4(M[at.head]),
    roll() { which = (which + 1 + Math.floor(Math.random() * (POSES.length - 1))) % POSES.length; go(POSES[which], 0.75); },
    sitUp() { go(SIT, 0.55); }, lieDown() { go(POSES[which], 1.3); },
    reset(n = 0) { which = n % POSES.length; from = to = POSES[which]; k = 1; still = 0; for (const q in over) delete over[q]; Object.assign(face, { mood: 0, open: 0, jaw: 0, peek: 0 }); update(0); },
  };
})();
