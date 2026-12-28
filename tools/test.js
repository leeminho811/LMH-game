// 모든 레벨을 검사해요: 정해진 저장 횟수로 깰 수 있고, 한 번 덜 저장하면 못 깨야 해요.
// 실행: node tools/test.js
const LEVELS = require('../levels.js');
const { solve, play } = require('./solver.js');

const KNOWN = '# <>GkwDMs^crR';
let bad = 0;

LEVELS.forEach((level, i) => {
  const problems = [];
  if (level.map.length !== 10 || level.map.some((r) => r.length !== 16)) problems.push('맵 크기가 16x10이 아니에요');
  const odd = [...new Set(level.map.join(''))].filter((c) => !KNOWN.includes(c));
  if (odd.length) problems.push(`모르는 글자가 있어요: ${odd.join(' ')}`);

  const best = solve(level, level.saves);
  if (!best) problems.push('깰 수 없어요');
  if (level.saves > 0 && solve(level, level.saves - 1)) problems.push('저장을 한 번 덜 해도 깰 수 있어요');

  let info = '';
  if (best) {
    // 저장 타이밍 여유: 다른 저장은 그대로 두고 앞뒤로 몇 칸까지 괜찮은지
    const steps = best.saves.map((s) => s.step);
    const room = steps.map((t, k) => {
      let n = 1;
      for (const dir of [-1, 1]) {
        for (let j = 1; j < 30; j++) {
          const trial = [...steps];
          trial[k] = t + dir * j;
          if (trial[k] < 0 || trial.some((v, q) => q && v <= trial[q - 1]) || !play(level, trial).win) break;
          n++;
        }
      }
      return n;
    });
    if (Math.min(...room) < 3) problems.push('저장 타이밍이 너무 빡빡해요');
    info = `저장 ${level.saves}번, 죽음 ${best.deaths}번, ${best.steps}걸음, 타이밍 여유 ${room.join('/')}칸`;
    if (process.argv.includes('-v')) {
      info += '\n      ' + best.saves.map((s) => `${s.step}걸음 (${s.hero.x},${s.hero.y}) ${s.hero.d > 0 ? '→' : '←'} 칼${s.hero.swords} 열쇠${s.hero.keys}`).join(' | ');
    }
  }
  console.log(`${problems.length ? '실패' : '통과'}  ${i + 1}. ${level.title}  ${info}`);
  for (const p of problems) console.log(`      - ${p}`);
  if (problems.length) bad++;
});

console.log(bad ? `\n${bad}개 레벨에 문제가 있어요.` : '\n모든 레벨을 깰 수 있어요.');
process.exit(bad ? 1 : 0);
