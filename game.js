// 화면, 입력, 시간 흐름을 맡는 파일이에요. 규칙은 core.js에 있어요.
{
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const g = canvas.getContext('2d');
  const TILE = 16;
  const COLS = 16;
  const ROWS = 10;

  // 한 칸 움직이는 데 걸리는 시간(밀리초). 줄이면 어려워져요.
  const TIME = { walk: 240, open: 300, hop: 300, fall: 110, turn: 160, stuck: 300 };
  const DIE_TIME = 700;
  const LOAD_TIME = 420;

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- 진행 상황 저장 (이 브라우저에만 남아요) ----------
  const STORE = 'save-game-v1';
  let record = { last: 0, done: [], deaths: 0, saves: 0 };
  try {
    record = { ...record, ...JSON.parse(localStorage.getItem(STORE) || '{}') };
  } catch (e) { /* 저장 공간을 못 쓰는 브라우저에서는 그냥 진행 */ }
  function keep() {
    try { localStorage.setItem(STORE, JSON.stringify(record)); } catch (e) { /* 위와 같음 */ }
  }

  // ---------- 게임 상태 ----------
  let index = Math.min(Math.max(record.last | 0, 0), LEVELS.length - 1);
  let level, map, world, hero, save;
  let left = 0;         // 남은 저장 횟수
  let deaths = 0;
  let mode = 'ready';   // ready | run | die | load | won | over
  let clock = 0;        // 지금 단계에서 흐른 시간
  let speed = 1;
  let half = 'out';     // out: 칸 가운데에서 출발, in: 다음 칸 가운데로 도착
  let from, move;       // 지금 움직임의 출발 칸과 계획
  let walked;           // 이번 목숨에서 지나온 상태 (제자리 맴돌기 찾기)
  let respawns;         // 부활했을 때의 상태 (똑같은 죽음 찾기)
  let bits = [];        // 튀는 조각들
  let shake = 0;
  let time = 0;

  function start(i) {
    index = i;
    record.last = i;
    keep();
    level = LEVELS[i];
    map = Core.parse(level);
    backdrop = paintBackdrop();
    $('num').textContent = i + 1;
    $('title').textContent = level.title;
    reset();
  }

  function reset() {
    world = Core.newWorld();
    hero = { ...map.start };
    save = { ...map.start, first: true };
    left = level.saves;
    deaths = 0;
    bits = [];
    shake = 0;
    walked = new Set();
    respawns = new Set();
    mode = 'ready';
    depart();
    $('panel').hidden = true;
    $('list').hidden = true;
    say(level.intro);
    refresh();
  }

  function say(text) { $('msg').textContent = text; }

  function refresh() {
    $('deaths').textContent = `죽음 ${deaths}`;
    const ready = mode === 'ready';
    $('saveWord').textContent = ready ? '시작' : '저장';
    $('save').classList.toggle('empty', !ready && left === 0);
    $('save').setAttribute('aria-label', ready ? '시작' : `저장, ${left}번 남음`);
    $('left').replaceChildren(...Array.from({ length: level.saves }, (_, i) => {
      const b = document.createElement('b');
      if (i >= left) b.className = 'used';
      return b;
    }));
  }

  // ---------- 저장 버튼 ----------
  function press() {
    Sound.wake();
    if (!$('list').hidden) return;
    if (mode === 'won' || mode === 'over') return $('panel').hidden ? undefined : $('panelBtn').click();
    if (mode === 'ready') {
      mode = 'run';
      clock = 0;
      Sound.play('load');
      return refresh();
    }
    if (mode !== 'run') return;
    if (left === 0) {
      Sound.play('nope');
      say('남은 저장이 없어요.');
      return flash('nope');
    }
    save = { ...hero };
    left--;
    record.saves++;
    walked.clear();
    respawns.clear();
    Sound.play('save');
    flash('open');
    say(`저장했어요. 용사가 든 것: ${carrying(save)}`);
    refresh();
  }

  function carrying(h) {
    const list = [];
    if (h.swords) list.push(h.swords > 1 ? `칼 ${h.swords}개` : '칼');
    if (h.keys) list.push(h.keys > 1 ? `열쇠 ${h.keys}개` : '열쇠');
    return list.join(', ') || '없음';
  }

  function flash(name) {
    const b = $('save');
    b.classList.remove('open', 'nope');
    void b.offsetWidth;
    b.classList.add(name);
    setTimeout(() => b.classList.remove(name), 320);
  }

  // ---------- 시간 흐름 ----------
  function depart() {
    half = 'out';
    from = { x: hero.x, y: hero.y };
    move = Core.plan(map, world, hero);
  }

  function tick(dt) {
    if (mode === 'ready' || mode === 'over' || mode === 'won') return;
    clock += dt;
    if (mode === 'die') {
      if (clock >= DIE_TIME) { clock = 0; reload(); }
      return;
    }
    if (mode === 'load') {
      if (clock >= LOAD_TIME) { clock = 0; mode = 'run'; depart(); }
      return;
    }
    while (mode === 'run' && clock >= TIME[move.type] / 2) {
      clock -= TIME[move.type] / 2;
      if (half === 'in') depart();
      else arrive();
    }
  }

  // 다음 칸으로 넘어가는 순간. 여기서 규칙이 적용돼요.
  function arrive() {
    const r = Core.step(map, world, hero);
    half = 'in';
    for (const e of r.events) happen(e);
    if (r.dead) return die(r.dead);
    if (r.win) return win();

    const k = `${Core.heroKey(hero)}/${Core.worldKey(world)}`;
    if (walked.has(k)) {
      return over('제자리걸음', '용사가 같은 길을 영원히 왔다 갔다 해요. 죽지도 못하니 저장도 소용없어요.');
    }
    walked.add(k);
  }

  const WORDS = {
    sword: '칼을 주웠어요.',
    key: '열쇠를 주웠어요.',
    door: '문을 열었어요. 열쇠는 사라졌어요.',
    slay: '몬스터를 물리쳤어요. 칼은 부러졌어요.',
    switch: '스위치를 밟았어요. 빨간 블록이 뒤집혔어요.',
    crumble: '바닥이 무너졌어요.',
  };
  const DUST = { sword: '#ffffff', key: '#5fe0ff', door: '#9a5a2e', slay: '#1fb58f', switch: '#e5303f', crumble: '#6a55c4' };

  function happen(e) {
    Sound.play(e.type);
    say(WORDS[e.type]);
    burst(e.x, e.y, DUST[e.type], e.type === 'slay' || e.type === 'crumble' ? 14 : 8);
  }

  function die(why) {
    if (why === 'stuck') {
      return over('벽 속에 저장됨', '저장한 자리가 벽이 됐어요. 용사는 이제 손가락 하나 못 움직여요.');
    }
    deaths++;
    record.deaths++;
    keep();
    mode = 'die';
    clock = 0;
    shake = calm ? 0 : 5;
    burst(hero.x, hero.y, '#ffffff', 10);
    Sound.play('die');
    say(why === 'spike' ? '가시에 찔렸어요.' : '칼 없이 몬스터를 만났어요.');
    refresh();
  }

  function reload() {
    const k = `${Core.heroKey(save)}/${Core.worldKey(world)}`;
    if (respawns.has(k)) {
      if (left === 0) {
        return over('무한 죽음 루프', '이 저장 파일은 몇 번을 불러와도 똑같이 죽어요. 저장한 순간이 문제였어요.');
      }
      if (!Core.canWin(map, { hero: { ...save }, save: { ...save }, left, world })) {
        return over('되돌릴 수 없어요', '이제 어디에 저장해도 출구까지 갈 수 없어요. 세상이 너무 많이 바뀌었어요.');
      }
    }
    const again = respawns.has(k);
    respawns.add(k);
    walked.clear();
    hero = { ...save };
    mode = 'load';
    Sound.play('load');
    say(again ? '방금과 똑같은 죽음이에요. 이번에는 저장이 필요해요.' : `불러왔어요. 용사가 든 것: ${carrying(hero)}`);
    burst(hero.x, hero.y, '#2347d6', 10);
    depart();
  }

  function over(title, text) {
    mode = 'over';
    Sound.play('stuck');
    refresh();
    panel(title, text, '처음부터 다시', reset);
  }

  function win() {
    mode = 'won';
    from = { x: hero.x, y: hero.y };
    if (!record.done.includes(index)) record.done.push(index);
    keep();
    Sound.play('win');
    burst(hero.x, hero.y, '#ffe27a', 24);
    const count = `${deaths}번 죽고 ${level.saves - left}번 저장했어요.`;
    if (index + 1 < LEVELS.length) {
      panel('클리어!', count, '다음 스테이지', () => start(index + 1));
    } else {
      panel('엔딩!', `용사가 여기까지 오는 동안 ${record.deaths}번 죽었고, 당신은 ${record.saves}번 저장했어요. 용사는 당신이 있는 줄도 몰라요.`, '목록 보기', openList);
    }
  }

  function panel(title, text, button, act) {
    $('panelTitle').textContent = title;
    $('panelText').textContent = text;
    $('panelBtn').textContent = button;
    $('panelBtn').onclick = act;
    const delay = mode === 'won' ? 600 : 300;
    const was = mode;
    setTimeout(() => { if (mode === was && $('list').hidden) $('panel').hidden = false; }, delay);
  }

  // ---------- 스테이지 목록 ----------
  function openList() {
    $('stages').replaceChildren(...LEVELS.map((l, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = i + 1;
      b.className = `${record.done.includes(i) ? 'done' : ''} ${i === index ? 'now' : ''}`;
      b.setAttribute('aria-label', `${i + 1}. ${l.title}${record.done.includes(i) ? ' (클리어)' : ''}`);
      b.onclick = () => start(i);
      return b;
    }));
    $('panel').hidden = true;
    $('list').hidden = false;
  }

  function closeList() {
    $('list').hidden = true;
    if (mode === 'won' || mode === 'over') $('panel').hidden = false;
  }

  // ---------- 그리기 ----------
  let backdrop;

  // 하늘과 언덕. 스테이지가 올라갈수록 성이 가까워져요.
  function paintBackdrop() {
    const c = document.createElement('canvas');
    c.width = COLS * TILE;
    c.height = ROWS * TILE;
    const b = c.getContext('2d');
    ['#ffd45c', '#ffda70', '#ffe086', '#ffe69c', '#ffecb2'].forEach((color, i) => {
      b.fillStyle = color;
      b.fillRect(0, i * 32, c.width, 32);
    });
    b.fillStyle = '#fff6d8';
    b.beginPath();
    b.arc(58, 52, 22, 0, 7);
    b.fill();
    const hill = (color, base, size, shift) => {
      b.fillStyle = color;
      for (let x = 0; x < c.width; x++) {
        const y = base - Math.round(Math.sin((x + shift) / size) * 9 + Math.sin((x + shift) / (size * 0.41)) * 4);
        b.fillRect(x, y, 1, c.height - y);
      }
    };
    hill('#ffcf6b', 96, 34, index * 37);
    const s = 0.7 + index * 0.13;
    const px = (x, y, w, h) => b.fillRect(Math.round(190 + x * s), Math.round(112 + y * s), Math.round(w * s), Math.round(h * s));
    b.fillStyle = '#f7b04c';
    px(-22, -28, 44, 40);
    px(-30, -42, 14, 54);
    px(16, -42, 14, 54);
    px(-8, -58, 16, 40);
    for (const x of [-30, -24, -18, 16, 22, 28]) px(x, -46, 3, 5);
    for (const x of [-8, -2, 4]) px(x, -62, 3, 5);
    px(0, -74, 1.5, 14);
    b.fillStyle = '#e5303f';
    px(1, -74, 9, 6);
    hill('#f9bd58', 122, 27, 60 + index * 51);
    hill('#f2a944', 144, 41, 20 + index * 29);
    return c;
  }

  function resize() {
    const k = Math.max(1, Math.ceil((canvas.clientWidth * (window.devicePixelRatio || 1)) / (COLS * TILE)));
    if (canvas.width !== COLS * TILE * k) {
      canvas.width = COLS * TILE * k;
      canvas.height = ROWS * TILE * k;
    }
    g.setTransform(k, 0, 0, k, 0, 0);
    g.imageSmoothingEnabled = false;
  }

  function sprite(name, x, y, flip) {
    g.drawImage(Sprites[flip ? name + 'Flip' : name], x, y);
  }

  const wall = (x, y) => Core.at(map, world, x, y) === '#';

  function drawTile(x, y) {
    const c = Core.at(map, world, x, y);
    const X = x * TILE;
    const Y = y * TILE;
    if (c === '#') {
      g.fillStyle = '#33256e';
      g.fillRect(X, Y, TILE, TILE);
      g.fillStyle = '#2a1e5e';
      const n = (x * 7 + y * 13) % 5;
      g.fillRect(X + 2 + n, Y + 5, 5, 2);
      g.fillRect(X + 9 - n, Y + 11, 4, 2);
      if (!wall(x, y - 1)) {
        g.fillStyle = '#7a63dc';
        g.fillRect(X, Y, TILE, 3);
        g.fillStyle = '#5a45b4';
        for (let i = 0; i < 4; i++) g.fillRect(X + i * 4 + ((x + i) % 2), Y + 3, 2, 1 + ((x + i) % 2));
      }
      g.fillStyle = '#1c1440';
      if (!wall(x - 1, y)) g.fillRect(X, Y, 1, TILE);
      if (!wall(x + 1, y)) g.fillRect(X + 15, Y, 1, TILE);
      if (!wall(x, y + 1)) g.fillRect(X, Y + 15, TILE, 1);
    } else if (c === 'c') {
      g.fillStyle = '#1c1440';
      g.fillRect(X, Y, TILE, TILE);
      g.fillStyle = '#8f7be6';
      g.fillRect(X + 1, Y + 1, 14, 9);
      g.fillStyle = '#6a55c4';
      g.fillRect(X + 2, Y + 10, 5, 3);
      g.fillRect(X + 9, Y + 10, 5, 2);
      g.fillStyle = '#1c1440';
      for (const [a, b, w, h] of [[7, 1, 1, 3], [6, 3, 1, 3], [7, 5, 2, 1], [8, 6, 1, 4], [3, 6, 3, 1], [11, 2, 1, 3], [12, 4, 2, 1]]) g.fillRect(X + a, Y + b, w, h);
    } else if (c === 'r' || c === 'R') {
      if (Core.solid(map, world, x, y)) {
        g.fillStyle = '#1c1440';
        g.fillRect(X, Y, TILE, TILE);
        g.fillStyle = '#e5303f';
        g.fillRect(X + 1, Y + 1, 14, 14);
        g.fillStyle = '#ff7a80';
        g.fillRect(X + 1, Y + 1, 14, 2);
        g.fillRect(X + 1, Y + 1, 2, 14);
        g.fillStyle = '#a81c33';
        g.fillRect(X + 3, Y + 13, 12, 2);
        g.fillRect(X + 13, Y + 3, 2, 12);
      } else {
        g.fillStyle = '#e5303f';
        for (let i = 0; i < 16; i += 4) {
          g.fillRect(X + i, Y, 2, 1);
          g.fillRect(X + i + 1, Y + 15, 2, 1);
          g.fillRect(X, Y + i, 1, 2);
          g.fillRect(X + 15, Y + i + 1, 1, 2);
        }
      }
    } else if (c === '^') sprite('spike', X, Y);
    else if (c === 'D') sprite('door', X, Y);
    else if (c === 'G') sprite('goal', X, Y);
    else if (c === 's') sprite('switchA', X, Y, world.flip);
    else if (c === 'w' || c === 'k') sprite(c === 'w' ? 'sword' : 'key', X, Y + bob(x));
    else if (c === 'M') {
      const squash = calm ? 0 : Math.round((Math.sin(time / 180 + x) + 1) * 0.9);
      g.drawImage(Sprites.monster1Flip, X, Y + squash, TILE, TILE - squash);
    }
  }

  const bob = (n) => (calm ? 0 : Math.round(Math.sin(time / 260 + n)));

  // 움직이는 동안의 위치. u는 0(출발 칸)에서 1(도착 칸)까지.
  function heroSpot() {
    if (mode === 'ready' || mode === 'load' || mode === 'won') return { x: hero.x, y: hero.y, u: 0 };
    const part = Math.min(1, clock / (TIME[move.type] / 2)) / 2;
    const u = mode === 'over' ? 0.5 : half === 'out' ? part : 0.5 + part;
    if (move.type === 'turn' || move.type === 'stuck') return { x: from.x, y: from.y, u };
    const lift = move.type === 'hop' ? Math.sin(u * Math.PI) * 0.45 : 0;
    return { x: from.x + (move.x - from.x) * u, y: from.y + (move.y - from.y) * u - lift, u };
  }

  function drawItems(h, x, y) {
    if (h.keys) sprite('key', x, y - 12);
    if (h.swords) sprite('sword', x + (h.d > 0 ? 6 : -6), y - 1, h.d < 0);
  }

  function drawHero() {
    const at = heroSpot();
    let x = at.x * TILE;
    let y = at.y * TILE;
    const flip = hero.d < 0;
    if (mode === 'die') {
      const t = clock / DIE_TIME;
      const cell = { x: (from.x + hero.x) / 2, y: (from.y + hero.y) / 2 };
      g.save();
      g.translate(cell.x * TILE + 8, cell.y * TILE + 8 - Math.sin(t * Math.PI) * 26 + t * t * 20);
      g.rotate((flip ? -1 : 1) * t * (calm ? 0 : 7));
      g.globalAlpha = 1 - t * t;
      sprite('hero1', -8, -8, flip);
      g.restore();
      return;
    }
    if (mode === 'load' && Math.floor(clock / 70) % 2) return;
    const moving = mode === 'run' && (move.type === 'walk' || move.type === 'open');
    const frame = move.type === 'fall' && mode === 'run' ? 'hero2' : moving && Math.floor(at.u * 4) % 2 ? 'hero2' : 'hero1';
    sprite(frame, x, y, flip);
    drawItems(hero, x, y);
  }

  // 저장된 용사의 흔적: 어디서, 어느 쪽을 보고, 뭘 들고 돌아올지
  function drawSave() {
    if (save.first) return;
    const x = save.x * TILE;
    const y = save.y * TILE;
    g.globalAlpha = 0.45;
    sprite('hero1', x, y, save.d < 0);
    drawItems(save, x, y);
    g.globalAlpha = 1;
    g.drawImage(Sprites.disk, x + 3, y - 12 + bob(1) - (save.keys ? 9 : 0), 10, 10);
  }

  function burst(x, y, color, n) {
    if (calm) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * 6.28;
      const v = 0.02 + Math.random() * 0.06;
      bits.push({ x: x * TILE + 8, y: y * TILE + 8, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.05, life: 500, color });
    }
  }

  function draw(dt) {
    resize();
    g.save();
    if (shake > 0) {
      g.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
      shake -= dt * 0.02;
    }
    g.drawImage(backdrop, 0, 0);
    for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y);
    drawSave();
    drawHero();
    bits = bits.filter((b) => (b.life -= dt) > 0);
    for (const b of bits) {
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.vy += 0.0002 * dt;
      g.fillStyle = b.color;
      g.fillRect(b.x, b.y, 2, 2);
    }
    g.restore();
  }

  let before = 0;
  function frame(now) {
    const dt = Math.min(50, now - before);
    before = now;
    time += dt;
    if ($('list').hidden) tick(dt * speed);
    draw(dt);
    requestAnimationFrame(frame);
  }

  // ---------- 입력 ----------
  $('save').addEventListener('pointerdown', (e) => { if (e.button === 0) press(); });
  $('save').addEventListener('click', (e) => { if (e.detail === 0) press(); });
  canvas.addEventListener('pointerdown', () => { if (mode === 'ready') press(); });
  $('restart').onclick = reset;
  $('hint').onclick = () => say(`힌트: ${level.hint}`);
  $('openList').onclick = () => ($('list').hidden ? openList() : closeList());
  $('closeList').onclick = closeList;
  $('speed').onclick = () => {
    speed = speed === 1 ? 2 : 1;
    $('speed').setAttribute('aria-pressed', speed === 2);
  };
  $('sound').onclick = () => {
    Sound.wake();
    $('sound').setAttribute('aria-pressed', Sound.toggle());
  };

  // 마우스로 누른 버튼에 포커스가 남으면 스페이스가 그 버튼을 또 눌러요. 그래서 떼 줘요.
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b && e.detail > 0) b.blur();
  });

  const KEYS = { KeyR: 'restart', KeyF: 'speed', KeyH: 'hint', KeyM: 'sound', KeyL: 'openList' };
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.code === 'Space' || e.code === 'Enter') {
      const b = document.activeElement;
      if (b && b.tagName === 'BUTTON' && b !== $('save')) return;
      e.preventDefault();
      if (!e.repeat) press();
    } else if (e.code === 'Escape' && !$('list').hidden) {
      closeList();
    } else if (KEYS[e.code] && !e.repeat) {
      $(KEYS[e.code]).click();
    }
  });

  start(index);
  requestAnimationFrame(frame);
}
