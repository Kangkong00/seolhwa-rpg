// 능력치 숙련·수련 나무 시험(docs/spec/mastery_fusion.md, secrets.md 3): 규칙 + 게임 안(평타·맞기·걷기·나무·저장)
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/training.mjs
import { readFileSync } from 'node:fs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { normalizeTraining, addTraining, addTreeSwing, trainingBonus, trainProgress } from '../../src/core/training.js';

const cfg = JSON.parse(readFileSync(new URL('../../data/fusion.json', import.meta.url))).training;
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const near = (a, b) => Math.abs(a - b) < 1e-9;
{
  const t = normalizeTraining({ hp: NaN, power: -3, guard: 'x' });
  ok('빈 저장·망가진 저장', Object.values(t).every((v) => v === 0) && Object.values(trainingBonus(t, cfg)).every((v) => v === 0));
  let up = 0;
  for (let i = 0; i < 150; i++) up = addTraining(t, 'power', 1, cfg) || up;
  ok('힘 150번에 2등급', up === 2 && near(trainingBonus(t, cfg).attackMul, 0.015) && trainProgress(t, 'power', cfg).need === 300);
  for (const k of ['hp', 'power', 'guard', 'walk']) addTraining(t, k, 1e7, cfg);
  const b = trainingBonus(t, cfg);
  ok('10등급 상한 +18·13.5·13.5·4.5%', near(b.maxHpMul, 0.18) && near(b.attackMul, 0.135) && near(b.damageCut, 0.135) && near(b.speed, 0.045));
  const steps = [];
  for (let i = 0; i < 10001; i++) { const s = addTreeSwing(t, cfg); if (s) steps.push(`${t.tree}:${s}`); }
  ok('수련 나무 1000·3000·10000번', steps.join() === '1000:1,3000:2,10000:3' && trainingBonus(t, cfg).attackFlat === 20);
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
page.setDefaultTimeout(8000);
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'village', x: 440, y: 745, facing: 'down', progress: { level: 10, exp: 0 }, training: { hp: 29.99, power: 149, guard: 99, walk: 4999, tree: 999 },
    equipment: { equipped: { weapon: 'iron_hwando', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, coins: 0, bag: [] } }));
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ready = async () => {
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 40000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.__s = seolhwa.game.scene.getScene('map'); });
};
await page.goto('http://localhost:8123/?nolegend');
await ready();
const st = () => page.evaluate(() => { const s = window.__s; const x = s.stats(); return { atk: x.attack, max: s.player.maxHp, sp: x.speedMul, cut: x.damageTakenMul, t: { ...s.d.training }, sec: s.d.secretsFound.join(), near: Math.hypot(s.pos.x - 440, s.pos.y - 700) }; });
const a = await st();
await page.evaluate(() => { window.__s.attackCooldown = 0; window.__s.attackWithAssist(); });
const b = await st();
ok('서낭나무 앞 1000번째 휘두르기 → 공격력 +5', b.atk === a.atk + 5 && b.sec.includes('tree_training'), `${a.atk} → ${b.atk}, 거리 ${a.near.toFixed(0)}`);
await page.evaluate(() => {
  const s = window.__s;
  const zi = s.map.spawnZones.push({ monster: 'weasel', count: 0, respawnMs: 1e9, x: 0, y: 0, w: 1376, h: 768 }) - 1;
  s.spawner.timers.push(0);
  const m = s.spawner.spawn(zi);
  m.x = s.pos.x + 20; m.y = s.pos.y; m.hp = m.maxHp = 1e8; m.state = 'rest'; m.timer = 1e9;
  s.addMonsterView(m);
  s.impactHit(m, 'right', 10, { quiet: true });
  s.onBitten({ monster: m, damage: 30, dir: 'left' });
  s.train('walk', 1);
});
const c = await st();
ok('평타·맞기·걷기로 2등급씩', c.max > b.max && c.cut < b.cut && c.sp > b.sp && c.atk > b.atk, `체력 ${b.max}→${c.max}, 공격 ${b.atk}→${c.atk}, 받는 데미지 ×${c.cut}, 걸음 ×${c.sp}`);
await page.evaluate(() => window.__s.setBagOpen(true));
const txt = await page.evaluate(() => document.body.innerText.match(/수련 체력.*/)?.[0]);
ok('장비창 한 줄', txt === '수련 체력 2 · 힘 2 · 방어 2 · 걸음 2', txt);
if (process.argv[2]) await page.screenshot({ path: `${process.argv[2]}/train.png` });
await page.evaluate(() => { window.__s.setBagOpen(false); window.__s.save(); });
await page.reload();
await ready();
const d = await st();
ok('다시 열어도 그대로', d.max === c.max && d.atk === c.atk && d.t.tree === 1000);
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
