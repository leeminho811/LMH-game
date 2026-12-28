// 바다 생물. 각자 update(움직임), draw(몸), glow(스스로 내는 빛)를 가져요.

const Creatures = (() => {
  const { rnd, water, pathX } = World;
  const lerp = (a, b, t) => a + (b - a) * t;
  const blob = Art.blob;

  // 물고기 떼: 대장 한 점을 따라 다 같이 움직이고, 잠수정이 오면 흩어져요.
  function school(id, from, to, n) {
    const home = water(from, to);
    const lit = id === 'lantern';
    const fish = Array.from({ length: n }, () => ({
      x: home.x + rnd() * 160, y: home.y + rnd() * 100, vx: 60, vy: 0, a: rnd() * 6.28, r: 24 + rnd() * 90, k: 0.7 + rnd() * 0.6,
    }));
    return {
      id, x: home.x, y: home.y, r: 90, home, phase: rnd() * 6,
      update(dt, t, s) {
        this.x = home.x + Math.cos(t * 0.13 + this.phase) * 260;
        this.y = home.y + Math.sin(t * 0.21 + this.phase) * 90;
        for (const f of fish) {
          const gx = this.x + Math.cos(f.a + t * 0.7 * f.k) * f.r * 1.5, gy = this.y + Math.sin(f.a + t * 0.9 * f.k) * f.r * 0.7;
          let ax = (gx - f.x) * 2.2, ay = (gy - f.y) * 2.2;
          const dx = f.x - s.x, dy = f.y - s.y, d = Math.hypot(dx, dy) || 1;
          if (d < 170) { ax += (dx / d) * 1500 * (1 - d / 170); ay += (dy / d) * 1500 * (1 - d / 170); }
          f.vx += (ax - f.vx * 1.6) * dt;
          f.vy += (ay - f.vy * 1.6) * dt;
          f.x += f.vx * dt;
          f.y += f.vy * dt;
        }
      },
      draw(g, t) {
        for (const f of fish) {
          g.save();
          g.translate(f.x, f.y);
          g.rotate(Math.atan2(f.vy, Math.abs(f.vx) + 20) * (f.vx < 0 ? -1 : 1));
          g.scale(f.vx < 0 ? -f.k : f.k, f.k);
          const wag = Math.sin(t * 14 + f.a * 9) * 3;
          if (lit) {
            blob(g, '#5a6f8f', () => { g.ellipse(0, 0, 12, 6, 0, 0, 7); g.moveTo(-10, 0); g.lineTo(-19, -5 + wag); g.lineTo(-19, 5 + wag); });
            blob(g, '#fff', () => { g.arc(7, -2, 2.6, 0, 7); });
            blob(g, '#000', () => { g.arc(7.6, -2, 1.4, 0, 7); });
          } else {
            blob(g, '#cfe6ee', () => { g.ellipse(0, 0, 13, 4.6, 0, 0, 7); g.moveTo(-11, 0); g.lineTo(-19, -5 + wag); g.lineTo(-19, 5 + wag); });
            blob(g, '#3a7f9e', () => { g.ellipse(0, -2, 11, 2.2, 0, 0, 7); });
            blob(g, '#0b2a38', () => { g.arc(8, -0.5, 1.4, 0, 7); });
          }
          g.restore();
        }
      },
      glow(g, t) {
        if (!lit) return;
        for (const f of fish) for (let k = -1; k < 2; k++) Art.glow(g, f.x + k * 5 * f.k, f.y + 4, 7, '90,220,255', 0.55 + 0.35 * Math.sin(t * 5 + f.a * 4 + k));
      },
    };
  }

  function jelly(from, to) {
    const home = water(from, to);
    const color = ['255,130,190', '120,220,255', '190,140,255', '255,190,120'][Math.floor(rnd() * 4)];
    const size = 0.7 + rnd() * 1.1, phase = rnd() * 6;
    return {
      id: 'jelly', x: home.x, y: home.y, r: 34 * size,
      update(dt, t) {
        const beat = Math.sin(t * 1.7 + phase);
        this.y += (beat > 0 ? -26 * beat : 12) * dt + (home.y - this.y) * 0.02 * dt;
        this.x = home.x + Math.sin(t * 0.23 + phase) * 60;
      },
      draw(g, t) {
        const beat = Math.sin(t * 1.7 + phase), w = (26 - beat * 5) * size, h = (24 + beat * 5) * size;
        g.save();
        g.translate(this.x, this.y);
        g.lineCap = 'round';
        for (let k = -3; k <= 3; k++) {
          g.strokeStyle = `rgba(${color},${k % 2 ? 0.4 : 0.65})`;
          g.lineWidth = (k % 2 ? 1.4 : 3) * size;
          g.beginPath();
          g.moveTo((k / 3.4) * w, 0);
          for (let q = 1; q < 6; q++) g.lineTo((k / 3.4) * w * (1 - q * 0.08) + Math.sin(t * 2.2 - q * 0.8 + k + phase) * 4 * q * 0.6 * size, q * (k % 2 ? 19 : 12) * size);
          g.stroke();
        }
        const grad = g.createRadialGradient(0, -h * 0.6, 2, 0, -h * 0.2, w * 1.15);
        grad.addColorStop(0, 'rgba(255,255,255,.95)');
        grad.addColorStop(0.35, `rgba(${color},.75)`);
        grad.addColorStop(1, `rgba(${color},.3)`);
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(-w, 2);
        g.bezierCurveTo(-w * 1.05, -h * 1.5, w * 1.05, -h * 1.5, w, 2);
        g.quadraticCurveTo(w * 0.5, -h * 0.28, 0, 2);
        g.quadraticCurveTo(-w * 0.5, -h * 0.28, -w, 2);
        g.fill();
        g.restore();
      },
      glow(g, t) { Art.glow(g, this.x, this.y - 6, 95 * size, color, 0.42 + 0.14 * Math.sin(t * 1.7 + phase)); },
    };
  }

  function whale() {
    return {
      id: 'whale', x: pathX(330 * M), y: 330 * M, r: 210, dir: 1, sang: false,
      update(dt, t, s) {
        this.x += this.dir * 46 * dt;
        this.y = 330 * M + Math.sin(t * 0.25) * 70;
        if (World.density(this.x + this.dir * 330, this.y) > -0.1) this.dir *= -1;
        const near = Math.hypot(s.x - this.x, s.y - this.y) < 900;
        if (near && !this.sang) { this.sang = true; Sound.whale(); setTimeout(() => (this.sang = false), 16000); }
      },
      draw(g, t) {
        g.save();
        g.translate(this.x, this.y);
        g.scale(this.dir * 1.55, 1.55);
        const f = Math.sin(t * 1.1) * 14;
        const back = g.createLinearGradient(0, -60, 0, 60);
        back.addColorStop(0, '#5e88a0');
        back.addColorStop(0.55, '#2c4f68');
        back.addColorStop(1, '#1c3347');
        g.fillStyle = back;
        g.beginPath();
        g.moveTo(178, 6);
        g.bezierCurveTo(165, -46, 60, -62, -30, -40);
        g.bezierCurveTo(-90, -26, -140, -8 + f * 0.4, -186, f);
        g.quadraticCurveTo(-214, -22 + f, -238, -20 + f * 1.6);
        g.quadraticCurveTo(-220, 2 + f, -236, 24 + f * 1.6);
        g.quadraticCurveTo(-208, 22 + f, -184, 12 + f);
        g.bezierCurveTo(-120, 30, -60, 48, 20, 52);
        g.bezierCurveTo(100, 58, 172, 44, 178, 6);
        g.fill();
        g.fillStyle = '#c9dde4';
        g.beginPath();
        g.moveTo(176, 14);
        g.bezierCurveTo(130, 20, 80, 22, 10, 44);
        g.bezierCurveTo(80, 62, 168, 50, 176, 14);
        g.fill();
        g.strokeStyle = 'rgba(28,51,71,.5)';
        g.lineWidth = 1.6;
        for (let k = 0; k < 6; k++) {
          g.beginPath();
          g.moveTo(168 - k * 5, 21 + k * 4.4);
          g.quadraticCurveTo(100, 27 + k * 4.6, 30 + k * 8, 44 + k * 1.6);
          g.stroke();
        }
        blob(g, '#24435a', () => { g.moveTo(70, 34); g.quadraticCurveTo(40, 74 + f, -18, 104 + f); g.quadraticCurveTo(0, 62 + f * 0.5, 34, 36); });
        blob(g, '#0c1a26', () => { g.arc(128, 6, 4.5, 0, 7); });
        blob(g, '#fff', () => { g.arc(129.5, 4.6, 1.4, 0, 7); });
        g.restore();
      },
      glow() {},
    };
  }

  // 아귀: 미끼 불빛은 보물처럼 반짝여요.
  function angler() {
    const home = water(850, 2300);
    return {
      id: 'angler', x: home.x, y: home.y, r: 38, dir: 1, vx: 0, vy: 0, rest: 0, open: 0,
      update(dt, t, s, game) {
        const dx = s.x - this.x, dy = s.y - this.y, d = Math.hypot(dx, dy) || 1;
        this.rest -= dt;
        const hungry = d < 230 && this.rest < 0;
        const tx = hungry ? dx / d * 330 : (home.x + Math.sin(t * 0.3) * 50 - this.x) * 0.7;
        const ty = hungry ? dy / d * 330 : (home.y + Math.cos(t * 0.4) * 30 - this.y) * 0.7;
        this.vx += (tx - this.vx) * 2.4 * dt;
        this.vy += (ty - this.vy) * 2.4 * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt;
        this.open = lerp(this.open, hungry ? 1 : 0.2, dt * 6);
        if (Math.abs(dx) > 8 && d < 420) this.dir = Math.sign(dx);
        if (d < 62 && hungry) {
          this.rest = 5;
          this.vx = -dx / d * 260;
          this.vy = -dy / d * 260;
          game.bitten(0.07, 6, '아귀가 물었어요!');
        }
      },
      draw(g, t) {
        g.save();
        g.translate(this.x, this.y);
        g.scale(this.dir, 1);
        const o = this.open * 20, wag = Math.sin(t * 5) * 6;
        blob(g, '#4a3542', () => { g.moveTo(-28, 0); g.lineTo(-54, -18 + wag); g.lineTo(-48, 0 + wag); g.lineTo(-54, 18 + wag); });
        blob(g, '#6b4a55', () => { g.moveTo(30, -4 - o * 0.4); g.bezierCurveTo(10, -46, -34, -34, -36, 0); g.bezierCurveTo(-34, 36, 10, 40, 34, 18 + o * 0.5); g.lineTo(4, 6); });
        blob(g, '#2a1118', () => { g.moveTo(31, -4 - o * 0.4); g.lineTo(3, 5); g.lineTo(34, 18 + o * 0.5); });
        g.fillStyle = '#f3ead2';
        for (let k = 0; k < 5; k++) {
          const u = k / 5;
          g.beginPath();
          g.moveTo(lerp(30, 8, u), lerp(-4 - o * 0.4, 3, u)); g.lineTo(lerp(27, 6, u), lerp(9 - o * 0.2, 6, u)); g.lineTo(lerp(24, 4, u), lerp(-3 - o * 0.3, 4, u));
          g.moveTo(lerp(33, 9, u), lerp(18 + o * 0.5, 6, u)); g.lineTo(lerp(29, 7, u), lerp(4 + o * 0.2, 4, u)); g.lineTo(lerp(27, 5, u), lerp(16 + o * 0.4, 6, u));
          g.fill();
        }
        blob(g, '#f6f2d8', () => { g.arc(8, -17, 6, 0, 7); });
        blob(g, '#111', () => { g.arc(10, -16, 2.6, 0, 7); });
        g.strokeStyle = '#6b4a55';
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(-4, -33); g.quadraticCurveTo(12, -74, 46, -46); g.stroke();
        blob(g, '#fff6c0', () => { g.arc(47, -44, 6, 0, 7); });
        g.restore();
      },
      glow(g, t) {
        const x = this.x + 47 * this.dir, y = this.y - 44;
        Art.glow(g, x, y, 62, '255,236,150', 0.8 + 0.2 * Math.sin(t * 3 + home.x));
      },
    };
  }

  // 앞마디를 따라오는 긴 몸 (관해파리와 '그것'이 같이 써요)
  function chain(x, y, n, gap) {
    const nodes = Array.from({ length: n }, (_, i) => ({ x: x - i * gap, y }));
    return {
      nodes,
      follow(hx, hy) {
        nodes[0].x = hx;
        nodes[0].y = hy;
        for (let i = 1; i < n; i++) {
          const a = nodes[i - 1], b = nodes[i];
          const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          b.x = a.x + (dx / d) * gap;
          b.y = a.y + (dy / d) * gap;
        }
      },
    };
  }

  function siphon(from, to) {
    const home = water(from, to), phase = rnd() * 6;
    const body = chain(home.x, home.y, 64, 11);
    return {
      id: 'siphon', x: home.x, y: home.y, r: 60, nodes: body.nodes,
      update(dt, t) {
        this.x = home.x + Math.cos(t * 0.16 + phase) * 330;
        this.y = home.y + Math.sin(t * 0.32 + phase) * 150 + Math.sin(t * 1.3) * 12;
        body.follow(this.x, this.y);
      },
      draw(g, t) {
        g.strokeStyle = 'rgba(190,225,255,.5)';
        g.lineWidth = 5;
        g.beginPath();
        body.nodes.forEach((n, i) => (i ? g.lineTo(n.x, n.y) : g.moveTo(n.x, n.y)));
        g.stroke();
        g.lineWidth = 1.2;
        body.nodes.forEach((n, i) => {
          if (i % 2) return;
          g.beginPath();
          g.moveTo(n.x, n.y);
          g.quadraticCurveTo(n.x + Math.sin(t + i) * 10, n.y + 22, n.x + Math.sin(t * 1.4 + i * 0.6) * 16, n.y + 46);
          g.stroke();
        });
        blob(g, 'rgba(230,245,255,.85)', () => { g.ellipse(this.x, this.y, 15, 11, 0, 0, 7); });
      },
      glow(g, t) {
        body.nodes.forEach((n, i) => {
          if (i % 2) return;
          const wave = 0.5 + 0.5 * Math.sin(t * 3.2 - i * 0.28);
          Art.glow(g, n.x, n.y, 20 + wave * 20, i % 6 ? '80,190,255' : '255,110,210', 0.28 + wave * 0.6);
        });
      },
    };
  }

  // '그것': 음파를 쏘면 그 자리로 와요.
  function it() {
    const body = chain(pathX(1700 * M) + 600, 1700 * M, 34, 44);
    return {
      id: 'it', x: body.nodes[0].x, y: body.nodes[0].y, r: 70, nodes: body.nodes,
      vx: 0, vy: 0, hunt: 0, flee: 0, goal: null, turn: 0,
      hear(x, y) {
        if (this.flee > 0) return false;
        this.goal = { x, y };
        this.hunt = 7;
        return true;
      },
      update(dt, t, s, game) {
        const deep = s.y > 1200 * M;
        this.hunt -= dt;
        this.flee -= dt;
        this.turn += dt * 0.32;
        const dx = s.x - this.x, dy = s.y - this.y, d = Math.hypot(dx, dy) || 1;
        let tx, ty, v;
        if (this.flee > 0) { tx = this.x - dx; ty = this.y - dy + 400; v = 330; }
        else if (this.hunt > 0 && this.goal) {
          if (d < 420) this.goal = { x: s.x, y: s.y };
          tx = this.goal.x; ty = this.goal.y; v = 270;
        } else if (deep) { tx = s.x + Math.cos(this.turn) * 950; ty = s.y + Math.sin(this.turn) * 620; v = 210; }
        else { tx = pathX(1900 * M) + Math.cos(this.turn) * 700; ty = 1900 * M + Math.sin(this.turn) * 500; v = 160; }
        ty = Math.max(ty, 1130 * M);
        const gx = tx - this.x, gy = ty - this.y, len = Math.hypot(gx, gy) || 1;
        this.vx += ((gx / len) * v - this.vx) * 1.1 * dt;
        this.vy += ((gy / len) * v - this.vy) * 1.1 * dt;
        this.x += this.vx * dt;
        this.y += this.vy * dt + Math.sin(t * 2) * 0.4;
        body.follow(this.x, this.y);
        if (d < 100 && this.flee <= 0) {
          this.flee = 15;
          this.hunt = 0;
          game.bitten(0.2, 10, '무언가 거대한 것이 선체를 물었어요!');
          Sound.growl();
        }
      },
      draw(g, t) {
        const size = (i) => 58 * Math.pow(1 - i / 36, 0.7) * (i < 3 ? 0.86 + i * 0.07 : 1);
        for (let i = body.nodes.length - 1; i >= 0; i--) {
          const n = body.nodes[i], r = size(i);
          g.fillStyle = i % 2 ? '#3b4a55' : '#334049';
          g.beginPath(); g.arc(n.x, n.y, r, 0, 7); g.fill();
          g.fillStyle = 'rgba(150,175,185,.16)';
          g.beginPath(); g.arc(n.x - r * 0.2, n.y - r * 0.35, r * 0.6, 0, 7); g.fill();
          if (i % 4 === 2) blob(g, '#26323a', () => { g.moveTo(n.x - 16, n.y - r * 0.8); g.lineTo(n.x + Math.sin(t * 2 + i) * 10, n.y - r - 38); g.lineTo(n.x + 16, n.y - r * 0.8); });
        }
        const a = Math.atan2(this.vy, this.vx);
        g.save();
        g.translate(this.x, this.y);
        g.rotate(a);
        blob(g, '#0c0f13', () => { g.moveTo(8, -6); g.lineTo(66, -34); g.lineTo(74, 30); g.lineTo(6, 14); });
        g.fillStyle = '#e8e2cf';
        for (let k = 0; k < 6; k++) {
          const u = k / 6;
          g.beginPath();
          g.moveTo(lerp(66, 14, u), lerp(-34, -8, u)); g.lineTo(lerp(66, 14, u) - 3, lerp(-6, 0, u)); g.lineTo(lerp(66, 14, u) - 8, lerp(-31, -7, u));
          g.moveTo(lerp(73, 12, u), lerp(30, 15, u)); g.lineTo(lerp(70, 12, u) - 3, lerp(4, 6, u)); g.lineTo(lerp(73, 12, u) - 9, lerp(29, 14, u));
          g.fill();
        }
        g.restore();
      },
      glow(g, t) {
        const a = Math.atan2(this.vy, this.vx);
        const up = Math.abs(a) > 1.57 ? 1 : -1;
        const ex = this.x + Math.cos(a) * 14 - Math.sin(a) * 34 * up, ey = this.y + Math.sin(a) * 14 + Math.cos(a) * 34 * up;
        Art.glow(g, ex, ey, 46, '255,60,50', 0.95);
        Art.glow(g, ex, ey, 14, '255,240,220', 1);
        body.nodes.forEach((n, i) => { if (i > 2 && i % 3 === 0) Art.glow(g, n.x, n.y, 20, '255,70,60', 0.22 + 0.18 * Math.sin(t * 2 - i * 0.4)); });
      },
    };
  }

  function spawn() {
    const list = [it(), whale()];
    for (let i = 0; i < 6; i++) list.push(school('sardine', 30 + i * 38, 90 + i * 45, 26));
    for (let i = 0; i < 24; i++) list.push(jelly(160 + i * 30, 240 + i * 34));
    for (let i = 0; i < 7; i++) list.push(school('lantern', 420 + i * 130, 620 + i * 140, 15));
    for (let i = 0; i < 11; i++) list.push(angler());
    for (let i = 0; i < 6; i++) list.push(siphon(980 + i * 270, 1200 + i * 280));
    return list;
  }

  return { spawn };
})();
