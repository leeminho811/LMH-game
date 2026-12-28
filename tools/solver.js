// 레벨을 자동으로 풀어 보는 프로그램이에요.
// 모든 저장 타이밍을 다 해 보고, 몇 번 저장해야 깰 수 있는지 알려줘요.
const Core = require('../core.js');

// 저장 saves번으로 깰 수 있으면 가장 짧은 풀이를, 없으면 null을 돌려준다.
function solve(level, saves) {
  const map = Core.parse(level);
  const start = {
    hero: { ...map.start }, save: { ...map.start }, world: Core.newWorld(),
    left: saves, deaths: 0, steps: 0, log: null,
  };
  const key = (s) =>
    `${Core.heroKey(s.hero)}/${Core.heroKey(s.save)}/${s.left}/${Core.worldKey(s.world)}`;
  const seen = new Set([key(start)]);
  let queue = [start];
  while (queue.length) {
    const next = [];
    for (const s of queue) {
      const options = [s];
      if (s.left > 0) {
        options.push({
          ...s, save: { ...s.hero }, left: s.left - 1,
          log: { prev: s.log, step: s.steps, hero: { ...s.hero }, deaths: s.deaths },
        });
      }
      for (const o of options) {
        const n = { ...o, hero: { ...o.hero }, world: Core.copyWorld(o.world), steps: o.steps + 1 };
        const r = Core.step(map, n.world, n.hero);
        if (r.win) return finish(n);
        if (r.dead) {
          n.hero = { ...n.save };
          n.deaths++;
        }
        const k = key(n);
        if (seen.has(k)) continue;
        seen.add(k);
        next.push(n);
      }
    }
    queue = next;
  }
  return null;
}

function finish(s) {
  const log = [];
  for (let l = s.log; l; l = l.prev) log.unshift(l);
  return { steps: s.steps, deaths: s.deaths, saves: log.map(({ step, hero, deaths }) => ({ step, hero, deaths })) };
}

// 정해진 걸음(step)에 저장했을 때 결과를 끝까지 돌려 본다.
function play(level, saveSteps, limit = 3000) {
  const map = Core.parse(level);
  const hero = { ...map.start };
  let save = { ...map.start };
  const world = Core.newWorld();
  let deaths = 0;
  const seen = new Set();
  for (let t = 0; t < limit; t++) {
    if (saveSteps.includes(t)) save = { ...hero };
    if (t > Math.max(-1, ...saveSteps)) {
      const k = `${Core.heroKey(hero)}/${Core.heroKey(save)}/${Core.worldKey(world)}`;
      if (seen.has(k)) return { win: false, why: 'loop', steps: t, deaths };
      seen.add(k);
    }
    const r = Core.step(map, world, hero);
    if (r.win) return { win: true, steps: t + 1, deaths };
    if (r.dead) {
      deaths++;
      Object.assign(hero, save);
    }
  }
  return { win: false, why: 'limit' };
}

module.exports = { solve, play };
