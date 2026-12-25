// 첫 화면 전설(docs/spec/story.md 2). 글은 data/legend.json, 배경은 여기서 그림(그림 파일 없음):
// 밤 산길에 서낭나무 여섯 그루 → 차례로 불이 켜지며 길이 남 → 하나씩 꺼지고 마지막 한 그루만 흔들림 → 게임 이름.
// 누르면: 아직 떠오르는 중이면 그 장을 다 보여 주고, 다 떴으면 다음 장. 저절로 넘어가지 않음(천천히 읽게).
const SEEN_KEY = 'seolhwa-rpg:legend:v1';

export function legendSeen() {
  try {
    return window.localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return true; // 저장을 못 쓰는 기기에서 켤 때마다 나오지 않게
  }
}

export function markLegendSeen() {
  try {
    window.localStorage.setItem(SEEN_KEY, '1');
  } catch {
    // 저장을 못 쓰면 넘어감
  }
}

// 나무 자리(화면 비율)와 크기. 0번 = 맨 앞 = 마지막까지 남는 우리 마을 나무
const TREES = [
  { x: 0.24, y: 0.59, s: 1 },
  { x: 0.47, y: 0.5, s: 0.68 },
  { x: 0.67, y: 0.455, s: 0.5 },
  { x: 0.82, y: 0.385, s: 0.37 },
  { x: 0.755, y: 0.3, s: 0.26 },
  { x: 0.6, y: 0.255, s: 0.19 },
];
// 어둠 속 눈(짐승·귀신): 자리와, 이 나무가 꺼지면 나타남
const EYES = [
  { x: 0.63, y: 0.27, t: 5, s: 0.5 }, { x: 0.78, y: 0.31, t: 4, s: 0.55 }, { x: 0.91, y: 0.4, t: 3, s: 0.7 },
  { x: 0.76, y: 0.5, t: 2, s: 0.85 }, { x: 0.57, y: 0.57, t: 1, s: 1 }, { x: 0.38, y: 0.5, t: 1, s: 0.9 }, { x: 0.07, y: 0.55, t: 1, s: 1 },
];
const TREE_SRC = 'assets/fx/legend_tree.png'; // 마을 서낭나무(tools/data/legend_tree.py)
const TREE_H = 142; // 맨 앞 나무 키(화면 높이 390 기준)

const clamp = (v) => Math.max(0, Math.min(1, v));

function makePainter(canvas) {
  const g = canvas.getContext('2d');
  let W = 0;
  let H = 0;
  const resize = () => {
    const r = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth;
    H = canvas.clientHeight;
    canvas.width = Math.round(W * r);
    canvas.height = Math.round(H * r);
    g.setTransform(r, 0, 0, r, 0, 0);
  };
  resize();
  const stars = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.6180339) % 1, y: ((i * 0.7548776) % 1) * 0.34, p: i * 1.7, r: 0.4 + (i % 4) * 0.22 }));
  const lit = TREES.map(() => 0);
  let shown = 0; // 나무가 보이는 정도
  let scene = 'dark';
  let count = 1; // 'lit' 장면에서 켜진 나무 수
  let since = 0;
  let clock = 0;

  // 이 장면에서 나무 i가 얼마나 밝아야 하는지
  const target = (i) => {
    if (scene === 'road') return since > 0.5 + i * 0.6 ? 1 : 0;
    if (scene === 'bright') return 1;
    if (scene === 'fade') return i === 0 || since < 0.9 + (TREES.length - 1 - i) * 0.55 ? 1 : 0;
    if (scene === 'last') return i === 0 ? 0.42 + 0.2 * Math.sin(clock * 9) * Math.sin(clock * 3.1) - (Math.sin(clock * 1.7) > 0.86 ? 0.3 : 0) : 0;
    if (scene === 'title') return since > i * 0.12 ? 1 : 0;
    if (scene === 'lit') return i < count ? 1 : i === count && since > 1 ? 0.3 + 0.22 * Math.sin(clock * 5) * Math.sin(clock * 1.9) : 0; // 2장부터: 켜진 나무 count그루, 다음 나무는 깜빡임
    if (scene === 'solo') return i === 0 ? 1 : 0; // 장 마무리: 우리 마을 나무만
    if (scene === 'second') return i === 0 ? 1 : i === 1 && since > 1 ? 0.3 + 0.22 * Math.sin(clock * 5) * Math.sin(clock * 1.9) : 0; // 다음 고을 나무가 깜빡임
    return 0;
  };

  const ridge = (base, amp, k, color) => {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, H);
    for (let x = 0; x <= W + 8; x += 8) {
      const u = x / W;
      g.lineTo(x, H * (base - amp * (0.5 + 0.3 * Math.sin(u * 7 * k + k) + 0.2 * Math.sin(u * 17 * k + 2 * k))));
    }
    g.lineTo(W + 8, H);
    g.fill();
  };

  const glow = (x, y, r, a, rgb = '255,196,104') => {
    if (a <= 0.01) return;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, `rgba(${rgb},${a})`);
    gr.addColorStop(0.4, `rgba(${rgb},${a * 0.35})`);
    gr.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  };

  // 나무 사이 길 한 도막(살짝 굽음)
  const roadPoint = (i, t) => {
    const a = TREES[i];
    const b = TREES[i + 1];
    const bend = (i % 2 ? -1 : 1) * 0.035 * a.s;
    return [(a.x + (b.x - a.x) * t) * W, (a.y + (b.y - a.y) * t + bend * Math.sin(Math.PI * t)) * H + 4 * a.s, a.s + (b.s - a.s) * t];
  };

  // 나무 그림 두 벌: 꺼진 것(어두운 푸른빛)·켜진 것(금빛). 받기 전에는 빛만 보임
  let off = null;
  let on = null;
  const img = new Image();
  img.onload = () => {
    const paint = (layers) => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const q = c.getContext('2d');
      q.drawImage(img, 0, 0);
      q.globalCompositeOperation = 'source-atop';
      for (const color of layers) {
        q.fillStyle = color;
        q.fillRect(0, 0, c.width, c.height);
      }
      return c;
    };
    off = paint(['rgba(12,16,30,0.76)']);
    on = paint(['rgba(255,170,50,0.3)']);
  };
  img.src = TREE_SRC;

  const tree = (t, i, unit) => {
    if (!off) return;
    const h = TREE_H * t.s * unit;
    const w = (h * img.width) / img.height;
    const x = t.x * W - w * 0.52; // 줄기가 한가운데보다 조금 오른쪽
    const y = t.y * H - h * 0.95;
    g.globalAlpha = shown;
    g.drawImage(off, x, y, w, h);
    g.globalAlpha = shown * clamp(lit[i]);
    g.drawImage(on, x, y, w, h);
    g.globalAlpha = 1;
  };

  return {
    resize,
    setScene(name, n = 1) {
      count = n;
      scene = name;
      since = 0;
    },
    draw(dt) {
      clock += dt;
      since += dt;
      shown += ((scene === 'dark' ? 0 : 1) - shown) * clamp(dt * 1.4);
      TREES.forEach((_, i) => {
        const to = target(i);
        lit[i] += (to - lit[i]) * clamp(dt * (scene === 'last' ? 12 : 3.2));
      });
      const sky = g.createLinearGradient(0, 0, 0, H);
      sky.addColorStop(0, '#080a12');
      sky.addColorStop(0.5, '#141826');
      sky.addColorStop(1, '#0b0a0c');
      g.fillStyle = sky;
      g.fillRect(0, 0, W, H);
      for (const s of stars) {
        g.globalAlpha = 0.25 + 0.3 * (1 + Math.sin(clock * 1.3 + s.p)) * 0.5;
        g.fillStyle = '#dfe6f5';
        g.fillRect(s.x * W, s.y * H, s.r * 2, s.r * 2);
      }
      g.globalAlpha = 1;
      ridge(0.34, 0.16, 1, '#10141e');
      ridge(0.42, 0.12, 1.7, '#0d1018');
      ridge(0.58, 0.1, 0.8, '#0a0c12');

      const unit = Math.min(H / 390, W / 700) * 1.25;
      g.globalCompositeOperation = 'lighter';
      for (let i = TREES.length - 2; i >= 0; i--) { // 길
        const on = Math.min(lit[i], lit[i + 1]);
        if (on < 0.02) continue;
        for (let k = 0; k <= 22; k++) {
          const [x, y, s] = roadPoint(i, k / 22);
          glow(x, y, 20 * s * unit, 0.2 * on);
        }
        for (let k = 0; k < 4; k++) { // 길을 따라 흐르는 불빛
          const [x, y, s] = roadPoint(i, (clock * 0.22 + k / 4) % 1);
          glow(x, y, 7 * s * unit, 0.8 * on, '255,232,170');
        }
      }
      TREES.forEach((t, i) => glow(t.x * W, t.y * H - 62 * t.s * unit, 165 * t.s * unit, 0.55 * lit[i]));
      g.globalCompositeOperation = 'source-over';
      for (let i = TREES.length - 1; i >= 0; i--) tree(TREES[i], i, unit);
      g.globalCompositeOperation = 'lighter';
      TREES.forEach((t, i) => glow(t.x * W, t.y * H - 66 * t.s * unit, 70 * t.s * unit, 0.3 * lit[i], '255,214,130'));
      if (scene === 'wish' || scene === 'road') { // 비는 마음: 나무로 올라가는 작은 불빛
        const a = scene === 'wish' ? clamp(since / 2) : clamp(1 - since / 3);
        TREES.forEach((t, i) => {
          for (let k = 0; k < 4; k++) {
            const u = (clock * 0.25 + k / 4 + i * 0.13) % 1;
            const x = t.x * W + Math.sin(u * 5 + k * 2) * 26 * t.s * unit * (1 - u);
            glow(x, t.y * H - u * 70 * t.s * unit, 6 * Math.max(0.4, t.s) * unit, a * 0.9 * Math.sin(Math.PI * u), '255,226,160');
          }
        });
      }
      g.globalCompositeOperation = 'source-over';
      if (scene === 'fade' || scene === 'last' || scene === 'title') {
        for (const e of EYES) {
          const a = clamp(1 - lit[e.t] * 1.6) * (scene === 'title' ? clamp(1 - since * 2) : 1) * (Math.sin(clock * 0.9 + e.x * 40) > -0.93 ? 1 : 0);
          if (a <= 0) continue;
          g.fillStyle = `rgba(226,92,58,${a * 0.9})`;
          for (const side of [-1, 1]) {
            g.beginPath();
            g.ellipse(e.x * W + side * 5 * e.s * unit, e.y * H, 2.6 * e.s * unit, 1.5 * e.s * unit, side * 0.35, 0, Math.PI * 2);
            g.fill();
          }
        }
      }
      const shade = g.createLinearGradient(0, H * 0.52, 0, H * 0.72); // 글자 자리
      shade.addColorStop(0, 'rgba(6,6,9,0)');
      shade.addColorStop(1, 'rgba(6,6,9,0.88)');
      g.fillStyle = shade;
      g.fillRect(0, H * 0.5, W, H * 0.5);
    },
  };
}

function lineEl(text) {
  const p = document.createElement('p');
  for (const part of text.split(/(\[[^\]]+\])/)) {
    if (!part) continue;
    const key = part[0] === '[';
    const s = document.createElement(key ? 'b' : 'span');
    s.textContent = key ? part.slice(1, -1) : part;
    p.appendChild(s);
  }
  return p;
}

export function playLegend(cfg, { onDone = () => {} } = {}) {
  const root = document.createElement('div');
  root.id = 'legend';
  const canvas = document.createElement('canvas');
  const text = document.createElement('div');
  text.className = 'lg-text';
  const hint = document.createElement('div');
  hint.className = 'lg-hint';
  hint.textContent = cfg.hint;
  const skip = document.createElement('button');
  skip.type = 'button';
  skip.className = 'lg-skip';
  skip.textContent = cfg.skip;
  root.append(canvas, text, hint, skip);
  document.body.appendChild(root);

  const painter = makePainter(canvas);
  let page = -1;
  let full = false; // 이 장의 글이 다 떠올랐는지
  let timer = 0;
  let raf = 0;
  let ended = false;
  let prev = performance.now();
  const frame = (now) => {
    painter.draw(Math.min(0.1, (now - prev) / 1000));
    prev = now;
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('resize', painter.resize);
    root.classList.add('leave');
    onDone();
    setTimeout(() => {
      cancelAnimationFrame(raf);
      root.remove();
    }, 900);
  };
  const showAll = () => {
    full = true;
    clearTimeout(timer);
    root.classList.add('full');
  };
  const title = () => {
    page = cfg.pages.length;
    painter.setScene(cfg.titleScene || 'title', cfg.titleN);
    clearTimeout(timer);
    root.classList.remove('full');
    root.classList.add('title');
    const t = document.createElement('h1');
    t.textContent = cfg.title;
    text.replaceChildren(t);
    if (cfg.sub) {
      const s = document.createElement('div');
      s.className = 'lg-sub';
      s.textContent = cfg.sub;
      text.appendChild(s);
    }
    timer = setTimeout(end, cfg.titleMs);
  };
  const next = () => {
    page += 1;
    if (page >= cfg.pages.length) return title();
    const p = cfg.pages[page];
    full = false;
    root.classList.remove('full');
    painter.setScene(p.scene, p.n);
    text.replaceChildren(...p.lines.map((l, i) => {
      const el = lineEl(l);
      el.style.animationDelay = `${i * cfg.lineMs}ms`;
      return el;
    }));
    clearTimeout(timer);
    timer = setTimeout(showAll, p.lines.length * cfg.lineMs);
  };
  const advance = () => {
    if (ended) return;
    if (page >= cfg.pages.length) end();
    else if (full) next();
    else showAll();
  };
  // 전설이 떠 있는 동안 키가 게임으로 가지 않게(window 캡처 단계에서 막음. 소리 켜기도 캡처라 그대로 됨)
  const onKey = (e) => {
    e.stopPropagation();
    if (e.repeat) return;
    if (e.code === 'Escape') end();
    else if (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter') {
      e.preventDefault();
      advance();
    }
  };
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('resize', painter.resize);
  root.addEventListener('click', advance);
  skip.addEventListener('click', (e) => {
    e.stopPropagation();
    end();
  });
  next();
}
