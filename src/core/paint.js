// 궤적 물감(docs/spec/feedback_1104.md 3-1) — 게임 규칙만. 값은 data/recipes.json paints.
// 물감은 칼 한 자루에 붙음: 손에 든 칼은 state.weaponPaint, 가방의 칼은 그 칸의 paint(끼고 벗을 때 equipment.js가 함께 옮김).
// 능력치는 바꾸지 않음(보이는 것만).
import { removeItem } from './equipment.js';
import { missingFor } from './shop.js';

const price = (paint) => ({ coins: paint.coins || 0, items: paint.items || {} });

// 바를 수 있는지. 반환 { ok, reasons }
export function canPaint(state, itemDefs, paint) {
  if (!state.equipped.weapon) return { ok: false, reasons: ['손에 든 칼이 없음'] };
  if (state.weaponPaint === paint.id) return { ok: false, reasons: ['이미 바름'] };
  const miss = missingFor(state, itemDefs, price(paint));
  return { ok: !miss.length, reasons: miss };
}

// 손에 든 칼에 바름(재료를 냄, 있던 물감은 덮어씀). 모자라면 아무것도 안 바뀜
export function applyPaint(state, itemDefs, paint) {
  const c = canPaint(state, itemDefs, paint);
  if (!c.ok) return c;
  state.coins -= paint.coins || 0;
  for (const [id, n] of Object.entries(paint.items || {})) removeItem(state, id, n);
  state.weaponPaint = paint.id;
  return { ok: true, reasons: [] };
}

// 물감을 지워 칼 본디 궤적으로(재료는 돌려주지 않음)
export function clearPaint(state) {
  const had = !!state.weaponPaint;
  state.weaponPaint = '';
  return had;
}

// 물감을 바른 무기 정의(사본). 물감이 없으면 그대로. 칠성검의 일곱 별과 맞힘 연출(hitFx)은 남김
export function paintedWeapon(def, paint) {
  if (!def || !paint) return def;
  const fx = def.fx || {};
  return {
    ...def,
    trailColor: paint.color,
    trailEdge: paint.edge || null,
    trailPattern: paint.pattern || null,
    trailWhiten: paint.whiten,
    trailGlow: paint.glow,
    fx: { ...fx, trailParticles: fx.trailParticles === 'sevenStars' ? 'sevenStars' : '', paintParticles: paint.particles || '' },
  };
}
