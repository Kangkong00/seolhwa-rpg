// 오른쪽 위 버튼(소리 켜기/끄기, 귀환, 무예창, 가방(장비창) 열고 닫기, 격자 보기, 관리자)과 FPS 표시.

import { onPress } from './press.js';

export class Hud {
  constructor({ onBag, onGrid, onSound, onRecall, onAdmin, adminEnabled, onSkills }) {
    this.soundBtn = document.getElementById('btn-sound');
    this.recallBtn = document.getElementById('btn-recall');
    this.recallLabel = this.recallBtn.querySelector('span');
    this.recallKey = '';
    this.bagBtn = document.getElementById('btn-bag');
    this.skillsBtn = document.getElementById('btn-skills');
    this.gridBtn = document.getElementById('btn-grid');
    this.adminBtn = document.getElementById('btn-admin');
    this.adminBtn.hidden = !adminEnabled; // data/game.json admin.enabled
    this.fps = document.getElementById('fps');
    // 버튼을 눌러도 게임 화면 터치로 이어지지 않게
    for (const b of [this.bagBtn, this.gridBtn, this.soundBtn, this.recallBtn, this.adminBtn, this.skillsBtn]) {
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
    }
    // 누르는 순간 반응(손을 뗄 때가 아니라) + 눌린 모양 + 짧은 진동
    onPress(this.bagBtn, () => onBag());
    onPress(this.recallBtn, () => onRecall());
    onPress(this.gridBtn, () => onGrid());
    onPress(this.soundBtn, () => onSound());
    onPress(this.adminBtn, () => onAdmin());
    onPress(this.skillsBtn, () => onSkills());
  }

  setSkillsOn(on) {
    this.skillsBtn.classList.toggle('on', on);
  }

  // 관리자 '안 죽기'·'한 방'이 켜져 있으면 글자 빨강(켜 둔 것을 잊지 않게)
  setAdminWarn(on) {
    this.adminBtn.classList.toggle('warn', on);
  }

  setAdminOn(on) {
    this.adminBtn.classList.toggle('on', on);
  }

  // count: 남은 귀환 부적, usable: 지금 쓸 수 있는 곳인지(마을이 아님), casting: 귀환 중
  setRecall(count, usable, casting) {
    const key = `${count}|${usable}|${casting}`;
    if (key === this.recallKey) return;
    this.recallKey = key;
    this.recallLabel.textContent = `귀환 ×${count}`;
    this.recallBtn.classList.toggle('dim', !usable || count <= 0);
    this.recallBtn.classList.toggle('casting', casting);
  }

  setBagOn(on) {
    this.bagBtn.classList.toggle('on', on);
  }

  // mode: 'on'(음악+효과음) | 'sfx'(효과음만) | 'off'
  setSoundMode(mode) {
    this.soundBtn.textContent = { on: '소리 켬', sfx: '음악 끔', off: '소리 끔' }[mode];
    this.soundBtn.classList.toggle('off', mode === 'off');
  }

  setGridOn(on) {
    this.gridBtn.classList.toggle('on', on);
    this.fps.classList.toggle('show', on);
  }

  setFps(value) {
    this.fps.textContent = `FPS ${Math.round(value)}`;
  }
}
