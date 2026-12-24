// 장비 칸·가방·엽전 규칙(화면과 무관).
// 상태: { equipped: { weapon, outfit, head, arms, feet, wrist }, bag: [{ id, n }, ...], coins }
// 빈 칸은 빈 문자열. 옷은 벗을 수 없음(늘 하나는 입고 있음).
// 궤적 물감(paint.js): 손에 든 칼 것은 weaponPaint, 가방의 칼은 그 칸의 paint — 끼고 벗고 버리고 주울 때 칼을 따라감.
// 다듬기(refine.js): 낀 신발·토시 것은 plus[칸], 가방의 것은 그 칸의 plus — 같은 방식으로 따라감. 새김(engrave.js): 손에 든 칼 것은 weaponRunes, 가방의 칼은 그 칸의 runes. 셋을 묶어 '표시(mark)' { paint, plus, runes }라 함.
// 겹치는 물건(def.stack)은 가방 한 칸에 n개, 장비는 한 칸에 하나(n = 1).

import { normalizeRunes } from './engrave.js';

export const SLOTS = ['weapon', 'outfit', 'head', 'arms', 'feet', 'wrist'];
const CANNOT_REMOVE = new Set(['outfit']);

// 가방의 장비 한 칸(표시는 있을 때만 적음)
const entry = (id, mark = null) => {
  const e = { id, n: 1 };
  if (mark && mark.paint) e.paint = mark.paint;
  if (mark && mark.plus) e.plus = mark.plus;
  if (mark && mark.runes && mark.runes.length) e.runes = mark.runes;
  return e;
};
const markOf = (e) => (e && (e.paint || e.plus || e.runes) ? { paint: e.paint, plus: e.plus, runes: e.runes } : null);
// 칸에 낀 것의 표시를 읽고 씀
const wornMark = (state, slot) => ({ paint: slot === 'weapon' ? state.weaponPaint : '', plus: state.plus[slot] || 0, runes: slot === 'weapon' ? state.weaponRunes : null });
const setWornMark = (state, slot, mark) => {
  if (slot === 'weapon') {
    state.weaponPaint = (mark && mark.paint) || '';
    state.weaponRunes = (mark && mark.runes) || [];
  }
  delete state.plus[slot];
  if (mark && mark.plus) state.plus[slot] = mark.plus;
};

// 저장된 상태가 있으면 그것을(모르는 아이템은 빼고), 없으면 시작 상태를 복사
export function createEquipment(itemDefs, start, saved = null) {
  const src = saved && saved.equipped && Array.isArray(saved.bag) ? saved : start;
  const known = (id) => typeof id === 'string' && !!itemDefs[id];
  const equipped = {};
  for (const slot of SLOTS) {
    const id = src.equipped[slot];
    equipped[slot] = known(id) && itemDefs[id].slot === slot ? id : '';
  }
  if (!equipped.outfit) equipped.outfit = start.equipped.outfit;
  const text = (v) => (typeof v === 'string' ? v : '');
  const state = { equipped, bag: [], coins: 0, weaponPaint: equipped.weapon ? text(src.weaponPaint) : '', weaponRunes: equipped.weapon ? normalizeRunes(src.weaponRunes) : [], plus: {} };
  const level = (v) => (Number.isInteger(v) && v > 0 ? v : 0);
  for (const slot of SLOTS) if (equipped[slot] && src.plus && level(src.plus[slot])) state.plus[slot] = src.plus[slot];
  // 예전 저장은 가방이 id 목록이었음 → { id, n } 로
  for (const e of src.bag) {
    const id = typeof e === 'string' ? e : e && e.id;
    const n = typeof e === 'string' ? 1 : Math.floor(e.n || 1);
    if (known(id) && n > 0) addItem(state, itemDefs, id, n, [{ paint: text(e && e.paint), plus: level(e && e.plus), runes: normalizeRunes(e && e.runes) }]);
  }
  const coins = Number(src.coins ?? start.coins ?? 0);
  state.coins = Number.isFinite(coins) && coins > 0 ? Math.floor(coins) : 0;
  // 한 번만 주는 선물(start.grants): 아직 안 받았으면 넣어 줌(예전 저장에도)
  state.grants = Array.isArray(src.grants) ? src.grants.filter((g) => typeof g === 'string') : [];
  for (const g of start.grants || []) {
    if (state.grants.includes(g.id)) continue;
    for (const [id, n] of Object.entries(g.items || {})) if (known(id)) addItem(state, itemDefs, id, n);
    state.grants.push(g.id);
  }
  return state;
}

// 가방에 넣기: 겹치는 물건은 있던 칸에 더함, 아니면 n개를 한 칸씩. marks: 하나씩 붙은 표시(있으면)
export function addItem(state, itemDefs, id, n = 1, marks = []) {
  const def = itemDefs[id];
  if (!def || n <= 0) return;
  if (def.stack) {
    const e = state.bag.find((x) => x.id === id);
    if (e) e.n += n;
    else state.bag.push({ id, n });
    return;
  }
  for (let i = 0; i < n; i++) state.bag.push(entry(id, marks[i]));
}

// 엽전 더하기(빼기는 음수, 0 아래로는 안 내려감)
export function addCoins(state, n) {
  state.coins = Math.max(0, state.coins + Math.floor(n));
  return state.coins;
}

export function countItem(state, id) {
  return state.bag.reduce((s, e) => s + (e.id === id ? e.n : 0), 0);
}

// 가방에서 n개 빼기(모자라면 아무것도 안 하고 false). 같은 장비가 여럿이면 물감·다듬기가 없는 것부터.
// marks(배열)를 주면 뺀 것에 붙어 있던 표시를 담아 줌(버렸다 주울 때)
export function removeItem(state, id, n = 1, marks = null) {
  if (countItem(state, id) < n) return false;
  let left = n;
  for (const marked of [false, true]) for (let i = state.bag.length - 1; i >= 0 && left > 0; i--) {
    const e = state.bag[i];
    if (e.id !== id || !!markOf(e) !== marked) continue;
    if (marked && marks) marks.push(markOf(e));
    const take = Math.min(e.n, left);
    e.n -= take;
    left -= take;
    if (e.n <= 0) state.bag.splice(i, 1);
  }
  return true;
}

// 가방의 index번째 장비를 낌. 그 칸에 끼던 것은 가방의 같은 자리로.
// level을 주면 def.level보다 낮을 때 끼지 않음. 반환: 바뀐 칸 이름 또는 null(장비가 아님·레벨 모자람)
export function equipFromBag(state, itemDefs, index, level = Infinity) {
  const e = state.bag[index];
  const def = e && itemDefs[e.id];
  if (!def || !SLOTS.includes(def.slot)) return null;
  if (def.level && level < def.level) return null;
  const old = state.equipped[def.slot];
  state.equipped[def.slot] = e.id;
  if (old) state.bag[index] = entry(old, wornMark(state, def.slot));
  else state.bag.splice(index, 1);
  setWornMark(state, def.slot, markOf(e));
  return def.slot;
}

// 칸의 장비를 벗어 가방 끝에. 반환: 바뀐 칸 이름 또는 null(비었거나 벗을 수 없음)
export function unequip(state, slot) {
  const id = state.equipped[slot];
  if (!id || CANNOT_REMOVE.has(slot)) return null;
  state.equipped[slot] = '';
  state.bag.push(entry(id, wornMark(state, slot)));
  setWornMark(state, slot, null);
  return slot;
}

export function canUnequip(slot) {
  return !CANNOT_REMOVE.has(slot);
}

// 가방의 index번째 먹을 것을 하나 먹음. 반환: 회복량 계산에 쓸 use 값 또는 null
export function useFromBag(state, itemDefs, index) {
  const e = state.bag[index];
  const def = e && itemDefs[e.id];
  if (!def || !def.use) return null;
  e.n -= 1;
  if (e.n <= 0) state.bag.splice(index, 1);
  return def.use;
}
