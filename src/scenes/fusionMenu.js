// 늙은 군관 「합치기」(docs/spec/fusion_design.md 1): 주 → 부 → 값·확률 → 한 번 더 묻기 → 합치는 장면. 규칙은 src/core/fusion.js
import { mainOk, subOk, canFuse, fuse } from '../core/fusion.js';
import { playFusion } from '../ui/fusionScene.js';
import { itemIcon, charIcon } from '../ui/itemIcon.js';
import { josa } from '../ui/josa.js';

export const skIcon = (sk) => (sk.image ? itemIcon({ icon: sk.image, name: sk.icon, iconText: sk.icon }) : charIcon(sk.icon));
const pct = (v) => Math.round(v * 100);

export const fusionMenu = {
  // 1번(주) 고르기 → 2번(부) 고르기
  fuse(message = '', main = null) {
    const s = this.s;
    const cfg = s.d.fusion.skill;
    const st = s.fuseState();
    const why = (sk) => (main ? (sk.id === main.id ? '첫째로 고름' : subOk(sk, st, cfg)) : mainOk(sk, st, cfg));
    const list = s.skills.filter((k) => k.type !== 'passive' && s.learned.includes(k.id) && !(main && k.id === main.id));
    const row = (sk) => {
      const no = why(sk);
      return {
        icon: skIcon(sk),
        label: s.skillDisplayName(sk),
        sub: no || `${cfg.energies[sk.fuse.energy].name} 기운 · 덧효과 ${cfg.effects[sk.fuse.effect].name}${sk.gen ? ` · ${sk.gen}차` : ''}`,
        right: `${s.masteryGrade(sk.id)}등급`,
        disabled: !!no,
        onClick: () => (main ? this.fuseAsk(main, sk) : this.fuse('', sk)),
      };
    };
    this.panel.render({
      title: `${this.npc.name} · 합치기`,
      text: message || (main
        ? `첫째는 ${s.skillDisplayName(main)}. 여기에 녹여 넣을 둘째 무예를 고르게. 둘째는 사라진다네.`
        : '두 무예를 하나로 합쳐 보겠나? 먼저 몸이 될 첫째 무예를 고르게. 움직임은 첫째를, 기운은 둘째를 따르지.'),
      list: list.map(row).sort((a, b) => a.disabled - b.disabled),
      empty: '배운 무예가 없습니다',
      actions: main ? [{ label: '다시 고르기', onClick: () => this.fuse() }] : this.back(),
      onClose: () => this.close(),
    });
  },

  // 값과 확률(결과는 "?")
  fuseAsk(main, sub, sure = false) {
    const s = this.s;
    const cfg = s.d.fusion.skill;
    const c = canFuse(main, sub, s.fuseState(), cfg);
    const [a, b] = [main, sub].map((k) => s.skillDisplayName(k));
    const cost = c.cost ? `${this.coins(c.cost.coins)} + ${c.cost.item ? `${s.itemDefs[c.cost.item].name} 1` : '우두머리 재료 1'}` : '';
    const no = c.ok ? '' : `\n${c.reason}`;
    const text = sure
      ? `${josa(b, '은', '는')} 새 무예 안으로 들어가 다시 배울 수 없습니다. 합칠까요?`
      : `${a} + ${b} → ?\n값 ${cost} · 성공 ${c.rate ? pct(c.rate) : '?'}%\n성공하면 ${josa(b, '이', '가')} 사라지고 ${a} 숙련이 1등급 깎입니다. 실패하면 값을 잃고 두 무예 숙련이 1등급씩 깎입니다.${no}`;
    this.panel.render({
      title: `${this.npc.name} · 합치기`,
      text,
      empty: ' ',
      list: sure ? [] : [
        { icon: skIcon(main), label: a, sub: '첫째 — 움직임', right: `${s.masteryGrade(main.id)}등급`, disabled: true },
        { icon: skIcon(sub), label: b, sub: `둘째 — ${cfg.energies[sub.fuse.energy].name} 기운`, right: `${s.masteryGrade(sub.id)}등급`, disabled: true },
      ],
      actions: [
        ...(c.ok ? [{ label: sure ? '합친다' : '합치기', onClick: () => (sure ? this.fuseGo(main, sub) : this.fuseAsk(main, sub, true)) }] : []),
        { label: sure ? '그만두기' : '다시 고르기', onClick: () => this.fuse() },
      ],
      onClose: () => this.close(),
    });
  },

  fuseGo(main, sub, seed = Math.floor(Math.random() * 4294967296)) {
    const s = this.s;
    const icons = [skIcon(main), skIcon(sub)];
    const names = [main, sub].map((k) => s.skillDisplayName(k));
    const r = fuse(main, sub, s.fuseState(), s.d.fusion.skill, { seed, mainName: names[0], date: new Date().toISOString().slice(0, 10) });
    if (!r.ok) return this.fuse(r.reason);
    const { rec } = r;
    for (const key of [rec.vision, rec.odd && 'odd_skill']) if (key && !s.d.secretsFound.includes(key)) s.d.secretsFound.push(key);
    s.refreshFused();
    if (rec.ok || rec.odd) s.autoSlotSkill(rec.id);
    s.refreshSkills();
    this.changed(); // 저장까지 끝낸 뒤 장면(도중에 꺼도 결과는 그대로)
    const sk = s.skills.find((k) => k.id === rec.id);
    const good = rec.ok || rec.odd;
    playFusion({
      a: icons[0],
      b: icons[1],
      result: rec.vision ? 'vision' : rec.ok ? (rec.great ? 'great' : 'ok') : rec.odd ? 'ok' : 'fail',
      name: good ? rec.name : '흩어졌다…',
      sub: good ? `${rec.great && rec.ok ? '대성공! ' : ''}${sk.desc}` : `${names[0]}·${names[1]} 숙련이 1등급씩 깎였습니다`,
      onReveal: () => s.sfx.play(good ? 'levelUp' : 'playerHurt'),
      onDone: () => {
        if (!this.npc) return;
        this.fuse(good
          ? `${josa(rec.name, '이', '가')} 자네 것이 되었네! 위쪽 '무예'에서 자세히 보고 이름도 고칠 수 있지.`
          : '기운이 엇나갔구먼. 몸에 더 붙이고 다시 오게.');
      },
    });
  },
};
