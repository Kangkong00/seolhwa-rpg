// 궤적 물감 규칙 시험(docs/spec/feedback_1104.md 3-1) — 브라우저 없이. 재료·덮어쓰기, 칼 한 자루에 붙어 다니기(벗기·끼기·저장·버리기), 능력치 그대로
// 쓰는 법: node tools/test/paint.mjs
import { readFileSync } from 'node:fs';
import { createEquipment, addItem, equipFromBag, unequip, countItem, removeItem } from '../../src/core/equipment.js';
import { canPaint, applyPaint, clearPaint, paintedWeapon } from '../../src/core/paint.js';
import { sellToShop } from '../../src/core/shop.js';

const read = (p) => JSON.parse(readFileSync(new URL(`../../data/${p}.json`, import.meta.url)));
const items = read('items').items;
const defs = Object.fromEntries(items.map((d) => [d.id, d]));
const { paints } = read('recipes');
const P = Object.fromEntries(paints.map((p) => [p.id, p]));
const weapons = read('weapons').weapons;
const npcs = read('npcs').npcs;
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const start = { equipped: { weapon: 'wood_pine', outfit: 'outfit1_hotot', head: '', arms: '', feet: '', wrist: '' }, bag: [], coins: 100 };
const fresh = () => createEquipment(defs, start);
const give = (s, p) => { for (const [id, n] of Object.entries(p.items)) addItem(s, defs, id, n); };

ok('물감 6개, 재료가 모두 있는 물건', paints.length === 6 && paints.every((p) => Object.keys(p.items).every((id) => defs[id] && defs[id].stack)), paints.map((p) => p.name).join('·'));
ok('대장장이 「꾸미기」', npcs.find((n) => n.id === 'blacksmith').menu.includes('paint'));
let s = fresh();
addItem(s, defs, 'loot_snake_fang', 1);
let r = applyPaint(s, defs, P.ink);
ok('모자라면 안 바르고 재료 그대로', !r.ok && s.weaponPaint === '' && countItem(s, 'loot_snake_fang') === 1, r.reasons.join(', '));
give(s, P.ink); give(s, P.maple);
r = applyPaint(s, defs, P.ink);
ok('바르면 재료만큼 줄어듦', r.ok && s.weaponPaint === 'ink' && countItem(s, 'loot_snake_fang') === 1 && countItem(s, 'loot_serpent_scale') === 0 && s.coins === 100);
ok('같은 물감은 다시 안 바름', !canPaint(s, defs, P.ink).ok);
ok('다른 물감은 덮어씀', applyPaint(s, defs, P.maple).ok && s.weaponPaint === 'maple');
// 칼을 따라감
addItem(s, defs, 'iron_hwando', 1);
equipFromBag(s, defs, s.bag.findIndex((e) => e.id === 'iron_hwando'));
ok('다른 칼을 끼면 물감은 앞 칼에', s.weaponPaint === '' && s.bag.find((e) => e.id === 'wood_pine').paint === 'maple');
const loaded = createEquipment(defs, start, JSON.parse(JSON.stringify(s)));
ok('저장 → 불러오기(가방 칼)', loaded.bag.find((e) => e.id === 'wood_pine').paint === 'maple' && loaded.weaponPaint === '');
equipFromBag(s, defs, s.bag.findIndex((e) => e.id === 'wood_pine'));
const l2 = createEquipment(defs, start, JSON.parse(JSON.stringify(s)));
ok('다시 끼면 물감 돌아옴 + 저장', s.weaponPaint === 'maple' && l2.weaponPaint === 'maple' && !s.bag.find((e) => e.id === 'iron_hwando').paint);
unequip(s, 'weapon');
ok('벗어도 칼에 남음, 맨손은 못 바름', s.weaponPaint === '' && s.bag.at(-1).paint === 'maple' && !canPaint(s, defs, P.ink).ok);
// 같은 칼 두 자루: 물감 없는 것부터 팔림 / 버리면 물감을 돌려받음
addItem(s, defs, 'wood_pine', 1);
const shop = npcs.find((n) => n.shop && n.shop.buys && n.shop.buys.length).shop;
sellToShop(s, { ...defs, wood_pine: { ...defs.wood_pine, anyShop: true } }, { ...shop, buys: ['wood_pine'] }, 'wood_pine', 1);
ok('같은 칼 둘이면 안 바른 것부터 팔림', s.bag.filter((e) => e.id === 'wood_pine').length === 1 && s.bag.find((e) => e.id === 'wood_pine').paint === 'maple');
const out = [];
removeItem(s, 'wood_pine', 1, out);
addItem(s, defs, 'wood_pine', 1, out);
ok('버렸다 주워도 물감 그대로', out[0].paint === 'maple' && s.bag.at(-1).paint === 'maple');
const old = createEquipment(defs, start, { equipped: start.equipped, bag: ['wood_oak'], coins: 5 });
ok('물감이 없던 옛 저장', old.weaponPaint === '' && !('paint' in old.bag[0]));
s = fresh(); s.weaponPaint = 'bear';
ok('지우기', clearPaint(s) && s.weaponPaint === '');
// 정의: 보이는 값만 바뀜
const LOOK = new Set(['trailColor', 'trailEdge', 'trailPattern', 'trailWhiten', 'trailGlow', 'fx']);
const diff = weapons.flatMap((w) => paints.flatMap((p) => { const q = paintedWeapon(w, p); return Object.keys(q).filter((k) => !LOOK.has(k) && q[k] !== w[k]).concat(q.fx.hitFx !== (w.fx && w.fx.hitFx) ? ['hitFx'] : []); }));
ok('무기 20 × 물감 6: 능력치·맞힘 연출 그대로', weapons.length === 20 && !diff.length, `달라진 값 ${diff.length}`);
const seven = paintedWeapon(weapons.find((w) => w.id === 'seven_star'), P.maple);
ok('칠성검은 일곱 별 + 물감', seven.fx.trailParticles === 'sevenStars' && seven.fx.paintParticles === 'maple');
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}\n${bad ? `문제 ${bad}개` : '문제 없음'}`);
process.exitCode = bad ? 1 : 0;
