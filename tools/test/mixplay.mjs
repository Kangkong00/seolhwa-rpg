// 숨은 조합 게임 안 시험(docs/spec/secrets.md): 약방에서 틀리게·맞게 섞기 → 경옥고 먹기(최대 체력 +20, 산삼과 따로) → 찾은 목록 → 다시 열기
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/mixplay.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'village', x: 690, y: 500, facing: 'down', progress: { level: 20, exp: 0 },
    equipment: { equipped: { weapon: 'steel_hwando', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, coins: 0, bag: [{ id: 'loot_honey', n: 4 }, { id: 'med_sansam', n: 3 }, { id: 'loot_rice', n: 1 }] } }));
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ready = async () => {
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
  await page.waitForTimeout(800);
  await page.evaluate(() => { window.__s = seolhwa.game.scene.getScene('map'); });
};
await page.goto('http://localhost:8123/?nolegend');
await ready();
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const btn = (t) => page.locator('#npc-panel button', { hasText: t }).first();
const text = () => page.evaluate(() => document.querySelector('.npc-text').textContent);
const st = () => page.evaluate(() => ({ b: Object.fromEntries(window.__s.equip.bag.map((e) => [e.id, e.n])), max: window.__s.player.maxHp, f: window.__s.d.secretsFound.join() }));
await page.evaluate(() => { const s = window.__s; s.setNpcOpen(true); s.npcMenu.open(s.d.npcs.npcs.find((n) => n.id === 'yakbang')); });
await btn('섞어 보기').click();
await btn('꿀단지').click();
await btn('쌀 한 줌').click();
let a = await st();
ok('틀리면 그대로 돌려줌', (await text()).includes('아무 일도') && a.b.loot_honey === 4 && a.b.loot_rice === 1 && !a.f);
await btn('꿀단지').click();
await btn('산삼').click();
a = await st();
ok('맞히면 경옥고·찾은 비밀', (await text()).includes('경옥고') && a.b.med_gyeongok === 1 && a.b.loot_honey === 2 && a.b.med_sansam === 2 && a.f === 'mix_gyeongok', await text());
await btn('경옥고').click(); // 찾은 뒤에는 목록에서 바로
a = await st();
ok('찾은 뒤에는 목록에서 바로', a.b.med_gyeongok === 2 && !a.b.loot_honey);
await btn('닫기').click();
const r = await page.evaluate(() => {
  const s = window.__s;
  const eat = (id) => { s.d.useState.groups = {}; const m = s.player.maxHp; s.useBagItem(s.equip.bag.findIndex((e) => e.id === id)); return s.player.maxHp - m; };
  return [eat('med_gyeongok'), eat('med_sansam'), eat('med_gyeongok')];
});
ok('경옥고 +20, 산삼 +40 그대로', r.join() === '20,40,20', r.join());
a = await st();
await page.evaluate(() => window.__s.save());
await page.reload();
await ready();
const b = await st();
ok('다시 열어도 그대로', b.max === a.max && b.f.includes('mix_gyeongok'), `${a.max} → ${b.max}`);
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
