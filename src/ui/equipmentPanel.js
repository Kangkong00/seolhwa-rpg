// 최소 장비창·가방 (docs/spec/equipment.md). 장비 칸 6개(팔찌 칸은 레벨 25부터 — 그 전엔 자물쇠) + 가방 칸 목록.
// 가방 아이템을 누르면 낌(먹을 것은 먹음), 장비 칸을 누르면 벗음(옷은 벗을 수 없음). 규칙은 src/core/equipment.js.
// 겹치는 물건은 ×개수, 위쪽에 가진 엽전.
import { itemIcon } from './itemIcon.js';

// 다듬은 장비 이름: "가죽 토시 +2"
export const plusName = (def, plus) => (plus ? `${def.name} +${plus}` : def.name);

export class EquipmentPanel {
  // slots: [{ id, name }], itemDefs: { id: def }, onEquip(bagIndex), onUnequip(slot), canUnequip(slot)
  // decorate(el, def): 칸마다 덧붙일 것(PC 마우스 올리면 작은 창)
  constructor({ slots, itemDefs, onEquip, onUnequip, canUnequip, onClose, decorate = () => {} }) {
    this.decorate = decorate;
    this.totals = document.querySelector('#equip-panel .equip-totals');
    this.slots = slots;
    this.itemDefs = itemDefs;
    this.canUnequip = canUnequip;
    this.el = document.getElementById('equip-panel');
    this.slotRow = this.el.querySelector('.equip-slots');
    this.bagGrid = this.el.querySelector('.equip-bag');
    this.info = this.el.querySelector('.equip-info');
    this.bagTitle = this.el.querySelectorAll('.equip-title')[1];
    this.el.querySelector('.equip-close').addEventListener('click', () => onClose());
    // 창을 눌러도 게임 화면 터치로 이어지지 않게
    for (const ev of ['pointerdown', 'touchstart']) this.el.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    this.slotRow.addEventListener('click', (e) => {
      const b = e.target.closest('[data-slot]');
      if (b) onUnequip(b.dataset.slot);
    });
    this.bagGrid.addEventListener('click', (e) => {
      const b = e.target.closest('[data-index]');
      if (b) onEquip(Number(b.dataset.index));
    });
  }

  get open() {
    return !this.el.hidden;
  }

  setVisible(on) {
    this.el.hidden = !on;
  }

  cell(def, label, attrs, count = 1) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'equip-cell';
    for (const [k, v] of Object.entries(attrs)) b.dataset[k] = v;
    if (def) {
      b.appendChild(itemIcon(def));
      this.decorate(b, def);
    } else b.classList.add('empty');
    const t = document.createElement('span');
    t.textContent = label;
    b.appendChild(t);
    if (count > 1) {
      const c = document.createElement('span');
      c.className = 'count';
      c.textContent = `×${count}`;
      b.appendChild(c);
    }
    return b;
  }

  // state: { equipped, bag: [{ id, n }], coins }, coinsText: 엽전 표시
  // cooling: { 물건 id: 남은 초 } — 기다림 묶음이 기다리는 중인 물건은 어둡게 + 가운데 남은 초
  render(state, message = '', coinsText = '', totalsText = '', level = Infinity, cooling = {}) {
    this.totals.textContent = totalsText;
    this.bagTitle.textContent = coinsText ? `가방 · ${coinsText}` : '가방';
    this.slotRow.replaceChildren(
      ...this.slots.map((s) => {
        const def = this.itemDefs[state.equipped[s.id]];
        // 아직 열리지 않은 칸(팔찌 칸: 레벨 25부터): 자물쇠 + "레벨 N부터"
        if (!def && s.level && level < s.level) {
          const b = this.cell(null, `레벨 ${s.level}부터`, { slot: s.id });
          b.classList.add('slot-locked');
          b.prepend(Object.assign(document.createElement('span'), { className: 'lock', textContent: '🔒' }));
          b.title = `${s.name}: 레벨 ${s.level}부터`;
          return b;
        }
        const b = this.cell(def, def ? `${plusName(def, state.plus[s.id])}${s.id === 'weapon' && state.weaponRunes && state.weaponRunes.length ? ` ◆${state.weaponRunes.length}` : ''}` : s.name, { slot: s.id });
        b.title = def ? `${s.name}: ${def.name}` : `${s.name}: 비어 있음`;
        if (def && !this.canUnequip(s.id)) b.classList.add('locked');
        return b;
      }),
    );
    if (state.bag.length === 0) {
      const p = document.createElement('div');
      p.className = 'equip-none';
      p.textContent = '가방이 비어 있습니다';
      this.bagGrid.replaceChildren(p);
    } else {
      this.bagGrid.replaceChildren(...state.bag.map((e, i) => {
        const b = this.cell(this.itemDefs[e.id], `${plusName(this.itemDefs[e.id], e.plus)}${e.runes ? ` ◆${e.runes.length}` : ''}`, { index: String(i) }, e.n);
        if (cooling[e.id]) {
          b.classList.add('cooling');
          const t = document.createElement('span');
          t.className = 'cool-sec';
          t.textContent = String(cooling[e.id]);
          b.appendChild(t);
        }
        return b;
      }));
    }
    this.info.textContent = message || '물건을 누르면 정보창(끼기·벗기·쓰기)이 열립니다';
  }
}
