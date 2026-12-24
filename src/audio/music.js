// 배경음악 틀기(docs/spec/sound.md "배경음악"). 소리 파일 없이 data/music.json 악보를 코드로 연주함.
// 곡 하나를 통째로 미리 만들어(musicSynth.js, 일꾼에서) 되풀이해 틈 → 게임이 멈칫해도 박자가 안 흔들림.
// 만든 곡은 최근 KEEP개만 들고 있음(메모리).

import { RATE } from './musicSynth.js';

const KEEP = 2;

export class MusicPlayer {
  // sfx: SoundPlayer(소리 켜기·끄기와 AudioContext를 함께 씀)
  constructor(cfg, sfx) {
    this.cfg = cfg;
    this.sfx = sfx;
    this.want = null; // 틀어야 할 곡 "이름" 또는 "이름*"(우두머리)
    this.now = null; // { key, src, gain }
    this.ready = new Map(); // key → 버퍼
    this.busy = null;
    sfx.onReady = () => this.update();
  }

  setMap(mapId) {
    const m = this.cfg.maps[mapId];
    this.play(m ? m.t + (m.boss ? '*' : '') : null);
  }

  // 관리자 창 듣기에서도 씀
  play(key) {
    this.want = key;
    this.update();
  }

  get on() {
    return !this.sfx.muted && !this.sfx.musicOff;
  }

  // 지금 틀 것과 틀어진 것을 맞춤(맵 이동, 소리 단추, 첫 터치 때마다 부름)
  update() {
    const ctx = this.sfx.ctx;
    const key = this.on ? this.want : null;
    if (this.now && this.now.key !== key) this.stopNow();
    if (!ctx || !key || this.now) return;
    const buf = this.ready.get(key);
    if (buf) {
      this.ready.delete(key); // 최근에 쓴 것을 맨 뒤로
      this.ready.set(key, buf);
      this.start(key, buf);
      return;
    }
    if (this.busy) return; // 만들던 곡이 끝나면 다시 옴
    this.busy = key;
    const boss = key.endsWith('*');
    this.make(this.cfg.tracks[key.replace('*', '')], { boss, tempo: this.cfg.bossTempo, shift: this.cfg.bossShift })
      .then((b) => {
        this.ready.set(key, b);
        while (this.ready.size > KEEP) this.ready.delete(this.ready.keys().next().value);
        this.busy = null;
        this.update();
      })
      .catch((err) => {
        // 이 기기에서 못 만들면 음악 없이(효과음은 그대로)
        this.busy = null;
        this.failed = String(err);
        console.warn('배경음악을 만들지 못함', err);
      });
  }

  // 일꾼에서 곡을 만들어 소리 버퍼로. 일꾼을 못 쓰는 기기면 그 자리에서 만듦(잠깐 멈칫할 수 있음)
  async make(track, opts) {
    const job = { track, opts };
    let r = null;
    try {
      if (!this.worker) this.worker = new Worker(new URL('./musicWorker.js', import.meta.url), { type: 'module' });
      r = await new Promise((res, rej) => {
        this.worker.onmessage = ({ data }) => (data.error ? rej(new Error(data.error)) : res(data));
        this.worker.onerror = (e) => rej(new Error(e.message || '일꾼 오류'));
        this.worker.postMessage(job);
      });
    } catch (err) {
      console.warn('일꾼 없이 배경음악을 만듦', err);
      r = (await import('./musicSynth.js')).renderTrack(track, opts);
    }
    const buf = this.sfx.ctx.createBuffer(2, r.L.length, RATE);
    buf.copyToChannel(r.L, 0);
    buf.copyToChannel(r.R, 1);
    return buf;
  }

  start(key, buf) {
    const { ctx } = this.sfx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(this.cfg.volume, t + this.cfg.fadeMs / 1000);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(t);
    this.now = { key, src, gain };
  }

  stopNow() {
    const { src, gain } = this.now;
    this.now = null;
    const t = this.sfx.ctx.currentTime;
    const fade = (this.cfg.fadeMs / 1000) * 0.6;
    gain.gain.cancelScheduledValues(t);
    gain.gain.setValueAtTime(gain.gain.value, t);
    gain.gain.linearRampToValueAtTime(0, t + fade);
    src.stop(t + fade + 0.05);
    src.onended = () => gain.disconnect();
  }
}
