// 신발·토시 다듬기(docs/spec/feedback_1104.md 3-3) — 게임 규칙만. 값은 data/recipes.json refine. 실패 없음.
// 다듬은 정도(plus, 0~max)는 장비 한 개에 붙음: 낀 것은 state.plus[칸], 가방의 것은 그 칸의 plus(끼고 벗을 때 equipment.js가 옮김).
import { removeItem } from './equipment.js';
import { missingFor } from './shop.js';

// 다듬은 능력치(방어력·걸음에 단계마다 perPlus 만큼 곱함). 소수 오차를 없앰
export function refinedStats(def, plus, cfg) {
  const st = (def && def.stats) || {};
  if (!plus || !cfg) return st;
  const out = { ...st };
  for (const k of ['defense', 'speed']) if (out[k]) out[k] = Math.round(out[k] * (1 + cfg.perPlus * plus) * 1e4) / 1e4;
  return out;
}

// 다음 단계 값: { coins, items }. 재료는 그 장비 구간의 가죽(cfg.hides에서 장비 레벨 이하 가장 높은 것)
export function refinePrice(def, plus, cfg) {
  const lv = def.level || 1;
  const hide = cfg.hides.filter((h) => lv >= h.level).at(-1).item;
  const base = (def.shopPrice && def.shopPrice.coins) || cfg.baseCoins;
  return { coins: Math.round(base * cfg.coinRate[plus]), items: { [hide]: cfg.count[plus] } };
}

// 칸 slot에 낀 것을 다듬을 수 있는지. 반환 { ok, reasons, price }
export function canRefine(state, itemDefs, slot, cfg) {
  const def = itemDefs[state.equipped[slot]];
  if (!def) return { ok: false, reasons: ['낀 것이 없음'], price: null };
  const plus = state.plus[slot] || 0;
  if (plus >= cfg.max) return { ok: false, reasons: ['더 다듬을 수 없음'], price: null };
  const price = refinePrice(def, plus, cfg);
  const miss = missingFor(state, itemDefs, price);
  return { ok: !miss.length, reasons: miss, price };
}

export function refine(state, itemDefs, slot, cfg) {
  const c = canRefine(state, itemDefs, slot, cfg);
  if (!c.ok) return c;
  state.coins -= c.price.coins;
  for (const [id, n] of Object.entries(c.price.items)) removeItem(state, id, n);
  state.plus[slot] = (state.plus[slot] || 0) + 1;
  return { ok: true, reasons: [], price: c.price };
}
