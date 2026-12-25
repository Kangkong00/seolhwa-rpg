// 1장 이야기(docs/spec/story.md 3): 할 일 표시, 사람 머리 위 느낌표, 우두머리 방 글, 서낭나무 빛, 장 마무리.
// 규칙은 src/core/quests.js, 글은 data/quests.json·data/story.json. 상태(저장): scene.d.story = { kills, seen }
import { currentQuest, questStage, questCount, countKill } from '../core/quests.js';
import { josa } from '../ui/josa.js';

export class Story {
  constructor(scene) {
    this.s = scene;
    this.cfg = scene.d.storyData;
    this.defs = scene.d.questsData.quests;
    this.state = scene.d.story;
    this.trackEl = document.querySelector('#status .st-quest');
    this.lineEl = document.getElementById('story-line');
    this.clearLines(); // 앞 맵에서 떠 있던 글은 치움
    this.tree = scene.d.mapId === 'village' ? new TreeLight(scene, this.cfg.tree) : null;
    this.timer = 0;
    this.refresh();
    scene.events.once('shutdown', () => this.clearLines());
  }

  // 우두머리 방에 처음 들어감(장면이 다 준비된 뒤 부름)
  entered() {
    const id = this.s.d.mapId;
    const lines = this.cfg.enter[id];
    if (!lines || this.state.seen.includes(id)) return;
    this.state.seen.push(id);
    this.say(lines);
  }

  get quest() {
    return currentQuest(this.defs, this.s.quests);
  }

  stage(q) {
    return questStage(q, this.s.quests, this.s.equip, this.state.kills);
  }

  npcName(id) {
    return this.s.d.npcs.npcs.find((n) => n.id === id).name;
  }

  trackText() {
    const q = this.quest;
    if (!q) return this.cfg.nextText;
    const st = this.stage(q);
    if (st === 'progress') {
      const c = questCount(q, this.s.equip, this.state.kills);
      return `${q.goal} ${c.have}/${c.need}`;
    }
    const name = this.npcName(q.giver);
    if (q.instant) return `${josa(name, '으로', '로')} 가기`;
    return st === 'ready' ? `${name}에게 알리기` : `${name}에게 말 걸기`;
  }

  refresh() {
    const text = this.trackText();
    if (this.trackEl && text !== this.shownText) {
      this.trackEl.textContent = text;
      this.shownText = text;
    }
    const q = this.quest;
    const st = q && this.stage(q);
    for (const v of this.s.npcViews || []) {
      v.setMark(!!q && q.giver === v.npc.id && st !== 'progress');
      // 레벨이 모자라도(방물장수 25) 이야기에서 찾아가야 하거나 이미 도와준 사람은 보임
      v.forceShow = this.defs.some((d) => d.giver === v.npc.id && d.requires && this.s.quests[d.requires] === 'done');
    }
    if (this.tree) {
      const own = this.defs.filter((d) => !d.chapter); // 마을 나무는 1장 의뢰로만 밝아짐
      this.tree.level = own.filter((d) => this.s.quests[d.id] === 'done').length / own.length;
    }
  }

  // 몬스터를 쓰러뜨림
  killed(type) {
    const r = countKill(this.defs, this.s.quests, this.state.kills, type);
    if (!r) return;
    if (r.have >= r.need) {
      if (r.quest.clue) this.say(r.quest.clue);
      this.s.save();
    }
    this.refresh();
  }

  // 의뢰를 마침
  finished(q) {
    this.refresh();
    if (q.ending) {
      this.s.npcMenu.close();
      this.s.d.showLegend(this.cfg.endings[q.ending]);
    } else if (q.requires && !q.chapter) {
      this.brighter = true; // 대화창을 닫으면 알림(말을 가리지 않게)
    }
  }

  // 사람의 지금 말(의뢰 진행에 따라). 없으면 null
  npcTalk(id) {
    const list = this.cfg.npcs[id] || [];
    let out = null;
    for (const e of list) if (this.s.quests[e.after] === 'done') out = { ...out, ...e };
    return out;
  }

  say(lines) {
    this.queue.push(...lines);
  }

  clearLines() {
    this.queue = [];
    this.lineLeft = 0;
    if (this.lineEl) this.lineEl.classList.remove('show');
  }

  update(dt) {
    this.timer += dt;
    if (this.timer > 400) {
      this.timer = 0;
      this.refresh();
    }
    // 대화 중에 미룬 알림: 창을 닫은 뒤 하나씩
    this.toastWait = Math.max(0, (this.toastWait || 0) - dt);
    if (!this.toastWait && !this.s.npcPanel.open) {
      const late = this.brighter ? [this.cfg.tree.brighterText, 2600] : this.s.lateToast;
      if (late) {
        if (this.brighter) this.brighter = false;
        else this.s.lateToast = null;
        this.s.toast.show(...late);
        this.toastWait = late[1];
      }
    }
    if (this.tree) this.tree.update(dt);
    // 글: 한 줄씩. 창이 열려 있으면 기다림
    if (this.lineLeft > 0) {
      this.lineLeft -= dt;
      if (this.lineLeft <= 500) this.lineEl.classList.remove('show');
    } else if (this.queue.length && !this.s.npcPanel.open && !this.s.equipPanel.open) {
      this.lineEl.textContent = this.queue.shift();
      this.lineEl.classList.add('show');
      this.lineLeft = this.cfg.lineMs;
    }
  }
}

// 마을 서낭나무 빛: 의뢰를 마칠수록 밝고 덜 흔들림. 떠오르는 불빛도 늘어남
class TreeLight {
  constructor(scene, cfg) {
    this.cfg = cfg;
    this.level = 0;
    this.shown = 0;
    this.t = 0;
    const key = 'story-glow';
    if (!scene.textures.exists(key)) {
      const c = document.createElement('canvas');
      c.width = c.height = 128;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,1)');
      gr.addColorStop(0.45, 'rgba(255,255,255,0.4)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 128, 128);
      scene.textures.addCanvas(key, c);
    }
    const color = Phaser.Display.Color.HexStringToColor(cfg.color).color;
    const add = (w, h, depth) => scene.add.image(cfg.x, cfg.y, key).setBlendMode(Phaser.BlendModes.ADD).setTint(color).setDisplaySize(w, h).setDepth(depth).setAlpha(0);
    this.crown = add(cfg.radius * 2, cfg.radius * 1.8, cfg.depth);
    this.ground = add(cfg.radius * 1.7, cfg.radius * 0.6, 1).setY(cfg.baseY);
    this.motes = Array.from({ length: cfg.motes }, (_, i) => ({ img: add(7, 7, 1e4), seed: (i * 0.618) % 1 }));
  }

  update(dt) {
    const c = this.cfg;
    this.t += dt / 1000;
    this.shown += (this.level - this.shown) * Math.min(1, dt / 900);
    const k = this.shown;
    const flick = c.flicker * (1 - k) * Math.sin(this.t * 9) * Math.sin(this.t * 2.3);
    const a = Math.max(0, c.minAlpha + (c.maxAlpha - c.minAlpha) * k + flick);
    this.crown.setAlpha(a * (1 + 0.06 * Math.sin(this.t * 1.4)));
    this.ground.setAlpha(a * 0.8);
    this.motes.forEach((m, i) => {
      const on = i < 2 + k * (this.motes.length - 2);
      const u = (this.t * 0.12 + m.seed) % 1;
      const w = c.radius * (0.25 + 0.6 * ((i * 0.37) % 1));
      m.img.setPosition(c.x + Math.cos(i * 2.4 + this.t * 0.4) * w, c.baseY - u * c.radius * 1.5);
      m.img.setAlpha(on ? Math.sin(Math.PI * u) * (0.45 + 0.5 * k) : 0);
    });
  }
}
