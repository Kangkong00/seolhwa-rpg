// 사람(NPC) 창의 내용: 처음 인사 → 사기 · 팔기 · 무예 배우기 · 대화(의뢰).
// 규칙은 src/core(shop·skills·quests), 그리기는 src/ui/npcPanel.js. scene은 MapScene.
import { buyFromShop, sellToShop, shopBuysItem, goodsPrice, maxAffordable } from '../core/shop.js';
import { levelOk } from '../core/stats.js';
import { canLearn, learnSkill } from '../core/skills.js';
import { questStage, questCount, acceptQuest, turnInQuest } from '../core/quests.js';
import { countItem } from '../core/equipment.js';
import { canPaint, applyPaint, clearPaint } from '../core/paint.js';
import { canRefine, refine, refinedStats } from '../core/refine.js';
import { plusName } from '../ui/equipmentPanel.js';
import { num1, pct1 } from '../ui/format.js';
import { maxCraft, craft, tryMix } from '../core/craft.js';
import { itemIcon, charIcon, paintIcon } from '../ui/itemIcon.js';
import { josa } from '../ui/josa.js';
import { engraveMenu } from './engraveMenu.js';
import { fusionMenu } from './fusionMenu.js';
import { openItemInfo, useText } from './itemInfoView.js';

const MENU_LABEL = { buy: '사기', sell: '팔기', learn: '무예 배우기', paint: '꾸미기', craft: '만들기', refine: '다듬기', mix: '섞어 보기', fuse: '합치기', engrave: '새기기', legend: '돌 얹기', talk: '대화' };

export class NpcMenu {
  constructor(scene) {
    this.s = scene;
    this.npc = null;
    this.lineIndex = {};
  }

  get panel() {
    return this.s.npcPanel;
  }

  coins(v) {
    return this.s.coinsText(v);
  }

  open(npc) {
    this.npc = npc;
    this.home(this.greeting());
  }

  // 첫인사(이야기 진행에 따라 바뀜, data/story.json npcs)
  greeting() {
    const t = this.s.story.npcTalk(this.npc.id);
    return (t && t.greeting) || this.npc.greeting;
  }

  close() {
    this.npc = null;
    this.s.setNpcOpen(false);
  }

  // 사고팔거나 배운 뒤: 저장 + 위쪽 표시 갱신
  changed() {
    this.s.refreshStatus();
    this.s.save();
  }

  menuActions() {
    return this.npc.menu.map((m) => ({ label: MENU_LABEL[m], onClick: () => this[m]() }));
  }

  home(text) {
    this.panel.render({ title: this.npc.name, text, actions: this.menuActions(), onClose: () => this.close() });
  }

  back(extra = []) {
    return [...extra, { label: '돌아가기', onClick: () => this.home(this.greeting()) }];
  }

  // ---------- 사기 ----------
  buy(message = '') {
    const { itemDefs, equip } = this.s;
    // 숨은 물건(secret)은 가게 목록에 두지 않음(docs/spec/secrets.md)
    const goods = ((this.npc.shop && this.npc.shop.sells) || []).filter((g) => itemDefs[g.id] && !itemDefs[g.id].secret);
    this.panel.render({
      title: `${this.npc.name} · 사기`,
      text: message || `가진 엽전: ${this.coins(equip.coins)}`,
      list: goods.map((g) => {
        const def = itemDefs[g.id];
        const price = goodsPrice(g, def);
        // 레벨이 모자라도 사기는 막지 않음(미리 사 둘 수 있게, 임시) — 빨강으로 알림만
        const lvWarn = def.level && !levelOk(def, this.s.progress.level) ? `레벨 ${def.level}부터` : '';
        return {
          icon: itemIcon(def),
          label: def.name,
          sub: lvWarn || this.useText(def),
          subWarn: !!lvWarn,
          right: this.priceText(price),
          disabled: maxAffordable(equip, price) < 1,
          onClick: () => openItemInfo(this.s, g.id, { type: 'buy', price: this.priceText(price), onBuy: () => this.buyCount(g, def) }),
        };
      }),
      empty: '지금은 파는 물건이 없습니다',
      actions: this.back(),
      onClose: () => this.close(),
    });
  }

  useText(def) {
    return useText(def);
  }

  // 값 글자: "2냥 + 쥐가죽 5"
  priceText(price) {
    const parts = [];
    if (price.coins || !Object.keys(price.items).length) parts.push(this.coins(price.coins));
    for (const [id, n] of Object.entries(price.items)) parts.push(`${this.s.itemDefs[id] ? this.s.itemDefs[id].name : id} ${n}`);
    return parts.join(' + ');
  }

  // 재료 값이 있으면 가진 재료도 함께 보여 줌
  haveText(price) {
    const parts = [`가진 엽전 ${this.coins(this.s.equip.coins)}`];
    for (const id of Object.keys(price.items)) parts.push(`${this.s.itemDefs[id] ? this.s.itemDefs[id].name : id} ${countItem(this.s.equip, id)}`);
    return parts.join(', ');
  }

  priceTimes(price, n) {
    const items = {};
    for (const [id, k] of Object.entries(price.items)) items[id] = k * n;
    return { coins: price.coins * n, items };
  }

  buyCount(g, def) {
    const price = goodsPrice(g, def);
    const max = maxAffordable(this.s.equip, price);
    if (max < 1) return this.buy(Object.keys(price.items).length ? `모자랍니다 (${this.haveText(price)})` : '엽전이 모자랍니다');
    this.panel.render({
      title: `${this.npc.name} · 사기`,
      text: `${def.name} 몇 개 살까요? (하나에 ${this.priceText(price)}, ${this.haveText(price)})`,
      count: {
        max,
        value: 1,
        label: (n) => `${n}개 사기 · ${this.priceText(this.priceTimes(price, n))}`,
        onConfirm: (n) => {
          const r = buyFromShop(this.s.equip, this.s.itemDefs, this.npc.shop, g.id, n);
          if (r.ok) {
            this.s.sfx.play('coin');
            this.changed();
            this.buy(`${def.name} ${n}개를 샀습니다 (−${this.priceText({ coins: r.cost, items: r.items })})`);
          } else {
            this.buy(r.reason);
          }
        },
      },
      actions: [{ label: '돌아가기', onClick: () => this.buy() }],
      onClose: () => this.close(),
    });
  }

  // ---------- 팔기 ----------
  sell(message = '') {
    const { itemDefs, equip } = this.s;
    const shop = this.npc.shop;
    const ids = [...new Set(equip.bag.map((e) => e.id))].filter((id) => shopBuysItem(shop, id, itemDefs[id]));
    const wants = (shop.buys || []).map((id) => itemDefs[id] && itemDefs[id].name).filter(Boolean).join(', ');
    this.panel.render({
      title: `${this.npc.name} · 팔기`,
      text: message || `${josa(wants, '을', '를')} 사 줍니다. 가진 엽전: ${this.coins(equip.coins)}`,
      list: ids.map((id) => {
        const def = itemDefs[id];
        const n = countItem(equip, id);
        return {
          icon: itemIcon(def),
          label: `${def.name} ×${n}`,
          sub: `하나에 ${this.coins(def.sellPrice || 0)}`,
          onClick: () => openItemInfo(this.s, id, { type: 'sell', onSell: () => this.sellCount(id, def, n) }),
        };
      }),
      empty: '이 가게가 사 줄 물건이 가방에 없습니다',
      actions: this.back(),
      onClose: () => this.close(),
    });
  }

  sellCount(id, def, have) {
    this.panel.render({
      title: `${this.npc.name} · 팔기`,
      text: `${def.name} 몇 개 팔까요? (가진 것 ${have}개, 하나에 ${this.coins(def.sellPrice || 0)})`,
      count: {
        max: have,
        value: have,
        label: (n) => `${n}개 팔기 · ${this.coins((def.sellPrice || 0) * n)}`,
        onConfirm: (n) => {
          const r = sellToShop(this.s.equip, this.s.itemDefs, this.npc.shop, id, n);
          if (r.ok) {
            this.s.sfx.play('coin');
            this.changed();
            this.sell(`${def.name} ${n}개를 팔았습니다 (+${this.coins(r.coins)})`);
          } else {
            this.sell(r.reason);
          }
        },
      },
      actions: [{ label: '돌아가기', onClick: () => this.sell() }],
      onClose: () => this.close(),
    });
  }

  // ---------- 만들기: 약·음식(docs/spec/feedback_1104.md 3-2) ----------
  craft(message = '') {
    const { itemDefs, equip } = this.s;
    this.panel.render({
      title: `${this.npc.name} · 만들기`,
      text: message || `재료를 가져오면 만들어 드립니다. 가진 엽전: ${this.coins(equip.coins)}`,
      list: this.s.d.recipes.crafts.filter((r) => r.npc === this.npc.id).map((r) => {
        const def = itemDefs[r.gives];
        const max = maxCraft(equip, r);
        return {
          icon: itemIcon(def),
          label: `${def.name} ×${r.n}`,
          sub: `${this.needText(r)} · ${this.useText(def) || def.desc}`,
          right: max ? `${max}번` : '',
          disabled: !max,
          onClick: () => this.craftCount(r, def, max),
        };
      }),
      actions: this.back(),
      onClose: () => this.close(),
    });
  }

  craftCount(r, def, max) {
    const price = { coins: r.coins || 0, items: r.items };
    this.panel.render({
      title: `${this.npc.name} · 만들기`,
      text: `${def.name} — 몇 번 만들까요? (한 번에 ${r.n}개, ${this.priceText(price)})`,
      count: {
        max,
        value: 1,
        unit: '번',
        label: (n) => `${def.name} ${r.n * n}개 만들기 · ${this.priceText(this.priceTimes(price, n))}`,
        onConfirm: (n) => {
          const c = craft(this.s.equip, this.s.itemDefs, r, n);
          if (!c.ok) return this.craft(c.reason);
          this.s.sfx.play('learn');
          this.changed();
          this.craft(`${def.name} ${c.made}개를 만들었습니다`);
        },
      },
      actions: [{ label: '돌아가기', onClick: () => this.craft() }],
      onClose: () => this.close(),
    });
  }

  // ---------- 섞어 보기: 숨은 조합(docs/spec/secrets.md) — 가진 것 가운데 둘을 고름. 틀리면 그대로 돌려줌 ----------
  mix(message = '', first = null) {
    const { itemDefs, equip } = this.s;
    const found = this.s.d.recipes.mixes.filter((m) => m.npc === this.npc.id && this.s.d.secretsFound.includes(m.key));
    const ids = [...new Set(equip.bag.map((e) => e.id))].filter((id) => !itemDefs[id].slot && id !== first && id !== 'item_return_charm');
    const known = first ? [] : found.map((m) => ({
      icon: itemIcon(itemDefs[m.gives]),
      label: itemDefs[m.gives].name,
      sub: this.needText(m),
      right: '찾음',
      disabled: maxCraft(equip, m) < 1,
      onClick: () => this.mixMake(m),
    }));
    this.panel.render({
      title: `${this.npc.name} · 섞어 보기`,
      text: message || (first ? `${itemDefs[first].name}에 무엇을 섞을까요?` : '무엇과 무엇을 섞어 볼까요? 안 맞으면 그대로 돌려드립니다.'),
      list: [...known, ...ids.map((id) => ({
        icon: itemIcon(itemDefs[id]),
        label: `${itemDefs[id].name} ×${countItem(equip, id)}`,
        onClick: () => (first ? this.mixTry(first, id) : this.mix('', id)),
      }))],
      empty: '섞어 볼 것이 가방에 없습니다',
      actions: first ? [{ label: '다시 고르기', onClick: () => this.mix() }] : this.back(),
      onClose: () => this.close(),
    });
  }

  mixTry(a, b) {
    const { hit, short } = tryMix(this.s.equip, this.s.d.recipes.mixes, this.npc.id, a, b);
    const names = [a, b].map((id) => this.s.itemDefs[id].name).join(' + ');
    if (!hit) return this.mix(`${names}… 아무 일도 일어나지 않았습니다. 그대로 돌려드립니다.`);
    if (short) return this.mix(`${names}… 무언가 될 듯합니다! 그런데 양이 모자랍니다.`);
    return this.mixMake(hit);
  }

  mixMake(m) {
    const r = craft(this.s.equip, this.s.itemDefs, m, 1);
    if (!r.ok) return this.mix(r.reason);
    const fresh = !this.s.d.secretsFound.includes(m.key);
    if (fresh) this.s.d.secretsFound.push(m.key);
    this.s.sfx.play(fresh ? 'levelUp' : 'learn');
    this.changed();
    const def = this.s.itemDefs[m.gives];
    return this.mix(`${fresh ? '처음 보는 것이 나왔습니다! ' : ''}${josa(def.name, '을', '를')} 얻었습니다. ${def.desc}`);
  }

  // ---------- 다듬기: 낀 신발(갖바치)·토시(포목점)를 +1~+3(docs/spec/feedback_1104.md 3-3) ----------
  refine(message = '') {
    const { itemDefs, equip } = this.s;
    const cfg = this.s.d.recipes.refine;
    const slot = cfg.npcs[this.npc.id];
    const what = slot === 'feet' ? '신발' : '토시';
    const def = itemDefs[equip.equipped[slot]];
    const plus = equip.plus[slot] || 0;
    const c = canRefine(equip, itemDefs, slot, cfg);
    const stat = (p) => { const st = refinedStats(def, p, cfg); return st.speed ? `걸음 +${pct1(st.speed)}%` : `방어력 ${num1(st.defense || 0)}`; };
    this.panel.render({
      title: `${this.npc.name} · 다듬기`,
      text: message || (def ? `낀 ${josa(what, '을', '를')} 다듬어 드립니다. 다른 ${josa(what, '으로', '로')} 바꾸면 다듬은 것은 앞 ${what}에 남습니다.` : `다듬을 ${josa(what, '을', '를')} 먼저 끼고 오세요.`),
      list: def ? [{
        icon: itemIcon(def),
        label: c.price ? `${plusName(def, plus)} → +${plus + 1}` : plusName(def, plus),
        sub: c.price ? `${this.needText(c.price)} · ${stat(plus)} → ${stat(plus + 1)}` : `${stat(plus)} · 더 다듬을 수 없습니다`,
        right: c.price ? '' : '끝',
        disabled: !c.ok,
        onClick: () => {
          const r = refine(equip, itemDefs, slot, cfg);
          if (!r.ok) return this.refine(`모자랍니다: ${r.reasons.join(', ')}`);
          this.s.sfx.play('learn');
          this.changed();
          this.refine(`${plusName(def, plus + 1)}! 한결 나아졌습니다. (${stat(plus + 1)})`);
        },
      }] : [],
      empty: `낀 ${josa(what, '이', '가')} 없습니다`,
      actions: this.back(),
      onClose: () => this.close(),
    });
  }

  // ---------- 꾸미기: 궤적 물감(docs/spec/feedback_1104.md 3-1) ----------
  // 손에 든 칼에 바름. 목록 → 한 번 묻기(재료가 사라지므로) → 바름
  paint(message = '') {
    const { itemDefs, equip } = this.s;
    const w = itemDefs[equip.equipped.weapon];
    const now = this.s.paintDef(equip.weaponPaint);
    const text = !w ? '꾸밀 칼을 먼저 손에 들고 오게.' : `손에 든 칼: ${w.name} · 궤적: ${now ? now.name : '본디 그대로'}`;
    const extra = now ? [{ label: '물감 지우기', onClick: () => this.paintClear(w, now) }] : [];
    this.panel.render({
      title: `${this.npc.name} · 꾸미기`,
      text: message || text,
      list: this.s.d.recipes.paints.map((p) => {
        const c = canPaint(equip, itemDefs, p);
        const on = !!w && now === p;
        return {
          icon: paintIcon(p),
          label: `${p.name} 궤적`,
          sub: `${this.needText(p)} · ${p.desc}`,
          right: on ? '바름' : '',
          disabled: !c.ok,
          onClick: () => this.paintAsk(w, now, p),
        };
      }),
      actions: this.back(extra),
      onClose: () => this.close(),
    });
  }

  // 재료마다 가진 것/드는 것: "물뱀 독니 1/2 + 구렁이 비늘 0/1"
  needText(p) {
    const parts = Object.entries(p.items).map(([id, n]) => `${this.s.itemDefs[id].name} ${countItem(this.s.equip, id)}/${n}`);
    if (p.coins) parts.unshift(this.coins(p.coins));
    return parts.join(' + ');
  }

  paintAsk(w, now, p) {
    this.panel.render({
      title: `${this.npc.name} · 꾸미기`,
      text: `${w.name}에 ${p.name} 물감을 바를까? ${p.desc}. 드는 것: ${this.priceText({ coins: p.coins || 0, items: p.items })}${now ? ` — 지금 바른 ${now.name} 물감은 사라지네.` : ''}`,
      actions: [
        {
          label: '바르기',
          primary: true,
          onClick: () => {
            const r = applyPaint(this.s.equip, this.s.itemDefs, p);
            if (!r.ok) return this.paint(`모자라네: ${r.reasons.join(', ')}`);
            this.painted();
            this.paint(`${w.name}에 ${p.name} 물감을 먹였네. 한번 휘둘러 보게!`);
          },
        },
        { label: '돌아가기', onClick: () => this.paint() },
      ],
      onClose: () => this.close(),
    });
  }

  paintClear(w, now) {
    this.panel.render({
      title: `${this.npc.name} · 꾸미기`,
      text: `${w.name}의 ${now.name} 물감을 지울까? 재료는 돌려줄 수 없네.`,
      actions: [
        { label: '지우기', primary: true, onClick: () => { clearPaint(this.s.equip); this.painted(); this.paint(`${w.name}, 본디 궤적으로 돌려놓았네.`); } },
        { label: '돌아가기', onClick: () => this.paint() },
      ],
      onClose: () => this.close(),
    });
  }

  painted() {
    this.s.sfx.play('learn');
    this.s.setWeapon(this.s.equip.equipped.weapon);
    this.changed();
  }

  // ---------- 무예 배우기 ----------
  costText(skill) {
    const parts = [];
    const c = skill.cost || {};
    if (c.coins) parts.push(this.coins(c.coins));
    for (const [id, n] of Object.entries(c.items || {})) parts.push(`${this.s.itemDefs[id] ? this.s.itemDefs[id].name : id} ${n}`);
    return parts.join(' + ');
  }

  learn(message = '') {
    const { skills, progress, equip, learned, itemDefs } = this.s;
    this.panel.render({
      title: `${this.npc.name} · 무예 배우기`,
      text: message || '무예는 엽전과, 몸으로 구해 온 것을 내고 배우는 걸세.',
      list: skills.filter((k) => !k.fused).map((sk) => {
        const known = learned.includes(sk.id);
        const c = canLearn(sk, progress, equip, learned, itemDefs, this.s.treeOpts());
        const req = `레벨 ${(sk.requires && sk.requires.level) || 1} · ${this.costText(sk)}`;
        return {
          icon: sk.image ? itemIcon({ icon: sk.image, name: sk.icon, iconText: sk.icon }) : charIcon(sk.icon),
          label: sk.name,
          sub: c.gone ? `${c.gone} 안에 들어 있음` : known ? `배움${sk.type === 'passive' ? ' · 패시브' : ''} · ${sk.desc}` : c.ok ? `${req} · 배울 수 있음` : `${req} · 모자람: ${c.reasons.join(', ')}`,
          right: known ? '배움' : c.gone ? '합쳐짐' : '',
          disabled: known || !c.ok,
          onClick: () => {
            const r = learnSkill(sk, progress, equip, learned, itemDefs, this.s.treeOpts());
            if (!r.ok) return this.learn(r.reasons.join(', '));
            this.s.sfx.play('learn');
            this.s.autoSlotSkill(sk.id); // 빈 무예 칸이 있으면 바로 넣음
            this.changed();
            this.s.refreshSkills();
            if (sk.type === 'passive') {
              this.s.refreshAfterPassive();
              this.learn(`${josa(sk.name, '을', '를')} 익혔네! ${sk.desc}. 몸에 배어 늘 켜져 있을 걸세.`);
            } else {
              this.learn(`${josa(sk.name, '을', '를')} 익혔네! ${sk.desc}. 공격 버튼 옆 무예 칸으로 쓰게(칸은 위쪽 '무예'에서 고름).`);
            }
          },
        };
      }),
      actions: this.back(),
      onClose: () => this.close(),
    });
  }

  // ---------- 대화 (의뢰가 있으면 의뢰) ----------
  // 성황당 돌무더기에 돌 얹기 = 첫 화면 전설 다시 보기(docs/spec/story.md 2)
  legend() {
    this.home(this.greeting());
    this.s.d.showLegend();
  }

  talk() {
    const q = this.s.story.quest;
    if (q && q.giver === this.npc.id) return this.questTalk(q);
    const t = this.s.story.npcTalk(this.npc.id);
    const lines = (t && t.lines) || this.npc.lines || [];
    const i = this.lineIndex[this.npc.id] || 0;
    this.lineIndex[this.npc.id] = i + 1;
    this.panel.render({
      title: this.npc.name,
      text: lines.length ? lines[i % lines.length] : this.greeting(),
      actions: this.back([{ label: '더 듣기', onClick: () => this.talk(), primary: true }]),
      onClose: () => this.close(),
    });
  }

  finishQuest(q) {
    const { equip, itemDefs, quests } = this.s;
    const r = turnInQuest(q, quests, equip, itemDefs, this.s.cfg.testBoost, this.s.d.story.kills);
    if (!r) return this.questTalk(q);
    this.s.sfx.play('learn');
    if (r.exp) this.s.gainExp(r.exp); // 주인공 머리 위에 "+N 경험"
    this.changed();
    const got = [r.coins ? this.coins(r.coins) : '', r.exp ? `경험치 ${r.exp}` : '', ...Object.entries(r.items || {}).map(([id, n]) => `${itemDefs[id].name} ${n}개`)].filter(Boolean).join(', ');
    this.questTalk(q, `${q.done}\n\n(「${q.name}」 마침 · 받은 것: ${got})`); // 알림으로 띄우면 말을 가림
    this.s.story.finished(q);
  }

  questTalk(q, notice = '') {
    const { equip, itemDefs, quests } = this.s;
    const kills = this.s.d.story.kills;
    const stage = questStage(q, quests, equip, kills);
    const n = questCount(q, equip, kills);
    const fill = (t) => t.replace('{have}', String(n.have)).replace('{need}', String(n.need));
    const view = { title: this.npc.name, onClose: () => this.close() };
    if (stage === 'offer') {
      // 권하는 레벨은 모자랄 때만 알림(막지는 않음)
      view.text = q.offer + (q.level > this.s.progress.level ? `\n\n(레벨 ${q.level}쯤이면 할 만합니다)` : '');
      view.actions = this.back([{
        label: q.accept,
        primary: true,
        onClick: () => {
          acceptQuest(q, quests);
          if (q.instant) return this.finishQuest(q);
          this.changed();
          this.s.story.refresh();
          this.questTalk(q);
        },
      }]);
    } else if (stage === 'progress') {
      view.text = fill(q.progress);
      view.actions = this.back();
    } else if (stage === 'ready') {
      view.text = fill(q.progress);
      view.actions = this.back([{
        label: q.turnIn,
        primary: true,
        onClick: () => this.finishQuest(q),
      }]);
    } else {
      view.text = notice || q.after;
      view.actions = this.back();
    }
    this.panel.render(view);
  }
}

Object.assign(NpcMenu.prototype, fusionMenu, engraveMenu);
