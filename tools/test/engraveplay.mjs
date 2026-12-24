// 무기 새김 게임 안 시험: 대장장이 「새기기」 → 장면 → 정보창 → 휘두르기(새긴 흩날림·맞힘) → 기운 맞춤(궤적 색) → 다시 열기
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/engraveplay.mjs [찍을 폴더]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const shots = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
page.setDefaultTimeout(6000);
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'dungeon_rat_1', x: 690, y: 400, facing: 'down', progress: { level: 40, exp: 0 }, skills: ['power_slash', 'thunder_cut'], skillSlots: ['power_slash', 'thunder_cut'],
    equipment: { equipped: { weapon: 'sain', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, coins: 100000, bag: [{ id: 'fox_fire', n: 1 }, { id: 'iron_ring_great', n: 1 }, { id: 'loot_wolf_hide', n: 40 }, { id: 'loot_bear_hide', n: 40 }, { id: 'loot_boar_hide', n: 40 }] } }));
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
const ready = async () => {
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 40000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__s = seolhwa.game.scene.getScene('map'); window.__s.spawner.update = () => ({ born: [], bites: [] }); });
};
await page.goto('http://localhost:8123/?nolegend');
await ready();
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const btn = (t) => page.locator('#npc-panel button', { hasText: t }).first();
const shot = (n) => (shots ? page.screenshot({ path: `${shots}/${n}.png` }) : null);
// 원하는 결과가 나오는 씨앗을 찾아 두고 한 번만 그 값으로
const useSeed = (sub, rate, kind) => page.evaluate(async ([sub, rate, kind]) => {
  const { rollEngrave } = await import('/src/core/engrave.js');
  const s = window.__s;
  let i = 1;
  for (; i < 1e5; i++) { const r = rollEngrave(i, rate, s.weaponDefs[sub], s.d.fusion.weapon); if (r.ok && r.rune.kind === kind && r.rune.adds.length) break; }
  const go = s.npcMenu.engraveGo;
  s.npcMenu.engraveGo = function f(a, b) { s.npcMenu.engraveGo = go; return go.call(s.npcMenu, a, b, i); };
}, [sub, rate, kind]);
await page.evaluate(() => { const s = window.__s; s.openNpc(s.d.npcs.npcs.find((n) => n.id === 'blacksmith')); });
await btn('새기기').click();
await shot('eng1');
const doOne = async (label, sub, rate, kind) => {
  await useSeed(sub, rate, kind);
  await btn(label).click();
  await page.locator('#npc-panel button', { hasText: /^새기기$/ }).click();
  await page.waitForTimeout(1900);
  await shot(`eng_${sub}`);
  await page.locator('#fusion-scene').click();
  await page.waitForFunction(() => !document.getElementById('fusion-scene'));
};
await doOne('여우불', 'fox_fire', 0.55, 'hit');
await doOne('환두대도', 'iron_ring_great', 0.45, 'energy');
const st = await page.evaluate(() => { const s = window.__s; return { n: document.querySelector('.npc-text').textContent, r: s.equip.weaponRunes.length, d: s.weaponDef.damage, hits: s.weaponDef.fx.runeHits.join(), bag: s.equip.bag.filter((e) => s.weaponDefs[e.id]).length }; });
ok('두 번 새김', st.r === 2 && st.hits === 'foxfire' && st.bag === 0 && st.d >= 500, st.n.split('\n')[0]);
await btn('닫기').click();
await page.evaluate(() => { const s = window.__s; s.setBagOpen(true); });
await page.locator('[data-slot="weapon"]').first().click();
await page.waitForTimeout(200);
await shot('eng3');
const body = await page.evaluate(() => document.body.innerText);
ok('장비 칸 ◆2·정보창 새김', body.includes('◆2') && body.includes('새김: 여우불 맞힘') && body.includes('깃든 사인검'));
await page.evaluate(() => { window.__s.itemInfo.hide(); window.__s.setBagOpen(false); });
// 평타·무예
const swing = await page.evaluate(() => {
  const s = window.__s;
  const zi = s.map.spawnZones.push({ monster: 'dog', count: 0, respawnMs: 1e9, x: 0, y: 0, w: s.map.width, h: s.map.height }) - 1;
  s.spawner.timers.push(0);
  const m = window.m = s.spawner.spawn(zi);
  s.facing = 'right'; m.x = s.pos.x + 28; m.y = s.pos.y; m.hp = m.maxHp = 1e8; m.state = 'rest'; m.timer = 1e9;
  s.addMonsterView(m);
  s.startSwing();
  return true;
});
await page.waitForFunction(() => !window.__s.swing);
const hit1 = await page.evaluate(() => window.m.maxHp - window.m.hp);
await page.evaluate(() => { const s = window.__s; window.m.x = s.pos.x + 28; window.m.y = s.pos.y; s.attackCooldown = 0; s.useSkill('thunder_cut'); window.res = s.resonance; });
const res = await page.evaluate(() => window.res && window.res.join());
await page.waitForTimeout(300);
await page.waitForFunction(() => !window.__s.act);
await page.waitForTimeout(100);
const after = await page.evaluate(() => { const s = window.__s; s.useSkill('power_slash'); const r = s.resonance; return { r, sain: s.resonance === null }; });
ok('휘두르기로 맞음', swing && hit1 >= 500, String(hit1));
ok('기운 맞춤: 벼락 새긴 칼 + 뇌전참만', res === '#dbeaff,#6fa8ff' && after.r === null, `${res} / ${after.r}`);
await page.evaluate(() => window.__s.save());
await page.reload();
await ready();
const re = await page.evaluate(() => ({ r: window.__s.equip.weaponRunes.length, d: window.__s.weaponDef.damage }));
ok('다시 열어도 그대로', re.r === 2 && re.d === st.d, `공격력 ${re.d}`);
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
