// 잠수정, 배, 보물 그림. 전부 코드로 그려요.
// 나중에 그림 파일로 바꾸고 싶으면 여기 함수 안을 drawImage로 바꾸면 돼요.

const Art = (() => {
  // 빛 번짐은 자주 쓰니까 색깔별로 한 번만 그려 둬요.
  const cache = {};
  function glow(g, x, y, r, color, a = 1) {
    let c = cache[color];
    if (!c) {
      c = cache[color] = document.createElement('canvas');
      c.width = c.height = 64;
      const k = c.getContext('2d');
      const grad = k.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, `rgba(${color},1)`);
      grad.addColorStop(0.25, `rgba(${color},.42)`);
      grad.addColorStop(0.6, `rgba(${color},.1)`);
      grad.addColorStop(1, `rgba(${color},0)`);
      k.fillStyle = grad;
      k.fillRect(0, 0, 64, 64);
    }
    g.globalAlpha = a;
    g.drawImage(c, x - r, y - r, r * 2, r * 2);
    g.globalAlpha = 1;
  }

  const blob = (g, color, draw) => {
    g.fillStyle = color;
    g.beginPath();
    draw(g);
    g.fill();
  };

  function sub(g, s, t) {
    g.save();
    g.translate(s.x, s.y);
    g.rotate(s.tilt * s.face);
    g.scale(s.turn, 1);
    // 프로펠러
    const spin = Math.sin(t * (12 + s.thrust * 40));
    g.fillStyle = '#d9c9a6';
    g.beginPath();
    g.ellipse(-54, 2, 3.5, 17 * Math.abs(spin) + 3, 0, 0, 7);
    g.fill();
    g.fillStyle = '#7b2a1c';
    g.fillRect(-52, -2, 12, 8);
    // 꼬리날개
    blob(g, '#b93a20', () => { g.moveTo(-46, -4); g.lineTo(-52, -24); g.lineTo(-36, -22); g.lineTo(-22, -12); });
    blob(g, '#8e2a18', () => { g.moveTo(-46, 8); g.lineTo(-50, 24); g.lineTo(-36, 22); g.lineTo(-22, 14); });
    // 받침대
    g.strokeStyle = '#3d4a4c';
    g.lineWidth = 4;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(-26, 31); g.lineTo(24, 31);
    g.moveTo(-16, 20); g.lineTo(-18, 31);
    g.moveTo(14, 20); g.lineTo(16, 31);
    g.stroke();
    // 몸통
    const body = g.createLinearGradient(0, -25, 0, 26);
    body.addColorStop(0, '#ff9468');
    body.addColorStop(0.35, '#f2552f');
    body.addColorStop(1, '#9c2c18');
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(-6, 1, 45, 25, 0, 0, 7);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = '#fbeedd';
    g.fillRect(-60, 5, 110, 6);
    g.fillStyle = 'rgba(60,10,0,.28)';
    g.fillRect(-60, 14, 110, 20);
    g.restore();
    // 해치
    g.fillStyle = '#c9431f';
    g.fillRect(-20, -33, 22, 10);
    g.fillStyle = '#fbeedd';
    g.fillRect(-23, -36, 28, 5);
    // 옆 창
    for (const x of [-26, -8]) {
      g.fillStyle = '#5a1a0d';
      g.beginPath(); g.arc(x, -6, 7, 0, 7); g.fill();
      g.fillStyle = '#ffe2a0';
      g.beginPath(); g.arc(x, -6, 4.6, 0, 7); g.fill();
    }
    // 앞 유리 돔과 조종사
    const dome = g.createRadialGradient(28, -9, 2, 24, 0, 24);
    dome.addColorStop(0, '#f4ffff');
    dome.addColorStop(0.35, '#a7e4ea');
    dome.addColorStop(1, '#3d8f9e');
    g.fillStyle = '#5a1a0d';
    g.beginPath(); g.arc(22, 0, 22, 0, 7); g.fill();
    g.fillStyle = dome;
    g.beginPath(); g.arc(23, 0, 18.5, 0, 7); g.fill();
    g.fillStyle = 'rgba(20,50,64,.85)';
    g.beginPath(); g.arc(20, 0, 6, 0, 7); g.fill();
    g.beginPath(); g.ellipse(20, 13, 9, 7, 0, 0, 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.85)';
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(23, 0, 14, -2.5, -1.4); g.stroke();
    // 전조등
    g.fillStyle = '#3d4a4c';
    g.fillRect(16, 21, 16, 8);
    g.fillStyle = '#fffbe0';
    g.beginPath(); g.ellipse(33, 25, 3.5, 5.5, 0, 0, 7); g.fill();
    g.restore();
  }

  function boat(g, x, t) {
    g.save();
    g.translate(x, -4 + Math.sin(t * 1.3) * 3);
    g.rotate(Math.sin(t * 0.9) * 0.02);
    blob(g, '#f7f2e6', () => { g.rect(-50, -62, 84, 32); });
    blob(g, '#27525e', () => { g.rect(-42, -56, 16, 12); g.rect(-20, -56, 16, 12); g.rect(2, -56, 16, 12); });
    blob(g, '#f2552f', () => { g.rect(-34, -88, 20, 26); });
    blob(g, '#fbeedd', () => { g.rect(-34, -80, 20, 6); });
    g.strokeStyle = '#3d4a4c';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(58, -28); g.lineTo(92, -84); g.lineTo(112, -72); g.stroke();
    g.lineWidth = 1.5;
    g.beginPath(); g.moveTo(112, -72); g.lineTo(112, -14); g.stroke();
    blob(g, '#1f4854', () => { g.moveTo(-108, -30); g.lineTo(122, -30); g.quadraticCurveTo(112, 14, 78, 20); g.lineTo(-78, 20); g.quadraticCurveTo(-104, 10, -108, -30); });
    blob(g, '#f2552f', () => { g.moveTo(-100, 2); g.lineTo(110, 2); g.quadraticCurveTo(100, 18, 78, 20); g.lineTo(-78, 20); g.quadraticCurveTo(-96, 14, -100, 2); });
    g.restore();
  }

  // 보물. 가운데가 (0,0), 반지름 20 정도
  const LOOT = {
    pearl(g) {
      blob(g, '#c98fa6', () => { g.moveTo(-18, 8); g.quadraticCurveTo(-20, -20, 0, -18); g.quadraticCurveTo(20, -20, 18, 8); });
      blob(g, '#f0c4d0', () => { g.moveTo(-14, 6); g.quadraticCurveTo(-14, -13, 0, -12); g.quadraticCurveTo(14, -13, 14, 6); });
      blob(g, '#a86c86', () => { g.ellipse(0, 9, 19, 6, 0, 0, 7); });
      blob(g, '#ffffff', () => { g.arc(0, 3, 6, 0, 7); });
      blob(g, '#dfe9f5', () => { g.arc(1.5, 4.5, 3.5, 0, 7); });
    },
    vase(g) {
      blob(g, '#3f86b8', () => { g.moveTo(-7, -20); g.lineTo(7, -20); g.lineTo(5, -12); g.quadraticCurveTo(20, -4, 9, 14); g.lineTo(-9, 14); g.quadraticCurveTo(-20, -4, -5, -12); });
      blob(g, '#eaf3f7', () => { g.rect(-13, -5, 26, 5); g.rect(-11, 5, 22, 2.5); });
      blob(g, 'rgba(255,255,255,.4)', () => { g.ellipse(-6, -2, 2.5, 8, 0.2, 0, 7); });
    },
    coins(g) {
      blob(g, '#8a5a34', () => { g.moveTo(-6, -14); g.lineTo(6, -14); g.quadraticCurveTo(22, 4, 14, 14); g.lineTo(-14, 14); g.quadraticCurveTo(-22, 4, -6, -14); });
      blob(g, '#5e3a1f', () => { g.rect(-8, -13, 16, 4); });
      for (const [x, y] of [[15, 12], [20, 13], [-17, 13], [0, 4]]) {
        blob(g, '#c98a1b', () => { g.ellipse(x, y + 1.5, 6, 4, 0, 0, 7); });
        blob(g, '#ffd75e', () => { g.ellipse(x, y, 6, 4, 0, 0, 7); });
      }
    },
    bell(g) {
      blob(g, '#b88a2c', () => { g.moveTo(-5, -18); g.quadraticCurveTo(0, -22, 5, -18); g.quadraticCurveTo(12, -12, 12, 4); g.lineTo(19, 12); g.lineTo(-19, 12); g.lineTo(-12, 4); g.quadraticCurveTo(-12, -12, -5, -18); });
      blob(g, '#f0cf73', () => { g.ellipse(-5, -3, 2.5, 11, 0.1, 0, 7); });
      blob(g, '#6f4f12', () => { g.rect(-15, 5, 30, 2.5); g.arc(0, 14, 4, 0, 7); });
    },
    crystal(g) {
      for (const [x, h, a, c] of [[-10, 22, -0.45, '#7f6bff'], [10, 24, 0.4, '#a78bff'], [0, 34, 0, '#c9b8ff']]) {
        g.save();
        g.translate(x, 14);
        g.rotate(a);
        blob(g, c, () => { g.moveTo(-6, 0); g.lineTo(-6, -h + 7); g.lineTo(0, -h); g.lineTo(6, -h + 7); g.lineTo(6, 0); });
        blob(g, 'rgba(255,255,255,.55)', () => { g.moveTo(-6, 0); g.lineTo(-6, -h + 7); g.lineTo(0, -h); g.lineTo(-1, 0); });
        g.restore();
      }
    },
    box(g) {
      blob(g, '#ff7a1a', () => { g.rect(-19, -11, 38, 24); });
      blob(g, '#b84a06', () => { g.rect(-19, 6, 38, 7); });
      blob(g, '#fff3e0', () => { g.rect(-13, -6, 26, 4); g.rect(-13, 0, 18, 3); });
      blob(g, '#3d4a4c', () => { g.rect(-23, -6, 5, 12); g.rect(18, -6, 5, 12); });
    },
    idol(g) {
      blob(g, '#6d8f7c', () => { g.moveTo(-14, -20); g.lineTo(14, -20); g.lineTo(17, 0); g.lineTo(10, 16); g.lineTo(-10, 16); g.lineTo(-17, 0); });
      blob(g, '#4b6b5b', () => { g.rect(-15, -11, 30, 4); g.rect(-3, -8, 6, 13); g.rect(-8, 8, 16, 3); });
      blob(g, '#b8ffe0', () => { g.rect(-10, -6, 5, 4); g.rect(5, -6, 5, 4); });
    },
    heart(g, t) {
      const k = 1 + Math.max(0, Math.sin(t * 5)) * 0.1;
      g.scale(k * 1.5, k * 1.5);
      blob(g, '#c2185b', () => { g.moveTo(0, 17); g.bezierCurveTo(-28, -2, -16, -24, 0, -10); g.bezierCurveTo(16, -24, 28, -2, 0, 17); });
      blob(g, '#ff7aa8', () => { g.ellipse(-8, -7, 4, 6, 0.6, 0, 7); });
      g.strokeStyle = '#ffb3cc';
      g.lineWidth = 1.5;
      g.beginPath(); g.moveTo(-2, -8); g.lineTo(3, 0); g.lineTo(-2, 5); g.lineTo(2, 12); g.stroke();
    },
  };

  function loot(g, item, t) {
    g.save();
    g.translate(item.x, item.y);
    LOOT[item.kind.id](g, t);
    g.restore();
  }

  function decor(g, d, t) {
    g.save();
    g.translate(d.x, d.y);
    g.scale(d.size, d.size);
    if (d.type === 'kelp') {
      for (let k = -1; k < 2; k++) {
        g.strokeStyle = ['#2f8a5a', '#47a868', '#226b4a'][k + 1];
        g.lineWidth = 7;
        g.lineCap = 'round';
        const h = 95 + k * 22 + d.hue * 60;
        const sway = Math.sin(t * 1.1 + d.x * 0.02 + k) * 16;
        g.beginPath();
        g.moveTo(k * 11, 4);
        g.bezierCurveTo(k * 11 - 16, -h * 0.35, k * 11 + 18 + sway * 0.5, -h * 0.65, k * 11 + sway, -h);
        g.stroke();
      }
    } else if (d.type === 'coral') {
      g.strokeStyle = d.hue < 0.4 ? '#ff7f6e' : d.hue < 0.7 ? '#f2a65a' : '#c978d8';
      g.lineCap = 'round';
      for (let k = -2; k < 3; k++) {
        g.lineWidth = 6 - Math.abs(k);
        g.beginPath();
        g.moveTo(0, 3);
        g.quadraticCurveTo(k * 5, -14, k * 11, -24 - (2 - Math.abs(k)) * 7);
        g.stroke();
      }
    } else {
      for (let k = -2; k < 3; k++) {
        const h = 20 + ((k * 7 + 21) % 11) * 2;
        g.strokeStyle = '#8f9aa8';
        g.lineWidth = 4;
        g.beginPath(); g.moveTo(k * 8, 4); g.lineTo(k * 9, -h); g.stroke();
        blob(g, '#ff4f6d', () => { g.ellipse(k * 9 + Math.sin(t * 2 + k) * 2, -h - 5, 4, 7, 0, 0, 7); });
      }
    }
    g.restore();
  }

  return { glow, sub, boat, loot, decor, blob };
})();
