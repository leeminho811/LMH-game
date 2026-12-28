// 게임 규칙만 들어 있는 파일이에요. 화면 그리기는 game.js가 맡아요.
//
// 핵심 규칙
//   1. 용사는 혼자 걷는다. 플레이어는 "저장"만 할 수 있다.
//   2. 죽으면 용사만 마지막 저장 지점으로 돌아간다. (위치, 방향, 들고 있던 물건)
//   3. 세상은 돌아가지 않는다. (열린 문, 죽은 몬스터, 눌린 스위치, 무너진 바닥은 그대로)
//
// 맵 글자
//   #  벽/땅          >  용사 시작 (오른쪽)   <  용사 시작 (왼쪽)
//   G  출구           ^  가시                 M  몬스터 (칼이 있으면 이기고 칼이 부러진다)
//   w  칼             k  열쇠                 D  잠긴 문 (열쇠가 없으면 뒤돌아 간다)
//   s  스위치 (밟을 때마다 빨간 블록이 뒤집힌다)
//   R  빨간 블록 (처음에 단단함)              r  빨간 블록 (처음에 투명함)
//   c  금 간 바닥 (한 번 밟고 지나가면 무너진다)

const Core = (() => {
  function parse(level) {
    const rows = level.map;
    const h = rows.length;
    const w = Math.max(...rows.map((r) => r.length));
    const cells = [];
    let start = null;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ch = rows[y][x] || '#';
        if (ch === '>' || ch === '<') {
          start = { x, y, d: ch === '>' ? 1 : -1, keys: 0, swords: 0 };
          cells.push(' ');
        } else {
          cells.push(ch);
        }
      }
    }
    return { w, h, cells, start };
  }

  // 세상의 상태: 사라진 칸들(gone)과 빨간 블록이 뒤집혔는지(flip)
  function newWorld() {
    return { gone: new Set(), flip: false };
  }

  function copyWorld(world) {
    return { gone: new Set(world.gone), flip: world.flip };
  }

  function at(map, world, x, y) {
    if (x < 0 || y < 0 || x >= map.w || y >= map.h) return '#';
    const i = y * map.w + x;
    return world.gone.has(i) ? ' ' : map.cells[i];
  }

  function solid(map, world, x, y) {
    const c = at(map, world, x, y);
    if (c === '#' || c === 'c' || c === 'D') return true;
    if (c === 'R') return !world.flip;
    if (c === 'r') return world.flip;
    return false;
  }

  // 용사가 다음에 할 행동을 미리 본다. 아무것도 바꾸지 않는다.
  function plan(map, world, hero) {
    const { x, y, d } = hero;
    if (solid(map, world, x, y)) return { type: 'stuck', x, y };
    if (!solid(map, world, x, y + 1)) return { type: 'fall', x, y: y + 1 };
    const nx = x + d;
    if (!solid(map, world, nx, y)) return { type: 'walk', x: nx, y };
    if (at(map, world, nx, y) === 'D') {
      return hero.keys > 0 ? { type: 'open', x: nx, y } : { type: 'turn', x, y };
    }
    if (!solid(map, world, nx, y - 1) && !solid(map, world, x, y - 1)) {
      return { type: 'hop', x: nx, y: y - 1 };
    }
    return { type: 'turn', x, y };
  }

  // 한 칸 움직인다. hero와 world를 직접 바꾸고, 일어난 일을 돌려준다.
  // 결과: { move, events: [...], dead: null | 'spike' | 'monster' | 'stuck', win }
  function step(map, world, hero) {
    const move = plan(map, world, hero);
    const out = { move, events: [], dead: null, win: false };
    const idx = (x, y) => y * map.w + x;

    if (move.type === 'stuck') {
      out.dead = 'stuck';
      return out;
    }
    if (move.type === 'turn') {
      hero.d = -hero.d;
      return out;
    }

    // 금 간 바닥은 떠나는 순간 무너진다.
    if (move.type !== 'fall' && at(map, world, hero.x, hero.y + 1) === 'c') {
      world.gone.add(idx(hero.x, hero.y + 1));
      out.events.push({ type: 'crumble', x: hero.x, y: hero.y + 1 });
    }
    if (move.type === 'open') {
      hero.keys--;
      world.gone.add(idx(move.x, move.y));
      out.events.push({ type: 'door', x: move.x, y: move.y });
    }

    hero.x = move.x;
    hero.y = move.y;
    const c = at(map, world, hero.x, hero.y);
    const here = { x: hero.x, y: hero.y };

    if (c === '^') out.dead = 'spike';
    if (c === 'M') {
      if (hero.swords > 0) {
        hero.swords--;
        world.gone.add(idx(hero.x, hero.y));
        out.events.push({ type: 'slay', ...here });
      } else {
        out.dead = 'monster';
      }
    }
    if (c === 'w' || c === 'k') {
      if (c === 'w') hero.swords++;
      else hero.keys++;
      world.gone.add(idx(hero.x, hero.y));
      out.events.push({ type: c === 'w' ? 'sword' : 'key', ...here });
    }
    if (c === 's') {
      world.flip = !world.flip;
      out.events.push({ type: 'switch', ...here });
    }
    if (c === 'G') out.win = true;
    return out;
  }

  // 지금 상태에서 아직 깰 방법이 있는지, 가능한 저장 타이밍을 전부 해 본다.
  function canWin(map, state) {
    const key = (s) =>
      `${heroKey(s.hero)}/${heroKey(s.save)}/${s.left}/${worldKey(s.world)}`;
    const seen = new Set([key(state)]);
    const stack = [state];
    while (stack.length) {
      const s = stack.pop();
      const options = [s];
      if (s.left > 0) options.push({ ...s, save: s.hero, left: s.left - 1 });
      for (const o of options) {
        const n = { hero: { ...o.hero }, save: { ...o.save }, left: o.left, world: copyWorld(o.world) };
        const r = step(map, n.world, n.hero);
        if (r.win) return true;
        if (r.dead === 'stuck') continue;
        if (r.dead) n.hero = { ...n.save };
        const k = key(n);
        if (!seen.has(k)) {
          seen.add(k);
          stack.push(n);
        }
      }
    }
    return false;
  }

  function heroKey(h) {
    return `${h.x},${h.y},${h.d},${h.keys},${h.swords}`;
  }

  function worldKey(world) {
    return `${world.flip ? 1 : 0}|${[...world.gone].sort((a, b) => a - b).join('.')}`;
  }

  return { parse, newWorld, copyWorld, at, solid, plan, step, canWin, heroKey, worldKey };
})();

if (typeof module !== 'undefined') module.exports = Core;
