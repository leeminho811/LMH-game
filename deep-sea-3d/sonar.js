// 음파: 소리가 퍼지면서 지형의 등고선이 철판 너머로 비쳐요.

const Sonar = (() => {
  const SPEED = 62, REACH = 135, LIFE = 5;
  const scene = new THREE.Scene();
  const u = { from: { value: new THREE.Vector3() }, age: { value: 99 }, thick: { value: 1 } };
  const lines = new THREE.ShaderMaterial({
    uniforms: u, blending: THREE.AdditiveBlending, depthFunc: THREE.LessEqualDepth, side: THREE.FrontSide,
    vertexShader: 'varying vec3 w, n; void main(){ w = position; n = normal; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 w, n; uniform vec3 from; uniform float age, thick;
      float line(float v, float px){ float f = fwidth(v); return (1.0 - smoothstep(px * thick * 0.35, px * thick, abs(fract(v - 0.5) - 0.5) / f)) * (1.0 - smoothstep(0.25, 0.6, f)); }
      void main(){
        float d = distance(w, from), front = age * ${SPEED.toFixed(1)}, after = front - d;
        if (after < 0.0 || d > ${REACH.toFixed(1)}) discard;
        float fade = exp(-after / ${SPEED.toFixed(1)} * 0.42) * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 1.4).toFixed(1)}, age);
        float net = line(w.y / 2.6, 1.5) + 0.25 * line((w.x + w.z) / 7.0, 1.2) + 0.25 * line((w.x - w.z) / 7.0, 1.2);
        float edge = 1.0 - abs(dot(normalize(n), normalize(cameraPosition - w)));
        float wave = exp(-after * after * 0.05);
        float a = (net * (0.85 + edge * 0.7) + 0.05 + edge * edge * 0.2) * fade * exp(-d * 0.007) + wave * 0.55 * exp(-d * 0.010);
        gl_FragColor = vec4(vec3(0.16, 0.95, 0.85) * a, 1.0);
      }`,
  });
  const solid = new THREE.MeshBasicMaterial({ colorWrite: false });

  const MAX = 420, geo = new THREE.BufferGeometry();
  const mk = (n) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * n), n).setUsage(THREE.DynamicDrawUsage); return a; };
  const pos = mk(3), col = mk(3), info = mk(2);
  geo.setAttribute('position', pos); geo.setAttribute('tint', col); geo.setAttribute('info', info);
  const marks = new THREE.Points(geo, new THREE.ShaderMaterial({
    uniforms: { ...u, dpr: { value: 1 } }, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `attribute vec3 tint; attribute vec2 info; varying vec3 c; varying float pop; uniform float age, dpr;
      void main(){ float s = age - info.y / ${SPEED.toFixed(1)}; pop = clamp(s, 0.0, 1.0); c = tint * step(0.0, s) * smoothstep(${LIFE.toFixed(1)}, ${(LIFE - 1.2).toFixed(1)}, age);
        vec4 m = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * m;
        gl_PointSize = dpr * info.x * clamp(34.0 / -m.z, 0.55, 2.4) * (1.0 + 2.2 * exp(-s * 7.0)); }`,
    fragmentShader: `varying vec3 c; varying float pop; void main(){ float r = length(gl_PointCoord - 0.5) * 2.0;
      float a = smoothstep(0.34, 0.24, r) + smoothstep(0.12, 0.0, abs(r - 0.78)) * 0.7; if (a < 0.01) discard; gl_FragColor = vec4(c * a, 1.0); }`,
  }));
  marks.frustumCulled = false;
  marks.renderOrder = 2;

  function init() {
    for (const c of World.chunks) { const m = new THREE.Mesh(c, lines); m.userData.rock = true; scene.add(m); }
    scene.add(marks);
  }

  const COLORS = { gold: [1.0, 0.72, 0.2], life: [0.45, 0.8, 1.0], it: [1.0, 0.16, 0.1] };
  let n = 0;
  function fire(from) {
    u.from.value.copy(from);
    u.age.value = 0;
    n = 0;
  }
  function mark(p, size, kind) {
    const d = u.from.value.distanceTo(p);
    if (d > REACH || n >= MAX) return -1;
    pos.setXYZ(n, p.x, p.y, p.z);
    col.setXYZ(n, ...COLORS[kind]);
    info.setXY(n++, size, d);
    pos.needsUpdate = col.needsUpdate = info.needsUpdate = true;
    geo.setDrawRange(0, n);
    return d;
  }

  function render(renderer, cam, dpr) {
    if (u.age.value > LIFE) return;
    marks.material.uniforms.dpr.value = u.thick.value = dpr;
    for (const m of scene.children) if (m.userData.rock) m.visible = Math.abs(m.geometry.boundingSphere.center.y - cam.position.y) < REACH + 40;
    renderer.clearDepth();
    scene.overrideMaterial = solid;
    marks.visible = false;
    renderer.render(scene, cam);
    scene.overrideMaterial = null;
    marks.visible = true;
    renderer.render(scene, cam);
  }

  return { init, fire, mark, render, SPEED, REACH, update(dt) { u.age.value += dt; }, stop() { u.age.value = 99; }, get age() { return u.age.value; } };
})();
