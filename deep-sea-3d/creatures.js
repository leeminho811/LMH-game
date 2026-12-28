// 바다 생물. 각자 update(움직임), glow(불빛), dots(음파에 비치는 점)를 가져요.

const Creatures = (() => {
  const V = THREE.Vector3;
  const { rnd, water, path, density, slope } = World;
  const lerp = (a, b, t) => a + (b - a) * t;
  const group = new THREE.Group();
  const t1 = new V(), t2 = new V(), t3 = new V(), side = new V(), up = new V(0, 1, 0);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), one = new V();
  const at = (p) => new V(p.x, p.y, p.z);

  // v 방향으로 물체의 앞(+z)을 돌려요.
  function face(obj, v, k = 1) {
    t3.copy(v).normalize();
    side.crossVectors(up, t3).normalize();
    m4.makeBasis(side, new V().crossVectors(t3, side), t3);
    q4.setFromRotationMatrix(m4);
    obj.quaternion.slerp(q4, k);
  }
  // 바위에 닿으면 물 쪽으로 밀어요.
  function avoid(p, v, power, dt) {
    const d = density(p.x, p.y, p.z);
    if (d > -0.9) { slope(p.x, p.y, p.z, t3); v.addScaledVector(t3, (d + 0.9) * power * dt); }
  }

  // 물고기 떼: 대장 한 점을 따라 다 같이 움직이고, 잠수정이 오면 흩어져요.
  const fishGeo = {};
  function school(id, from, to, n) {
    const lit = id === 'lantern', home = at(water(from, to, 1.2)), pos = home.clone(), phase = rnd() * 6;
    const geo = fishGeo[id] || (fishGeo[id] = Models.fish(lit));
    const obj = new THREE.InstancedMesh(geo, Models.skin('swim', lit ? { roughness: 0.5 } : { roughness: 0.28, metalness: 0.35 }), n);
    obj.frustumCulled = false;
    const fish = Array.from({ length: n }, () => ({ p: home.clone().add(new V(rnd() * 8 - 4, rnd() * 6 - 3, rnd() * 8 - 4)), v: new V(5, 0, 0), a: rnd() * 6.28, b: rnd() * 6.28, r: 2 + rnd() * 6, k: 0.75 + rnd() * 0.6, q: new THREE.Quaternion() }));
    return {
      id, pos, obj, r: 6, reach: 85,
      update(dt, t, s) {
        pos.set(home.x + Math.cos(t * 0.17 + phase) * 9, home.y + Math.sin(t * 0.21 + phase) * 4, home.z + Math.sin(t * 0.17 + phase) * 9);
        fish.forEach((f, i) => {
          const w = t * 0.8 * f.k;
          t1.set(pos.x + Math.cos(f.a + w) * f.r * 1.3, pos.y + Math.sin(f.b + w * 0.7) * f.r * 0.45, pos.z + Math.sin(f.a + w) * f.r * 1.3).sub(f.p).multiplyScalar(2.2);
          t2.copy(f.p).sub(s.pos);
          const d = t2.length() || 1;
          if (d < 9) t1.addScaledVector(t2, (70 * (1 - d / 9)) / d);
          f.v.addScaledVector(t1, dt).multiplyScalar(1 - 1.5 * dt);
          avoid(f.p, f.v, 60, dt);
          f.p.addScaledVector(f.v, dt);
          t3.copy(f.v).normalize();
          side.crossVectors(up, t3).normalize();
          m4.makeBasis(side, t1.crossVectors(t3, side), t3);
          f.q.slerp(q4.setFromRotationMatrix(m4), Math.min(1, dt * 7));
          m4.compose(f.p, f.q, one.setScalar(f.k * (lit ? 0.8 : 0.75)));
          obj.setMatrixAt(i, m4);
        });
        obj.instanceMatrix.needsUpdate = true;
      },
      glow(t) { if (lit) for (const f of fish) Water.glow(f.p.x, f.p.y - 0.2, f.p.z, 1.5, '#49c8ff', 0.4 + 0.3 * Math.sin(t * 5 + f.a * 4)); },
      dots: (mark) => { for (let i = 0; i < n; i += 4) mark(fish[i].p, 9, 'life'); },
    };
  }

  const JELLY = ['#ff6fb0', '#58cfff', '#b27dff', '#ffab5c'];
  function jelly(from, to) {
    const home = at(water(from, to)), pos = home.clone(), size = 0.9 + rnd() * rnd() * 2.6, phase = rnd() * 6;
    const hex = JELLY[Math.floor(rnd() * 4)], obj = Models.jelly(hex, size);
    obj.renderOrder = 5;
    return {
      id: 'jelly', pos, obj, r: size * 1.4, reach: 75, tint: hex, bright: 0.9,
      update(dt, t) {
        const beat = Math.sin(t * 1.7 + phase);
        pos.y += (beat > 0 ? 1.0 * beat : -0.45) * dt + (home.y - pos.y) * 0.05 * dt;
        pos.x = home.x + Math.sin(t * 0.2 + phase) * 2.4;
        pos.z = home.z + Math.cos(t * 0.17 + phase) * 2.4;
        obj.position.copy(pos);
        obj.rotation.set(Math.sin(t * 0.5 + phase) * 0.16, phase, Math.cos(t * 0.4 + phase) * 0.16);
      },
      glow(t) { Water.glow(pos.x, pos.y + size * 0.4, pos.z, size * 6.5, hex, 0.13 + 0.05 * Math.sin(t * 1.7 + phase)); },
      dots: (mark) => mark(pos, 13, 'life'),
    };
  }

  function whale() {
    const obj = Models.whale(), pos = new V(), vel = new V();
    let a = 0, sang = 0;
    return {
      id: 'whale', pos, obj, r: 9, reach: 130,
      update(dt, t, s) {
        a += dt * 0.115;
        const y = -88 + Math.sin(a * 0.7) * 16, c = path(y), r = 19 + Math.sin(a * 1.3) * 3;
        t1.set(c.x * 0.6 + Math.cos(a) * r, y, c.z * 0.6 + Math.sin(a) * r);
        if (!pos.lengthSq()) pos.copy(t1);
        t2.copy(t1).sub(pos);
        vel.lerp(t2, Math.min(1, dt * 0.8));
        pos.addScaledVector(vel, Math.min(1, dt * 0.9));
        obj.position.copy(pos);
        t1.set(-Math.sin(a), 0.12 * Math.cos(a * 0.7), Math.cos(a));
        face(obj, t1, Math.min(1, dt * 2));
        sang -= dt;
        if (sang < 0 && s.pos.distanceTo(pos) < 60) { sang = 17; Sound.whale(); }
      },
      glow() {},
      dots: (mark) => { for (let k = -2; k <= 2; k++) mark(t1.set(0, 0, k * 5).applyQuaternion(obj.quaternion).add(pos), 24 - Math.abs(k) * 4, 'life'); },
    };
  }

  // 아귀: 미끼 불빛은 보물처럼 반짝여요.
  function angler(from, to) {
    const home = at(water(from, to, 1.1)), pos = home.clone(), vel = new V(), obj = Models.angler(), lure = new V();
    let rest = 0, open = 0.2;
    obj.scale.setScalar(0.95);
    return {
      id: 'angler', pos, obj, r: 2.4, reach: 80, tint: '#ffe9a0', bright: 1.6, lamp: lure,
      update(dt, t, s, game) {
        t1.copy(s.pos).sub(pos);
        const d = t1.length() || 1;
        rest -= dt;
        const hungry = d < 17 && rest < 0;
        if (hungry) t2.copy(t1).multiplyScalar(13 / d);
        else t2.set(home.x + Math.sin(t * 0.3 + home.x) * 3 - pos.x, home.y + Math.cos(t * 0.4) * 1.5 - pos.y, home.z + Math.cos(t * 0.3 + home.x) * 3 - pos.z).multiplyScalar(0.7);
        vel.lerp(t2, Math.min(1, 2.2 * dt));
        avoid(pos, vel, 40, dt);
        pos.addScaledVector(vel, dt);
        open = lerp(open, hungry ? 1 : 0.25 + 0.1 * Math.sin(t * 1.4), Math.min(1, dt * 6));
        obj.position.copy(pos);
        obj.position.y += Math.sin(t * 1.3 + home.z) * 0.2;
        obj.userData.jaw.rotation.x = 0.12 + open * 0.75;
        face(obj, d < 40 ? t1 : vel, Math.min(1, dt * (hungry ? 6 : 1.6)));
        lure.set(0, 2.2, 3.2).applyQuaternion(obj.quaternion).add(obj.position);
        if (d < 4.2 && hungry) {
          rest = 6;
          vel.copy(t1).multiplyScalar(-11 / d);
          game.bitten(0.07, 6, '아귀가 물었어요!', t1);
        }
      },
      glow(t) { Water.glow(lure.x, lure.y, lure.z, 5, '#ffe28a', 0.75 + 0.25 * Math.sin(t * 3 + home.x)); Water.glow(lure.x, lure.y, lure.z, 1.3, '#fff6d8', 0.9); },
      dots: (mark) => mark(pos, 15, 'life'),
    };
  }

  // 앞마디를 따라오는 긴 몸 (관해파리와 '그것'이 같이 써요)
  function chain(p, n, gap) {
    const nodes = Array.from({ length: n }, (_, i) => new V(p.x - i * gap, p.y, p.z));
    return {
      nodes,
      follow(head) {
        nodes[0].copy(head);
        for (let i = 1; i < n; i++) {
          t1.copy(nodes[i]).sub(nodes[i - 1]);
          const d = t1.length() || 1;
          nodes[i].copy(nodes[i - 1]).addScaledVector(t1, gap / d);
        }
      },
    };
  }

  let beadGeo;
  function siphon(from, to) {
    const home = at(water(from, to, 1.1)), pos = home.clone(), phase = rnd() * 6, body = chain(home, 46, 0.95);
    beadGeo = beadGeo || Models.bead();
    const obj = new THREE.InstancedMesh(beadGeo, Models.skin('', { roughness: 0.3 }), 46);
    obj.frustumCulled = false;
    return {
      id: 'siphon', pos, obj, r: 4, reach: 90, tint: '#5abaff', bright: 1.2, nodes: body.nodes,
      update(dt, t) {
        pos.set(home.x + Math.cos(t * 0.16 + phase) * 11, home.y + Math.sin(t * 0.27 + phase) * 8 + Math.sin(t * 1.3) * 0.4, home.z + Math.sin(t * 0.16 + phase) * 11);
        body.follow(pos);
        body.nodes.forEach((n, i) => {
          t1.copy(body.nodes[Math.max(0, i - 1)]).sub(body.nodes[Math.min(45, i + 1)]).normalize();
          m4.lookAt(t1, one.set(0, 0, 0), up);
          q4.setFromRotationMatrix(m4);
          m4.compose(n, q4, one.setScalar(i ? 1 - i / 70 : 2));
          obj.setMatrixAt(i, m4);
        });
        obj.instanceMatrix.needsUpdate = true;
      },
      glow(t) {
        body.nodes.forEach((n, i) => { const wave = 0.5 + 0.5 * Math.sin(t * 3.2 - i * 0.28); if (i % 2 === 0) Water.glow(n.x, n.y, n.z, 1.6 + wave * 2, i % 6 ? '#3f9dff' : '#ff5cc8', 0.12 + wave * 0.5); });
      },
      dots: (mark) => { for (let i = 0; i < 46; i += 5) mark(body.nodes[i], 8, 'life'); },
    };
  }

  // '그것': 음파를 쏘면 그 자리로 와요.
  function it() {
    const COUNT = 40, start = path(-440), pos = new V(start.x + 9, -440, start.z), vel = new V(0, 0, 6), goal = new V();
    const obj = new THREE.Group(), head = Models.beast(), body = Models.eel(COUNT, 3.3), spine = chain(pos, COUNT, 2.6), tail = new V();
    obj.add(head, body);
    head.scale.setScalar(0.92);
    let turn = 0, open = 0.15;
    return {
      id: 'it', pos, obj, r: 6, reach: 1e9, tint: '#ff3a28', bright: 1.6, nodes: spine.nodes, hunt: 0, flee: 0,
      hear(p) {
        if (this.flee > 0) return false;
        goal.copy(p);
        this.hunt = 8;
        return true;
      },
      update(dt, t, s, game) {
        const deep = s.pos.y < -300;
        this.hunt -= dt;
        this.flee -= dt;
        turn += dt * 0.3;
        t1.copy(s.pos).sub(pos);
        const d = t1.length() || 1;
        let v;
        if (this.flee > 0) { t2.copy(t1).multiplyScalar(-1); t2.y -= 20; v = 15; }
        else if (this.hunt > 0) { if (d < 30) goal.copy(s.pos); t2.copy(goal).sub(pos); v = 12.5; }
        else {
          // 평소에는 해구 가운데를 빙빙 돌아요. 가까이 오지만 덤비지는 않아요.
          const y = deep ? s.pos.y - 14 + Math.sin(turn * 0.8) * 34 : -455 + Math.sin(turn * 0.6) * 60, c = path(Math.max(y, -742));
          t2.set(c.x + Math.cos(turn) * 13, Math.max(y, -742), c.z + Math.sin(turn) * 13).sub(pos);
          if (d < 20) t2.addScaledVector(t1, -1.4);
          v = 9;
        }
        if (pos.y > -290) t2.y = -Math.abs(t2.y) - 10;
        t2.normalize().multiplyScalar(v);
        vel.lerp(t2, Math.min(1, 1.15 * dt));
        avoid(pos, vel, 26, dt);
        pos.addScaledVector(vel, dt);
        tail.copy(vel).normalize();
        head.position.copy(pos);
        face(head, vel, Math.min(1, dt * 3));
        open = lerp(open, d < 26 && this.hunt > 0 ? 1 : 0.18 + 0.08 * Math.sin(t), Math.min(1, dt * 4));
        head.userData.jaw.rotation.x = open * 0.62;
        t3.set(0, 0, -3).applyQuaternion(head.quaternion).add(pos);
        spine.follow(t3);
        spine.nodes.forEach((n, i) => { n.y += Math.sin(t * 2.2 - i * 0.45) * 0.012 * i * dt * 60 * 0.12; });
        body.userData.wrap(spine.nodes);
        if (d < 7.5 && this.flee <= 0) {
          this.flee = 15;
          this.hunt = 0;
          game.bitten(0.2, 10, '무언가 거대한 것이 선체를 물었어요!', t1);
          Sound.growl();
        }
      },
      glow(t) {
        for (const s of [-1, 1]) { t1.set(s * 2.7, 1.9, 3.3).applyQuaternion(head.quaternion).add(pos); Water.glow(t1.x, t1.y, t1.z, 6, '#ff2a18', 0.8); Water.glow(t1.x, t1.y, t1.z, 1.2, '#ffd8c8', 0.8); }
        spine.nodes.forEach((n, i) => { if (i % 3 === 0) Water.glow(n.x, n.y + 1, n.z, 4, '#ff3020', 0.13 + 0.12 * Math.sin(t * 2 - i * 0.4)); });
      },
      dots: (mark) => { mark(pos, 40, 'it'); spine.nodes.forEach((n, i) => mark(n, 26 - i * 0.5, 'it')); },
    };
  }

  function spawn() {
    group.clear();
    const list = [it(), whale()];
    for (let i = 0; i < 6; i++) list.push(school('sardine', 25 + i * 40, 60 + i * 48, 42));
    for (let i = 0; i < 34; i++) list.push(jelly(150 + i * 26, 230 + i * 30));
    for (let i = 0; i < 7; i++) list.push(school('lantern', 420 + i * 140, 560 + i * 150, 22));
    for (let i = 0; i < 12; i++) list.push(angler(860 + i * 110, 1000 + i * 125));
    for (let i = 0; i < 7; i++) list.push(siphon(950 + i * 250, 1150 + i * 260));
    for (const c of list) group.add(c.obj);
    return list;
  }

  return { spawn, group };
})();
