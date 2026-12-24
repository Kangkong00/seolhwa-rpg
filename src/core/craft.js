// 만들기(조합, docs/spec/feedback_1104.md 3-2) — 게임 규칙만. 값은 data/recipes.json crafts. 실패 없음.
// 조합법 r = { id, npc, gives(결과 물건), n(한 번에 나오는 수), items(재료), coins }
import { addItem, removeItem } from './equipment.js';
import { countItem } from './equipment.js';
import { maxAffordable, missingFor } from './shop.js';

const price = (r) => ({ coins: r.coins || 0, items: r.items });

// 몇 번까지 만들 수 있는지
export function maxCraft(inv, r) {
  return maxAffordable(inv, price(r));
}

// times번 만듦(재료·엽전을 내고 결과를 가방에). 모자라면 아무것도 안 바뀜. 반환 { ok, made, reason }
export function craft(inv, itemDefs, r, times = 1) {
  times = Math.floor(times);
  if (!(times > 0) || !itemDefs[r.gives]) return { ok: false, made: 0, reason: '만들 수 없습니다' };
  const miss = missingFor(inv, itemDefs, price(r), times);
  if (miss.length) return { ok: false, made: 0, reason: `모자랍니다: ${miss.join(', ')}` };
  inv.coins -= (r.coins || 0) * times;
  for (const [id, n] of Object.entries(r.items)) removeItem(inv, id, n * times);
  addItem(inv, itemDefs, r.gives, r.n * times);
  return { ok: true, made: r.n * times, reason: '' };
}

// 숨은 조합(docs/spec/secrets.md): 두 가지를 골랐을 때. 반환 { hit(맞은 조합 또는 null), short(맞았지만 개수가 모자람) }
export function tryMix(inv, mixes, npcId, a, b) {
  const hit = mixes.find((m) => m.npc === npcId && a !== b && [a, b].every((id) => m.items[id]) && Object.keys(m.items).length === 2) || null;
  return { hit, short: !!hit && Object.entries(hit.items).some(([id, n]) => countItem(inv, id) < n) };
}
