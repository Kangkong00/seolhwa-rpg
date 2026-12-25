// 무예창 = 트리(docs/spec/feedback_1022.md 5). 세로 줄 4개(검술·풍술·기공·심법) × 배우는 레벨 행, 칠성검무는 마지막 행 두 앞 무예 사이(docs/spec/feedback_1104.md 1), 무예끼리 선으로 이음.
// 칸 상태 3가지: 배움(밝게) / 지금 배울 수 있음(테두리 반짝) / 못 배움(흐림 + "레벨 N" 또는 "앞 무예 필요").
// 칸을 누르면 오른쪽 정보창: 이름·가지·레벨·값·기다림·지금 내 공격력으로 계산한 데미지·범위·설명·[무예 칸에 넣기].
// 배운 액티브 무예는 숙련 등급·다음 등급까지 막대(docs/spec/feedback_1024.md 4).
// 넣기를 누르면 무예 칸 9개(화면 숫자패드와 같은 3×3)가 나오고 화면 숫자패드도 깜빡임 — 어느 쪽 칸을 눌러도 그 칸에 넣음
// (다른 칸에 있으면 맞바꿈). 찬 칸은 [빼기]. 숫자패드 칸을 길게 누르면 그 칸을 고른 채 열림(showSlot).
// 배우기는 우물가 늙은 군관에게서(여기서는 보기만). 위쪽 '무예' 단추로 열고 닫음, PC는 K. getScene() = 지금 MapScene
import { renameFused, discardFused } from '../core/fusion.js';
import { placeInSlot, clearSlot, canLearn } from '../core/skills.js';
import { masteryProgress, masteryBonus, applyMastery, hasMastery, masteryName, nameRank, nextMasteryName } from '../core/mastery.js';
import { charIcon } from './itemIcon.js';
import { josa } from './josa.js';
import { formatNum } from './format.js';

function el(tag, cls = '', text = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

// 숙련 이름 단계 → 아이콘 테두리 class(docs/spec/feedback_1031.md 3): 은빛(5~9등급)·금빛(10등급). 감싼 칸에 붙임(아이콘은 그림이 오면 바뀜)
function rankClass(r) {
  return r === 2 ? ' rank-gold' : r === 1 ? ' rank-silver' : '';
}

// 무예 아이콘(그림이 오면 그림, 아직 없으면 한자)
function skillIcon(sk) {
  const box = charIcon(sk.icon);
  if (sk.image) {
    const img = document.createElement('img');
    img.alt = '';
    img.draggable = false;
    img.addEventListener('load', () => box.replaceWith(img), { once: true });
    img.src = sk.image;
  }
  return box;
}

const lv = (sk) => (sk.requires && sk.requires.level) || 1;

// 지금 내 공격력으로 계산한 데미지 글자(회심 빼고, 패시브 공격력 배율 포함)
export function skillDamageText(s, sk) {
  if (sk.type === 'passive') return '';
  const base = s.skillBase() * s.stats().attackMul;
  const n = (mul) => formatNum(Math.round(base * mul));
  switch (sk.kind) {
    case 'heal':
      return `체력 ${Math.round(sk.healRatio * 100)}% + ${sk.hotMs / 1000}초 동안 ${Math.round((sk.hotRatio || 0) * 100)}%${sk.burstMul ? ` · 둘레에 약 ${n(sk.burstMul)}` : ''}`;
    case 'chain':
    case 'swordRain':
    case 'shadows':
    case 'dragon':
      return `약 ${n(sk.damageMul)} × ${sk.hits - 1}번 + ${n(sk.lastDamageMul || sk.damageMul)}`;
    case 'spin':
      return `약 ${n(sk.damageMul)} × ${Math.floor(sk.spinMs / sk.tickMs)}번 (둘레 모두)`;
    case 'multi':
      return `약 ${n(sk.damageMul)} × 최대 ${sk.maxTargets}마리`;
    case 'ultimate':
      return `별 약 ${n(sk.damageMul)} × 7 + 끝 약 ${n(sk.finalDamageMul)}`;
    case 'still':
      return `약 ${n(sk.damageMul)} (둘레 모두 한꺼번에)`;
    case 'heaven':
      return `벼락 약 ${n(sk.damageMul)} × ${sk.waves} + 큰 칼 약 ${n(sk.finalDamageMul)}`;
    case 'stance':
      return `받아치면 약 ${n(sk.counterMul * s.cfg.impact.crit.damageMul)} (반드시 회심)`;
    case 'shout':
      return `약 ${n(sk.damageMul)} + 멈칫 ${sk.stunMs / 1000}초 (둘레 모두)`;
    case 'dash':
    case 'line':
    case 'projectile':
      return `약 ${n(sk.damageMul)} (지나는 길 모두)`;
    default:
      return `약 ${n(sk.damageMul || 1)}`;
  }
}

function rangeText(sk) {
  const r = Math.round; // 숙련 범위 +10%로 소수가 될 수 있음
  if (sk.kind === 'ultimate') return `별 7곳 반경 ${r(sk.starRadius)} · 끝 반경 ${r(sk.finalRadius)}`;
  if (sk.length) return `앞 ${r(sk.length)} × 폭 ${sk.width}`;
  if (sk.distance) return `앞 ${r(sk.distance)}${sk.width ? ` × 폭 ${sk.width}` : ''}`;
  if (sk.radius) return `반경 ${r(sk.radius)}`;
  return '';
}

export class SkillPanel {
  constructor(root, getScene) {
    this.root = root;
    this.getScene = getScene;
    this.open = false;
    this.sel = null; // 고른 무예 id
    this.placing = false; // 무예 칸 고르는 중
    this.slotSel = -1; // 숫자패드 칸을 길게 눌러 연 칸(docs/spec/feedback_1031.md 2)
    this.box = el('div', 'ad-box sk-box sk-tree-box');
    root.appendChild(this.box);
    this.watch = new ResizeObserver(() => this.open && this.drawLinks());
    root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === root) this.close();
    });
  }

  get s() {
    return this.getScene();
  }

  toggle() {
    if (this.open) this.close();
    else this.show();
  }

  show() {
    const s = this.s;
    if (!s || !s.pos) return;
    if (s.gridOn) s.setGridMode(false);
    if (s.equipPanel.open) s.setBagOpen(false);
    if (s.npcPanel.open) s.setNpcOpen(false);
    if (s.adminPanel && s.adminPanel.open) s.adminPanel.close();
    this.open = true;
    this.placing = false;
    this.slotSel = -1;
    this.message = '';
    this.root.hidden = false;
    s.setControlsVisible(false);
    s.hud.setSkillsOn(true);
    this.render();
  }

  // 숫자패드 i번 칸을 길게 누름: 그 칸을 고른 채 엶(무예가 있으면 그 무예 — 빼기·다른 칸으로)
  showSlot(i) {
    this.show();
    if (!this.open) return;
    const s = this.s;
    const id = s.skillSlots[i];
    this.slotSel = i;
    this.sel = id || null;
    this.message = id ? '' : `${i + 1}번 칸은 빈칸입니다 — 무예를 고른 뒤 「무예 칸에 넣기」`;
    this.render();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.placing = false;
    this.root.hidden = true;
    this.syncPad();
    const s = this.s;
    if (s && s.hud) {
      s.hud.setSkillsOn(false);
      if (!s.gridOn && !s.npcPanel.open && !s.equipPanel.open) s.setControlsVisible(true);
    }
  }

  changed(msg) {
    const s = this.s;
    s.refreshSkills();
    s.save();
    this.message = msg;
    this.placing = false;
    this.render();
  }

  // 칸 상태: learned / can(지금 배울 수 있음) / locked(+ 까닭 한 줄)
  stateOf(sk) {
    const s = this.s;
    if (s.learned.includes(sk.id)) return { st: 'learned', why: '' };
    const into = s.goneName(sk.id);
    if (into) return { st: 'gone', why: `${into}에 들어감` };
    const c = canLearn(sk, s.progress, s.equip, s.learned, s.itemDefs, s.treeOpts());
    if (c.ok) return { st: 'can', why: '배울 수 있음' };
    if (s.progress.level < lv(sk)) return { st: 'locked', why: `레벨 ${lv(sk)}` };
    if (c.needSkills && c.needSkills.length) return { st: 'locked', why: '앞 무예 필요' };
    return { st: 'can-cost', why: '값 모자람' };
  }

  node(sk) {
    const s = this.s;
    const { st, why } = this.stateOf(sk);
    const b = el('button', `sk-node ${st}${this.sel === sk.id ? ' sel' : ''}${sk.type === 'passive' ? ' passive' : ''}${rankClass(this.rankOf(sk))}`);
    b.type = 'button';
    b.dataset.id = sk.id;
    b.appendChild(skillIcon(sk));
    b.appendChild(el('span', 'sk-node-name', this.nameOf(sk)));
    const at = s.skillSlots.indexOf(sk.id);
    if (at >= 0) b.appendChild(el('span', 'sk-node-slot', String(at + 1)));
    // 무예 숙련 등급과 다음 등급까지 막대(docs/spec/feedback_1024.md 4)
    const mp = this.mastery(sk);
    if (mp) {
      b.appendChild(el('span', `sk-node-grade${mp.max ? ' max' : ''}`, String(mp.grade)));
      const bar = el('span', 'sk-node-bar');
      const fill = el('i');
      fill.style.width = `${mp.max ? 100 : Math.floor((mp.into / mp.need) * 100)}%`;
      bar.appendChild(fill);
      b.appendChild(bar);
    }
    if (why && st !== 'learned') b.appendChild(el('span', 'sk-node-why', why));
    b.addEventListener('click', () => {
      this.sel = sk.id;
      this.dropAsk = null;
      this.placing = false;
      this.message = '';
      this.render();
    });
    return b;
  }

  // 지금 등급의 이름·이름 단계(배우지 않았으면 기본 이름, docs/spec/feedback_1031.md 3)
  nameOf(sk) {
    const mp = this.mastery(sk);
    return mp ? masteryName(sk, mp.grade, this.s.d.skills.mastery) : sk.name;
  }

  rankOf(sk) {
    const mp = this.mastery(sk);
    return mp ? nameRank(mp.grade, this.s.d.skills.mastery) : 0;
  }

  // 배운 액티브 무예의 숙련(없으면 null): { grade, into, need, max }
  mastery(sk) {
    const s = this.s;
    const mc = s.d.skills.mastery;
    if (!mc || !hasMastery(sk) || !s.learned.includes(sk.id)) return null;
    return masteryProgress(s.d.skillMastery[sk.id] || 0, mc);
  }

  render() {
    if (!this.open) return;
    const s = this.s;
    const byId = Object.fromEntries(s.skills.map((k) => [k.id, k]));
    const job = s.skills[0] && s.skills[0].job;
    const mine = s.skills.filter((k) => !k.fused && (!job || k.job === job));
    const branches = (s.d.skills.branches || []).filter((b) => b.id !== 'final');
    const was = this.box.querySelector('.sk-tree');
    const scroll = was ? was.scrollTop : 0;
    this.box.replaceChildren();
    const head = el('div', 'ad-head');
    head.appendChild(el('div', 'ad-title', '무예'));
    head.appendChild(el('div', 'sk-head-help', '배우기는 우물가 늙은 군관에게서'));
    const closeBtn = el('button', '', '닫기');
    closeBtn.type = 'button';
    closeBtn.addEventListener('click', () => this.close());
    head.appendChild(closeBtn);
    this.box.appendChild(head);

    const main = el('div', 'sk-main');
    // 왼쪽: 트리(세로로 넘김)
    const tree = el('div', 'sk-tree ad-body');
    // 표(docs/spec/feedback_1104.md 1): 세로 줄 = 가지, 가로 행 = 배우는 레벨 구간(data/skills.json treeRows). 빈 자리는 비워 둠.
    // 끝 무예는 마지막 행, 두 앞 무예 가지 사이 가운데. 무예끼리 잇는 선은 칸 자리를 재어 drawLinks가 그림
    const cols = el('div', 'sk-cols');
    const starts = s.d.skills.treeRows || [1];
    const rowOf = (sk) => Math.max(0, starts.findLastIndex((v) => lv(sk) >= v));
    const put = (e, row, col) => {
      e.style.gridRow = String(row);
      e.style.gridColumn = col;
      cols.appendChild(e);
    };
    branches.forEach((br, c) => {
      put(el('div', 'sk-col-title', br.name), 1, String(c + 1));
      const cells = new Map(); // 같은 행에 둘이면(심법) 한 칸 안에 나란히
      for (const sk of mine.filter((k) => k.branch === br.id).sort((a, b) => lv(a) - lv(b))) {
        const r = rowOf(sk);
        if (!cells.has(r)) {
          cells.set(r, el('div', 'sk-cell'));
          put(cells.get(r), r + 2, String(c + 1));
        }
        cells.get(r).appendChild(this.node(sk));
      }
    });
    for (const sk of mine.filter((k) => k.branch === 'final')) {
      const at = (sk.requiresSkill || []).map((id) => branches.findIndex((b) => byId[id] && b.id === byId[id].branch)).filter((n) => n >= 0);
      const cell = el('div', 'sk-cell sk-final');
      const node = this.node(sk);
      node.appendChild(el('span', 'sk-final-tag', '끝'));
      cell.appendChild(node);
      put(cell, rowOf(sk) + 2, at.length ? `${Math.min(...at) + 1} / ${Math.max(...at) + 2}` : '1');
    }
    tree.appendChild(cols);
    // 합친 무예(docs/spec/fusion_design.md 1-4): 표 아래에 한 줄
    const fused = s.skills.filter((k) => k.fused);
    if (fused.length) {
      const f = el('div', 'sk-fused');
      f.appendChild(el('div', 'sk-col-title', `합친 무예 ${fused.length}/${s.d.fusion.skill.maxOwned}`));
      const row = el('div', 'sk-fused-row');
      for (const k of fused) row.appendChild(this.node(k));
      f.appendChild(row);
      tree.appendChild(f);
    }
    main.appendChild(tree);
    // 오른쪽: 정보창
    main.appendChild(this.info(byId[this.sel]));
    this.box.appendChild(main);
    if (this.message) this.box.appendChild(el('div', 'ad-msg', this.message));
    this.syncPad();
    // 칸을 눌러 다시 그려도 넘겨 둔 자리 그대로
    tree.scrollTop = scroll;
    this.drawLinks();
    this.watch.disconnect();
    this.watch.observe(cols); // 창 너비가 바뀌면(화면 돌림·「칸에 넣기」) 선도 다시
  }

  // 앞 무예 → 무예 선: 칸 자리를 재어 그림. 같은 행이면 가로로, 바로 아래면 세로로, 옆 줄이면 ㄴ·ㄱ 꺾은선. 앞 무예를 배웠으면 금빛
  drawLinks() {
    const cols = this.box.querySelector('.sk-cols');
    if (!cols) return;
    const NS = 'http://www.w3.org/2000/svg';
    const old = cols.querySelector('.sk-lines');
    if (old) old.remove();
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'sk-lines');
    const o = cols.getBoundingClientRect();
    const rect = (id) => {
      const n = cols.querySelector(`.sk-node[data-id="${id}"]`);
      if (!n) return null;
      const r = n.getBoundingClientRect();
      return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top, x: (r.left + r.right) / 2 - o.left, y: (r.top + r.bottom) / 2 - o.top };
    };
    const s = this.s;
    const lines = [];
    for (const sk of s.skills) for (const id of sk.requiresSkill || []) {
      const a = rect(id);
      const b = rect(sk.id);
      if (!a || !b) continue;
      let d;
      if (b.t < a.b) d = `M${a.r} ${a.y}H${b.l}`;
      else if (Math.abs(a.x - b.x) < 1) d = `M${a.x} ${a.b}V${b.t}`;
      else d = `M${a.x} ${a.b}V${b.t - 7}H${b.x}V${b.t}`;
      lines.push({ d, on: s.learned.includes(id), id: `${id}>${sk.id}` });
    }
    // 금빛 선이 위에 오게 나중에
    for (const l of lines.sort((a, b) => a.on - b.on)) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', l.d);
      p.setAttribute('data-link', l.id);
      if (l.on) p.setAttribute('class', 'on');
      svg.appendChild(p);
    }
    cols.prepend(svg);
  }

  // 「칸에 넣기」 중이면 화면 숫자패드도 창 위로 올라와 금빛으로 깜빡이고, 누르면 그 칸에 넣음(무예창 안 3×3과 같은 동작)
  syncPad() {
    const s = this.s;
    const pad = s && s.d && s.d.skillButtons;
    if (!pad) return;
    const sk = this.open && this.placing && this.sel ? s.skills.find((k) => k.id === this.sel) : null;
    pad.setPlacing(sk ? (i) => this.place(sk, i) : null);
    this.root.classList.toggle('placing', !!sk);
  }

  place(sk, i) {
    const s = this.s;
    placeInSlot(s.skillSlots, i, sk.id);
    this.slotSel = i;
    this.changed(`${josa(this.nameOf(sk), '을', '를')} ${i + 1}번 칸에 넣었습니다`);
  }

  info(sk) {
    const s = this.s;
    const box = el('div', 'sk-info');
    if (!sk) {
      box.appendChild(el('div', 'sk-info-help', '무예를 누르면 여기에 자세히 나옵니다. 배운 액티브 무예는 무예 칸(오른쪽 아래 숫자 칸)에 넣어 씁니다. 무예로 몬스터를 맞히면 숙련이 오릅니다.'));
      box.appendChild(this.slotRow(null));
      return box;
    }
    const brName = ((s.d.skills.branches || []).find((b) => b.id === sk.branch) || {}).name || '';
    const top = el('div', `sk-info-top${rankClass(this.rankOf(sk))}`);
    top.appendChild(skillIcon(sk));
    const t = el('div');
    t.appendChild(el('div', 'sk-info-name', this.nameOf(sk)));
    t.appendChild(el('div', 'sk-info-sub', sk.fused ? `합친 무예 · ${sk.gen}차${sk.rec.great ? ' · 대성공' : ''}` : `${brName}${sk.type === 'passive' ? ' · 패시브(늘 켜짐)' : ''} · 레벨 ${lv(sk)}`));
    top.appendChild(t);
    box.appendChild(top);
    const lines = [];
    // 숙련: 등급·막대·덤, 데미지·범위·기다림은 숙련을 더한 값으로
    const mp = this.mastery(sk);
    const mc = s.d.skills.mastery;
    const msk = mp ? applyMastery(sk, mp.grade, mc) : sk;
    if (mp) {
      const mb = masteryBonus(sk, mp.grade, mc);
      const row = el('div', 'sk-info-mastery');
      row.appendChild(el('span', `sk-m-grade${mp.max ? ' max' : ''}`, `숙련 ${mp.grade}등급`));
      const bar = el('span', 'sk-m-bar');
      const fill = el('i');
      fill.style.width = `${mp.max ? 100 : Math.floor((mp.into / mp.need) * 100)}%`;
      bar.appendChild(fill);
      row.appendChild(bar);
      row.appendChild(el('span', 'sk-m-num', mp.max ? '끝' : `${mp.into}/${mp.need}`));
      box.appendChild(row);
      const pct = (v) => Math.round(v * 100);
      const parts = [];
      if (mb.damageMul > 1) parts.push(`데미지 +${pct(mb.damageMul - 1)}%`);
      if (mb.healMul > 1) parts.push(`회복 +${pct(mb.healMul - 1)}%`);
      if (mb.counterMul > 1) parts.push(`반격 +${pct(mb.counterMul - 1)}%`);
      if (mb.cooldownCut > 0) parts.push(`기다림 −${pct(mb.cooldownCut)}%`);
      if (mb.rangeMul > 1) parts.push(`범위 +${pct(mb.rangeMul - 1)}%`);
      box.appendChild(el('div', 'sk-info-line sk-m-bonus', parts.length ? `숙련 덤 ${parts.join(' · ')}` : '숙련 덤 없음 — 이 무예로 몬스터를 맞히면 오름'));
      const nx = nextMasteryName(sk, mp.grade, mc);
      if (nx) box.appendChild(el('div', 'sk-info-line sk-m-next', `다음 이름: ${nx.name} (${nx.grade}등급)`));
    }
    const cost = sk.cost || {};
    const items = Object.entries(cost.items || {}).map(([id, n]) => `${(s.itemDefs[id] && s.itemDefs[id].name) || id} ${n}`);
    if (!sk.fused) lines.push(`값 ${s.coinsText(cost.coins || 0)}${items.length ? ` + ${items.join(', ')}` : ''}`);
    if (sk.type !== 'passive') lines.push(`기다림 ${Math.round((sk.cooldownMs * s.skillCooldownMul(sk)) / 100) / 10}초`);
    const dmg = skillDamageText(s, msk);
    if (dmg) lines.push(`데미지 ${dmg}`);
    const range = rangeText(msk);
    if (range) lines.push(`범위 ${range}`);
    const need = (sk.requiresSkill || []).map((id) => {
      const k = s.skills.find((x) => x.id === id);
      return `${k ? this.nameOf(k) : id}${s.learned.includes(id) ? ' ✓' : ''}`;
    });
    if (need.length) lines.push(`앞 무예 ${need.join(' + ')}`);
    for (const l of lines) box.appendChild(el('div', 'sk-info-line', l));
    box.appendChild(el('div', 'sk-info-desc', sk.desc));
    const { st, why } = this.stateOf(sk);
    if (st !== 'learned') box.appendChild(el('div', 'sk-info-why', st === 'can' ? '늙은 군관에게 배울 수 있습니다' : why));
    if (sk.fused) box.appendChild(this.fusedActs(sk));
    if (st === 'learned' && sk.type !== 'passive') {
      const at = s.skillSlots.indexOf(sk.id);
      const put = el('button', 'primary', at >= 0 ? `${at + 1}번 칸 · 다른 칸으로` : '무예 칸에 넣기');
      put.type = 'button';
      put.addEventListener('click', () => {
        this.placing = !this.placing;
        this.render();
      });
      const acts = el('div', 'sk-info-acts');
      acts.appendChild(put);
      if (at >= 0) {
        const out = el('button', '', '빼기');
        out.type = 'button';
        out.addEventListener('click', () => {
          clearSlot(s.skillSlots, at);
          this.changed(`${josa(this.nameOf(sk), '을', '를')} 칸에서 뺐습니다`);
        });
        acts.appendChild(out);
      }
      box.appendChild(acts);
    }
    // 무예 칸 3×3은 늘 보임(넣는 중이면 누른 칸에 넣음) — 화면 숫자패드와 같은 칸
    box.appendChild(this.slotRow(this.placing && st === 'learned' && sk.type !== 'passive' ? sk : null));
    return box;
  }

  // 합친 무예: 이름 바꾸기·버리기(두 번 눌러야 버림)
  fusedActs(sk) {
    const s = this.s;
    const cfg = s.d.fusion.skill;
    const acts = el('div', 'sk-info-acts sk-rename');
    const input = el('input');
    input.type = 'text';
    input.value = sk.rec.name;
    input.setAttribute('aria-label', `무예 이름(${cfg.nameMax}자까지)`);
    for (const k of ['keydown', 'keyup', 'keypress']) input.addEventListener(k, (e) => e.stopPropagation()); // 글자가 게임 키로 가지 않게
    const ok = el('button', '', '이름 바꾸기');
    ok.type = 'button';
    ok.addEventListener('click', () => {
      if (!renameFused(sk.rec, input.value, cfg)) return;
      s.refreshFused();
      this.changed(`이름을 ${josa(sk.rec.name, '으로', '로')} 바꿨습니다`);
    });
    const del = el('button', '', this.dropAsk === sk.id ? '정말 버리기' : '버리기');
    del.type = 'button';
    del.addEventListener('click', () => {
      if (this.dropAsk !== sk.id) {
        this.dropAsk = sk.id;
        this.message = '버리면 되돌릴 수 없습니다. 안에 든 무예도 돌아오지 않습니다';
        this.render();
        return;
      }
      this.dropAsk = null;
      const name = this.nameOf(sk);
      discardFused(sk.id, s.fuseState());
      this.sel = null;
      s.refreshFused();
      this.changed(`${josa(name, '을', '를')} 버렸습니다`);
    });
    acts.append(input, ok, del);
    return acts;
  }

  // 무예 칸 = 화면 오른쪽 아래 숫자패드와 같은 3×3(위 7·8·9, 가운데 4·5·6, 아래 1·2·3, 공격·무예창 칸 빼고 docs/spec/feedback_1031.md 2).
  // sk가 있으면 누른 칸에 넣음, 없으면 그 칸의 무예를 고름
  slotRow(sk) {
    const s = this.s;
    const byId = Object.fromEntries(s.skills.map((k) => [k.id, k]));
    const outer = el('div', 'sk-slots-wrap');
    outer.appendChild(el('div', 'sk-slots-title', sk ? '오른쪽 아래 무예 칸 — 넣을 칸을 누르세요(화면 칸도 됨)' : '오른쪽 아래 무예 칸'));
    const wrap = el('div', 'sk-slots');
    const n = s.skillSlots.length;
    const rows = Math.ceil(n / 3);
    s.skillSlots.forEach((id, i) => {
      const k = id && byId[id];
      const b = el('button', `sk-slot${sk ? ' target' : ''}${this.slotSel === i ? ' picked' : ''}${k ? rankClass(this.rankOf(k)) : ''}`);
      b.type = 'button';
      b.dataset.slot = String(i);
      b.dataset.skill = id || '';
      b.style.gridRow = String(rows - Math.floor(i / 3));
      b.style.gridColumn = String((i % 3) + 1);
      if (k) b.appendChild(skillIcon(k));
      else b.appendChild(el('span', 'sk-slot-name', '+'));
      b.appendChild(el('span', 'sk-num', String(i + 1)));
      b.disabled = !sk && !k;
      b.addEventListener('click', () => {
        if (sk) this.place(sk, i);
        else if (k) {
          this.sel = k.id;
          this.slotSel = i;
          this.render();
        }
      });
      wrap.appendChild(b);
    });
    outer.appendChild(wrap);
    return outer;
  }
}
