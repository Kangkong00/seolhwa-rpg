// 신발·토시 다듬기 게임 안 시험(docs/spec/feedback_1104.md 3-3): 갖바치·포목점에서 다듬기 → 능력치·가방 이름·정보창 → 버렸다 줍기 → 다시 열기
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/refineplay.mjs [그림 폴더]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const OUT = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'village', x: 690, y: 500, facing: 'down', progress: { level: 40, exp: 0 },
    equipment: { equipped: { weapon: 'steel_hwando', outfit: 'outfit1_hotot', head: '', arms: 'toshi_leather', feet: 'shoes_unhye' }, coins: 9000, bag: [{ id: 'loot_bear_hide', n: 6 }, { id: 'loot_snake_skin', n: 2 }] } }));
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ready = async () => {
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__s = seolhwa.game.scene.getScene('map'); });
};
await page.goto('http://localhost:8123/?nolegend');
await ready();
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const btn = (t) => page.locator('#npc-panel button', { hasText: t });
const visit = async (id) => {
  await page.evaluate((id) => { const s = window.__s; s.setNpcOpen(true); s.npcMenu.open(s.d.npcs.npcs.find((n) => n.id === id)); }, id);
  await btn('다듬기').click();
};
const row = () => page.evaluate(() => { const b = document.querySelector('#npc-panel .npc-row'); return b ? `${b.querySelector('.row-main').innerText.replace(/\n/g, ' | ')}${b.disabled ? ' ×' : ''}` : '없음'; });
const v0 = await page.evaluate(() => window.__s.stats().speedMul);
await visit('gatbachi');
const r1 = await row();
await btn('운혜').click();
const r2 = await row();
if (OUT) await page.screenshot({ path: `${OUT}/refine.png` });
await btn('운혜').click();
const r3 = await row();
ok('갖바치: 운혜 +2까지(가죽 6장), 다음은 모자라 꺼짐', r1.includes('운혜 → +1') && r2.includes('운혜 +1 → +2') && r3.includes('곰 가죽 0/6') && r3.endsWith('×'), `${r1} ⇒ ${r3}`);
await visit('clothshop');
await btn('가죽 토시').click();
const st = await page.evaluate(() => ({ sp: window.__s.stats().speedMul, df: window.__s.stats().defense, c: window.__s.equip.coins, p: JSON.stringify(window.__s.equip.plus) }));
ok('걸음 +18% → +23.4%, 토시 +1, 엽전 500+1000+25', Math.abs(st.sp - v0 - 0.054) < 1e-9 && st.c === 9000 - 1525 && st.p === '{"feet":2,"arms":1}', JSON.stringify(st));
await btn('닫기').first().click();
await page.evaluate(() => window.__s.setBagOpen(true));
await page.waitForTimeout(300);
await page.locator('[data-slot="feet"]').first().click();
const info = await page.evaluate(() => document.querySelector('.ii-box').innerText.replace(/\n/g, ' '));
const names = await page.evaluate(() => document.querySelector('[data-slot="feet"]').innerText);
if (OUT) await page.screenshot({ path: `${OUT}/refine_info.png` });
ok('장비창 "운혜 +2"·정보창', names.includes('운혜 +2') && info.includes('다듬기 +2') && info.includes('걸음 +23.4%'), info.slice(0, 60));
await page.evaluate(() => { const s = window.__s; s.itemInfo.hide(); s.takeOff('feet'); s.dropFromBag('shoes_unhye', 1); s.setBagOpen(false); const d = s.ground.list.at(-1); d.held = false; d.x = s.pos.x; d.y = s.pos.y; });
await page.waitForFunction(() => window.__s.equip.bag.some((e) => e.id === 'shoes_unhye'), null, { timeout: 15000 });
await page.evaluate(() => { const s = window.__s; s.equipFromBagIndex(s.equip.bag.findIndex((e) => e.id === 'shoes_unhye')); s.save(); });
await page.reload();
await ready();
const p = await page.evaluate(() => JSON.stringify(window.__s.equip.plus));
ok('버렸다 줍고 다시 열어도 그대로', JSON.parse(p).feet === 2 && JSON.parse(p).arms === 1, p);
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
