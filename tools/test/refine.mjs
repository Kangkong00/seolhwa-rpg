// 신발·토시 다듬기 규칙 시험(docs/spec/feedback_1104.md 3-3) — 브라우저 없이. 값·재료·상한, 장비를 따라감(끼고 벗기·저장·버리기), 꿀단지 나오는 곳
// 쓰는 법: node tools/test/refine.mjs
import { readFileSync } from 'node:fs';
import { createEquipment, addItem, equipFromBag, unequip, removeItem, countItem } from '../../src/core/equipment.js';
import { refine, canRefine, refinePrice, refinedStats } from '../../src/core/refine.js';
import { totalStats } from '../../src/core/stats.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}.json`, import.meta.url)));
const items = read('items').items;
const defs = Object.fromEntries(items.map((d) => [d.id, d]));
const cfg = read('recipes').refine;
const levels = read('economy').levels;
const drops = read('monsters').monsters.flatMap((m) => (m.drops || []).map((d) => ({ m: m.id, ...d })));
const start = { equipped: { weapon: '', outfit: 'outfit1_hotot', head: '', arms: 'toshi_mumyeong', feet: 'shoes_mituri', wrist: '' }, bag: [], coins: 100000 };
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const near = (a, b) => Math.abs(a - b) < 1e-9;
const reload = (s) => createEquipment(defs, start, JSON.parse(JSON.stringify(s)));

const gear = items.filter((d) => d.slot === 'arms' || d.slot === 'feet');
ok('신발·토시 모두: 드는 가죽이 있고 몬스터가 떨어뜨림', gear.length === 14 && gear.every((d) => [0, 1, 2].every((p) => { const r = refinePrice(d, p, cfg); const id = Object.keys(r.items)[0]; return defs[id] && r.coins > 0 && drops.some((x) => x.item === id); })), gear.filter((d) => d.slot === 'arms').map((d) => `${d.name}:${defs[Object.keys(refinePrice(d, 0, cfg).items)[0]].name}`).join(' '));
let s = createEquipment(defs, start);
ok('재료가 없으면 그대로', !refine(s, defs, 'feet', cfg).ok && s.coins === 100000 && !s.plus.feet, canRefine(s, defs, 'feet', cfg).reasons.join());
addItem(s, defs, 'loot_snake_skin', 13);
const speeds = [];
for (let i = 0; i < 4; i++) { refine(s, defs, 'feet', cfg); speeds.push(refinedStats(defs.shoes_mituri, s.plus.feet, cfg).speed); }
ok('+3에서 멈춤, 가죽 2+4+6·엽전 25+50+75', s.plus.feet === 3 && countItem(s, 'loot_snake_skin') === 1 && s.coins === 100000 - 150, speeds.join(' → '));
const st = (e) => totalStats(e.equipped, defs, {}, 10, 20, levels, null, false, 1, { plus: e.plus, cfg });
s.plus.arms = 2;
ok('능력치: 걸음 0.08 ×1.15, 방어력 10 ×1.1만 오름', near(st(s).speedMul, 1.092) && near(st(s).defense, st({ ...s, plus: {} }).defense + 1));
ok('저장 → 불러오기', reload(s).plus.feet === 3 && reload(s).plus.arms === 2);
addItem(s, defs, 'shoes_leather', 1);
equipFromBag(s, defs, s.bag.findIndex((e) => e.id === 'shoes_leather'));
ok('새 신발은 +0, 앞 신발에 +3이 남음(저장 뒤에도)', !s.plus.feet && reload(s).bag.find((e) => e.id === 'shoes_mituri').plus === 3);
equipFromBag(s, defs, s.bag.findIndex((e) => e.id === 'shoes_mituri'));
unequip(s, 'feet');
ok('다시 꼈다 벗어도 +3', s.bag.at(-1).plus === 3 && !s.plus.feet && !canRefine(s, defs, 'feet', cfg).ok);
addItem(s, defs, 'shoes_mituri', 1);
removeItem(s, 'shoes_mituri', 1);
ok('같은 신발 둘이면 안 다듬은 것부터 나감', s.bag.filter((e) => e.id === 'shoes_mituri').map((e) => e.plus).join() === '3');
const marks = [];
removeItem(s, 'shoes_mituri', 1, marks);
addItem(s, defs, 'shoes_mituri', 1, marks);
ok('버렸다 주워도 +3', s.bag.at(-1).plus === 3);
const old = createEquipment(defs, start, { equipped: start.equipped, bag: ['shoes_leather'], coins: 1, plus: { feet: 'x' } });
ok('옛 저장·엉뚱한 값', !old.plus.feet && !('plus' in old.bag[0]));
const honey = drops.filter((d) => d.item === 'loot_honey');
ok('꿀단지: 너구리·멧돼지·곰·흑웅', honey.map((d) => d.m).join() === 'raccoon,boar,bear,bear_boss', honey.map((d) => `${d.m} ${d.chance * 100}%`).join(' '));
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}\n${bad ? `문제 ${bad}개` : '문제 없음'}`);
process.exitCode = bad ? 1 : 0;
