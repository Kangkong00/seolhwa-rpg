// 궤적 물감 게임 안 시험(docs/spec/feedback_1104.md 3-1): ① 대장장이 「꾸미기」로 바르기(재료·저장·정보창) ② 물감마다 궤적 색·테두리·무늬·흩날림
// ③ 데미지는 그대로 ④ 다시 열어도 그대로 ⑤ 맵을 옮겨도 그대로. 그림 폴더를 주면 물감 7가지(없음 포함) × 방향 2를 paint.jpg 한 장으로(게임 시간 10배 느리게)
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/paintplay.mjs [그림 폴더] [무기 id]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { writeFileSync } from 'node:fs';

const [OUT, WEAPON = 'steel_hwando'] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 });
await ctx.addInitScript((WEAPON) => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'village', x: 690, y: 500, facing: 'down', progress: { level: 40, exp: 0 },
    equipment: { equipped: { weapon: WEAPON, outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, bag: [{ id: 'loot_fox_fur', n: 3 }, { id: 'loot_foxfire_bead', n: 1 }], coins: 0 } }));
}, WEAPON);
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ready = async () => {
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { window.__s = seolhwa.game.scene.getScene('map'); });
};
await page.goto('http://localhost:8123/?nolegend');
await ready();
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
// ① 대장장이에게 바르기
await page.evaluate(() => { const s = window.__s; const n = s.d.npcs.npcs.find((x) => x.id === 'blacksmith'); s.setNpcOpen(true); s.npcMenu.open(n); });
const btn = (t) => page.locator('#npc-panel button', { hasText: t });
await btn('꾸미기').click();
const list = await page.evaluate(() => [...document.querySelectorAll('#npc-panel .npc-row')].map((b) => [b.querySelector('.row-main span').textContent, b.disabled]));
ok('목록: 재료가 있는 여우불만 켜짐', list.length === 6 && list.filter(([, d]) => !d).map(([t]) => t).join() === '여우불 궤적', list.filter(([, d]) => !d).map(([t]) => t).join());
if (OUT) await page.screenshot({ path: `${OUT}/paint_menu.png` });
await btn('여우불 궤적').click();
await btn('바르기').click();
let st = await page.evaluate(() => { const s = window.__s; const sv = JSON.parse(localStorage.getItem('seolhwa-rpg:save:v1')).equipment; return { p: s.equip.weaponPaint, bag: s.equip.bag.map((e) => `${e.id}${e.n}`).join(), c: s.weaponDef.trailColor, saved: sv.weaponPaint }; });
ok('바름: 재료 줄고 궤적 색·저장', st.p === 'foxfire' && st.bag.startsWith('loot_fox_fur1,') && !st.bag.includes('foxfire_bead') && st.c === '#3f8dff' && st.saved === 'foxfire', JSON.stringify(st));
await btn('닫기').first().click();
await page.evaluate(() => { const s = window.__s; s.setBagOpen(true); });
await page.waitForTimeout(300);
await page.evaluate(async () => { const m = await import('/src/scenes/itemInfoView.js'); m.openItemInfo(window.__s, window.__s.equip.equipped.weapon, { type: 'slot', slot: 'weapon' }); });
const info = await page.evaluate(() => document.querySelector('.ii-box').textContent);
ok('정보창 "궤적: 여우불"', info.includes('궤적: 여우불'));
await page.evaluate(() => { window.__s.itemInfo.hide(); window.__s.setBagOpen(false); });
// ④ 다시 열기 ⑤ 맵 옮기기
await page.reload();
await ready();
ok('다시 열어도 그대로', (await page.evaluate(() => window.__s.weaponDef.trailColor)) === '#3f8dff');
await page.evaluate(async () => { const s = window.__s; const j = await s.d.fetchMap('dungeon_rat_1'); s.travel('dungeon_rat_1', { ...j.spawn, facing: 'down' }); });
await page.waitForFunction(() => window.__s.d.mapId === 'dungeon_rat_1' && window.__s.canSwing && window.__s.pos, null, { timeout: 20000 });
await page.waitForTimeout(900);
ok('맵을 옮겨도 그대로', (await page.evaluate(() => window.__s.weaponDef.trailColor)) === '#3f8dff');
// 벗어서 버렸다가 다시 주워 낌
await page.evaluate(() => { const s = window.__s; s.takeOff('weapon'); s.dropFromBag(s.equip.bag.at(-1).id, 1); const d = s.ground.list.at(-1); d.held = false; d.x = s.pos.x; d.y = s.pos.y; });
await page.waitForFunction((id) => window.__s.equip.bag.some((e) => e.id === id), WEAPON, { timeout: 15000 });
st = await page.evaluate(async (id) => { const s = window.__s; const i = s.equip.bag.findIndex((e) => e.id === id); const inBag = s.equip.bag[i].paint; s.equipFromBagIndex(i); await new Promise((r) => setTimeout(r, 300)); return [inBag, s.equip.weaponPaint, s.weaponDef.trailColor]; }, WEAPON);
ok('버렸다 주워 껴도 그대로', st.join() === 'foxfire,foxfire,#3f8dff', st.join());
// ② ③ 물감마다 휘두르기(시간 10배 느리게)
await page.evaluate(() => {
  const s = window.__s;
  s.spawner.update = () => ({ born: [], bites: [] });
  s.cfg.impact.crit.chance = 0;
  s.d.sfx.setMuted && s.d.sfx.setMuted(true);
  const u = s.update.bind(s);
  s.update = (t, d) => u(t, d * 0.1);
  s.tweens.timeScale = 0.1;
  s.time.timeScale = 0.1;
});
const paints = await page.evaluate(() => [null, ...window.__s.d.recipes.paints]);
const shots = [];
const labels = [];
const dmg = new Set();
for (const p of paints) for (const f of ['right', 'down']) {
  await page.evaluate(([id, f]) => {
    const s = window.__s;
    for (const m of [...s.spawner.monsters]) { s.monsterViews.get(m.id)?.destroy(); s.monsterViews.delete(m.id); }
    s.spawner.monsters = [];
    const m = s.spawner.spawn(0);
    Object.assign(m, { x: s.pos.x = 690, y: s.pos.y = 400, hp: 1e9, maxHp: 1e9, state: 'rest', timer: 1e9 });
    if (f === 'right') m.x += 34; else m.y += 26;
    s.addMonsterView(m);
    window.__m = m;
    s.equip.weaponPaint = id || '';
    s.setWeapon(s.equip.equipped.weapon);
    s.facing = f;
    s.swing = null;
    s.settle = null;
    s.attackCooldown = 0;
    s.startSwing();
  }, [p && p.id, f]);
  // 궤적이 다 그어지는 때(칼이 끝까지) 바로 뒤
  await page.waitForFunction(() => { const w = window.__s.swing; return !w || w.t > w.weapon.swingMs + 60; }, null, { timeout: 15000, polling: 30 });
  const r = await page.evaluate(() => { const s = window.__s; return { d: 1e9 - window.__m.hp, c: s.weaponDef.trailColor, e: s.weaponDef.trailEdge || null, k: s.weaponDef.fx.paintParticles || '', pat: s.weaponDef.trailPattern || null, trails: Object.keys(s.textures.list).filter((k) => k.startsWith('trail:')).length }; });
  dmg.add(r.d);
  if (p && f === 'right') ok(`${p.name}: 색·테두리·무늬·흩날림`, r.c === p.color && r.e === (p.edge || null) && r.k === (p.particles || '') && r.pat === (p.pattern || null), `${r.c} ${r.e || ''} ${r.k} ${r.pat || ''}`);
  if (OUT) { shots.push((await page.screenshot({ clip: { x: 422 - 65, y: 195 - 80, width: 130, height: 130 } })).toString('base64')); labels.push(`${p ? p.name : '없음'}`); }
  await page.evaluate(() => { const s = window.__s; s.tweens.timeScale = 20; });
  await page.waitForTimeout(500);
  await page.evaluate(() => { window.__s.tweens.timeScale = 0.1; });
}
ok('데미지는 물감과 상관없이 같음', dmg.size === 1 && [...dmg][0] > 0, [...dmg].join(','));
if (OUT) {
  const b64 = await page.evaluate(async ([list, labels]) => {
    const imgs = await Promise.all(list.map(async (b) => { const im = new Image(); im.src = `data:image/png;base64,${b}`; await im.decode(); return im; }));
    const { width: w, height: h } = imgs[0];
    const c = document.createElement('canvas');
    c.width = w * 7; c.height = h * 2;
    const g = c.getContext('2d');
    g.font = 'bold 26px sans-serif';
    g.fillStyle = '#ff0';
    imgs.forEach((im, i) => { const x = Math.floor(i / 2) * w; const y = (i % 2) * h; g.drawImage(im, x, y); g.fillText(labels[i], x + 8, y + 30); });
    return c.toDataURL('image/jpeg', 0.88).split(',')[1];
  }, [shots, labels]);
  writeFileSync(`${OUT}/paint.jpg`, Buffer.from(b64, 'base64'));
}
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
