// 가까이서 봐야 보이는 결: 모공, 뜨개 결, 천의 짜임, 나뭇결, 털. 모두 이어 붙는 높이 그림이에요.

const Tex = (() => {
  const S = 256, wrap = (v) => ((v % 1) + 1) % 1;
  const seed = (n) => { let s = n * 7919 + 13; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
  function value(n, r) { // 이어 붙는 값 노이즈
    const g = Array.from({ length: n * n }, r);
    return (u, v) => { const x = wrap(u) * n, y = wrap(v) * n, i = x | 0, j = y | 0, a = x - i, b = y - j, p = a * a * (3 - 2 * a), q = b * b * (3 - 2 * b), G = (k, l) => g[((l + n) % n) * n + ((k + n) % n)]; return (G(i, j) * (1 - p) + G(i + 1, j) * p) * (1 - q) + (G(i, j + 1) * (1 - p) + G(i + 1, j + 1) * p) * q; };
  }
  function cells(n, r) { // 이어 붙는 조각 무늬: [가까운 점, 두 번째 점]까지의 거리
    const P = Array.from({ length: n * n }, () => [r(), r()]);
    return (u, v, sx = 1, sy = 1) => { const x = wrap(u) * n, y = wrap(v) * n, i = x | 0, j = y | 0; let a = 9, b = 9; for (let l = -1; l < 2; l++) for (let k = -1; k < 2; k++) { const p = P[((j + l + n) % n) * n + ((i + k + n) % n)], d = Math.hypot((i + k + p[0] - x) * sx, (j + l + p[1] - y) * sy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; };
  }
  function make(f, size = S) {
    const a = new Uint8Array(size * size); for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) a[j * size + i] = Math.max(0, Math.min(255, f(i / size, j / size) * 255));
    const t = new THREE.DataTexture(a, size, size, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
  }
  const RECIPE = {
    skin() { const r = seed(3), c = cells(26, r), d = cells(52, r), p = cells(15, r), n = value(9, r); return make((u, v) => { const [a, b] = c(u, v), [e, f] = d(u, v), [q] = p(u, v); return 0.35 + Math.min((b - a) * 0.9, 0.33) + Math.min((f - e) * 0.35, 0.12) + n(u, v) * 0.14 - Math.max(0, 0.3 - q) * 1.5; }); },
    knit() { const n = value(16, seed(5)); return make((u, v) => { const x = wrap(u * 16) - 0.5, y = v * 16 + Math.abs(x) * 0.9, s = Math.sin(y * 6.283), e = 1 - Math.pow(Math.abs(Math.abs(x) - 0.25) * 4, 2); return 0.25 + 0.5 * Math.max(0, e) * (0.62 + 0.38 * s) + n(u, v) * 0.16; }); },
    weave() { const r = seed(9), n = value(24, r), m = value(64, r); return make((u, v) => { const x = u * 32, y = v * 32, o = (Math.floor(x) + Math.floor(y)) % 2, a = Math.sin(wrap(x) * 3.1416), b = Math.sin(wrap(y) * 3.1416); return 0.2 + 0.55 * (o ? a * (0.55 + 0.45 * b) : b * (0.55 + 0.45 * a)) + n(u, v) * 0.12 + m(u, v) * 0.1; }); },
    grain() { const r = seed(11), n = value(6, r), m = value(90, r), l = Array.from({ length: 128 }, r); return make((u, v) => { const y = wrap(v + (n(u, v) - 0.5) * 0.05) * 128, i = y | 0, f = y - i, a = l[i % 128] * (1 - f) + l[(i + 1) % 128] * f; return 0.35 + a * 0.4 + m(u * 0.12, v) * 0.2; }); },
    fuzz() { const r = seed(17), a = value(100, r), b = value(48, r), c = value(20, r); return make((u, v) => a(u, v) * 0.5 + b(u, v) * 0.3 + c(u, v) * 0.2); },
    fur() { const r = seed(23), c = cells(58, r), n = value(9, r); return make((u, v) => { const [a] = c(u, v); return Math.max(0, 1.12 - a * 1.75) * (0.72 + 0.4 * n(u, v)); }, 512); },
    paper() { const r = seed(21), a = value(128, r), b = value(40, r); return make((u, v) => 0.5 + (a(u, v) - 0.5) * 0.35 + (b(u, v) - 0.5) * 0.3); },
  };
  const made = {}, map = (n) => (made[n] ||= RECIPE[n]());

  const NOISE = `
    float hs(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float vn(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hs(i),hs(i+vec3(1,0,0)),f.x),mix(hs(i+vec3(0,1,0)),hs(i+vec3(1,1,0)),f.x),f.y),mix(mix(hs(i+vec3(0,0,1)),hs(i+vec3(1,0,1)),f.x),mix(hs(i+vec3(0,1,1)),hs(i+vec3(1,1,1)),f.x),f.y),f.z);}
    vec3 tilt(vec3 n,vec3 pos,float a,float b){vec3 dx=dFdx(pos),dy=dFdy(pos),r1=cross(dy,n),r2=cross(n,dx);float t=dot(dx,r1)*(gl_FrontFacing?1.:-1.);return normalize(abs(t)*n-sign(t)*(a*r1+b*r2));}
    vec3 bump(vec3 n,vec3 pos,float h){return tilt(n,pos,dFdx(h),dFdy(h));}
    uniform sampler2D uH;uniform float uHS,uHA;varying vec3 vR,vN0;
    float flat2(vec3 p){return texture2D(uH,p.xy).r;}
    float flat2g(vec3 a,vec3 b,vec3 p){return textureGrad(uH,p.xy,a.xy,b.xy).r;}
    float tri3g(vec3 a,vec3 b,vec3 w,vec3 p){float h=0.;if(w.x>.02)h+=textureGrad(uH,p.zy,a.zy,b.zy).r*w.x;if(w.y>.02)h+=textureGrad(uH,p.xz,a.xz,b.xz).r*w.y;if(w.z>.02)h+=textureGrad(uH,p.xy,a.xy,b.xy).r*w.z;return h;} // 멀리 있는 결은 안 보이니까 건너뛰어요
    float tri3(vec3 w,vec3 p){return texture2D(uH,p.zy).r*w.x+texture2D(uH,p.xz).r*w.y+texture2D(uH,p.xy).r*w.z;}`;
  // 재질에 결과 색 규칙을 더해요. r은 물건(사람은 기준 자세)에서의 자리.
  // tex: 결 이름, plane: 결을 펼칠 좌표(없으면 세 방향에서 비춰요), scale: 촘촘함, amp: 깊이, color/height/glow: 짧은 GLSL, shade: 구석 그늘(꼭짓점), ao: 구석 그늘(식), sss: 살빛 번짐, vert: 꼭짓점 GLSL, uniforms
  function surf(mat, o = {}) {
    const key = JSON.stringify([o.tex, o.color, o.height, o.glow, o.shade, o.sss, o.vert, o.head, o.vhead, o.plane, o.ao]);
    mat.customProgramCacheKey = () => key;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uH: { value: o.tex ? map(o.tex) : null }, uHS: { value: o.scale || 1 }, uHA: { value: o.amp || 0 } }, o.uniforms || {});
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vR,vN0;${o.shade ? 'attribute float shade;varying float vShade;' : ''}${o.vhead || ''}`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>\nvR=position;vN0=normal;${o.shade ? 'vShade=shade;' : ''}${o.vert || ''}`);
      let f = s.fragmentShader.replace('#include <common>', `#include <common>${NOISE}${o.shade ? 'varying float vShade;' : ''}${o.head || ''}${o.head2 || ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>\nvec3 r=vR;float rough=1.;${o.color || ''}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=clamp(roughness*rough,.05,1.);')
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          {${o.tex ? `vec3 w=pow(abs(vN0),vec3(5.));w/=w.x+w.y+w.z+1e-5;float st0=length(fwidth(vViewPosition))/max(length(fwidth(vR)),1e-5),am=uHA*clamp(2.3-st0,.12,1.);vec3 q=${o.plane ? `vec3(${o.plane},0.)` : 'vR'}*uHS;vec3 gx=dFdx(q),gy=dFdy(q);float far=length(gx)+length(gy);am*=smoothstep(.075,.035,far);if(far<.075){float h0=TRI(q),h1=TRI(q+gx),h2=TRI(q+gy);normal=tilt(normal,-vViewPosition,(h1-h0)*am,(h2-h0)*am);}`.replaceAll('TRI(q', o.plane ? 'flat2g(gx,gy,q' : 'tri3g(gx,gy,w,q') : ''}
          ${o.height ? `float hh=0.;${o.height}normal=bump(normal,-vViewPosition,hh);` : ''}vec3 vd=normalize(vViewPosition);float nv=dot(normal,vd);if(nv<.08)normal=normalize(normal+vd*(.08-nv));}`) // 옆면의 법선이 뒤로 넘어가면 반사가 하얗게 타요
        .replace('#include <aomap_fragment>', `#include <aomap_fragment>\n${o.shade || o.ao ? (o.ao ? `float vShade=${o.ao};` : '') + 'vec3 ao=pow(vec3(max(vShade,.02)),AOTINT);reflectedLight.indirectDiffuse*=ao;reflectedLight.indirectSpecular*=vShade*vShade;reflectedLight.directDiffuse*=mix(vec3(1.),ao,.55);reflectedLight.directSpecular*=vShade;'.replace('AOTINT', o.sss ? 'vec3(.75,1.15,1.3)' : 'vec3(1.)') : ''}`)
        .replace('#include <opaque_fragment>', `${o.glow || ''}\n#include <opaque_fragment>`);
      if (o.sss) f = f.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment.replace('vec3 irradiance = dotNL * directLight.color;', 'float nl0=dot(geometryNormal,directLight.direction);const vec3 WR=vec3(.34,.13,.07);vec3 irradiance=pow(clamp((nl0+WR)/(1.+WR),0.,1.),1.+WR*1.4)*directLight.color;'));
      s.fragmentShader = f;
    };
    return mat;
  }
  return { map, surf, seed, value, cells };
})();
