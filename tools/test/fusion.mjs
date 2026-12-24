// 무예 합성 규칙 시험(docs/spec/fusion_design.md 1·4): 같은 씨앗 → 같은 결과, 모든 짝의 세기 상한, 차수 상한, 실패 값, 저장 → 불러오기, 확률
import { readFileSync } from 'node:fs';
import { powerOf, powerCap, buildFused, normalizeFusions, fusedDefs, goneInto, rollFusion, canFuse, fuse, renameFused, discardFused, seeded } from '../../src/core/fusion.js';
import { createEquipment, addItem, countItem } from '../../src/core/equipment.js';
import { canLearn } from '../../src/core/skills.js';

const read = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}.json`, import.meta.url)));
const S = read('skills');
const cfg = read('fusion').skill;
const items = read('items');
const defs = Object.fromEntries(items.items.map((i) => [i.id, i]));
const base = S.skills;
const mc = S.mastery;
const B = Object.fromEntries(base.map((k) => [k.id, k]));
const acts = base.filter((k) => k.type !== 'passive');
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
ok('무예 13개 성질·우두머리 재료 있음', acts.length === 13 && acts.every((k) => cfg.energies[k.fuse.energy] && cfg.effects[k.fuse.effect]) && cfg.bossItems.every((i) => defs[i]) && cfg.visions.every((v) => B[v.main] && B[v.sub]));

const state = (ids, count = 900) => {
  const inv = createEquipment(defs, items.start);
  inv.coins = 1e6;
  addItem(inv, defs, 'loot_tiger_fang', 9);
  addItem(inv, defs, 'loot_ratking_coins', 9);
  const st = { learned: [...ids], mastery: Object.fromEntries(ids.map((i) => [i, count])), slots: [...ids, null, null, null].slice(0, 9), fusions: normalizeFusions(null, base), inv, mc };
  st.sync = () => { st.byId = { ...B, ...fusedDefs(st.fusions, base, cfg, mc.rangeKeys) }; };
  st.sync();
  return st;
};
const seedFor = (rate, a, b, want) => { for (let s = 1; s < 1e6; s++) if (want(rollFusion(s, rate, a, b, cfg))) return s; return 0; };
const go = (st, a, b, want) => {
  const c = canFuse(st.byId[a], st.byId[b], st, cfg);
  if (!c.ok) return c;
  const r = fuse(st.byId[a], st.byId[b], st, cfg, { seed: seedFor(c.rate, st.byId[a], st.byId[b], want), mainName: st.byId[a].name });
  st.sync();
  return r;
};

// 모든 짝 × 덧붙임 모두: 숫자가 온전하고 상한 안
let worst = 0;
let nan = 0;
for (const a of acts) for (const b of acts) if (a !== b && a.kind !== 'ultimate') for (const great of [false, true]) {
  const all = cfg.adds.map((x) => x.id);
  for (const adds of [[], ['more'], all]) {
    const k = buildFused({ id: 'x', main: a.id, sub: b.id, ok: true, great, effect: b.fuse.effect, adds, gen: 1, name: '가' }, B, base, cfg, mc.rangeKeys);
    const p = powerOf(k, cfg) * (k.echo ? 1 + k.echo : 1);
    worst = Math.max(worst, p / powerCap(k.requires.level, base, cfg));
    if (!(p > 0) || !(k.cooldownMs > 0) || Object.values(k).some((v) => typeof v === 'number' && !Number.isFinite(v))) nan++;
  }
}
ok('모든 짝: 숫자 온전·세기 상한 안', nan === 0 && worst <= 1.0001, `가장 센 것 = 상한의 ${(worst * 100).toFixed(1)}%`);

// 성공
{
  const st = state(['tiger_flash', 'thunder_cut', 'power_slash']);
  const coins = st.inv.coins;
  const r = go(st, 'tiger_flash', 'thunder_cut', (x) => x.ok && !x.great);
  const k = st.byId[r.rec.id];
  ok('성공: 둘째 사라짐·첫째 9등급·새 무예 90번·칸 물려받음', r.rec.ok && st.learned.join() === 'tiger_flash,power_slash,fuse_1' && st.mastery.tiger_flash === 720 && !st.mastery.thunder_cut && st.mastery.fuse_1 === 90 && st.slots[1] === 'fuse_1');
  ok('값: 엽전 ×2, 앞 구간 재료부터', coins - st.inv.coins === 16000 && countItem(st.inv, 'loot_ratking_coins') === 8);
  ok('모양 첫째·기운 둘째·이름', k.kind === 'dash' && k.tiger && k.fuse.energy === 'thunder' && k.name === '뇌전 백호일섬' && k.names[2] === '극 뇌전 백호일섬', `${k.name}, 배율 ${k.damageMul.toFixed(2)}, 기다림 ${k.cooldownMs}`);
  const opts = { tree: true, ever: ['tiger_flash', 'thunder_cut'], gone: (id) => (goneInto(st.fusions, id) || {}).name };
  const deep = canLearn(B.thunder_cut, { level: 40 }, st.inv, st.learned, defs, opts);
  const seven = canLearn(B.seven_star_dance, { level: 40 }, st.inv, st.learned, defs, opts);
  ok('사라진 무예는 다시 못 배움, 그다음 무예는 배움', !deep.ok && deep.gone === '뇌전 백호일섬' && seven.ok);
  ok('등급 모자라면 재료가 못 됨', go(st, 'fuse_1', 'power_slash', () => true).reason.includes('5등급'));
  // 저장 → 불러오기, 같은 씨앗 → 같은 결과
  const re = fusedDefs(normalizeFusions(JSON.parse(JSON.stringify(st.fusions)), base), base, cfg, mc.rangeKeys);
  const again = rollFusion(r.rec.seed, r.rec.rate, B.tiger_flash, B.thunder_cut, cfg);
  ok('같은 씨앗·저장 뒤에도 같은 무예', JSON.stringify(re.fuse_1) === JSON.stringify(k) && again.effect === r.rec.effect && again.adds.join() === r.rec.adds.join());
  ok('이름 바꾸기(6자)·버리기', renameFused(r.rec, '  번개 호랑이님  ', cfg) && r.rec.name === '번개 호랑이' && !renameFused(r.rec, '  ', cfg) && discardFused('fuse_1', st) && !st.learned.includes('fuse_1') && st.slots[1] === null);
}
// 실패·이상한 무예
{
  const st = state(['whirl', 'dash_cut']);
  const r = go(st, 'whirl', 'dash_cut', (x) => !x.ok && !x.odd);
  ok('실패: 두 무예 남고 1등급씩, 값은 사라짐', !r.rec.ok && st.learned.length === 2 && st.mastery.whirl === 720 && st.mastery.dash_cut === 720 && st.inv.coins === 1e6 - 300);
  const o = go(st, 'whirl', 'dash_cut', (x) => x.odd);
  const k = st.byId[o.rec.id];
  ok('실패 속 이상한 무예', o.rec.odd && st.learned.includes(o.rec.id) && st.learned.length === 3 && k.kind === 'shout' && k.stunMs === 2600 && normalizeFusions(st.fusions, base).list.length === 2, k.name);
}
// 다시 합치기 3차까지·6개까지·비전
{
  const st = state(acts.map((k) => k.id));
  let id = 'triple_cut';
  const names = [];
  for (const sub of ['whirl', 'dash_cut', 'earth_split']) {
    id = go(st, id, sub, (x) => x.ok).rec.id;
    st.mastery[id] = 900;
    names.push(st.byId[id].name);
  }
  ok('다시 합치기 3차까지, 앞 낱말은 새 기운', st.byId[id].gen === 3 && canFuse(st.byId[id], st.byId.roar, st, cfg).reason === '3차까지', names.join(' → '));
  const v = go(st, 'tiger_flash', 'seven_star_dance', (x) => x.ok);
  const vk = st.byId[v.rec.id];
  ok('비전 칠성백호·궁극은 둘째로만', v.rec.vision === 'seven_tiger' && vk.name === '칠성백호' && canFuse(st.byId.roar, st.byId.roar, st, cfg).reason === '같은 무예', `배율 ${vk.damageMul.toFixed(1)}`);
  for (const [a, b] of [['roar', 'breath'], ['roar', 'counter']]) go(st, a, b, (x) => x.ok);
  const lim = canFuse(st.byId.roar, st.byId.sword_wind, st, cfg);
  ok('합친 무예 6개까지', st.learned.filter((x) => st.byId[x].fused).length === 6 && lim.reason.includes('6개'), lim.reason);
}
// 확률
{
  const n = 40000;
  const r = seeded(7);
  let s = 0; let g = 0; let odd = 0;
  const adds = {};
  for (let i = 0; i < n; i++) {
    const x = rollFusion(Math.floor(r() * 2 ** 32), 0.6, B.whirl, B.dash_cut, cfg);
    s += x.ok; g += x.great; odd += x.odd;
    adds[x.adds[0]] = (adds[x.adds[0]] || 0) + 1;
  }
  ok('확률: 성공 60%·대성공 5%·이상한 무예 0.2%·넓게 20%', Math.abs(s / n - 0.6) < 0.01 && Math.abs(g / n - 0.05) < 0.005 && Math.abs(odd / n - 0.002) < 0.001 && Math.abs(adds.wide / n - 0.2) < 0.01, [s, g, odd, adds.wide].map((v) => `${((v / n) * 100).toFixed(2)}%`).join(', '));
}
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(bad ? `문제 ${bad}개` : '문제 없음');
process.exitCode = bad ? 1 : 0;
