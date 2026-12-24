// 대장장이 「새기기」(무기 합성, docs/spec/fusion_design.md 2): 손에 든 칼 + 가방의 칼 → (칸이 찼으면 바꿀 칸) → 확인 → 장면. 규칙은 src/core/engrave.js
import { canEngrave, engrave, engravedName, runeText } from '../core/engrave.js';
import { playFusion } from '../ui/fusionScene.js';
import { itemIcon } from '../ui/itemIcon.js';
import { josa } from '../ui/josa.js';

export const engraveMenu = {
  engrave(message = '') {
    const s = this.s;
    const { itemDefs, weaponDefs, equip } = s;
    const cfg = s.d.fusion.weapon;
    const w = itemDefs[equip.equipped.weapon];
    const runes = equip.weaponRunes || [];
    const now = runes.length ? `\n새김 ${runes.length}/${cfg.max}: ${runes.map((r) => runeText(r, cfg)).join(' / ')}` : `\n새김 0/${cfg.max}`;
    this.panel.render({
      title: `${this.npc.name} · 새기기`,
      text: message || (w ? `${engravedName(w.name, runes, cfg)}에 다른 칼을 녹여 그 성질을 새겨 주지. 녹인 칼은 사라지네.${now}` : '새길 칼을 먼저 손에 들고 오게.'),
      list: !w ? [] : equip.bag.map((e, i) => [e, i]).filter(([e]) => weaponDefs[e.id]).map(([e, i]) => {
        const c = canEngrave(equip, itemDefs, weaponDefs, i, cfg, s.d.recipes.refine.hides);
        return {
          icon: itemIcon(itemDefs[e.id]),
          label: engravedName(itemDefs[e.id].name, e.runes, cfg),
          sub: c.price ? `${this.needText(c.price)} · 성공 ${Math.round(c.rate * 100)}%${c.ok ? '' : ' · 모자람'}` : c.reasons.join(', '),
          disabled: !c.ok,
          onClick: () => (runes.length >= cfg.max ? this.engraveSlot(i, c) : this.engraveAsk(i, c, 0)),
        };
      }),
      empty: w ? '가방에 녹일 칼이 없습니다' : ' ',
      actions: this.back(),
      onClose: () => this.close(),
    });
  },

  // 두 칸이 찼으면 어느 새김을 바꿀지
  engraveSlot(i, c) {
    const s = this.s;
    const cfg = s.d.fusion.weapon;
    this.panel.render({
      title: `${this.npc.name} · 새기기`,
      text: '자리가 다 찼구먼. 성공하면 어느 새김을 지우고 새로 새길까?',
      list: s.equip.weaponRunes.map((r, k) => ({ label: `${k + 1}번 새김`, sub: runeText(r, cfg), onClick: () => this.engraveAsk(i, c, k) })),
      actions: [{ label: '다시 고르기', onClick: () => this.engrave() }],
      onClose: () => this.close(),
    });
  },

  engraveAsk(i, c, at) {
    const s = this.s;
    const cfg = s.d.fusion.weapon;
    const e = s.equip.bag[i];
    const sub = engravedName(s.itemDefs[e.id].name, e.runes, cfg);
    this.panel.render({
      title: `${this.npc.name} · 새기기`,
      text: `${josa(sub, '을', '를')} 녹여 ${s.itemDefs[s.equip.equipped.weapon].name}에 새길까? 성공 ${Math.round(c.rate * 100)}%\n드는 것: ${this.priceText(c.price)}\n무엇이 새겨질지는 두드려 봐야 아네. 실패하면 ${josa(sub, '과', '와')} 값만 사라지고, 손에 든 칼은 멀쩡하네.`,
      actions: [
        { label: '새기기', primary: true, onClick: () => this.engraveGo(i, at) },
        { label: '그만두기', onClick: () => this.engrave() },
      ],
      onClose: () => this.close(),
    });
  },

  engraveGo(i, at, seed = Math.floor(Math.random() * 4294967296)) {
    const s = this.s;
    const cfg = s.d.fusion.weapon;
    const { itemDefs, equip } = s;
    const main = itemDefs[equip.equipped.weapon];
    const sub = itemDefs[(equip.bag[i] || {}).id];
    const r = engrave(equip, itemDefs, s.weaponDefs, i, cfg, s.d.recipes.refine.hides, seed, at);
    if (!r.ok) return this.engrave(r.reasons.join(', '));
    s.setWeapon(main.id);
    this.changed();
    const name = engravedName(main.name, equip.weaponRunes, cfg);
    playFusion({
      a: itemIcon(main),
      b: itemIcon(sub),
      result: r.success ? (r.great ? 'great' : 'ok') : 'fail',
      name: r.success ? name : '녹아내렸다…',
      sub: r.success ? `${r.great ? '대성공! ' : ''}${runeText(r.rune, cfg)}` : `${josa(sub.name, '이', '가')} 사라졌습니다. ${josa(main.name, '은', '는')} 그대로입니다`,
      onReveal: () => s.sfx.play(r.success ? 'levelUp' : 'playerHurt'),
      onDone: () => {
        if (this.npc) this.engrave(r.success ? `${name}! 새 성질이 제대로 붙었네.\n${runeText(r.rune, cfg)}` : '쇠가 말을 안 듣는구먼. 자네 칼은 멀쩡하니 너무 상심 말게.');
      },
    });
  },
};
