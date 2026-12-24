// 맵 옮길 때 주인공 옷 그림을 다시 만들지 않는지(docs/spec/feedback_1110.md 4).
// ① 마을 ↔ 들쥐굴 6번: refreshLook 걸린 시간·새로 만든 옷 텍스처 수(같은 차림이면 0) ② 옷을 갈아입으면 새로 만들고 옛것은 지움
// ③ 갈아입은 뒤 맵을 옮겨도 그 옷 그대로 ④ 옷 텍스처가 쌓이지 않음(한 벌만)
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/travelspeed.mjs
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'village', x: 690, y: 500, facing: 'down', progress: { level: 40, exp: 0 },
    equipment: { equipped: { weapon: 'seven_star', outfit: 'outfit1_hotot', head: 'hood_mumyeong', arms: '', feet: '' }, bag: [], coins: 0 } }));
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:8123/?nolegend');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
await page.waitForTimeout(1500);
await page.evaluate(() => {
  const s = (window.__s = seolhwa.game.scene.getScene('map'));
  window.__look = [];
  window.__made = 0;
  const r = s.refreshLook.bind(s);
  s.refreshLook = async () => { const t = performance.now(); await r(); window.__look.push(Math.round(performance.now() - t)); };
  const add = s.textures.addCanvas.bind(s.textures);
  s.textures.addCanvas = (k, c) => { if (/^outfit/.test(k)) window.__made++; return add(k, c); };
  window.__state = () => ({
    sets: [...new Set(Object.keys(s.textures.list).filter((k) => /^outfit/.test(k)).map((k) => k.split('/')[0]))],
    shown: s.playerView.sprite.texture.key, weapon: s.playerView.weaponSprite.visible, canSwing: !!s.canSwing, map: s.d.mapId,
  });
});
const go = async (id) => {
  const n = await page.evaluate(() => window.__look.length);
  await page.evaluate(async (id) => { const s = window.__s; const j = await s.d.fetchMap(id); s.travel(id, { ...j.spawn, facing: 'down' }); }, id);
  await page.waitForFunction((n) => window.__look.length > n, n, { timeout: 30000 });
  await page.waitForTimeout(700);
};
const rows = [];
let bad = 0;
const ok = (name, cond, detail) => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
for (let i = 0; i < 6; i++) await go(i % 2 ? 'village' : 'dungeon_rat_1');
let r = await page.evaluate(() => ({ look: window.__look, made: window.__made, st: window.__state() }));
ok('같은 차림으로 6번 옮김: 새로 만든 옷 그림 0', r.made === 0, `새 텍스처 ${r.made}장, 걸린 시간 ${r.look.join('·')}ms`);
ok('옷 그림 한 벌·칼 쥠', r.st.sets.length === 1 && r.st.weapon && r.st.canSwing, `${r.st.sets.join(',')} · 칼 ${r.st.weapon}`);
const before = r.st.sets[0];
await page.evaluate(async () => { const s = window.__s; window.__made = 0; s.equip.equipped.outfit = 'outfit3_dopo'; await s.refreshLook(); });
r = await page.evaluate(() => ({ made: window.__made, st: window.__state() }));
ok('갈아입으면 새로 만들고 옛것 지움', r.made > 0 && r.st.sets.length === 1 && r.st.sets[0] !== before && r.st.shown.startsWith('outfit3_dopo'), `${before} → ${r.st.sets.join(',')} (${r.made}장)`);
await page.evaluate(async () => { const s = window.__s; s.equip.equipped.head = ''; window.__made = 0; await s.refreshLook(); });
r = await page.evaluate(() => ({ made: window.__made, st: window.__state() }));
ok('두건을 벗어도 새로 만듦', r.made > 0 && r.st.sets.length === 1, `${r.made}장`);
await page.evaluate(() => { window.__made = 0; });
await go('dungeon_rat_1');
r = await page.evaluate(() => ({ made: window.__made, st: window.__state() }));
ok('갈아입은 뒤 옮겨도 그 옷', r.made === 0 && r.st.shown.startsWith('outfit3_dopo') && r.st.weapon, `${r.st.map} ${r.st.shown}`);
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
