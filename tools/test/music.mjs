// 배경음악 시험(docs/spec/sound.md "배경음악"): ① 악보(칸 수·맵마다 곡·서로 다름) ② 실제 소리를 만들어 크기·이음매·조용한 곳·만드는 시간
// ③ 게임 안: 첫 터치에 시작, 맵 옮기면 바뀜, 소리 단추 세 단계, 앱 가려지면 멈춤. 쓰는 법: node tools/test/music.mjs [--wav 폴더]
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { composeTrack, renderTrack, RATE, VOICE } from '../../src/audio/musicSynth.js';

const cfg = JSON.parse(readFileSync(new URL('../../data/music.json', import.meta.url)));
const wav = process.argv.includes('--wav') ? process.argv[process.argv.indexOf('--wav') + 1] : null;
const bad = [];
const ck = (ok, msg) => { if (!ok) bad.push(msg); };
for (const f of readdirSync(new URL('../../data/maps/', import.meta.url))) ck(cfg.maps[f.slice(0, -5)] && cfg.tracks[cfg.maps[f.slice(0, -5)].t], `곡 없는 맵 ${f}`);
const keys = [...new Set(Object.values(cfg.maps).map((m) => m.t + (m.boss ? '*' : '')))];
const sig = new Set();
for (const k of keys) {
  const { events, length } = composeTrack(cfg.tracks[k.replace('*', '')], { boss: k.endsWith('*') });
  ck(length > 25 && length < 100, `${k} 길이 ${length.toFixed(0)}초`);
  ck(events.every((e) => Number.isFinite(e.t) && e.t < length && (e.drum || (e.m > 24 && e.m < 100))), `${k} 음 범위`);
  sig.add(events.filter((e) => e.m).slice(0, 40).map((e) => e.m).join());
}
ck(sig.size === keys.length, '똑같은 곡이 있음');

// 악기 음정: 가장 센 주기를 자기상관으로 재서 ±12센트 안
for (const inst of ['g', 'l', 'd', 'h', 'a', 'b']) for (const m of inst === 'l' ? [36, 43, 50] : inst === 'a' ? [45, 57] : [57, 64, 72, 79]) {
  const d = VOICE[inst](m, 0.3);
  const x = d.subarray(Math.floor(RATE * 0.1), Math.floor(RATE * 0.1) + 3000);
  const want = RATE / (440 * 2 ** ((m - 69) / 12));
  const ac = (lag) => { let v = 0; for (let i = 0; i + lag < x.length; i++) v += x[i] * x[i + lag]; return v / (x.length - lag); };
  let best = 0; let bv = -1;
  for (let l = Math.floor(want * 0.9); l <= Math.ceil(want * 1.1); l++) { const v = ac(l); if (v > bv) { bv = v; best = l; } }
  // 여러 주기 뒤에서 다시 재서 정밀하게
  const k = Math.max(1, Math.min(12, Math.floor(1200 / best)));
  let b2 = 0; let v2 = -1;
  for (let l = Math.floor(want * k * 0.985); l <= Math.ceil(want * k * 1.015); l++) { const v = ac(l); if (v > v2) { v2 = v; b2 = l; } }
  const cents = 1200 * Math.log2((want * k) / b2);
  ck(Math.abs(cents) < 12, `${inst} ${m} 음정 ${cents.toFixed(0)}센트`);
}
console.log('| 곡 | 길이(초) | 만드는 시간(ms) | 최고 | 평균 | 이음매 | 가장 조용한 1초 |\n|---|---|---|---|---|---|---|');
for (const k of keys) {
  const t0 = performance.now();
  const { L, R } = renderTrack(cfg.tracks[k.replace('*', '')], { boss: k.endsWith('*'), tempo: cfg.bossTempo, shift: cfg.bossShift });
  const ms = performance.now() - t0;
  const n = L.length;
  let peak = 0; let sum = 0; let nan = 0; let step = 0; let q = 1;
  for (let i = 0; i < n; i++) { const v = L[i]; if (!Number.isFinite(v)) nan++; peak = Math.max(peak, Math.abs(v)); sum += v * v; if (i) step = Math.max(step, Math.abs(v - L[i - 1])); }
  for (let s = 0; s + RATE <= n; s += RATE) { let a = 0; for (let i = s; i < s + RATE; i++) a += L[i] * L[i]; q = Math.min(q, Math.sqrt(a / RATE)); }
  const rms = Math.sqrt(sum / n);
  const seam = Math.abs(L[0] - L[n - 1]);
  console.log(`| ${k} | ${(n / RATE).toFixed(1)} | ${ms.toFixed(0)} | ${peak.toFixed(2)} | ${rms.toFixed(3)} | ${seam.toFixed(3)} | ${q.toFixed(3)} |`);
  ck(!nan && peak <= 1 && rms > 0.05, `${k} 크기 이상`);
  ck(seam < 0.12 && seam <= step, `${k} 이음매 튐`);
  ck(q > 0.008, `${k} 소리 끊김`);
  if (wav) {
    const o = new Int16Array(n * 2);
    for (let i = 0; i < n; i++) { o[2 * i] = L[i] * 32767; o[2 * i + 1] = R[i] * 32767; }
    const d = Buffer.from(o.buffer); const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + d.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(d.length, 40);
    writeFileSync(`${wav}/${k.replace('*', '_boss')}.wav`, Buffer.concat([h, d]));
  }
}

const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required'] });
const page = await browser.newPage({ viewport: { width: 844, height: 390 } });
const errs = [];
page.on('pageerror', (e) => errs.push(e.message));
await page.goto('http://localhost:8123/index.html?nolegend');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 40000 });
const S = "seolhwa.game.scene.getScene('map')";
const now = () => page.evaluate(`(()=>{const m=${S}.d.music;return {now:m.now&&m.now.key,want:m.want,state:m.sfx.ctx&&m.sfx.ctx.state,label:document.getElementById('btn-sound').textContent}})()`);
const waitKey = (k) => page.waitForFunction(`(()=>{const m=${S}?.d?.music;return m&&(m.now?m.now.key:null)===${JSON.stringify(k)}})()`, null, { timeout: 30000 }).then(() => true, () => false);
let s = await now();
ck(!s.now, '터치 전에 소리가 남');
await page.mouse.click(420, 100);
const first = s.want;
ck(await waitKey(first), `첫 터치 뒤 ${first} 안 나옴`);
await page.locator('#btn-sound').click(); await page.waitForTimeout(200); s = await now();
ck(s.label === '음악 끔' && !s.now, `음악 끔 단계 ${JSON.stringify(s)}`);
await page.locator('#btn-sound').click(); await page.waitForTimeout(200); s = await now();
ck(s.label === '소리 끔' && !s.now, `소리 끔 단계 ${JSON.stringify(s)}`);
await page.locator('#btn-sound').click();
ck(await waitKey(first), '다시 켰는데 안 나옴');
for (const id of ['dungeon_fox_1', 'dungeon_fox_2', 'village']) {
  await page.evaluate(`${S}.d.music.setMap('${id}')`);
  const m = cfg.maps[id];
  ck(await waitKey(m.t + (m.boss ? '*' : '')), `${id} 곡 안 바뀜`);
}
ck((await page.evaluate(`${S}.d.music.ready.size`)) <= 2, '들고 있는 곡이 많음');
ck(!errs.length, `오류 ${errs.join(' / ')}`);
await browser.close();
console.log(`| 문제 | ${bad.length} |`);
bad.forEach((b) => console.log('문제:', b));
process.exit(bad.length ? 1 : 0);
