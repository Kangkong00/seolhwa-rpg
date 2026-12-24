// 약·음식 만들기 규칙 시험(docs/spec/feedback_1104.md 3-2) — 브라우저 없이. 조합법 6, 모자랄 때, 되팔이로 엽전이 늘지 않는지, 먹은 덤
// 쓰는 법: node tools/test/craft.mjs
import { readFileSync } from 'node:fs';
import { createEquipment, addItem, countItem } from '../../src/core/equipment.js';
import { craft, maxCraft } from '../../src/core/craft.js';
import { shopBuysItem } from '../../src/core/shop.js';
import { createUseState, tickUse, canUse, applyUse, withEffects, onDeath } from '../../src/core/consumables.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}.json`, import.meta.url)));
const defs = Object.fromEntries(read('items').items.map((d) => [d.id, d]));
const { crafts } = read('recipes');
const npcs = read('npcs').npcs;
const start = { equipped: { weapon: '', outfit: 'outfit1_hotot', head: '', arms: '', feet: '', wrist: '' }, bag: [], coins: 100 };
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
ok('조합법 6: 물건·만드는 사람이 모두 있음', crafts.length === 6 && crafts.every((r) => defs[r.gives] && Object.keys(r.items).every((id) => defs[id]) && npcs.find((n) => n.id === r.npc).menu.includes('craft')));
for (const r of crafts) {
  const s = createEquipment(defs, start);
  for (const [id, n] of Object.entries(r.items)) addItem(s, defs, id, n * 2 - 1);
  const one = maxCraft(s, r);
  const no = craft(s, defs, r, 5);
  const intact = Object.entries(r.items).every(([id, n]) => countItem(s, id) === n * 2 - 1) && s.coins === 100;
  // 재료가 1개짜리면 2×1−1 = 1개라 한 번뿐
  const c = craft(s, defs, r, 1);
  const left = Object.entries(r.items).every(([id, n]) => countItem(s, id) === n - 1);
  ok(`${defs[r.gives].name} ×${r.n}`, one === 1 && !no.ok && intact && c.ok && countItem(s, r.gives) === r.n && left && s.coins === 100 - (r.coins || 0), no.reason);
}
// 되팔이: 결과를 사 주는 가게가 있으면 그 값이 재료 값보다 비싸면 안 됨
const resale = crafts.filter((r) => npcs.some((n) => shopBuysItem(n.shop, r.gives, defs[r.gives])) && (defs[r.gives].sellPrice || 0) * r.n > (r.coins || 0) + Object.entries(r.items).reduce((a, [id, n]) => a + (defs[id].sellPrice || 0) * n, 0));
ok('만들어 되팔아 엽전이 늘지 않음', !resale.length, resale.map((r) => r.id).join());
// 먹은 덤
const us = createUseState();
const base = { damageTakenMul: 0.9, speedMul: 1.1 };
const bo = defs.med_bohyeol;
const sj = defs.food_sanjeok;
const full = { level: 1, hp: 1000, maxHp: 1000 };
ok('체력이 가득해도 덤 때문에 먹을 수 있음(탕약은 안 됨)', canUse(us, bo, full).ok && canUse(us, sj, full).ok && !canUse(us, defs.med_tangyak, full).ok);
const h1 = applyUse(us, bo, { maxHp: 1000 }).heal;
const h2 = applyUse(us, sj, { maxHp: 1000 }).heal;
let st = withEffects(us, base);
ok('보혈탕 60%·받는 데미지 ×0.8, 산적 40%·걸음 +0.1', h1 === 600 && h2 === 400 && Math.abs(st.damageTakenMul - 0.72) < 1e-9 && Math.abs(st.speedMul - 1.2) < 1e-9);
ok('탕약과 같은 묶음이라 기다림', !canUse(us, defs.med_tangyak, { ...full, hp: 1 }).ok && !canUse(us, defs.food_riceball, { ...full, hp: 1 }).ok);
applyUse(us, defs.drink_takju, {});
tickUse(us, 9999);
const a = withEffects(us, base).damageTakenMul;
tickUse(us, 2);
st = withEffects(us, base);
ok('보혈탕 10초 뒤 끝, 산적·술은 남음', a < 0.9 && st.damageTakenMul === 0.9 && st.speedMul > 1.1 && !!us.drink);
tickUse(us, 20000);
ok('산적 30초 뒤 끝', withEffects(us, base).speedMul === 1.1);
applyUse(us, bo, { maxHp: 1000 });
onDeath(us);
ok('쓰러지면 덤도 사라짐', withEffects(us, base).damageTakenMul === 0.9 && !us.drink);
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}\n${bad ? `문제 ${bad}개` : '문제 없음'}`);
process.exitCode = bad ? 1 : 0;
