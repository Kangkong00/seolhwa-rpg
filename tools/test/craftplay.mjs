// 약·음식 만들기 게임 안 시험(docs/spec/feedback_1104.md 3-2): 약방·주모 「만들기」 → 먹기 → 받는 데미지·걸음·상태 표시 → 끝남
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/craftplay.mjs [그림 폴더]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const OUT = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2 })).newPage();
await page.addInitScript(() => localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'village', x: 690, y: 500, facing: 'down', progress: { level: 20, exp: 0 },
  equipment: { equipped: { weapon: 'steel_hwando', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, coins: 35,
    bag: [['loot_rat_whisker', 9], ['loot_snake_skin', 9], ['loot_dog_tooth', 2], ['loot_honey', 2], ['loot_boar_meat', 2], ['loot_rice', 6]].map(([id, n]) => ({ id, n })) } })));
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:8123/?nolegend');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
await page.waitForTimeout(1000);
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const btn = (t) => page.locator('#npc-panel button', { hasText: t });
const bag = () => page.evaluate(() => { const s = (window.__s = seolhwa.game.scene.getScene('map')); return { coins: s.equip.coins, ...Object.fromEntries(s.equip.bag.map((e) => [e.id, e.n])) }; });
const visit = async (id) => {
  await page.evaluate((id) => { const s = seolhwa.game.scene.getScene('map'); s.setNpcOpen(true); s.npcMenu.open(s.d.npcs.npcs.find((n) => n.id === id)); }, id);
  await btn('만들기').click();
  return page.evaluate(() => [...document.querySelectorAll('#npc-panel .npc-row')].map((b) => `${b.querySelector('.row-main span').textContent}${b.disabled ? '×' : ''}`).join(' · '));
};
let l = await visit('yakbang');
ok('약방 목록(황모가 없어 부적만 꺼짐)', l === '탕약 ×2 · 귀환 부적 ×3× · 보혈탕 ×1', l);
if (OUT) await page.screenshot({ path: `${OUT}/craft.png` });
await btn('탕약 ×2').click();
await btn('모두').click(); // 엽전 35푼 → 3번
await btn('개 만들기').click();
let b = await bag();
ok('탕약: 엽전만큼 3번 = 6개', b.med_tangyak === 6 && b.coins === 5 && b.loot_rat_whisker === 3 && b.loot_snake_skin === 6, JSON.stringify(b));
await btn('보혈탕').click();
await btn('개 만들기').click();
l = await visit('jumo');
ok('주모 목록(쥐고기가 없어 주먹밥만 꺼짐)', l === '주먹밥 ×3× · 탁주 ×1 · 멧돼지 산적 ×1', l);
for (const t of ['멧돼지 산적', '탁주']) { await btn(t).click(); await btn('개 만들기').click(); }
b = await bag();
ok('보혈탕·산적·탁주 1개씩, 재료 0', b.med_bohyeol === 1 && b.food_sanjeok === 1 && b.drink_takju === 1 && !b.loot_honey && !b.loot_rice, JSON.stringify(b));
await btn('닫기').first().click();
// 먹기 앞뒤: 받는 데미지·걸음
const r = await page.evaluate(async () => {
  const s = window.__s;
  const bite = () => { s.player.hp = s.player.maxHp; const h = s.player.hp; s.onBitten({ monster: null, damage: 100, dir: 'left' }); return h - s.player.hp; };
  const eat = (id) => s.useBagItem(s.equip.bag.findIndex((e) => e.id === id));
  const o = { d0: bite(), v0: s.stats().speedMul };
  s.player.hp = 1;
  eat('med_bohyeol');
  o.heal = s.player.hp - 1;
  o.want = Math.round(s.player.maxHp * 0.6);
  o.d1 = bite();
  eat('food_sanjeok');
  eat('drink_takju');
  o.v1 = s.stats().speedMul;
  await new Promise((r) => setTimeout(r, 500));
  o.bar = Math.round(document.querySelector('.st-hp').getBoundingClientRect().width);
  o.icons = document.querySelectorAll('.st-buff > span').length;
  return o;
});
if (OUT) await page.screenshot({ path: `${OUT}/craft_buff.png` });
ok('보혈탕: 60% 회복·받는 데미지 −20%', r.heal === r.want && Math.abs(r.d1 / r.d0 - 0.8) < 0.02, `회복 ${r.heal}, 데미지 ${r.d0} → ${r.d1}`);
ok('산적: 걸음 +10%, 상태 표시 3개·체력바 안 밀림', Math.abs(r.v1 - r.v0 - 0.1) < 1e-9 && r.icons === 3 && r.bar > 120, `체력바 ${r.bar}px, ${r.v0} → ${r.v1.toFixed(2)}, 표시 ${r.icons}`);
const e = await page.evaluate(async () => { const s = window.__s; for (const x of Object.values(s.d.useState.effects)) x.left = 1; await new Promise((r) => setTimeout(r, 600)); return [s.stats().speedMul, document.querySelectorAll('.st-buff > span').length]; });
ok('끝나면 돌아오고 술만 남음', e[0] === r.v0 && e[1] === 1, e.join());
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
