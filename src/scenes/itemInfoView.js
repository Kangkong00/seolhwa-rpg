// 아이템 정보창의 내용(docs/spec/feedback_1015.md 5·6). 그리기는 src/ui/itemInfo.js.
// 능력치는 지금 낀 것과 비교해 ▲(초록)/▼(빨강). 전리품 설명은 가게(buys)·무예 재료(cost)·의뢰(need)에서 자동으로 만듦.
import { engravedWeapon, engravedName, runeText } from '../core/engrave.js';
import { weaponAttack, swingSpeedLabel, levelOk } from '../core/stats.js';
import { josa } from '../ui/josa.js';
import { formatNum, num1, pct1 } from '../ui/format.js';
import { refinedStats } from '../core/refine.js';

const SLOT_KIND = { weapon: '무기', outfit: '옷', head: '머리', arms: '팔', feet: '발', wrist: '팔찌' };

// 먹은 덤 글자: "10초 동안 받는 데미지 −20%"
export function effectText(e) {
  const parts = [];
  if (e.damageCut) parts.push(`받는 데미지 −${Math.round(e.damageCut * 100)}%`);
  if (e.speed) parts.push(`걸음 +${Math.round(e.speed * 100)}%`);
  return `${Math.round(e.ms / 1000)}초 동안 ${parts.join('·')}`;
}

// 쓰는 물건 효과 한 줄(가게·정보창 공용). 숨은 물건(산삼)은 설명만 — 효과는 적지 않음
export function useText(def) {
  const u = def && def.use;
  if (!u || def.secret) return '';
  const cd = u.cooldownMs ? ` · 기다림 ${u.cooldownMs / 1000}초` : '';
  if (u.buff) return `공격력 +${Math.round(u.buff.attackMul * 100)}% ${Math.round(u.buff.ms / 1000)}초 (술은 한 번에 하나)`;
  if (u.healRatio) return `최대 체력의 ${Math.round(u.healRatio * 100)}% 회복${u.effect ? ` + ${effectText(u.effect)}` : ''}${cd}`;
  if (u.healFull) return `체력 전부 회복${cd}`;
  if (u.heal) return `체력 ${u.heal} 회복${cd}`;
  return '';
}

export function kindLabel(def) {
  if (def.slot) return SLOT_KIND[def.slot] || '장비';
  if (def.use && def.use.returnTo) return '쓰는 것';
  if (def.use && def.use.buff) return '술';
  if (def.use) return '먹을거리';
  return '전리품';
}

// 능력치 줄들: [{ text, cmp(+1/-1/0), diff }]
// plus: 이 물건이 다듬어진 정도(신발·토시)
export function itemStats(s, def, plus = 0, runes = null) {
  const cfg = s.d.recipes.refine;
  const mine = refinedStats(def, plus, cfg);
  const worn = def.slot ? refinedStats(s.itemDefs[s.equip.equipped[def.slot]], s.equip.plus[def.slot], cfg) : {};
  const lv = s.progress.level;
  const eq = s.equip.equipped;
  const out = [];
  const cmpLine = (label, value, cur, fmt = (v) => formatNum(v)) => {
    const diff = value - cur;
    out.push({ text: `${label} ${fmt(value)}`, cmp: Math.sign(diff), diff: fmt(Math.abs(diff)) });
  };
  if (def.slot === 'weapon') {
    // 새긴 칼은 새김을 더한 값으로
    const w = engravedWeapon(s.weaponDefs[def.id], runes, s.weaponDefs, s.d.fusion.weapon);
    const atk = weaponAttack(def.id, { [def.id]: w }, s.cfg.attack.damage, lv, s.d.economy.levels);
    const cur = weaponAttack(eq.weapon, s.statWeapons || s.weaponDefs, s.cfg.attack.damage, lv, s.d.economy.levels);
    if (eq.weapon === def.id) out.push({ text: `공격력 ${formatNum(atk)}` });
    else cmpLine('공격력', atk, cur);
    out.push({ text: `휘두르기 ${swingSpeedLabel(w)}` });
  } else if (def.slot === 'feet') {
    const v = mine.speed || 0;
    const cur = worn.speed || 0;
    const pct = (x) => `+${pct1(x)}%`;
    if (eq.feet === def.id) out.push({ text: `걸음 ${pct(v)}` });
    else cmpLine('걸음', v, cur, (x) => (x >= 0 ? pct(x) : `${pct1(x)}%`));
  } else if (def.slot === 'wrist') {
    // 팔찌: 능력치 이름대로 한 줄씩
    const st = def.stats || {};
    if (st.maxHp) out.push({ text: `최대 체력 +${st.maxHp}` });
    if (st.healMul) out.push({ text: `회복 +${Math.round(st.healMul * 100)}%` });
    if (st.critChance) out.push({ text: `회심 +${Math.round(st.critChance * 100)}%` });
    if (st.attack) out.push({ text: `공격력 +${st.attack}` });
    if (st.cooldownCut) out.push({ text: `무예 기다림 −${Math.round(st.cooldownCut * 100)}%` });
  } else if (def.slot) {
    const v = mine.defense || 0;
    const cur = worn.defense || 0;
    if (eq[def.slot] === def.id) out.push({ text: `방어력 ${num1(v)}` });
    else cmpLine('방어력', v, cur, num1);
  } else if (def.use) {
    if (def.use.healFull) out.push({ text: '체력 전부 회복' });
    else if (def.use.heal) out.push({ text: `체력 ${def.use.heal} 회복` });
    if (def.use.returnTo) out.push({ text: '마을 성황당 앞으로 돌아감' });
  }
  return out;
}

// 설명 줄들: desc가 있으면 그것, 전리품은 쓰임을 자동으로
export function itemDesc(s, def, paint = null, runes = null) {
  const lines = [];
  for (const r of runes || []) lines.push(`새김: ${runeText(r, s.d.fusion.weapon)}`);
  if (paint) lines.push(`궤적: ${paint.name} (${paint.desc})`);
  if (def.desc) lines.push(def.desc);
  const ut = useText(def);
  if (ut) lines.push(ut);
  if (!def.slot && !def.use && !def.secret) { // 숨은 물건(secret)은 도움말을 붙이지 않음(docs/spec/secrets.md)
    if (def.anyShop) lines.push('어느 가게에서나 팔 수 있다.');
    else {
      const who = s.d.npcs.npcs.filter((n) => n.shop && (n.shop.buys || []).includes(def.id)).map((n) => n.name);
      if (who.length) lines.push(`${who.join('·')}에게 팔 수 있다.`);
    }
    const skills = s.skills.filter((sk) => sk.cost && sk.cost.items && sk.cost.items[def.id]).map((sk) => sk.name);
    if (skills.length) lines.push(`무예(${skills.join('·')})를 배울 때 쓴다.`);
    const goods = Object.values(s.itemDefs).filter((g) => g.shopPrice && g.shopPrice.items && g.shopPrice.items[def.id]).map((g) => g.name);
    if (goods.length) lines.push(`${josa(goods.join('·'), '을', '를')} 살 때 쓴다.`);
    const paints = s.d.recipes.paints.filter((p) => p.items[def.id]).map((p) => p.name);
    if (paints.length) lines.push(`대장장이가 칼에 ${paints.join('·')} 궤적을 입힐 때 쓴다.`);
    const crafts = [...new Set(s.d.recipes.crafts.filter((r) => r.items[def.id]).map((r) => s.itemDefs[r.gives].name))];
    if (crafts.length) lines.push(`${josa(crafts.join('·'), '을', '를')} 만들 때 쓴다.`);
    const rf = s.d.recipes.refine;
    if (rf.hides.some((h) => h.item === def.id)) lines.push('신발·토시를 다듬을 때 쓴다.');
    const quests = Object.values(s.questDefs).filter((q) => q.need && q.need[def.id] && s.quests[q.id] !== 'done');
    if (quests.length) lines.push(`의뢰 「${quests[0].name}」에 쓴다.`);
  }
  return lines;
}

function levelWarn(s, def) {
  if (def.level && !levelOk(def, s.progress.level)) return `레벨 ${def.level}부터`;
  return '';
}

// PC 마우스를 올렸을 때 작은 창 글자
export function tipText(s, def) {
  const st = itemStats(s, def).map((x) => x.text).join(', ');
  const warn = levelWarn(s, def);
  return [def.name, kindLabel(def), st, warn].filter(Boolean).join(' · ');
}

// context: { type: 'bag', index } | { type: 'slot', slot } | { type: 'buy', onBuy, price(글자) } | { type: 'sell', onSell }
export function openItemInfo(s, id, context) {
  const def = s.itemDefs[id];
  if (!def) return;
  const warn = levelWarn(s, def);
  const plus = context.type === 'slot' ? s.equip.plus[context.slot] || 0 : context.type === 'bag' ? (s.equip.bag[context.index] || {}).plus || 0 : 0;
  const runes = def.slot !== 'weapon' ? null : context.type === 'slot' ? s.equip.weaponRunes : context.type === 'bag' ? (s.equip.bag[context.index] || {}).runes : null;
  const actions = [];
  if (context.type === 'bag') {
    if (def.slot) actions.push({ label: '끼기', primary: true, disabled: !!warn, onClick: () => { s.itemInfo.hide(); s.equipFromBagIndex(context.index); } });
    else if (def.use) actions.push({ label: def.use.buff ? '마시기' : '쓰기', primary: true, disabled: !!warn, onClick: () => { s.itemInfo.hide(); s.useBagItem(context.index); } });
    actions.push({ label: '버리기', onClick: () => openDrop(s, id, 1) });
  } else if (context.type === 'slot') {
    if (def.slot !== 'outfit') actions.push({ label: '벗기', primary: true, onClick: () => { s.itemInfo.hide(); s.takeOff(context.slot); } });
    actions.push({ label: '벗고 버리기', disabled: true, onClick: () => {} }); // 낀 것은 버릴 수 없음
  } else if (context.type === 'buy') {
    actions.push({ label: '사기', primary: true, onClick: () => { s.itemInfo.hide(); context.onBuy(); } });
  } else if (context.type === 'sell') {
    actions.push({ label: '팔기', primary: true, onClick: () => { s.itemInfo.hide(); context.onSell(); } });
  }
  s.itemInfo.show({
    def: runes && runes.length ? { ...def, name: engravedName(def.name, runes, s.d.fusion.weapon) } : def,
    kind: `${kindLabel(def)}${plus ? ` · 다듬기 +${plus}` : ''}${context.type === 'slot' ? ' · 끼고 있음' : ''}`,
    stats: itemStats(s, def, plus, runes),
    warn,
    desc: itemDesc(s, def, def.slot === 'weapon' ? s.paintDef(context.type === 'slot' ? s.equip.weaponPaint : context.type === 'bag' ? (s.equip.bag[context.index] || {}).paint : '') : null, runes),
    price: context.type === 'buy' && context.price ? `값 ${context.price}` : def.sellPrice ? `파는 값 ${s.coinsText(def.sellPrice)}` : '',
    actions,
  });
}

// 버리기(docs/spec/feedback_1020.md 10): 여러 개면 수량 고르기(1 · 10 · 전부 · −/+), "○○ N개를 버릴까요?"
export function openDrop(s, id, n) {
  const def = s.itemDefs[id];
  const have = s.equip.bag.reduce((a, e) => a + (e.id === id ? e.n : 0), 0);
  if (!def || have <= 0) return s.itemInfo.hide();
  n = Math.max(1, Math.min(have, n));
  const actions = [];
  if (have > 1) {
    const q = (label, v) => actions.push({ label, onClick: () => openDrop(s, id, v) });
    q('−', n - 1);
    q('+', n + 1);
    q('1', 1);
    if (have >= 10) q('10', 10);
    q('전부', have);
  }
  actions.push({ label: `버리기 ${n}개`, primary: true, onClick: () => { s.itemInfo.hide(); s.dropFromBag(id, n); } });
  s.itemInfo.show({
    def,
    kind: `${kindLabel(def)} · 가진 것 ${have}개`,
    desc: [`${def.name} ${n}개를 버릴까요?`, '발 앞 바닥에 떨어지고, 60초 안에는 다시 주울 수 있습니다.'],
    actions,
  });
}
