// 물: 깊이에 따른 색과 안개, 수면, 햇살, 떠다니는 알갱이, 바위 재질, 빛 번짐

const Water = (() => {
  const V3 = THREE.Vector3;
  // 깊이(미터)별 물 색
  const TABLE = [[0, '#3cc4d6'], [70, '#1d9ab8'], [200, '#0d6a98'], [420, '#083f6c'], [800, '#051d3a'], [1400, '#04101f'], [2200, '#080a1c'], [3000, '#15060f']];
  const COLORS = TABLE.map(([d, c]) => [d, new THREE.Color(c)]);
  const color = new THREE.Color();
  function colorAt(m, out = color) {
    for (let i = 1; i < COLORS.length; i++) {
      if (m <= COLORS[i][0]) {
        const [d0, a] = COLORS[i - 1], [d1, b] = COLORS[i];
        return out.copy(a).lerp(b, Math.max(0, (m - d0) / (d1 - d0)));
      }
    }
    return out.copy(COLORS[COLORS.length - 1][1]);
  }

  // 모든 셰이더가 같이 쓰는 값
  const shared = {
    time: { value: 0 }, eye: { value: new V3() }, look: { value: new V3(0, 0, -1) }, sun: { value: 1 }, beam: { value: 1 },
    fogC: { value: new THREE.Color() }, fogD: { value: 0.02 },
  };

  const clamp255 = (v) => Math.max(0, Math.min(255, v));
  // 이어 붙일 수 있는 무늬 그림 하나: R 바위 결, G 물결 빛 그물, B와 A 굴곡
  function patternTexture() {
    const S = 256, data = new Uint8Array(S * S * 4);
    const cells = Array.from({ length: 34 }, () => [Math.random() * S, Math.random() * S]);
    const tile = (x, y, f) => { // 끝과 끝이 이어지는 노이즈
      const a = (x / S) * Math.PI * 2, b = (y / S) * Math.PI * 2, r = f / 6.283;
      return World.noise(Math.cos(a) * r + 50, Math.sin(a) * r + 50 + Math.cos(b) * r, Math.sin(b) * r + 50);
    };
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const n = tile(x, y, 9) * 0.5 + tile(x + 40, y + 90, 21) * 0.3 + tile(x + 9, y, 47) * 0.2;
      let d1 = 1e9, d2 = 1e9;
      for (const c of cells) {
        let dx = Math.abs(x - c[0]), dy = Math.abs(y - c[1]);
        if (dx > S / 2) dx = S - dx;
        if (dy > S / 2) dy = S - dy;
        const d = Math.hypot(dx, dy);
        if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d;
      }
      const web = Math.pow(Math.max(0, 1 - (d2 - d1) / 13), 2.4);
      const o = (y * S + x) * 4;
      data[o] = n * 255;
      data[o + 1] = web * 255;
    }
    // B, A에는 높낮이가 변하는 방향을 넣어요. 바위 표면의 굴곡이 돼요.
    const h = (x, y) => data[(((y + S) % S) * S + ((x + S) % S)) * 4] / 255;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const o = (y * S + x) * 4;
      data[o + 2] = clamp255(128 + (h(x + 1, y) - h(x - 1, y)) * 900);
      data[o + 3] = clamp255(128 + (h(x, y + 1) - h(x, y - 1)) * 900);
    }
    const t = new THREE.DataTexture(data, S, S);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true;
    t.anisotropy = 4;
    t.needsUpdate = true;
    return t;
  }
  let pattern;

  // 바위: 결, 층, 위에 쌓인 모래, 얕은 곳의 물결 빛
  function rockMaterial() {
    pattern = pattern || patternTexture();
    const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.93, metalness: 0, side: THREE.FrontSide });
    mat.onBeforeCompile = (s) => {
      s.uniforms.pat = { value: pattern };
      s.uniforms.time = shared.time;
      s.uniforms.sun = shared.sun;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = (modelMatrix * vec4(position, 1.0)).xyz; vN = normal;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying vec3 vN;
        uniform sampler2D pat; uniform float time; uniform float sun;
        vec3 rockG = vec3(0.0); // 울퉁불퉁한 방향
        float tri(vec3 p, vec3 w, float k) {
          vec4 a = texture2D(pat, p.yz), b = texture2D(pat, p.xz), c = texture2D(pat, p.xy);
          rockG += k * (vec3(0.0, a.ba - 0.5) * w.x + vec3(b.b - 0.5, 0.0, b.a - 0.5) * w.y + vec3(c.ba - 0.5, 0.0) * w.z);
          return a.r * w.x + b.r * w.y + c.r * w.z;
        }
      `).replace('#include <color_fragment>', `#include <color_fragment>
        vec3 tn = normalize(vN);
        vec3 tw = pow(abs(tn), vec3(4.0)); tw /= tw.x + tw.y + tw.z;
        float big = tri(vW * 0.021, tw, 0.5), mid = tri(vW * 0.083, tw, 1.5), fine = tri(vW * 0.29, tw, 1.3);
        float s = -vW.y;
        float band = texture2D(pat, vec2(s * 0.017 + big * 0.22, 0.31)).r;
        vec3 reef = mix(vec3(0.30, 0.22, 0.17), vec3(0.52, 0.22, 0.24), smoothstep(0.42, 0.62, mid));
        vec3 slate = mix(vec3(0.09, 0.21, 0.25), vec3(0.40, 0.33, 0.24), smoothstep(0.35, 0.65, band));
        vec3 basalt = mix(vec3(0.11, 0.10, 0.17), vec3(0.42, 0.17, 0.11), smoothstep(0.38, 0.66, band));
        vec3 base = mix(reef, slate, smoothstep(22.0, 75.0, s));
        base = mix(base, basalt, smoothstep(230.0, 420.0, s));
        base *= 0.45 + 1.15 * smoothstep(0.25, 0.75, mid * 0.6 + fine * 0.4);
        vec3 sand = mix(vec3(0.62, 0.47, 0.27), vec3(0.34, 0.34, 0.33), smoothstep(40.0, 260.0, s));
        float flat_ = smoothstep(0.62, 0.9, tn.y + (mid - 0.5) * 0.35);
        base = mix(base, sand * (0.75 + fine * 0.5), flat_ * 0.8);
        diffuseColor.rgb = base;
      `).replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        {
          vec3 g = rockG - tn * dot(rockG, tn);
          normal = normalize(normal - (viewMatrix * vec4(g, 0.0)).xyz * (1.0 - flat_ * 0.6) * exp(-length(vViewPosition) * 0.012));
        }
      `).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if (sun > 0.01) {
          vec2 q = vW.xz * 0.034 + vW.y * 0.012;
          float w1 = texture2D(pat, q + vec2(time * 0.012, time * 0.007)).g;
          float w2 = texture2D(pat, q * 1.27 - vec2(time * 0.009, time * 0.013) + 0.4).g;
          float net = min(w1, w2) * 2.6 + w1 * w2;
          totalEmissiveRadiance += diffuseColor.rgb * vec3(0.75, 1.0, 0.95) * net * sun * smoothstep(-0.1, 0.8, tn.y) * exp(vW.y * 0.045) * 1.7;
        }
      `);
    };
    return mat;
  }

  // 위아래로 밝기가 다른 물 배경
  const dome = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { ...shared },
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `varying vec3 d; uniform vec3 fogC; uniform float sun;
      void main(){ float y = normalize(d).y;
        vec3 c = fogC * (y > 0.0 ? 1.0 + y * 1.5 * sun : 1.0 + y * 0.55);
        gl_FragColor = vec4(c, 1.0); // 안개 색과 맞추려고 톤 보정은 하지 않아요.
        #include <colorspace_fragment>
      }`,
  }));
  dome.renderOrder = -10;

  // 아래에서 올려다본 수면
  const surface = new THREE.Mesh(new THREE.PlaneGeometry(700, 700).rotateX(Math.PI / 2), new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { ...shared, pat: { value: null } }, fog: false,
    vertexShader: 'varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
    fragmentShader: `varying vec3 w; uniform sampler2D pat; uniform float time, fogD; uniform vec3 fogC, eye;
      void main(){
        vec2 q = w.xz * 0.012;
        float a = texture2D(pat, q + time * 0.008).r, b = texture2D(pat, q * 2.3 - time * 0.011).r, n = texture2D(pat, q * 1.7 + vec2(-time, time) * 0.006 + a * 0.12).g;
        vec3 v = normalize(w - eye);
        float up = clamp(v.y + (a - 0.5) * 0.28 + (b - 0.5) * 0.2, 0.0, 1.0);
        float win = smoothstep(0.52, 0.80, up);                    // 바로 위는 하늘이 비치고, 비스듬하면 거울처럼 어두워요
        vec3 c = mix(fogC * 1.25, vec3(0.62, 0.95, 1.0) * 1.5, win) + n * vec3(0.45, 0.7, 0.7) * (0.25 + win);
        float dist = length(w - eye) * fogD;
        c = mix(fogC * (1.0 + max(0.0, v.y) * 1.5), c, exp(-dist * dist));
        gl_FragColor = vec4(c, 1.0); // 안개 색과 맞추려고 톤 보정은 하지 않아요.
        #include <colorspace_fragment>
      }`,
  }));

  // 햇살 기둥
  const rays = new THREE.Group();
  function makeRays() {
    const geo = new THREE.PlaneGeometry(1, 1, 1, 1).translate(0, -0.5, 0);
    for (let i = 0; i < 16; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        uniforms: { ...shared, k: { value: i * 1.7 }, pat: { value: pattern } },
        vertexShader: 'varying vec2 u; varying vec3 w; void main(){ u = uv; vec4 p = modelMatrix * vec4(position,1.0); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }',
        fragmentShader: `varying vec2 u; varying vec3 w; uniform sampler2D pat; uniform float time, k, sun, fogD; uniform vec3 eye;
          void main(){
            float s = texture2D(pat, vec2(u.x * 0.16 + k * 0.13 + time * 0.006, k * 0.37 + time * 0.004)).r;
            float side = smoothstep(0.0, 0.3, u.x) * smoothstep(1.0, 0.7, u.x);
            float a = smoothstep(0.42, 0.72, s) * side * pow(u.y, 1.4) * sun;
            float d = length(w - eye);
            a *= exp(-pow(d * fogD * 0.8, 2.0)) * smoothstep(2.0, 12.0, d);
            gl_FragColor = vec4(vec3(0.55, 0.95, 0.9) * a * 0.33, 1.0);
          }`,
      });
      const m = new THREE.Mesh(geo, mat);
      const a = i * 2.4, r = 10 + (i % 5) * 13;
      m.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      m.scale.set(12 + (i % 4) * 5, 62, 1);
      m.rotation.set(0.12, a * 1.3, 0.16);
      rays.add(m);
    }
  }

  // 떠다니는 알갱이. 전조등 안에서만 밝게 보여서 빛줄기가 느껴져요.
  const BOX = 44;
  const snowGeo = new THREE.BufferGeometry();
  {
    const n = 1500, p = new Float32Array(n * 3), k = new Float32Array(n);
    for (let i = 0; i < n * 3; i++) p[i] = Math.random() * BOX;
    for (let i = 0; i < n; i++) k[i] = Math.random();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    snowGeo.setAttribute('k', new THREE.BufferAttribute(k, 1));
  }
  const snow = new THREE.Points(snowGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, px: { value: 600 } }, fog: false,
    vertexShader: `attribute float k; varying float a; uniform vec3 eye, look; uniform float time, px, beam, sun;
      void main(){
        vec3 drift = vec3(sin(time * 0.2 + k * 40.0) * 0.8, -time * (0.25 + k * 0.4), cos(time * 0.17 + k * 60.0) * 0.8);
        vec3 p = mod(position + drift - eye, ${BOX.toFixed(1)}) - ${(BOX / 2).toFixed(1)};
        float d = length(p);
        float cone = smoothstep(0.80, 0.97, dot(p / d, look));
        a = (cone * beam * 1.5 / (1.0 + d * 0.14) + 0.10 * sun + 0.035) * smoothstep(${(BOX / 2).toFixed(1)}, 12.0, d) * smoothstep(0.6, 2.4, d);
        vec4 m = viewMatrix * vec4(p + eye, 1.0);
        gl_Position = projectionMatrix * m;
        gl_PointSize = clamp(px * (0.035 + k * k * 0.075) / -m.z, 1.0, 13.0);
      }`,
    fragmentShader: `varying float a; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.75, 0.95, 0.95) * a * smoothstep(0.5, 0.1, r), 1.0); }`,
  }));
  snow.frustumCulled = false;

  // 빛 번짐: 불빛은 전부 여기 모아서 한 번에 그려요.
  const MAX = 1400;
  const glowGeo = new THREE.BufferGeometry();
  const gp = new Float32Array(MAX * 3), gc = new Float32Array(MAX * 3), gs = new Float32Array(MAX);
  glowGeo.setAttribute('position', new THREE.BufferAttribute(gp, 3).setUsage(THREE.DynamicDrawUsage));
  glowGeo.setAttribute('tint', new THREE.BufferAttribute(gc, 3).setUsage(THREE.DynamicDrawUsage));
  glowGeo.setAttribute('size', new THREE.BufferAttribute(gs, 1).setUsage(THREE.DynamicDrawUsage));
  const glows = new THREE.Points(glowGeo, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...shared, px: { value: 600 } }, fog: false,
    vertexShader: `attribute vec3 tint; attribute float size; varying vec3 c; uniform float px, fogD;
      void main(){ vec4 m = viewMatrix * vec4(position, 1.0); float d = length(m.xyz); c = tint * exp(-pow(d * fogD * 0.62, 2.0));
        gl_Position = projectionMatrix * m; gl_PointSize = min(px * size / max(0.1, -m.z), 900.0); }`,
    fragmentShader: `varying vec3 c; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0; float a = pow(max(0.0, 1.0 - r), 2.6) + 0.9 * smoothstep(0.16, 0.0, r); gl_FragColor = vec4(c * a, 1.0); }`,
  }));
  glows.frustumCulled = false;
  let count = 0;
  const tint = new THREE.Color(), tints = {};
  function glow(x, y, z, size, hex, power = 1) {
    if (count >= MAX) return;
    const c = tints[hex] || (tints[hex] = new THREE.Color(hex));
    tint.copy(c).multiplyScalar(power);
    gp[count * 3] = x; gp[count * 3 + 1] = y; gp[count * 3 + 2] = z;
    gc[count * 3] = tint.r; gc[count * 3 + 1] = tint.g; gc[count * 3 + 2] = tint.b;
    gs[count++] = size;
  }
  const beginGlows = () => { count = 0; };
  function endGlows() {
    glowGeo.setDrawRange(0, count);
    for (const n of ['position', 'tint', 'size']) glowGeo.attributes[n].needsUpdate = true;
  }

  // 바다 바깥쪽 바닥 (격자 밖을 채워요)
  function shoal(mat) {
    const g = new THREE.RingGeometry(World.HALF * 0.93, 330, 48, 6).rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, mat);
    m.position.y = -18.5;
    return m;
  }

  function init(scene) {
    pattern = pattern || patternTexture();
    surface.material.uniforms.pat.value = pattern;
    makeRays();
    scene.add(dome, surface, rays, snow, glows);
    scene.fog = new THREE.FogExp2(0, 0.02);
  }

  function update(scene, t, cam, look, meters, px, beam) {
    colorAt(meters, shared.fogC.value);
    scene.fog.color.copy(shared.fogC.value);
    const dens = 0.0165 + 0.0045 * Math.min(1, meters / 700);
    scene.fog.density = shared.fogD.value = dens;
    shared.time.value = t;
    shared.eye.value.copy(cam);
    shared.look.value.copy(look);
    shared.sun.value = Math.max(0, 1 - meters / 330);
    shared.beam.value = beam;
    snow.material.uniforms.px.value = glows.material.uniforms.px.value = px;
    dome.position.copy(cam);
    rays.visible = surface.visible = meters < 380;
  }

  return { init, update, colorAt, shared, rockMaterial, shoal, glow, beginGlows, endGlows, get pattern() { return pattern; } };
})();
