// 배경음악의 악보 읽기와 악기 소리(docs/spec/sound.md "배경음악"). 화면·브라우저 소리 기능을 쓰지 않는 순수 계산이라
// 일꾼(musicWorker.js)에서도, node 시험에서도 그대로 돎.

export const RATE = 22050;
const LOUD = 0.1; // 곡 크기(들리는 높이의 평균)
const TAIL = 3.5; // 끝 음의 여운(초) — 처음에 겹쳐 이음매를 없앰

const hz = (m) => 440 * 2 ** ((m - 69) / 12);

// 매번 같은 곡이 나오게 씨앗 있는 난수
function rngOf(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 가락 줄 → [{ at: 칸, len: 칸, deg }]
function parseLine(bars, steps) {
  const s = bars.join('');
  if (s.length !== bars.length * steps) throw new Error(`악보 칸 수가 안 맞음: ${bars.join('|')}`);
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === '.' || c === '_') continue;
    let j = i + 1;
    while (j < s.length && s[j] === '.') j++;
    out.push({ at: i, len: j - i, deg: parseInt(c, 36) });
  }
  return out;
}

// 악보 → 음 목록 { events: [{ t, inst, m(음 높이)|drum, dur, v }], length(초) }. 화면·소리와 무관(시험에서도 씀)
export function composeTrack(track, { boss = false, tempo = 1.1, shift = 2 } = {}) {
  const { steps, beats, scale } = track;
  const step = 60 / (track.bpm * (boss ? tempo : 1)) / (steps / beats);
  const root = track.root + (boss ? shift : 0);
  const pitch = (deg) => root + scale[deg % scale.length] + 12 * Math.floor(deg / scale.length);
  const accents = track.accents || Array.from({ length: beats }, (_, q) => (q * steps) / beats); // 큰 박 자리(엇모리처럼 고르지 않으면 따로 적음)
  const rng = rngOf(steps * 1000 + track.bpm);
  const ev = [];
  const add = (at, e) => ev.push({ ...e, t: Math.max(0, at * step + (rng() - 0.5) * 0.012), v: e.v * (0.9 + rng() * 0.2) });
  let bar0 = 0;
  track.form.forEach((sec, si) => {
    const quiet = sec.endsWith('/n');
    const [mel, insts] = sec.replace('/n', '').split(':');
    const bars = track[mel];
    const n = bars.length;
    for (const [k, inst] of insts.split('+').entries()) {
      for (const p of parseLine(bars, steps)) {
        // 둘째 악기는 작게, 편경은 큰 박에만 한 옥타브 위로
        if (inst === 'b' && k > 0 && !accents.includes(p.at % steps)) continue;
        const oct = inst === 'b' ? 12 : inst === 'a' ? -12 : 0;
        add(bar0 * steps + p.at, { inst, m: pitch(p.deg) + oct, dur: p.len * step, v: k ? 0.55 : 0.85 });
      }
    }
    const bassBars = Array.from({ length: n }, (_, i) => track.bass[i % track.bass.length]);
    for (const p of parseLine(bassBars, steps)) add(bar0 * steps + p.at, { inst: 'l', m: pitch(p.deg) - 24 + (pitch(p.deg) - 24 < 33 ? 12 : 0), dur: p.len * step, v: p.at % steps === 0 ? 0.75 : 0.52 });
    for (let b = 0; b < n; b++) {
      if (quiet) break;
      const pat = b === n - 1 ? track.fill : track.drum;
      if (pat.length !== steps) throw new Error('장단 칸 수가 안 맞음');
      for (let i = 0; i < steps; i++) if (pat[i] !== '.') add((bar0 + b) * steps + i, { inst: 'drum', drum: pat[i], dur: 0.3, v: track.drumVol * (i === 0 ? 1 : 0.8) });
      if (boss) for (const [q, at] of accents.entries()) add((bar0 + b) * steps + at, { inst: 'drum', drum: 'B', dur: 0.3, v: q ? 0.45 : 0.85 });
      if (boss && b === 0) add((bar0 + b) * steps, { inst: 'drum', drum: 'J', dur: 3, v: 0.5 });
    }
    // 아쟁 지속음(으뜸음 + 5도): 토막마다 부풀었다 잦아듦
    const drone = track.drone * (boss ? 1.25 : 1);
    ev.push({ t: bar0 * steps * step, inst: 'drone', m: root - 12, dur: n * steps * step, v: drone });
    if (si % 2) ev.push({ t: bar0 * steps * step, inst: 'drone', m: root - 5, dur: n * steps * step, v: drone * 0.6 });
    bar0 += n;
  });
  return { events: ev.sort((a, b) => a.t - b.t), length: bar0 * steps * step };
}

// ---------- 악기 ----------
// 음 하나를 표본 배열로 만듦(크기 1쯤). 같은 악기·높이·길이는 한 번만 만들어 되씀.

const TAU = Math.PI * 2;

// 두 차수 거르개(RBJ). type: 'lp' | 'bp' | 'pk'
function biquad(d, type, f, q, gainDb = 0) {
  const w = (TAU * Math.min(f, RATE * 0.45)) / RATE;
  const al = Math.sin(w) / (2 * q);
  const c = Math.cos(w);
  const A = 10 ** (gainDb / 40);
  let b0; let b1; let b2; let a0 = 1 + al; let a2 = 1 - al;
  if (type === 'lp') { b0 = (1 - c) / 2; b1 = 1 - c; b2 = b0; }
  else if (type === 'bp') { b0 = al; b1 = 0; b2 = -al; }
  else { b0 = 1 + al * A; b1 = -2 * c; b2 = 1 - al * A; a0 = 1 + al / A; a2 = 1 - al / A; }
  const a1 = -2 * c;
  let x1 = 0; let x2 = 0; let y1 = 0; let y2 = 0;
  for (let i = 0; i < d.length; i++) {
    const x = d[i];
    const y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y;
    d[i] = y;
  }
  return d;
}

// 시간(초)·값 점들을 이은 크기 곡선을 곱함
function env(d, pts) {
  let k = 0;
  for (let i = 0; i < d.length; i++) {
    const t = i / RATE;
    while (k < pts.length - 2 && t >= pts[k + 1][0]) k++;
    const [t0, v0] = pts[k];
    const [t1, v1] = pts[k + 1];
    d[i] *= t >= t1 ? v1 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
  }
  return d;
}

// 순간 음 높이(반음의 백분율로 미끄러짐 + 늦게 깊어지는 농현)
function phaseStep(m, dur, rate, cents, slide) {
  const base = hz(m) / RATE;
  const v0 = Math.min(0.3, dur * 0.4);
  return (i) => {
    const t = i / RATE;
    let c = t < 0.08 ? slide * (1 - t / 0.08) : 0;
    if (dur > 0.35 && t > v0) c += cents * Math.min(1, (t - v0) / (dur - v0)) * Math.sin(TAU * rate * t);
    return base * (1 + c * 0.000578);
  };
}

// 거친 활 소리(꺾임을 다듬은 톱니파)
function saw(n, stepAt) {
  const d = new Float32Array(n);
  let p = 0;
  for (let i = 0; i < n; i++) {
    const s = stepAt(i);
    let v = 2 * p - 1;
    if (p < s) { const x = p / s; v -= x + x - x * x - 1; } else if (p > 1 - s) { const x = (p - 1) / s; v -= x * x + x + x + 1; }
    d[i] = v;
    p += s;
    if (p >= 1) p -= 1;
  }
  return d;
}

function ping(d, f0, f1, peak, dur) {
  const n = Math.min(d.length, Math.floor(dur * RATE));
  let p = 0;
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const f = f0 * (f1 / f0) ** Math.min(1, t / Math.min(0.12, dur));
    p += (TAU * f) / RATE;
    d[i] += Math.sin(p) * peak * Math.min(1, t / 0.003) * Math.exp((-6.9 * t) / dur) * Math.min(1, (n - i) / 200);
  }
  return d;
}

function slap(d, type, f, peak, dur, seed) {
  const n = Math.min(d.length, Math.floor(dur * RATE));
  const rng = rngOf(seed);
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = rng() * 2 - 1;
  biquad(x, type, f, 0.9);
  for (let i = 0; i < n; i++) d[i] += x[i] * peak * Math.min(1, i / 20) * Math.exp((-6.9 * i) / n);
  return d;
}

const secs = (s) => new Float32Array(Math.ceil(s * RATE));

export const VOICE = {
  // 가야금(g)·낮은 줄(l): 뜯은 줄(카플러스-스트롱)
  g: (m, dur) => VOICE.pluck(m, 1.8, dur > 0.35 ? 22 : 0),
  l: (m) => VOICE.pluck(m, 2.2, 0),
  pluck(m, sec, cents) {
    const raw = secs(sec + 0.05);
    const period = RATE / hz(m) - 0.5;
    const N = Math.floor(period);
    const frac = period - N;
    const rng = rngOf(m * 77 + 5);
    const line = new Float32Array(N + 1);
    let lp = 0;
    for (let i = 0; i <= N; i++) { lp += (rng() * 2 - 1 - lp) * 0.55; line[i] = lp; }
    const mean = line.reduce((a, b) => a + b, 0) / (N + 1);
    for (let i = 0; i <= N; i++) line[i] -= mean; // 울리지 않는 치우침을 뺌
    const damp = 0.997;
    let p = 0;
    let prev = 0;
    let peak = 0;
    for (let i = 0; i < raw.length; i++) {
      const a = line[p];
      const b = line[(p + 1) % (N + 1)];
      const cur = b + (a - b) * frac;
      raw[i] = cur;
      peak = Math.max(peak, Math.abs(cur));
      line[p] = damp * 0.5 * (cur + prev);
      prev = cur;
      p = (p + 1) % (N + 1);
    }
    // 농현: 읽는 자리를 살짝 흔듦
    const d = secs(sec);
    for (let i = 0; i < d.length; i++) {
      const t = i / RATE;
      const w = cents ? cents * 0.000578 * Math.min(1, t / 0.6) * (RATE / (TAU * 5.2)) * (1 - Math.cos(TAU * 5.2 * t)) * 0.5 : 0;
      const x = Math.min(raw.length - 2, i + w);
      const k = Math.floor(x);
      d[i] = ((raw[k] + (raw[k + 1] - raw[k]) * (x - k)) / (peak || 1)) * Math.min(1, (d.length - i) / (RATE * 0.25)) * Math.min(1, i / 50) * 0.45;
    }
    return d;
  },
  // 대금: 부드러운 배음 + 숨소리, 아래에서 살짝 밀어 올림
  d(m, dur) {
    const len = Math.max(0.12, dur * 0.96);
    const d = secs(len + 0.12);
    const st = phaseStep(m, len, 4.8, 26, -45);
    const air = secs(len + 0.12);
    const rng = rngOf(m * 13 + 1);
    let p = 0;
    for (let i = 0; i < d.length; i++) {
      d[i] = Math.sin(p) + 0.32 * Math.sin(2 * p) + 0.14 * Math.sin(3 * p) + 0.05 * Math.sin(4 * p);
      air[i] = rng() * 2 - 1;
      p += TAU * st(i);
    }
    biquad(air, 'bp', Math.min(9000, hz(m) * 2), 2.5);
    for (let i = 0; i < d.length; i++) d[i] += air[i] * 0.4;
    return env(d, [[0, 0], [0.07, 0.2], [Math.max(0.08, len * 0.7), 0.17], [len + 0.12, 0]]);
  },
  // 해금: 콧소리 같은 활 소리, 깊은 농현
  h: (m, dur) => VOICE.bow(m, dur, 0.16, 1500, 0.8, 3200, 5.6, 42, -70),
  // 아쟁: 낮고 거친 활
  a: (m, dur) => VOICE.bow(m, dur, 0.24, 620, 0.6, 1300, 4.6, 30, -40),
  bow(m, dur, k, f, q, cut, rate, cents, slide) {
    const len = Math.max(0.12, dur * 0.97);
    const d = saw(Math.ceil((len + 0.1) * RATE), phaseStep(m, len, rate, cents, slide));
    biquad(d, 'lp', cut, 0.7);
    biquad(d, 'pk', f, q, 7);
    return env(d, [[0, 0], [0.06, k], [Math.max(0.07, len * 0.75), k * 0.85], [len + 0.1, 0]]);
  },
  // 편경: 맑은 돌 소리
  b(m) {
    const d = secs(1.9);
    for (const [r, a, t] of [[1, 0.16, 1.9], [2.76, 0.06, 0.8], [5.4, 0.025, 0.35]]) if (hz(m) * r < RATE * 0.45) ping(d, hz(m) * r, hz(m) * r, a, t);
    return d;
  },
  // 지속음: 부풀었다 잦아드는 낮은 아쟁 두 줄
  drone(m, dur) {
    const n = Math.ceil((dur + 0.8) * RATE);
    const d = saw(n, () => (hz(m) * 0.9965) / RATE);
    const e = saw(n, () => (hz(m) * 1.0029) / RATE);
    // 가운데로 갈수록 밝아지는 거르개(한 차수 둘)
    let y = 0;
    let z = 0;
    for (let i = 0; i < n; i++) {
      const u = Math.sin(Math.PI * Math.min(1, i / RATE / dur));
      const k = 1 - Math.exp((-TAU * (200 + 420 * u)) / RATE);
      y += (d[i] + e[i] - y) * k;
      z += (y - z) * k;
      d[i] = z;
    }
    return env(d, [[0, 0], [dur * 0.35, 0.34], [dur * 0.7, 0.24], [dur + 0.8, 0]]);
  },
  drum(kind) {
    if (kind === 'K') return slap(ping(secs(0.34), 150, 88, 0.5, 0.32), 'lp', 500, 0.3, 0.06, 1);
    if (kind === 'D') return slap(ping(secs(0.12), 420, 330, 0.16, 0.09), 'bp', 2300, 0.5, 0.08, 2);
    if (kind === 't') return slap(secs(0.06), 'bp', 3000, 0.22, 0.045, 3);
    if (kind === 'B') return slap(ping(secs(0.6), 105, 52, 0.72, 0.55), 'lp', 320, 0.5, 0.1, 4);
    if (kind === 'M') return ping(ping(secs(0.1), 760, 700, 0.2, 0.08), 1240, 1180, 0.07, 0.05);
    const d = secs(2.8); // J 징
    for (const [f, a] of [[98, 0.3], [101, 0.24], [147, 0.12], [262, 0.07], [391, 0.04]]) ping(d, f, f * 0.985, a, 2.8);
    return d;
  },
};

// 자리(왼쪽 −1 ~ 오른쪽 1)와 울림에 보내는 양
const PLACE = { g: [-0.25, 0.7], l: [0, 0.35], d: [0.3, 1], h: [0.15, 0.9], a: [-0.1, 0.7], b: [-0.4, 1], drone: [0, 0.5], drum: [0.05, 0.4] };

// 울림(되울림 고리 6개 + 흩뜨림 2개, 양쪽 길이를 조금 다르게)
function reverb(inp, seconds, side) {
  const out = new Float32Array(inp.length);
  for (const ms of [29.7, 37.1, 41.1, 43.7, 53.3, 61.9]) {
    const n = Math.floor(((ms + side * 1.3) / 1000) * RATE);
    const buf = new Float32Array(n);
    const fb = 0.001 ** (ms / 1000 / seconds);
    let lp = 0;
    for (let i = 0, p = 0; i < inp.length; i++) {
      const y = buf[p];
      lp += (y - lp) * 0.55; // 높은 소리가 먼저 사라짐
      buf[p] = inp[i] + lp * fb;
      out[i] += y * 0.17;
      if (++p === n) p = 0;
    }
  }
  for (const ms of [5.3, 1.9]) {
    const n = Math.floor(((ms + side * 0.2) / 1000) * RATE);
    const buf = new Float32Array(n);
    for (let i = 0, p = 0; i < out.length; i++) {
      const y = buf[p] - 0.6 * out[i];
      buf[p] = out[i] + 0.6 * y;
      out[i] = y;
      if (++p === n) p = 0;
    }
  }
  return out;
}

// 낮은 찌꺼기 거르기(되풀이 이음매가 남지 않게 끝부분으로 먼저 길들임)
function highpass(d, f) {
  const k = Math.exp((-TAU * f) / RATE);
  for (let pass = 0; pass < 2; pass++) {
    let x1 = d[d.length - 1];
    let y = 0;
    const tail = d.slice(-RATE);
    let px = tail[0];
    for (const x of tail) { y = k * (y + x - px); px = x; }
    for (let i = 0; i < d.length; i++) { const x = d[i]; y = k * (y + x - x1); x1 = x; d[i] = y; }
  }
  return d;
}

// 곡 → 되풀이해 틀 두 귀 표본 { L, R }. 크기는 곡마다 고르게 맞춤
export function renderTrack(track, opts) {
  const { events, length } = composeTrack(track, opts);
  const n = Math.round(length * RATE);
  const total = n + Math.ceil(TAIL * RATE);
  const L = new Float32Array(total);
  const R = new Float32Array(total);
  const send = new Float32Array(total);
  const cache = new Map();
  for (const e of events) {
    const key = e.drum ? `drum${e.drum}` : `${e.inst}|${e.m}|${Math.round(e.dur * 40)}`;
    let s = cache.get(key);
    if (!s) { s = e.drum ? VOICE.drum(e.drum) : VOICE[e.inst](e.m, e.dur); cache.set(key, s); }
    const [pan, wet] = PLACE[e.inst];
    const l = e.v * Math.cos(((pan + 1) * Math.PI) / 4) * 1.41;
    const r = e.v * Math.sin(((pan + 1) * Math.PI) / 4) * 1.41;
    const w = e.v * wet;
    const at = Math.round(e.t * RATE);
    const m = Math.min(s.length, total - at);
    for (let i = 0; i < m; i++) {
      const x = s[i];
      L[at + i] += x * l;
      R[at + i] += x * r;
      send[at + i] += x * w;
    }
  }
  const out = [];
  let sum = 0;
  for (const [side, dry] of [L, R].entries()) {
    const wet = reverb(send, 0.8 + track.echo * 2.8, side);
    const d = new Float32Array(n);
    for (let i = 0; i < total; i++) d[i % n] += dry[i] + wet[i] * track.echo; // 끝 여운은 처음에 겹침
    highpass(d, 65);
    // 크기는 아이폰 스피커로도 들리는 높이(약 250Hz 위) 기준으로 잼 — 낮은 북만 큰 곡이 작게 들리지 않게
    const ear = highpass(d.slice(), 250);
    for (let i = 0; i < n; i++) sum += ear[i] * ear[i];
    out.push(d);
  }
  const k = LOUD / (Math.sqrt(sum / (2 * n)) || 1);
  // 큰 봉우리는 부드럽게 눌러 찌그러지지 않게
  for (const d of out) for (let i = 0; i < n; i++) { const x = d[i] * k; const a = Math.abs(x); d[i] = a < 0.6 ? x : Math.sign(x) * (0.6 + 0.38 * Math.tanh((a - 0.6) / 0.38)); }
  return { L: out[0], R: out[1] };
}
