// 이 게임의 핵심: 수압에 눌려 찌그러지는 화면 틀.
// 창 둘레에 점 52개를 두고, 깊어질수록 안쪽으로 밀어 넣어요.

const Hull = (() => {
  const N = 52;
  const BAR = { top: 74, bottom: 88, side: 12 }; // 계기판이 올라가는 자리
  const COIN = 58;                               // 한계 깊이에서 남는 창의 반지름
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const pts = Array.from({ length: N }, () => ({
    dent: 0, want: 0, speed: 0, jag: Math.random() * 2 - 1, lift: Math.random(), mid: 0.35 + Math.random() * 0.3, far: Math.random(), rivet: true,
  }));
  let shown = 0;    // 지금 화면에 보이는 찌그러짐 (0 = 멀쩡, 1 = 동전만 함)
  let speed = 0;
  let step = 0;
  let extra = 0;    // 물리거나 부딪혀서 더 찌그러진 만큼
  let shake = 0;
  let cracks = [];
  let chips = [];   // 튀어나온 나사
  let W = 1, H = 1;
  let edge = [];    // 창 둘레의 화면 좌표

  // 깊이를 찌그러짐으로 바꾸기. 1을 넘으면 창이 닫히기 시작해요.
  function squeeze(depth, limit) {
    const p = depth / limit;
    if (p < 0.1) return 0;
    return p <= 1 ? Math.pow((p - 0.1) / 0.9, 0.92) : 1 + (p - 1) * 7;
  }

  function reset() {
    shown = speed = step = extra = shake = 0;
    cracks = [];
    chips = [];
    for (const p of pts) { p.dent = p.want = p.speed = 0; p.rivet = true; }
  }

  // 우그러지는 순간: 한쪽이 푹 들어가요.
  function crunch(power) {
    const at = Math.floor(Math.random() * N);
    const wide = 3 + Math.random() * 4;
    for (let i = 0; i < N; i++) {
      const gap = Math.min(Math.abs(i - at), N - Math.abs(i - at));
      const p = pts[i];
      p.want *= 0.8;
      if (gap < wide) {
        p.want += power * (1 - gap / wide) * (0.7 + Math.random() * 0.6);
        p.jag = Math.random() * 2 - 1;
        p.lift = Math.random();
      }
      p.want = Math.min(0.3, p.want);
    }
    shake = Math.max(shake, 6 + power * 60);
    const e = edge[at];
    if (e && pts[at].rivet) {
      pts[at].rivet = false;
      const dx = W / 2 - e.x, dy = H / 2 - e.y, len = Math.hypot(dx, dy) || 1;
      chips.push({ x: e.x, y: e.y, vx: (dx / len) * 420, vy: (dy / len) * 420 - 80, spin: 0, life: 1.2 });
    }
    if (shown > 0.3 && cracks.length < 16) crackAt(at);
  }

  function crackAt(at) {
    const line = [];
    let turn = (Math.random() - 0.5) * 0.9;
    let far = 0;
    for (let k = 0; k < 5; k++) {
      far += 0.05 + Math.random() * 0.09;
      turn += (Math.random() - 0.5) * 0.7;
      line.push([far, turn * far]);
    }
    cracks.push({ at, line });
  }

  function update(dt, depth, limit) {
    extra = Math.max(0, extra - dt * 0.03);
    const target = squeeze(depth, limit) + extra;
    // 조금씩 눌리다가 한 단계마다 쾅 하고 우그러져요.
    const now = Math.floor(target * 14);
    let banged = 0;
    if (now > step) {
      banged = 0.07 + Math.min(1, target) * 0.09;
      crunch(banged);
    } else if (now < step - 1) {
      if (cracks.length) cracks.pop();
      for (const p of pts) if (!p.rivet && Math.random() < 0.3) p.rivet = true;
    }
    if (now > step || now < step - 1) step = now;
    const goal = target * 0.35 + (step / 14) * 0.65;
    const rising = goal > shown;
    speed += ((goal - shown) * (rising ? 90 : 14) - speed * (rising ? 11 : 9)) * dt;
    shown = Math.max(0, shown + speed * dt);
    for (const p of pts) {
      const w = p.want * Math.min(1, shown * 2);
      p.speed += ((w - p.dent) * 240 - p.speed * 15) * dt;
      p.dent += p.speed * dt;
    }
    shake = Math.max(0, shake - dt * 26);
    for (const c of chips) {
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 900 * dt;
      c.spin += dt * 14;
      c.life -= dt;
    }
    chips = chips.filter((c) => c.life > 0);
    shape();
    return banged;
  }

  function shape() {
    const hw = W / 2 - BAR.side, hh = (H - BAR.top - BAR.bottom) / 2;
    const cx = W / 2, cy = BAR.top + hh;
    const open = Math.max(0, 1 - Math.min(1, shown));
    const coin = COIN * Math.max(0, 1 - Math.max(0, shown - 1) * 1.25);
    edge = pts.map((p, i) => {
      const [rx, ry] = frame(i / N, hw, hh, Math.min(60, hh * 0.3));
      const a = Math.atan2(ry, rx), ca = Math.cos(a), sa = Math.sin(a);
      const grow = Math.max(0, open - p.dent);
      const jag = p.jag * Math.min(1, shown * 1.6) * 7;
      const x = ca * coin + (rx - ca * coin) * grow, y = sa * coin + (ry - sa * coin) * grow;
      const len = Math.hypot(x, y) || 1;
      const inward = Math.max(0, len + (coin > 4 ? jag : 0)) / len;
      return { x: cx + x * inward, y: cy + y * inward, a };
    });
  }

  // 모서리가 둥근 네모의 둘레를 u(0~1)만큼 돌았을 때의 점
  function frame(u, hw, hh, r) {
    const w = 2 * (hw - r), h = 2 * (hh - r), arc = (Math.PI / 2) * r;
    let d = u * (2 * w + 2 * h + 4 * arc);
    const corners = [[hw - r, r - hh, -Math.PI / 2], [hw - r, hh - r, 0], [r - hw, hh - r, Math.PI / 2], [r - hw, r - hh, Math.PI]];
    const sides = [[r - hw, -hh, 1, 0, w], [hw, r - hh, 0, 1, h], [hw - r, hh, -1, 0, w], [-hw, hh - r, 0, -1, h]];
    for (let k = 0; k < 4; k++) {
      const [x, y, dx, dy, len] = sides[k];
      if (d <= len) return [x + dx * d, y + dy * d];
      d -= len;
      if (d <= arc) {
        const [px, py, from] = corners[k];
        return [px + Math.cos(from + d / r) * r, py + Math.sin(from + d / r) * r];
      }
      d -= arc;
    }
    return [r - hw, -hh];
  }

  function trace(g) {
    g.beginPath();
    edge.forEach((e, i) => (i ? g.lineTo(e.x, e.y) : g.moveTo(e.x, e.y)));
    g.closePath();
  }

  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const rgb = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;

  // 틀 그리기. 삼각형 조각마다 빛 받는 정도를 달리해서 구겨진 철판처럼 보이게 해요.
  function draw(g, alarm) {
    const crush = Math.min(1, shown);
    const paint = mix([150, 190, 172], [58, 84, 80], crush);
    const hot = mix(paint, [150, 44, 40], alarm * 0.55);
    const far = Math.max(W, H);
    const mids = edge.map((e, i) => {
      const p = pts[i];
      const ox = W / 2 + Math.cos(e.a) * far, oy = H / 2 + Math.sin(e.a) * far;
      const reach = Math.max(0, Math.min(1, (24 + crush * 130 * p.mid + p.dent * 160) / far));
      return {
        x: e.x + (ox - e.x) * reach + p.jag * crush * 26,
        y: e.y + (oy - e.y) * reach + (p.lift - 0.5) * crush * 40,
        z: (p.lift - 0.35) * crush * 70, ox, oy,
        fold: (() => {
          const more = Math.min(1, reach + (70 + 150 * p.far + crush * 60) / far);
          return { x: e.x + (ox - e.x) * more + (p.far - 0.5) * crush * 90, y: e.y + (oy - e.y) * more + p.jag * crush * 60, z: (p.far - 0.5) * crush * 90 };
        })(),
      };
    });
    const face = (a, b, c) => {
      const ux = b.x - a.x, uy = b.y - a.y, uz = b.z - a.z;
      const vx = c.x - a.x, vy = c.y - a.y, vz = c.z - a.z;
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
      const lit = (nx * -0.45 + ny * -0.62 + nz * 0.64) / len;
      const t = (lit - 0.64) * 1.25;
      const color = rgb(t > 0 ? mix(hot, [236, 250, 240], Math.min(1, t)) : mix(hot, [14, 26, 26], Math.min(1, -t)));
      g.fillStyle = color;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.lineTo(c.x, c.y);
      g.closePath();
      g.fill();
      g.stroke();
    };
    g.lineWidth = 1;
    g.lineJoin = 'round';
    for (let i = 0; i < N; i++) {
      const n = (i + 1) % N;
      const e1 = { ...edge[i], z: -26 * crush }, e2 = { ...edge[n], z: -26 * crush };
      const m1 = mids[i], m2 = mids[n];
      const o1 = { x: m1.ox, y: m1.oy, z: 0 }, o2 = { x: m2.ox, y: m2.oy, z: 0 };
      const f1 = m1.fold, f2 = m2.fold;
      face(f1, o1, o2);
      face(f1, o2, f2);
      face(m1, f1, f2);
      face(m1, f2, m2);
      face(e1, m1, m2);
      face(e1, m2, e2);
    }
    // 나사
    for (let i = 0; i < N; i += 1) {
      const m = mids[i], e = edge[i];
      const x = e.x + (m.x - e.x) * 0.72, y = e.y + (m.y - e.y) * 0.72;
      g.fillStyle = 'rgba(10,24,24,.55)';
      g.beginPath();
      g.arc(x + 1, y + 1.5, 4, 0, 7);
      g.fill();
      if (!pts[i].rivet) continue;
      g.fillStyle = rgb(mix(hot, [240, 250, 244], 0.35));
      g.beginPath();
      g.arc(x, y, 3.2, 0, 7);
      g.fill();
    }
    // 깊을수록 선체 안도 어두워져요.
    if (crush > 0.02) {
      const cy = BAR.top + (H - BAR.top - BAR.bottom) / 2;
      const gloom = g.createRadialGradient(W / 2, cy, 60, W / 2, cy, Math.max(W, H) * 0.62);
      gloom.addColorStop(0, `rgba(2,12,14,${crush * 0.12})`);
      gloom.addColorStop(1, `rgba(2,10,12,${crush * 0.86})`);
      g.save();
      g.beginPath();
      g.rect(-40, -40, W + 80, H + 80);
      edge.forEach((e, i) => (i ? g.lineTo(e.x, e.y) : g.moveTo(e.x, e.y)));
      g.closePath();
      g.clip('evenodd');
      g.fillStyle = gloom;
      g.fillRect(-40, -40, W + 80, H + 80);
      g.restore();
    }
    // 고무 테두리와 유리 그림자
    g.save();
    trace(g);
    g.clip();
    for (const [w, a] of [[70, 0.12], [44, 0.18], [24, 0.3]]) {
      g.lineWidth = w;
      g.strokeStyle = `rgba(0,8,12,${a})`;
      trace(g);
      g.stroke();
    }
    drawCracks(g);
    g.restore();
    g.lineWidth = 9;
    g.strokeStyle = '#141d1d';
    trace(g);
    g.stroke();
    g.lineWidth = 2;
    g.strokeStyle = 'rgba(190,225,212,.45)';
    trace(g);
    g.stroke();

    g.fillStyle = '#c3d6cc';
    for (const c of chips) {
      g.save();
      g.translate(c.x, c.y);
      g.rotate(c.spin);
      g.fillRect(-4, -3, 8, 6);
      g.fillRect(-1.5, 2, 3, 7);
      g.restore();
    }
  }

  function drawCracks(g) {
    const cx = W / 2, cy = BAR.top + (H - BAR.top - BAR.bottom) / 2;
    g.lineWidth = 1.4;
    for (const c of cracks) {
      const e = edge[c.at];
      const dx = cx - e.x, dy = cy - e.y;
      g.strokeStyle = 'rgba(225,250,255,.55)';
      g.beginPath();
      g.moveTo(e.x, e.y);
      for (const [far, side] of c.line) g.lineTo(e.x + dx * far - dy * side, e.y + dy * far + dx * side);
      g.stroke();
      const [f, sd] = c.line[1];
      g.beginPath();
      g.moveTo(e.x + dx * f - dy * sd, e.y + dy * f + dx * sd);
      g.lineTo(e.x + dx * (f + 0.07) - dy * (sd - 0.09), e.y + dy * (f + 0.07) + dx * (sd - 0.09));
      g.stroke();
    }
  }

  // 이 화면 좌표가 창 안에 보이는지
  function sees(x, y) {
    let inside = false;
    for (let i = 0, j = N - 1; i < N; j = i++) {
      const a = edge[i], b = edge[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
    }
    return inside;
  }

  return {
    BAR, reset, update, draw, sees, trace,
    resize(w, h) { W = w; H = h; shape(); },
    hit(power) { extra += power; crunch(0.12); },
    close(amount) { extra += amount; }, // 침몰할 때 창이 천천히 닫혀요
    get crush() { return shown; },
    get shake() { return calm ? 0 : shake; },
    get center() { return { x: W / 2, y: BAR.top + (H - BAR.top - BAR.bottom) / 2 }; },
  };
})();
