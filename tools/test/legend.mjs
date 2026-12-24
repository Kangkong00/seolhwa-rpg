// 첫 화면 전설 시험: 새 게임(전설 → 이름 → 서낭나무 앞), 두 번째는 안 나옴, 던전에서 저장한 사람(멈춤·자리 그대로), 돌 얹기로 다시.
// 쓰는 법: python3 -m http.server 8123 을 켠 뒤 node tools/test/legend.mjs [사진 폴더]
import { readFileSync } from 'node:fs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const out = process.argv[2];
const cfg = JSON.parse(readFileSync('data/legend.json', 'utf8'));
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let bad = 0;
const ok = (c, m) => { console.log(c ? '좋음' : '틀림', m); if (!c) bad += 1; };
async function open(save) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  if (save) await ctx.addInitScript((s) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify(s));
  }, save);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok(false, `오류 ${e.message}`));
  await page.goto('http://localhost:8123/');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
  return page;
}
const st = (page) => page.evaluate(() => {
  const s = seolhwa.game.scene.getScene('map');
  return { map: s.d.mapId, x: s.pos.x, y: s.pos.y, paused: s.scene.isPaused(), hp: s.hp, legend: !!document.querySelector('#legend:not(.leave)'), npc: s.npcPanel.open };
});

{ // 1. 새 게임
  const page = await open(null);
  let s = await st(page);
  ok(s.legend && s.paused, '새 게임: 전설이 뜨고 게임은 멈춤');
  ok(await page.evaluate(async (t) => (await document.fonts.load('30px LegendBrush', t)).length > 0, cfg.title), '붓글씨 글꼴 받음');
  for (let i = 0; i < cfg.pages.length; i++) {
    const shown = await page.evaluate(() => [...document.querySelectorAll('#legend p')].map((p) => p.textContent));
    ok(shown.join('|') === cfg.pages[i].lines.join('|').replace(/[[\]]/g, ''), `${i + 1}장 글`);
    await page.waitForFunction(() => document.querySelector('#legend').classList.contains('full'), null, { timeout: 20000 });
    await page.waitForTimeout(out ? 1500 : 100);
    const fit = await page.evaluate(() => {
      const h = document.querySelector('.lg-hint').getBoundingClientRect();
      return [...document.querySelectorAll('#legend p')].every((p) => p.getBoundingClientRect().bottom <= h.top + 1);
    });
    ok(fit, `${i + 1}장 글이 안내 글과 겹치지 않음`);
    if (out) await page.screenshot({ path: `${out}/legend_${i + 1}.png` });
    await page.touchscreen.tap(420, 200);
    await page.waitForTimeout(100);
  }
  ok(await page.evaluate((t) => document.querySelector('#legend h1')?.textContent === t, cfg.title), '마지막에 게임 이름');
  if (out) { await page.waitForTimeout(1700); await page.screenshot({ path: `${out}/legend_title.png` }); }
  await page.waitForFunction(() => !document.getElementById('legend'), null, { timeout: 20000 });
  s = await st(page);
  ok(!s.paused && s.map === 'village' && Math.hypot(s.x - cfg.start.x, s.y - cfg.start.y) < 30, `서낭나무 앞에서 시작 (${Math.round(s.x)}, ${Math.round(s.y)})`);
  if (out) await page.screenshot({ path: `${out}/legend_start.png` });
  // 돌 얹기로 다시
  await page.evaluate(() => { const m = seolhwa.game.scene.getScene('map'); m.openNpc(m.npcViews.find((v) => v.npc.id === 'shrine').npc); });
  await page.getByText('돌 얹기', { exact: true }).tap();
  ok((await st(page)).legend, '돌 얹기로 다시 봄');
  await page.locator('.lg-skip').tap();
  s = await st(page);
  ok(!s.legend && !s.paused, '건너뛰기');
  // 새로고침하면 안 나옴
  await page.reload();
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
  ok(!(await st(page)).legend, '두 번째 켤 때는 안 나옴');
  await page.close();
}
{ // 2. 던전에서 저장한 사람: 자리 그대로, 전설 동안 멈춤, 키로 넘기기
  const page = await open({ version: 1, map: 'dungeon_rat_1', x: 690, y: 420, facing: 'down', progress: { level: 3, exp: 0 } });
  const a = await st(page);
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(1200);
  await page.keyboard.up('ArrowRight');
  const b = await st(page);
  ok(a.legend && b.paused && a.x === b.x && a.map === 'dungeon_rat_1', '던전 저장: 전설 동안 안 움직임');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  const c = await st(page);
  ok(!c.paused && c.map === 'dungeon_rat_1', 'Esc로 건너뛰고 그 자리에서 이어짐');
}
await browser.close();
console.log(bad ? `틀림 ${bad}건` : '전설 0건 틀림');
process.exit(bad ? 1 : 0);
