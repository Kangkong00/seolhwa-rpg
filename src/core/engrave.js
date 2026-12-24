// 무기 합성 = 새김(docs/spec/fusion_design.md 2) — 게임 규칙만. 값은 data/fusion.json weapon.
// 손에 든 칼(주)은 그대로, 가방의 칼(부)은 사라지고 그 칼의 성질 하나 + 무작위 덧붙임이 새겨짐. 칼 한 자루에 max칸.
// 새김은 칼 한 자루에 붙는 표시: 손에 든 칼은 state.weaponRunes, 가방의 칼은 그 칸의 runes(equipment.js가 물감과 함께 옮김).
// 새김 하나 = { kind: 'trail'(흩날림)|'hit'(맞힘 연출)|'energy'(기운), v, from(부 칼 id), adds: [{ id, v }] }
import { removeItem } from './equipment.js';
import { missingFor } from './shop.js';
import { seeded, pickOne } from './fusion.js';

const tierOf = (w) => (w.fx && w.fx.fxTier) || 1;

// 부 칼이 줄 수 있는 성질들
export function naturesOf(w, cfg) {
  const out = [{ kind: 'energy', v: cfg.energies[w.id] || 'blade' }];
  const fx = w.fx || {};
  if (fx.trailParticles && fx.trailParticles !== 'sevenStars') out.push({ kind: 'trail', v: fx.trailParticles });
  if (fx.trailParticles === 'sevenStars') out.push({ kind: 'trail', v: 'star' });
  if (fx.hitFx) out.push({ kind: 'hit', v: fx.hitFx });
  return out;
}

export function engraveRate(main, sub, cfg) {
  return Math.max(cfg.rateMin, cfg.rateBase - Math.abs(tierOf(main) - tierOf(sub)) * cfg.ratePerTier);
}

// 값: 주 칼 값의 coinRate + 그 구간 가죽 loot개
export function engravePrice(def, cfg, hides) {
  const coins = Math.round(((def.shopPrice && def.shopPrice.coins) || cfg.baseCoins) * cfg.coinRate);
  const hide = hides.filter((h) => (def.level || 1) >= h.level).at(-1).item;
  return { coins, items: { [hide]: cfg.loot } };
}

// index = 가방 칸. 반환 { ok, reasons, price, rate }
export function canEngrave(state, itemDefs, weaponDefs, index, cfg, hides) {
  const id = state.equipped.weapon;
  const e = state.bag[index];
  if (!id) return { ok: false, reasons: ['손에 든 칼이 없음'] };
  if (!e || !weaponDefs[e.id]) return { ok: false, reasons: ['칼이 아님'] };
  if (e.id === id) return { ok: false, reasons: ['같은 칼은 안 됨'] };
  const price = engravePrice(itemDefs[id], cfg, hides);
  const miss = missingFor(state, itemDefs, price);
  return { ok: !miss.length, reasons: miss, price, rate: engraveRate(weaponDefs[id], weaponDefs[e.id], cfg) };
}

// 씨앗으로 뽑기(순서를 바꾸지 말 것)
export function rollEngrave(seed, rate, sub, cfg) {
  const r = seeded(seed);
  const ok = r() < rate;
  const great = r() < cfg.greatChance;
  const list = naturesOf(sub, cfg);
  const nature = list[Math.floor(r() * list.length)];
  const one = (skip) => {
    const id = pickOne(cfg.adds, r(), skip);
    const [lo, hi] = cfg.adds.find((a) => a.id === id).range;
    return { id, v: Math.round((lo + (hi - lo) * r()) * 100) / 100 };
  };
  const a = one([]);
  const adds = great ? [a, one([a.id])] : [a];
  return { ok, great, rune: { ...nature, from: sub.id, adds: adds.filter((x) => x.id !== 'none') } };
}

// 새기기. at = 두 칸이 찼을 때 바꿀 칸. 실패하면 부 칼과 값만 사라짐
export function engrave(state, itemDefs, weaponDefs, index, cfg, hides, seed, at = 0) {
  const c = canEngrave(state, itemDefs, weaponDefs, index, cfg, hides);
  if (!c.ok) return c;
  const [e] = state.bag.splice(index, 1); // 값(가죽)을 빼기 전에 — 칸 번호가 바뀌지 않게
  state.coins -= c.price.coins;
  for (const [id, n] of Object.entries(c.price.items)) removeItem(state, id, n);
  const roll = rollEngrave(seed, c.rate, weaponDefs[e.id], cfg);
  if (roll.ok) {
    const runes = [...(state.weaponRunes || [])];
    if (runes.length < cfg.max) runes.push(roll.rune);
    else runes[Math.max(0, Math.min(cfg.max - 1, at))] = roll.rune;
    state.weaponRunes = runes;
  }
  return { ok: true, success: roll.ok, great: roll.ok && roll.great, rune: roll.rune, lost: e.id };
}

// 두 색의 가운데
export function mixColor(a, b, k = 0.5) {
  const p = (c, i) => parseInt(c.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2].map((i) => Math.round(p(a, i) * (1 - k) + p(b, i) * k).toString(16).padStart(2, '0')).join('')}`;
}

// 새긴 칼 정의(사본). 공격력·회심·빠르기·사거리, 흩날림·맞힘 연출이 더해지고 궤적 색은 두 칼 색을 섞음
export function engravedWeapon(def, runes, weaponDefs, cfg) {
  if (!def || !runes || !runes.length) return def;
  const sum = { atk: 0, crit: 0, fast: 0, reach: 0 };
  for (const r of runes) for (const a of r.adds) sum[a.id] += a.v;
  const fx = def.fx || {};
  const cut = 1 - Math.min(cfg.fastMax, sum.fast);
  let color = def.trailColor;
  for (const r of runes) if (weaponDefs[r.from]) color = mixColor(color, weaponDefs[r.from].trailColor, cfg.colorMix);
  const pick = (kind) => [...new Set(runes.filter((r) => r.kind === kind).map((r) => r.v))];
  return {
    ...def,
    damage: Math.round(def.damage * (1 + Math.min(cfg.atkMax, sum.atk))),
    swingMs: def.swingMs * cut,
    cooldownMs: def.cooldownMs * cut,
    reach: def.reach + sum.reach,
    critChance: sum.crit,
    trailColor: color,
    fx: { ...fx, runeTrails: pick('trail'), runeHits: pick('hit').filter((h) => h !== fx.hitFx) },
  };
}

// 이 칼의 기운들(본디 + 새긴 것)
export function weaponEnergies(id, runes, cfg) {
  return [cfg.energies[id], ...(runes || []).filter((r) => r.kind === 'energy').map((r) => r.v)].filter(Boolean);
}

const wordOf = (r, cfg) => (r.kind === 'energy' ? cfg.energyWords[r.v] : cfg.words[r.v]);

// "여우불·별 깃든 사인검"
export function engravedName(name, runes, cfg) {
  if (!runes || !runes.length) return name;
  return `${[...new Set(runes.map((r) => wordOf(r, cfg)))].join('·')} 깃든 ${name}`;
}

export function runeText(r, cfg) {
  const kind = { trail: '흩날림', hit: '맞힘', energy: '기운' }[r.kind];
  const adds = r.adds.map((a) => {
    const d = cfg.adds.find((x) => x.id === a.id);
    return `${d.name}${d.unit === '%' ? `${Math.round(a.v * 100)}%` : Math.round(a.v)}`;
  });
  return `${wordOf(r, cfg)} ${kind}${adds.length ? ` · ${adds.join(' · ')}` : ''}`;
}

// 저장에서 읽기
export function normalizeRunes(v) {
  if (!Array.isArray(v)) return [];
  return v.filter((r) => r && ['trail', 'hit', 'energy'].includes(r.kind) && typeof r.v === 'string' && Array.isArray(r.adds))
    .map((r) => ({ kind: r.kind, v: r.v, from: r.from, adds: r.adds.filter((a) => a && ['atk', 'crit', 'fast', 'reach'].includes(a.id) && Number.isFinite(a.v)).map((a) => ({ id: a.id, v: a.v })) }));
}
