// 의뢰(화면과 무관). 시간 제한 없음, 대화로만. 상태: { 의뢰 id: 'active' | 'done' }
import { boostAmount } from './loot.js';
import { addItem, countItem, removeItem } from './equipment.js';

// 지금 단계: 'offer'(아직 안 맡음) | 'progress'(맡았고 모자람) | 'ready'(드릴 수 있음) | 'done'
// kills = { 의뢰 id: { 몬스터 id: 맡은 뒤 물리친 수 } }
export function questStage(q, qs, inv, kills = {}) {
  const s = qs[q.id];
  if (s === 'done') return 'done';
  if (s !== 'active') return 'offer';
  const k = kills[q.id] || {};
  const enough = Object.entries(q.need || {}).every(([id, n]) => countItem(inv, id) >= n)
    && Object.entries(q.kill || {}).every(([id, n]) => (k[id] || 0) >= n);
  return enough ? 'ready' : 'progress';
}

// 지금 할 의뢰: 앞 의뢰(requires)를 마친 것 가운데 아직 안 끝난 첫 번째. 없으면 null
export function currentQuest(defs, qs) {
  return defs.find((q) => qs[q.id] !== 'done' && (!q.requires || qs[q.requires] === 'done')) || null;
}

// 준비된 장(data/story/chN.json, ready: true)을 1장 뒤에 이어 붙임. 앞 장이 준비 안 됐으면 거기서 멈춤
// questsData·story를 직접 바꿈. 붙은 의뢰에는 chapter 번호가 있음(1장 의뢰에는 없음)
export function mergeChapters(questsData, story, chapters) {
  for (const c of chapters) {
    if (!c.ready) {
      story.nextText = `${c.title}: 준비 중`;
      return;
    }
    questsData.quests.push(...c.quests.map((q) => ({ ...q, chapter: c.chapter })));
    Object.assign(story.enter, c.enter);
    for (const [id, list] of Object.entries(c.npcTalk)) story.npcs[id] = [...(story.npcs[id] || []), ...list];
    story.endings[`chapter${c.chapter}`] = c.ending;
  }
  story.nextText = '모든 이야기를 마쳤습니다';
}

// 화면에 보일 가진 수/필요 수(첫 번째 조건)
export function questCount(q, inv, kills = {}) {
  const [item] = Object.entries(q.need || {});
  if (item) return { have: countItem(inv, item[0]), need: item[1] };
  const [mon] = Object.entries(q.kill || {});
  if (mon) return { have: Math.min(mon[1], (kills[q.id] || {})[mon[0]] || 0), need: mon[1] };
  return { have: 0, need: 0 };
}

// 몬스터를 물리침: 맡은 의뢰가 세는 몬스터면 +1. 반환: { quest, have, need } 또는 null(이미 다 셌어도 null)
export function countKill(defs, qs, kills, type) {
  for (const q of defs) {
    const need = q.kill && q.kill[type];
    if (!need || qs[q.id] !== 'active') continue;
    const k = kills[q.id] || (kills[q.id] = {});
    if ((k[type] || 0) >= need) continue;
    k[type] = (k[type] || 0) + 1;
    return { quest: q, have: k[type], need };
  }
  return null;
}

// 저장에서 되살리기(모르는 값은 버림)
export function normalizeStory(s) {
  const kills = {};
  for (const [id, k] of Object.entries((s && s.kills) || {})) {
    if (!k || typeof k !== 'object') continue;
    kills[id] = Object.fromEntries(Object.entries(k).filter(([, n]) => Number.isFinite(n) && n > 0));
  }
  return { kills, seen: Array.isArray(s && s.seen) ? s.seen.filter((x) => typeof x === 'string') : [] };
}

export function acceptQuest(q, qs) {
  if (!qs[q.id]) qs[q.id] = 'active';
}

// 드리기: 필요한 것을 빼고 보상을 줌. 반환: 받은 보상 { coins, exp, items } 또는 null
// boost = 시험 배율(data/game.json testBoost) — 경험치·엽전만 곱함. 경험치는 부르는 쪽이 올림(레벨업 연출 때문)
export function turnInQuest(q, qs, inv, itemDefs, boost = null, kills = {}) {
  if (questStage(q, qs, inv, kills) !== 'ready') return null;
  for (const [id, n] of Object.entries(q.need || {})) removeItem(inv, id, n);
  const base = q.reward || {};
  const r = { coins: boostAmount(base.coins || 0, boost, 'coins'), exp: boostAmount(base.exp || 0, boost, 'exp'), items: { ...(base.items || {}) } };
  inv.coins += r.coins;
  for (const [id, n] of Object.entries(r.items)) addItem(inv, itemDefs, id, n);
  qs[q.id] = 'done';
  return r;
}

// 모든 의뢰를 처음(아직 안 맡음)으로
export function resetQuests(qs, story = null) {
  for (const id of Object.keys(qs)) delete qs[id];
  if (story) {
    story.seen.length = 0;
    for (const id of Object.keys(story.kills)) delete story.kills[id];
  }
}
