// 무예 합성(docs/spec/fusion_design.md 1) — 게임 규칙만, 화면 코드를 참조하지 않음(서버 대비). 값은 data/fusion.json skill.
// 1번(주) + 2번(부) → 새 무예 3번. 모양 = 주, 기운 = 부, 덧효과 = 둘 중 하나, 무작위 덧붙임 1개(대성공 2개).
// 결과는 합성할 때 만든 씨앗(seed)으로만 뽑음 → 같은 씨앗이면 늘 같은 결과. 저장: 합성 일지 fusions.list(기록 = 레시피, 정의는 buildFused로 다시 만듦)
import { gradeOf, setMasteryGrade } from './mastery.js';
import { countItem, removeItem } from './equipment.js';

// 씨앗 → 0~1 난수 차례(mulberry32)
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 확률 표(chance)에서 하나. skip = 이미 뽑은 것
export function pickOne(table, r, skip = []) {
  const list = table.filter((t) => !skip.includes(t.id));
  let left = r * list.reduce((a, t) => a + t.chance, 0);
  for (const t of list) {
    left -= t.chance;
    if (left < 0) return t.id;
  }
  return list[list.length - 1].id;
}

// 궁극(칠성검무·천지개벽): 합칠 때 둘째로만
export const isUltimate = (sk) => !!sk && (sk.kind === 'ultimate' || !!sk.ultimate);

// 한 번 쓸 때 한 마리가 받는 데미지 배율 합(무예끼리 세기를 견주는 값)
export function powerOf(sk, cfg) {
  if (isUltimate(sk)) return cfg.ultimateAs.power;
  switch (sk.kind) {
    case 'heal': return sk.burstMul || 0;
    case 'chain':
    case 'swordRain':
    case 'shadows':
    case 'dragon': return sk.damageMul * (sk.hits - 1) + (sk.lastDamageMul || sk.damageMul);
    case 'spin': return sk.damageMul * Math.floor(sk.spinMs / sk.tickMs);
    case 'stance': return sk.counterMul;
    default: return sk.damageMul || 1;
  }
}

const levelOf = (sk) => (sk.requires && sk.requires.level) || 1;
const coolOf = (sk, cfg) => (isUltimate(sk) ? cfg.ultimateAs.cooldownMs : sk.cooldownMs);

// 세기 상한: 같은 레벨까지의 보통 무예 가운데 가장 센 것 × (1 + capOver)
export function powerCap(level, base, cfg) {
  return Math.max(...base.filter((k) => k.type !== 'passive' && !isUltimate(k) && levelOf(k) <= level).map((k) => powerOf(k, cfg))) * (1 + cfg.capOver);
}

function scalePower(sk, mul) {
  for (const k of ['damageMul', 'lastDamageMul', 'counterMul', 'burstMul']) if (typeof sk[k] === 'number') sk[k] *= mul;
}

// 기록 하나 → 무예 정의. byId = 재료 정의(합성 무예 포함), base = 보통 무예 목록
export function buildFused(rec, byId, base, cfg, rangeKeys) {
  const main = byId[rec.main];
  if (rec.odd) {
    return { ...main, ...cfg.odd.over, id: rec.id, name: rec.name, names: [rec.name, `진 ${rec.name}`, `극 ${rec.name}`], fused: true, gen: 1, root: main.id, rec, perks: [], effect: cfg.odd.effect,
      energyColors: cfg.energies.qi.colors, colorFromWeapon: false, t3Fx: null, image: null, requiresSkill: [], fuse: { energy: 'qi', effect: cfg.odd.effect } };
  }
  const sub = byId[rec.sub];
  const root = main.fused ? byId[main.root] : main;
  const perks = [...new Set([...(main.perks || []), ...rec.adds])].filter((p) => p !== 'none');
  const en = cfg.energies[sub.fuse.energy];
  const level = Math.max(levelOf(main), levelOf(sub));
  const cap = powerCap(level, base, cfg);
  const pm = main.fusePower || powerOf(main, cfg);
  const ps = sub.fusePower || powerOf(sub, cfg);
  const avg = (pm + ps) / 2;
  const target = Math.min(cap, rec.vision ? cap : (cfg.powerMix === 'avg' ? avg : Math.max(pm, avg)) * cfg.powerMul * (rec.great ? cfg.greatMul : 1));
  const sk = { ...root, id: rec.id, name: rec.name, names: [rec.name, `진 ${rec.name}`, `극 ${rec.name}`], fused: true, gen: rec.gen, root: root.id, rec, perks, effect: rec.effect, fusePower: target,
    fuse: { energy: sub.fuse.energy, effect: rec.effect }, energyColors: en.colors, colorFromWeapon: false, t3Fx: null, image: null, requires: { level }, requiresSkill: [],
    cost: { coins: Math.max((main.cost && main.cost.coins) || 0, (sub.cost && sub.cost.coins) || 0) } };
  if (root.kind === 'heal') Object.assign(sk, { burstMul: 1, burstRadius: cfg.healBurstRadius }); // 회복이 주면 둘레에 부의 기운이 터짐
  scalePower(sk, target / powerOf(sk, cfg));
  const cm = coolOf(main, cfg);
  const cs = coolOf(sub, cfg);
  sk.cooldownMs = cfg.cooldownMix === 'max' ? Math.max(cm, cs) : (cm + cs) / 2;
  // 덧붙임 가운데 정의를 바꾸는 것(나머지 tail·drain·crit·echo는 맞힐 때)
  if (perks.includes('wide')) for (const k of rangeKeys) if (typeof sk[k] === 'number') sk[k] *= 1 + cfg.perk.wide;
  if (perks.includes('quick')) sk.cooldownMs *= 1 - cfg.perk.quick;
  let extra = 1;
  if (perks.includes('more')) {
    if (sk.kind === 'spin') sk.spinMs += sk.tickMs;
    else if (['chain', 'swordRain', 'shadows', 'dragon'].includes(sk.kind)) sk.hits += 1;
    else { sk.echo = cfg.perk.echo; extra = 1 + cfg.perk.echo; }
  }
  sk.cooldownMs = Math.round(sk.cooldownMs);
  const total = powerOf(sk, cfg) * extra;
  if (total > cap) scalePower(sk, cap / total);
  const eff = cfg.effects[rec.effect].name;
  const adds = perks.map((p) => cfg.adds.find((a) => a.id === p).name);
  sk.desc = `${root.name}의 움직임에 ${en.name} 기운이 깃든 무예. 덧효과 ${eff}${adds.length ? `, ${adds.join('·')}` : ''}`;
  return sk;
}

// 저장에서 읽기: 재료가 있는 기록만
export function normalizeFusions(saved, base) {
  const list = [];
  const ids = new Set(base.map((k) => k.id));
  for (const r of (saved && Array.isArray(saved.list) && saved.list) || []) {
    if (!r || !ids.has(r.main) || (r.sub && !ids.has(r.sub))) continue;
    if (r.ok || r.odd) ids.add(r.id);
    list.push(r);
  }
  return { next: Math.max(1, Math.floor((saved && saved.next) || 1), list.length + 1), list };
}

// 일지의 모든 합성 무예 정의 { id: 정의 }(버렸거나 재료로 쓴 것까지 — 재료 정의가 필요해서)
export function fusedDefs(fusions, base, cfg, rangeKeys) {
  const byId = Object.fromEntries(base.map((k) => [k.id, k]));
  const out = {};
  for (const r of fusions.list) if (r.ok || r.odd) out[r.id] = byId[r.id] = buildFused(r, byId, base, cfg, rangeKeys);
  return out;
}

// 다른 무예 안으로 들어가 사라진 무예 → 그 기록(없으면 null)
export function goneInto(fusions, id) {
  return fusions.list.find((r) => r.ok && r.sub === id) || null;
}

export function fuseRate(g1, g2, cfg) {
  return Math.min(cfg.rateMax, cfg.rateBase + Math.max(0, g1 + g2 - 2 * cfg.minGrade) * cfg.ratePerGrade);
}

// st: { learned, mastery, slots, fusions, inv, byId(배운 무예 정의), mc(숙련 설정) }
const gradeIn = (st, id) => gradeOf(st.mastery[id] || 0, st.mc);
export function mainOk(sk, st, cfg) {
  if (!sk || sk.type === 'passive' || !st.learned.includes(sk.id)) return '배우지 않은 무예';
  if (gradeIn(st, sk.id) < cfg.minGrade) return `숙련 ${cfg.minGrade}등급부터`;
  if (isUltimate(sk)) return '둘째로만 쓸 수 있음';
  if ((sk.gen || 0) >= cfg.maxGen) return `${cfg.maxGen}차까지`;
  return '';
}

export function subOk(sk, st, cfg) {
  const why = mainOk(sk, st, cfg);
  return isUltimate(sk) && why === '둘째로만 쓸 수 있음' ? '' : why;
}

// 값: 엽전 + 우두머리 재료 1개(가진 것 가운데 앞 구간 것부터)
export function fuseCost(main, inv, cfg) {
  return { coins: ((main.cost && main.cost.coins) || 0) * cfg.coinMul, item: cfg.bossItems.find((id) => countItem(inv, id) > 0) || null };
}

export function canFuse(main, sub, st, cfg) {
  const a = mainOk(main, st, cfg) || subOk(sub, st, cfg) || (main.id === sub.id ? '같은 무예' : '');
  if (a) return { ok: false, reason: a };
  const cost = fuseCost(main, st.inv, cfg);
  const own = st.learned.filter((id) => st.byId[id] && st.byId[id].fused && id !== sub.id).length;
  if (own >= cfg.maxOwned) return { ok: false, reason: `합친 무예는 ${cfg.maxOwned}개까지(무예창에서 버릴 수 있음)`, cost };
  if (st.inv.coins < cost.coins) return { ok: false, reason: '엽전 모자람', cost };
  if (!cost.item) return { ok: false, reason: '우두머리 재료가 없음', cost };
  return { ok: true, reason: '', cost, rate: fuseRate(gradeIn(st, main.id), gradeIn(st, sub.id), cfg) };
}

// 씨앗으로 뽑기(순서를 바꾸지 말 것 — 같은 씨앗 → 같은 결과)
export function rollFusion(seed, rate, main, sub, cfg) {
  const r = seeded(seed);
  const ok = r() < rate;
  const odd = r() < cfg.odd.chance && !ok;
  const great = r() < cfg.greatChance;
  const effect = r() < 0.5 ? main.fuse.effect : sub.fuse.effect;
  const first = pickOne(cfg.adds, r());
  const adds = great ? [first, pickOne(cfg.adds, r(), [first])] : [first];
  return { ok, odd, great, effect, adds };
}

// 합치기. mainName = 주 무예의 지금 등급 이름. 반환 { ok, reason } 또는 { ok: true, rec }(rec.ok = 성공, rec.odd = 이상한 무예)
export function fuse(main, sub, st, cfg, { seed, mainName, date = '' }) {
  const c = canFuse(main, sub, st, cfg);
  if (!c.ok) return c;
  const g = [gradeIn(st, main.id), gradeIn(st, sub.id)];
  const roll = rollFusion(seed, c.rate, main, sub, cfg);
  st.inv.coins -= c.cost.coins;
  removeItem(st.inv, c.cost.item, 1);
  const rootOf = (k) => k.root || k.id;
  const v = cfg.visions.find((x) => x.main === rootOf(main) && x.sub === rootOf(sub) && g[0] >= x.minGrade && g[1] >= x.minGrade);
  const rec = { id: `fuse_${st.fusions.next++}`, main: main.id, sub: sub.id, seed, rate: c.rate, date, ...roll, gen: Math.max(main.gen || 0, sub.gen || 0) + 1 };
  const down = (id, grade) => setMasteryGrade(st.mastery, id, Math.max(1, grade - 1), st.mc);
  const add = (carry) => {
    st.learned.push(rec.id);
    if (carry > 0) st.mastery[rec.id] = carry;
  };
  if (rec.ok) {
    rec.short = main.fused ? (main.rec.named || !main.rec.short ? main.rec.name : main.rec.short) : mainName; // 다시 합치면 앞 기운 낱말은 새 기운으로
    rec.name = `${cfg.energies[sub.fuse.energy].word} ${rec.short}`;
    if (v) Object.assign(rec, { vision: v.id, name: v.name, effect: v.effect, adds: [...v.adds] });
    add(Math.floor((st.mastery[main.id] || 0) * cfg.carry)); // 주 무예 숙련 횟수의 일부를 이어받음
    st.learned.splice(st.learned.indexOf(sub.id), 1);
    st.slots.forEach((id, i) => { if (id === sub.id) st.slots[i] = rec.id; }); // 사라진 무예 칸에 새 무예
    delete st.mastery[sub.id];
  } else {
    down(sub.id, g[1]);
    if (rec.odd) {
      Object.assign(rec, { main: cfg.odd.base, sub: null, name: cfg.odd.name, gen: 1 });
      add(0);
    }
  }
  down(main.id, g[0]);
  st.fusions.list.push(rec);
  const fails = st.fusions.list.filter((r) => !r.ok && !r.odd);
  if (fails.length > cfg.keepFails) st.fusions.list.splice(st.fusions.list.indexOf(fails[0]), 1);
  return { ok: true, rec };
}

// 합친 무예 버리기(일지에는 남음)
export function discardFused(id, st) {
  const i = st.learned.indexOf(id);
  if (i < 0 || !st.byId[id] || !st.byId[id].fused) return false;
  st.learned.splice(i, 1);
  st.slots.forEach((x, k) => { if (x === id) st.slots[k] = null; });
  delete st.mastery[id];
  return true;
}

// 이름 바꾸기(앞뒤 빈칸 빼고 1~nameMax자)
export function renameFused(rec, text, cfg) {
  const t = [...String(text || '').replace(/\s+/g, ' ').trim()].slice(0, cfg.nameMax).join('').trim();
  if (!t) return false;
  rec.name = t;
  rec.named = true;
  return true;
}
