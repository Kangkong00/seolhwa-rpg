// 관리자 창(docs/spec/admin_mode.md): 나 · 물건 · 맵 · 설정 탭.
// 시험을 빠르게 하려고 원하는 상태로 바로 건너뜀. 규칙은 src/core의 보통 함수만 부름(관리자 전용 규칙 없음 —
// MMO 때는 서버 명령으로 바꾸면 됨). 안 죽기·한 방은 저장하지 않음(scene.d.admin).
// getScene() = 지금 MapScene(맵을 옮기면 장면이 바뀌므로 매번 물어봄)
import { openStoryReader } from './storyReader.js';
import { addItem, addCoins, equipFromBag } from '../core/equipment.js';
import { gradeOf, setMasteryGrade, hasMastery } from '../core/mastery.js';
import { maxLevel } from '../core/progress.js';
import { grantSkill } from '../core/skills.js';
import { resetQuests, acceptQuest } from '../core/quests.js';
import { clearSave, listGridEdits, clearAllGridEdits } from '../save/localSave.js';
import { itemIcon } from './itemIcon.js';
import { josa } from './josa.js';

const TABS = [
  { id: 'me', label: '나' },
  { id: 'items', label: '물건' },
  { id: 'maps', label: '맵' },
  { id: 'settings', label: '설정' },
];

// 물건 탭 묶음(순서대로)
const GROUPS = [
  { label: '무기', test: (d) => d.slot === 'weapon' },
  { label: '옷', test: (d) => d.slot === 'outfit' },
  { label: '머리·팔·발', test: (d) => d.slot === 'head' || d.slot === 'arms' || d.slot === 'feet' },
  { label: '먹을거리·쓰는 것', test: (d) => !d.slot && !!d.use },
  { label: '전리품', test: (d) => !d.slot && !d.use },
];

function el(tag, cls = '', text = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export class AdminPanel {
  constructor(root, getScene) {
    this.root = root;
    this.getScene = getScene;
    this.tab = 'me';
    this.open = false;
    this.confirmClear = 0; // 저장 지우기 두 번 확인
    this.box = el('div', 'ad-box');
    root.appendChild(this.box);
    // 창 바깥(어두운 곳)을 누르면 닫힘. 게임 화면 터치로 이어지지 않게
    root.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.target === root) this.close();
    });
    root.addEventListener('contextmenu', (e) => e.preventDefault());
    // 휠·터치가 게임으로 새지 않게(목록은 창 안에서만 넘어감)
    for (const ev of ['wheel', 'touchstart', 'touchmove']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
  }

  get s() {
    return this.getScene();
  }

  get cfg() {
    return this.s.cfg.admin || {};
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
    if (s.d.skillPanel && s.d.skillPanel.open) s.d.skillPanel.close();
    s.itemInfo.hide();
    this.open = true;
    this.confirmClear = 0;
    this.root.hidden = false;
    s.setControlsVisible(false);
    s.hud.setAdminOn(true);
    this.render();
  }

  close() {
    if (!this.open) return;
    this.open = false;
    this.root.hidden = true;
    const s = this.s;
    if (s && s.hud) {
      s.hud.setAdminOn(false);
      if (!s.gridOn && !s.npcPanel.open && !s.equipPanel.open) s.setControlsVisible(true);
    }
  }

  // 아래쪽 한 줄 알림(창 안)
  note(text) {
    this.message = text;
    this.render();
  }

  render() {
    if (!this.open) return;
    const keepScroll = this.lastTab === this.tab ? this.body && this.body.scrollTop : 0;
    this.box.replaceChildren();
    const head = el('div', 'ad-head');
    head.appendChild(el('div', 'ad-title', '관리자'));
    const tabs = el('div', 'ad-tabs');
    for (const t of TABS) {
      const b = this.btn(t.label, () => {
        this.tab = t.id;
        this.message = '';
        this.confirmClear = 0;
        this.confirmEmpty = false;
        this.render();
      });
      if (t.id === this.tab) b.classList.add('on');
      tabs.appendChild(b);
    }
    head.appendChild(tabs);
    head.appendChild(this.btn('닫기', () => this.close()));
    this.box.appendChild(head);
    this.body = el('div', 'ad-body');
    this[this.tab](this.body);
    this.box.appendChild(this.body);
    if (this.message) this.box.appendChild(el('div', 'ad-msg', this.message));
    this.body.scrollTop = keepScroll || 0;
    this.lastTab = this.tab;
  }

  btn(label, onClick, cls = '') {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  }

  row(label, ...children) {
    const r = el('div', 'ad-row');
    r.appendChild(el('span', 'ad-label', label));
    const right = el('div', 'ad-ctrl');
    children.forEach((c) => right.appendChild(c));
    r.appendChild(right);
    return r;
  }

  toggleBtn(on, onClick) {
    return this.btn(on ? '켬' : '끔', onClick, on ? 'ad-toggle on' : 'ad-toggle');
  }

  // ---------- 나 ----------
  me(body) {
    const s = this.s;
    const lv = s.progress.level;
    const top = maxLevel(s.d.economy.levels);
    const setLv = (n) => {
      s.setLevelNow(n);
      this.note(`레벨 ${s.progress.level}`);
    };
    const minus = this.btn('−', () => setLv(lv - 1));
    const plus = this.btn('+', () => setLv(lv + 1));
    minus.disabled = lv <= 1;
    plus.disabled = lv >= top;
    body.appendChild(this.row('레벨', minus, el('span', 'ad-value', `Lv ${lv}`), plus));
    const exp = (n) => {
      s.gainExp(n);
      s.refreshStatus();
      s.save();
      this.note(`경험치 +${n}`);
    };
    body.appendChild(this.row('경험치', this.btn('+100', () => exp(100)), this.btn('+1000', () => exp(1000))));
    const coins = (n) => {
      addCoins(s.equip, n);
      s.refreshStatus();
      if (s.equipPanel.open) s.renderBag();
      s.save();
      this.note(`엽전 +${s.coinsText(n)} (가진 엽전 ${s.coinsText(s.equip.coins)})`);
    };
    const nyang = s.d.economy.money.nyang;
    body.appendChild(this.row(`엽전 (${s.coinsText(s.equip.coins)})`, this.btn('+1냥', () => coins(nyang)), this.btn('+10냥', () => coins(nyang * 10))));
    body.appendChild(this.row(`체력 (${s.player.hp}/${s.player.maxHp})`, this.btn('가득', () => {
      s.healPlayer(s.player.maxHp);
      this.note('체력 가득');
    })));
    const flag = (key, label) => this.row(label, this.toggleBtn(s.d.admin[key], () => {
      s.d.admin[key] = !s.d.admin[key];
      if (key === 'noCooldown' && s.d.admin.noCooldown) s.cooldowns.left = {};
      s.hud.setAdminWarn(s.d.admin.noDie || s.d.admin.oneHit || s.d.admin.noCooldown);
      this.note(`${label} ${s.d.admin[key] ? '켬' : '끔'} (저장 안 됨, 다시 열면 꺼짐)`);
    }));
    body.appendChild(flag('noDie', '안 죽기'));
    body.appendChild(flag('oneHit', '한 방'));
    body.appendChild(flag('noCooldown', '무예 기다림 없음'));
    const left = s.skills.filter((sk) => !s.learned.includes(sk.id)).length;
    const learnAll = this.btn(left ? `모두 배우기 (${left})` : '모두 배움', () => {
      let n = 0;
      for (const sk of s.skills) if (grantSkill(sk, s.learned)) n++;
      fill(0); // 배운 액티브 1~8번째로 칸을 채움
      s.refreshAfterPassive();
      s.refreshSkills();
      s.save();
      this.note(`무예 ${n}개를 배웠습니다`);
    });
    learnAll.disabled = !left;
    body.appendChild(this.row('무예', learnAll));
    // 다음 장 무예(data/packs/, 레벨 41부터): 열리기 전에 미리 배워 보고 되돌림
    const early = s.d.skills.skills.filter((k) => k.isPreview);
    if (early.length) {
      const on = early.some((k) => s.learned.includes(k.id));
      body.appendChild(this.row(`다음 장 무예 ${early.length}개`, this.btn(on ? '되돌리기' : '미리 배우기', () => {
        const ids = early.map((k) => k.id);
        if (on) {
          for (let i = s.learned.length - 1; i >= 0; i--) if (ids.includes(s.learned[i])) s.learned.splice(i, 1);
          for (let i = 0; i < s.skillSlots.length; i++) if (ids.includes(s.skillSlots[i])) s.skillSlots[i] = null;
        } else {
          for (const id of ids) if (!s.learned.includes(id)) s.learned.push(id);
          const act = early.filter((k) => k.type !== 'passive');
          act.forEach((k, i) => { s.skillSlots[s.skillSlots.length - act.length + i] = k.id; });
        }
        s.skills = s.ownSkills();
        s.refreshAfterPassive();
        s.refreshSkills();
        s.save();
        this.note(on ? '다음 장 무예를 되돌렸습니다' : '다음 장 무예를 배우고 뒤쪽 칸에 넣었습니다');
      })));
    }
    // 무기 새김 시험: 재료(칼 여러 자루·가죽·엽전)를 주고 새기기 창을 바로 엶
    body.appendChild(this.row('무기 새김', this.btn('재료 받고 새기기 열기', () => {
      for (const id of ['fox_fire', 'white_lotus', 'sain', 'iron_ring_great']) addItem(s.equip, s.itemDefs, id, 1);
      for (const h of s.d.recipes.refine.hides) addItem(s.equip, s.itemDefs, h.item, 20);
      s.equip.coins += 200000;
      this.close();
      s.openNpc(s.d.npcs.npcs.find((n) => n.menu.includes('engrave')));
      s.npcMenu.engrave();
    })));
    // 무예 합성 시험: 재료·엽전을 채우고 합치기 창을 바로 엶(숙련은 아래에서)
    body.appendChild(this.row('무예 합성', this.btn('재료 받고 합치기 열기', () => {
      addItem(s.equip, s.itemDefs, s.d.fusion.skill.bossItems[0], 5);
      s.equip.coins += 200000;
      this.close();
      s.openNpc(s.d.npcs.npcs.find((n) => n.menu.includes('fuse')));
      s.npcMenu.fuse();
    })));
    // 액티브가 칸보다 많아 시험하기 쉽게: 배운 액티브를 from번째부터 순서대로 칸에 넣고 남는 칸은 비움
    const fill = (from) => {
      const act = s.skills.filter((k) => k.type !== 'passive' && s.learned.includes(k.id)).map((k) => k.id).slice(from, from + s.skillSlots.length);
      for (let i = 0; i < s.skillSlots.length; i++) s.skillSlots[i] = act[i] || null;
      s.refreshSkills();
      s.save();
      return act.length;
    };
    const n = s.skillSlots.length;
    const total = s.skills.filter((k) => k.type !== 'passive').length;
    body.appendChild(this.row('무예 칸',
      this.btn(`칸 채우기 1~${n}`, () => this.note(`배운 액티브 ${fill(0)}개를 칸에 넣었습니다`)),
      this.btn(`칸 채우기 ${n + 1}~${total}`, () => this.note(`배운 액티브 ${fill(n)}개를 칸에 넣었습니다`))));
    // 무예 숙련 등급 바로 정하기(docs/spec/feedback_1024.md 4): ◀ 무예 하나 / 모두 ▶, 등급 − N +, 1·5·10
    const mc = s.d.skills.mastery;
    if (mc) {
      const acts = s.skills.filter((k) => hasMastery(k));
      const opts = [null, ...acts]; // null = 모두
      this.mSel = ((this.mSel ?? 0) + opts.length) % opts.length;
      const cur = opts[this.mSel];
      const g = cur ? gradeOf(s.d.skillMastery[cur.id] || 0, mc) : null;
      body.appendChild(this.row('숙련 무예',
        this.btn('◀', () => { this.mSel--; this.render(); }),
        el('span', 'ad-value', cur ? `${cur.name} (${g}등급)` : `모두 (${acts.length}개)`),
        this.btn('▶', () => { this.mSel++; this.render(); })));
      const setG = (to) => {
        const t = Math.max(1, Math.min(mc.maxGrade, to));
        for (const k of cur ? [cur] : acts) setMasteryGrade(s.d.skillMastery, k.id, t, mc);
        s.refreshSkills();
        if (s.d.skillPanel && s.d.skillPanel.open) s.d.skillPanel.render();
        s.save();
        this.note(`${cur ? cur.name : '모든 무예'} 숙련 ${t}등급`);
        this.render();
      };
      const base = g ?? 1;
      body.appendChild(this.row('숙련 등급',
        this.btn('−', () => setG(base - 1)), this.btn('+', () => setG(base + 1)),
        this.btn('1', () => setG(1)), this.btn('5', () => setG(5)), this.btn('10', () => setG(mc.maxGrade))));
    }
  }

  // ---------- 물건 ----------
  items(body) {
    const s = this.s;
    // 수량: 1 · 10 · 100(기본 1, 장비는 늘 1개) — 길게 누르기는 뺌(스크롤하다 10개씩 들어가던 것)
    this.qty = this.qty || 1;
    const qrow = el('div', 'ad-row ad-qty');
    qrow.appendChild(el('span', 'ad-label', '한 번에'));
    const qctl = el('div', 'ad-ctrl');
    for (const n of [1, 10, 100]) {
      const b = this.btn(`${n}개`, () => { this.qty = n; this.render(); }, n === this.qty ? 'on' : '');
      qctl.appendChild(b);
    }
    qrow.appendChild(qctl);
    body.appendChild(qrow);
    // 가방 비우기(낀 것은 그대로) — 두 번 눌러 확인
    const emptyLabel = this.confirmEmpty ? '정말 비울까요? 한 번 더' : '가방 비우기';
    body.appendChild(this.row('가방', this.btn(emptyLabel, () => {
      if (!this.confirmEmpty) {
        this.confirmEmpty = true;
        return this.render();
      }
      this.confirmEmpty = false;
      const n = s.equip.bag.length;
      s.equip.bag = [];
      if (s.equipPanel.open) s.renderBag();
      s.save();
      this.note(`가방을 비웠습니다(${n}칸, 낀 것은 그대로)`);
    }, this.confirmEmpty ? 'ad-danger on' : 'ad-danger')));
    // 궤적 물감(docs/spec/feedback_1104.md 3-1): 손에 든 칼에 재료 없이 바로
    const paints = [null, ...s.d.recipes.paints];
    const at = Math.max(0, paints.findIndex((p) => p && p.id === s.equip.weaponPaint));
    const setPaint = (d) => {
      if (!s.equip.equipped.weapon) return this.note('손에 든 칼이 없습니다');
      const p = paints[(at + d + paints.length) % paints.length];
      s.equip.weaponPaint = p ? p.id : '';
      s.setWeapon(s.equip.equipped.weapon);
      s.save();
      this.note(`궤적: ${p ? p.name : '본디 그대로'}`);
      this.render();
    };
    body.appendChild(this.row('궤적 물감 (손에 든 칼)', this.btn('◀', () => setPaint(-1)), el('span', 'ad-value', paints[at] ? paints[at].name : '없음'), this.btn('▶', () => setPaint(1))));
    body.appendChild(el('div', 'ad-help', '누르면 고른 수량만큼 가방에. 장비는 1개씩. "끼기"는 레벨 제한 없이 바로 낌.'));
    const defs = s.d.items.items;
    for (const g of GROUPS) {
      const list = defs.filter(g.test);
      if (!list.length) continue;
      body.appendChild(el('div', 'ad-group', g.label));
      const grid = el('div', 'ad-items');
      for (const def of list) grid.appendChild(this.itemCell(def));
      body.appendChild(grid);
    }
  }

  itemCell(def) {
    const s = this.s;
    const cell = el('div', 'ad-item');
    const give = el('button', 'ad-give');
    give.type = 'button';
    give.appendChild(itemIcon(def));
    give.appendChild(el('span', 'ad-item-name', def.isPreview ? `${def.name} (준비 중)` : def.name));
    give.addEventListener('click', () => this.give(def, def.slot ? 1 : this.qty || 1));
    cell.appendChild(give);
    if (def.slot) {
      const worn = s.equip.equipped[def.slot] === def.id;
      const wear = this.btn(worn ? '낌' : '끼기', () => this.wear(def), 'ad-wear');
      wear.disabled = worn;
      cell.appendChild(wear);
    }
    return cell;
  }

  give(def, n) {
    const s = this.s;
    addItem(s.equip, s.itemDefs, def.id, n);
    if (s.equipPanel.open) s.renderBag();
    s.refreshStatus();
    s.save();
    this.note(`${def.name} ${n}개를 가방에 넣었습니다`);
  }

  // 가방에 하나 넣고 레벨 제한 없이 바로 낌(벗은 것은 가방으로)
  wear(def) {
    const s = this.s;
    if (s.swing || s.spin) return this.note('휘두르는 중에는 바꿀 수 없습니다');
    addItem(s.equip, s.itemDefs, def.id, 1);
    let index = -1;
    s.equip.bag.forEach((e, i) => {
      if (e.id === def.id) index = i;
    });
    const slot = equipFromBag(s.equip, s.itemDefs, index, Infinity);
    if (!slot) return this.note(`${def.name}: 낄 수 없습니다`);
    s.afterEquipChange(slot);
    this.note(`${josa(def.name, '을', '를')} 꼈습니다`);
  }

  // ---------- 맵 ----------
  maps(body) {
    const s = this.s;
    const go = (id) => {
      this.close();
      s.d.fetchMap(id).then((json) => {
        const sp = json.spawn || {};
        this.s.travel(id, { x: sp.x, y: sp.y, facing: 'down' });
      });
    };
    for (const m of this.cfg.maps || []) {
      const here = m.id === s.d.mapId;
      const b = this.btn(here ? `${m.name} (지금 여기)` : m.name, () => go(m.id), 'ad-wide');
      body.appendChild(b);
    }
    body.appendChild(el('div', 'ad-group', '지금 맵'));
    body.appendChild(this.row('몬스터', this.btn('모두 다시 생기게', () => {
      const n = s.respawnMonsters();
      this.note(n ? `몬스터 ${n}마리가 다시 생겼습니다` : '이 맵에는 몬스터가 없습니다');
    })));
    // 우두머리(쥐왕·늙은 구렁이) 바로 생기게: 이 맵에 그 자리가 없으면 그 우두머리 굴로(들어가면 바로 있음)
    for (const b of this.cfg.bosses || []) {
      const bossName = (s.monsterDefs[b.monster] || {}).name || b.monster;
      body.appendChild(this.row(bossName, this.btn('바로 생기게', () => {
        const n = s.spawnNow(b.monster);
        if (n > 0) this.note(`${josa(bossName, '이', '가')} 나타났습니다`);
        else if (n === 0) this.note(`${josa(bossName, '은', '는')} 이미 있습니다`);
        else if (b.map) go(b.map);
      })));
    }
    this.preview(body);
  }

  // 아직 안 열린 장의 몬스터와 미리 싸워 보기(임시 그림, 경험치·전리품 없음 — data/packs/)
  preview(body) {
    const s = this.s;
    const list = Object.values(s.monsterDefs).filter((m) => m.isPreview);
    if (!list.length) return;
    body.appendChild(el('div', 'ad-group', '다음 장 몬스터와 미리 싸워 보기 (임시 그림)'));
    body.appendChild(el('div', 'ad-help', '몬스터가 사는 굴에서 누르면 곁에 나타납니다. 그림은 다른 몬스터를 빌린 것이고, 경험치와 전리품은 없습니다.'));
    for (const def of list) {
      body.appendChild(this.row(def.boss ? `★ ${def.name}` : def.name, this.btn('나오게', async () => {
        const ok = await s.spawnPreview(def.id);
        this.note(ok ? `${josa(def.name, '이', '가')} 나타났습니다` : '여기서는 부를 수 없습니다 — 위에서 굴로 옮긴 뒤 눌러 주세요');
      })));
    }
  }

  // ---------- 설정 ----------
  settings(body) {
    const s = this.s;
    const b = s.cfg.testBoost;
    if (b) {
      body.appendChild(el('div', 'ad-group', '시험 배율 (이번 실행에만, 다시 열면 data/game.json 값)'));
      body.appendChild(this.row('켜기', this.toggleBtn(b.enabled, () => {
        b.enabled = !b.enabled;
        s.refreshStatus();
        this.note(`시험 배율 ${b.enabled ? '켬' : '끔'}`);
      })));
      const stepper = (key, label, step, min, max) => {
        const set = (v) => {
          b[key] = Math.round(Math.max(min, Math.min(max, v)) * 10) / 10;
          s.refreshStatus();
          this.render();
        };
        const minus = this.btn('−', () => set(b[key] - step));
        const plus = this.btn('+', () => set(b[key] + step));
        minus.disabled = b[key] <= min;
        plus.disabled = b[key] >= max;
        return this.row(label, minus, el('span', 'ad-value', `×${b[key]}`), plus);
      };
      body.appendChild(stepper('exp', '경험치', 1, 1, 10));
      body.appendChild(stepper('coins', '엽전', 1, 1, 10));
      body.appendChild(stepper('dropChance', '전리품 확률', 0.5, 1, 5));
    }
    // 배경음악 미리 듣기(docs/spec/sound.md): 맵을 옮기면 그 맵 곡으로 돌아감
    body.appendChild(el('div', 'ad-group', '배경음악 듣기 (★ = 우두머리 방)'));
    const mus = s.d.music;
    for (const [id, t] of Object.entries(mus.cfg.tracks)) {
      const one = (key, label) => this.btn(label, () => { mus.play(key); this.note(mus.on ? `배경음악: ${t.name}` : '음악이 꺼져 있습니다 — 소리 단추를 눌러 켜세요'); this.render(); }, mus.want === key ? 'on' : '');
      const hasBoss = Object.values(mus.cfg.maps).some((m) => m.t === id && m.boss);
      body.appendChild(this.row(t.name, one(id, '듣기'), ...(hasBoss ? [one(`${id}*`, '★')] : [])));
    }
    body.appendChild(el('div', 'ad-group', '화면'));
    // 빛 번짐(docs/spec/feedback_1021.md 추가 수정): 이번 실행만. 기본은 fxCommon.bloom, 아이폰·사파리는 자동으로 끔
    const fx = s.skillFx;
    body.appendChild(this.row('빛 번짐 (무예)', this.toggleBtn(fx.bloomWanted, () => {
      s.d.admin.bloom = !fx.bloomWanted;
      this.note(`빛 번짐 ${s.d.admin.bloom ? '켬 — 화면이 검게 되면 끄세요' : '끔'} (저장 안 됨)`);
    })));
    // 휘두르기 방식(docs/spec/feedback_1023.md 5): keys(자세가 칼 각도를 이끎) / ease(예전) — 이번 실행만, 아이폰에서 바로 비교
    const sw = s.d.weapons.swing;
    const isKeys = sw.timing !== 'ease';
    body.appendChild(this.row(`휘두르기 방식 (${isKeys ? '자세별 각도' : '예전 매끄럽게'})`,
      this.btn('자세별 각도', () => { sw.timing = 'keys'; this.note('휘두르기: 자세별 각도(새 방식)'); this.render(); }, isKeys ? 'on' : ''),
      this.btn('예전', () => { sw.timing = 'ease'; this.note('휘두르기: 예전 방식(비교용, 저장 안 됨)'); this.render(); }, isKeys ? '' : 'on')));
    // 공격·무예 단추 배치(docs/spec/feedback_1023.md 6): 숫자패드 / 예전 줄 — 이번 실행만
    const pad = s.d.game.actionPad || (s.d.game.actionPad = { layout: 'rows' });
    const isPad = pad.layout === 'numpad';
    const setPad = (layout, msg) => { pad.layout = layout; s.d.actionPad.apply(pad); this.note(msg); this.render(); };
    body.appendChild(this.row(`단추 배치 (${isPad ? '숫자패드' : '예전 줄'})`,
      this.btn('숫자패드', () => setPad('numpad', '단추 배치: 숫자패드(새 방식)'), isPad ? 'on' : ''),
      this.btn('예전', () => setPad('rows', '단추 배치: 예전 줄(비교용, 저장 안 됨)'), isPad ? '' : 'on')));
    body.appendChild(el('div', 'ad-group', '기타'));
    body.appendChild(this.row('의뢰', this.btn('처음부터', () => {
      resetQuests(s.quests, s.d.story);
      s.story.refresh();
      s.save();
      this.note('의뢰를 모두 처음으로 돌렸습니다');
    }), this.btn('지금 할 일 이루기', () => {
      // 이야기만 빨리 보기: 지금 의뢰를 맡고 필요한 것을 채움(드리기·알리기는 직접)
      const q = s.story.quest;
      if (!q) return this.note(s.story.trackText());
      if (q.instant) return this.note(s.story.trackText());
      acceptQuest(q, s.quests);
      for (const [id, n] of Object.entries(q.need || {})) addItem(s.equip, s.itemDefs, id, n);
      if (q.kill) {
        s.d.story.kills[q.id] = { ...q.kill };
        if (q.clue) s.story.say(q.clue);
      }
      s.story.refresh();
      s.save();
      this.note(`「${q.name}」 → ${s.story.trackText()}`);
    })));
    body.appendChild(this.row('이야기 1~7장', this.btn('읽기 (결말 포함)', () => {
      this.close();
      openStoryReader(s);
    })));
    body.appendChild(this.row('격자 편집', this.btn('열기', () => {
      this.close();
      s.setGridMode(true);
    })));
    // 이 기기에 남은 격자 편집(docs/spec/feedback_1023.md 2): 저장소 격자 대신 쓰일 수 있어 맵 이름을 보이고 모두 지움
    const edits = listGridEdits();
    const names = edits.map((id) => (s.d.game.admin && (s.d.game.admin.maps || []).find((m) => m.id === id) || {}).name || id);
    const wipe = this.btn('모두 지우기', () => {
      const n = clearAllGridEdits();
      s.map.grid = s.loadMap().grid; // 지금 맵도 저장소 격자로
      if (s.overlay && s.gridOn) s.overlay.draw(s.map.grid, s.map);
      this.note(`격자 편집 ${n}개를 지웠습니다(저장소 격자 사용)`);
      this.render();
    });
    wipe.disabled = !edits.length;
    body.appendChild(this.row(`이 기기 격자 편집 (${edits.length ? names.join(', ') : '없음'})`, wipe));
    const labels = ['저장 지우고 새로 시작', '정말 지울까요? 한 번 더', '마지막: 누르면 지웁니다'];
    // 두 번 확인한 뒤(세 번째 누름) 지우고 다시 불러옴. 그동안 자동 저장이 다시 쓰지 않게 noSave
    const clear = this.btn(labels[this.confirmClear], () => {
      if (this.confirmClear < 2) {
        this.confirmClear += 1;
        return this.render();
      }
      s.d.noSave = true;
      clearSave();
      window.location.reload();
    }, this.confirmClear ? 'ad-danger on' : 'ad-danger');
    body.appendChild(this.row('저장', clear));
    // 화면 크기(docs/spec/feedback_1031.md 1): 아래 검은 띠 원인 찾기용 — 강콩이 아이폰에서 찍어 보냄
    if (window.seolhwaScreenInfo) body.appendChild(el('div', 'ad-screen-info', `화면: ${window.seolhwaScreenInfo()}`));
  }
}
