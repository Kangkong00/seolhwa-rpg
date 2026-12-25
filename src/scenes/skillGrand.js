// 레벨 42~50 무예 5가지(docs/spec/skills_impact.md "레벨 42~50 무예"). 값은 data/packs/ch2.json skills, 틀은 skillKinds.js와 같음
// ((scene, sk) → 썼으면 true). 하늘에서 내려오는 칼·그림자는 지금 들고 있는 칼과 몸 그림을 그대로 씀 — 칼을 바꾸면 연출도 바뀜.
import { afterimage, windStreak, bigBurst, lightning } from './skillFx.js';
import { hitStar, slashMark, waterBurst, smokeBurst } from './impactFx.js';
import { artStarBurst, artLightning, artCrescent } from './skillArt.js';

const TOP = 1e6 - 2;
const DIR = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const hex = (c) => Phaser.Display.Color.HexStringToColor(c).color;
const rnd = (a, b) => a + Math.random() * (b - a);
const A = (scene) => scene.d.game.fxImages.art;
const alive = (scene, m) => m.hp > 0 && scene.spawner.monsters.includes(m);
const RAISED = { theta: -35, lean: 0 };
const DOWN = { theta: 105, lean: 0 };

// 바라보는 쪽으로 dist까지, 벽이 있으면 그 앞까지의 거리
function clearDistance(scene, from, dx, dy, dist) {
  for (let d = 8; d <= dist; d += 8) if (scene.map.grid.isPointBlocked(from.x + dx * d, from.y + dy * d)) return Math.max(16, d - 8);
  return dist;
}

// 지금 든 칼을 칼끝이 아래로 가게 세운 그림(빛 칠). 칼 그림이 없으면 null
function bladeImage(scene, x, y, size, color) {
  const src = scene.playerView.weaponSprite;
  if (!src || !src.texture || src.texture.key === '__DEFAULT' || src.texture.key === '__MISSING') return null;
  const img = scene.add.image(x, y, src.texture.key, src.frame.name).setOrigin(0.5, 0).setFlipY(true).setDepth(y + 1);
  img.setScale(size / img.height);
  if (color) img.setTint(hex(color)).setTintMode(Phaser.TintModes.FILL).setBlendMode(Phaser.BlendModes.ADD);
  return img;
}

// 하늘에서 내리꽂히는 칼 하나: 빛 꼬리 → 땅에 꽂혀 남음 → 끝에 빛으로 흩어짐
function fallingBlade(scene, x, y, size, color, holdMs) {
  const from = y - 230;
  const parts = [bladeImage(scene, x, from - size, size * 1.12, color), bladeImage(scene, x, from - size, size)].filter(Boolean);
  const tail = scene.add.graphics().setDepth(y + 0.9).setBlendMode(Phaser.BlendModes.ADD);
  const o = { y: from };
  scene.tweens.add({
    targets: o,
    y,
    duration: 150,
    ease: 'Quad.easeIn',
    onUpdate: () => {
      for (const p of parts) p.setPosition(x, o.y - p.displayHeight);
      tail.clear();
      tail.fillStyle(hex(color), 0.4);
      tail.fillTriangle(x - 3.5, o.y - size, x + 3.5, o.y - size, x, o.y - size - 90);
    },
    onComplete: () => {
      tail.destroy();
      const ring = scene.add.ellipse(x, y, 10, 5).setStrokeStyle(2, 0xffffff, 0.9).setDepth(-0.7);
      scene.tweens.add({ targets: ring, scale: 3.4, alpha: 0, duration: 260, onComplete: () => ring.destroy() });
      scene.tweens.add({ targets: parts, alpha: 0, y: `-=14`, delay: holdMs, duration: 180, onComplete: () => parts.forEach((p) => p.destroy()) });
    },
  });
}

// 물의 용: 지나간 길(path, 뒤가 꼬리)을 따라 굵기가 줄어드는 몸 + 뿔·수염·눈이 있는 머리
function drawDragon(g, path, a, color, facing) {
  g.clear();
  if (path.length < 2) return;
  const c = hex(color);
  const n = path.length;
  for (const [mul, col, al] of [[1.35, c, 0.35], [1, c, 0.8], [0.6, 0xa8ecff, 0.85], [0.26, 0xffffff, 0.9]]) {
    g.fillStyle(col, al * a);
    for (let i = 0; i < n; i++) g.fillCircle(path[i].x, path[i].y, (3 + 12 * Math.sqrt(i / n)) * mul);
  }
  // 등지느러미
  g.fillStyle(0xe8fbff, 0.9 * a);
  for (let i = 4; i < n - 3; i += 4) {
    const r = 3 + 12 * Math.sqrt(i / n);
    g.fillTriangle(path[i].x - 4, path[i].y - r * 0.7, path[i].x + 4, path[i].y - r * 0.7, path[i].x - (path[i + 1].x - path[i].x) * 2, path[i].y - r * 1.7);
  }
  const h = path[n - 1];
  const [fx, fy] = DIR[facing];
  const at = (f, s) => ({ x: h.x + fx * f - fy * s, y: h.y + fy * f + fx * s });
  const tri = (p, q, r) => g.fillTriangle(p.x, p.y, q.x, q.y, r.x, r.y);
  // 뿔 두 개, 벌린 주둥이 두 갈래, 수염, 눈
  g.fillStyle(0xfff3c4, a);
  for (const s of [-1, 1]) tri(at(-2, s * 7), at(3, s * 11), at(-24, s * 21));
  g.fillStyle(c, a);
  g.fillCircle(h.x, h.y, 17);
  for (const s of [-1, 1]) tri(at(4, s * 15), at(4, s * 1), at(31, s * 10));
  g.fillStyle(0xc8f4ff, a);
  g.fillCircle(h.x, h.y, 11);
  for (const s of [-1, 1]) tri(at(6, s * 12), at(8, s * 4), at(27, s * 9));
  g.lineStyle(2, 0xffffff, 0.95 * a);
  for (const s of [-1, 1]) {
    const p = at(20, s * 9);
    const q = at(8, s * 25);
    const r = at(-14, s * 31);
    g.lineBetween(p.x, p.y, q.x, q.y);
    g.lineBetween(q.x, q.y, r.x, r.y);
  }
  g.fillStyle(0x12305a, a);
  for (const s of [-1, 1]) g.fillCircle(at(4, s * 7).x, at(4, s * 7).y, 2.6);
}

// 무음참·천지개벽의 가늘고 긴 빛줄기(가운데 c, 각도 ang, 반 길이 len)
function longCut(scene, x, y, ang, len, width, color, ms) {
  const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
  const o = { k: 0 };
  const vx = Math.cos(ang) * len;
  const vy = Math.sin(ang) * len * 0.7;
  const draw = () => {
    const grow = Math.min(1, o.k / 0.18);
    const a = o.k < 0.5 ? 1 : 1 - (o.k - 0.5) * 2;
    const w = width * (1 - o.k * 0.8);
    const nx = -Math.sin(ang) * w;
    const ny = Math.cos(ang) * w;
    const ex = x - vx + vx * 2 * grow;
    const ey = y - vy + vy * 2 * grow;
    g.clear();
    for (const [m, c, al] of [[1, hex(color), 0.6], [0.4, 0xffffff, 1]]) {
      g.fillStyle(c, al * a);
      g.fillPoints([{ x: x - vx, y: y - vy }, { x: (x - vx + ex) / 2 + nx * m, y: (y - vy + ey) / 2 + ny * m }, { x: ex, y: ey }, { x: (x - vx + ex) / 2 - nx * m, y: (y - vy + ey) / 2 - ny * m }], true);
    }
  };
  draw();
  scene.tweens.add({ targets: o, k: 1, duration: ms, onUpdate: draw, onComplete: () => g.destroy() });
}

// 땅이 사방으로 갈라짐(천지개벽): 빛나는 금 count갈래가 radius까지
function starCracks(scene, x, y, radius, count, color) {
  const g = scene.add.graphics().setDepth(-0.8);
  const glow = scene.add.graphics().setDepth(-0.79).setBlendMode(Phaser.BlendModes.ADD);
  const lines = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + rnd(-0.12, 0.12);
    const pts = [{ x, y }];
    for (let j = 1; j <= 6; j++) {
      const r = (radius * rnd(0.85, 1) * j) / 6;
      const b = a + (j % 2 ? 0.1 : -0.1) * rnd(0.5, 1.2);
      pts.push({ x: x + Math.cos(b) * r, y: y + Math.sin(b) * r * 0.6 });
    }
    lines.push(pts);
  }
  for (const [gg, w, c, al] of [[g, 7, 0x24160c, 0.85], [glow, 3, hex(color), 0.95]]) {
    for (const pts of lines) for (let j = 1; j < pts.length; j++) {
      gg.lineStyle(w * (1 - (j - 1) / pts.length), c, al);
      gg.lineBetween(pts[j - 1].x, pts[j - 1].y, pts[j].x, pts[j].y);
    }
  }
  scene.tweens.add({ targets: glow, alpha: 0, delay: 500, duration: 700, onComplete: () => glow.destroy() });
  scene.tweens.add({ targets: g, alpha: 0, delay: 1000, duration: 700, onComplete: () => g.destroy() });
}

const mulAt = (sk, i) => (i >= sk.hits - 1 ? sk.lastDamageMul : sk.damageMul);

export const GRAND_KINDS = {
  // 낙화검우: 앞쪽(가까운 몬스터가 있으면 그쪽)에 지금 든 칼이 비처럼 꽂히고, 꽂힌 칼이 마지막에 한꺼번에 터짐
  swordRain(scene, sk) {
    const [dx, dy] = DIR[scene.facing];
    const near = scene.monstersInCircle(scene.pos.x, scene.pos.y, sk.castRange)[0];
    const c = near ? { x: near.x, y: near.y } : { x: scene.pos.x + dx * 70, y: scene.pos.y + dy * 50 };
    if (near) scene.facing = scene.dirTo(near);
    const base = scene.skillBase();
    const step = sk.rainMs / sk.hits;
    let dropped = 0;
    let hit = 0;
    const end = sk.rainMs + 260;
    scene.setAct({
      dur: end + 160,
      lockMove: true,
      update: (dt, t) => {
        for (; dropped < sk.blades && t >= (dropped / sk.blades) * sk.rainMs; dropped++) {
          const foes = scene.monstersInCircle(c.x, c.y, sk.radius);
          const m = dropped % 3 === 0 && foes[Math.floor(dropped / 3) % (foes.length || 1)];
          const a = dropped * 2.4;
          const r = sk.radius * Math.sqrt(((dropped * 0.618) % 1) * 0.9);
          const p = m ? { x: m.x + rnd(-8, 8), y: m.y + rnd(-3, 5) } : { x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r * 0.62 };
          fallingBlade(scene, p.x, p.y, sk.bladeSize, sk.color, Math.max(60, end - t - 170));
          if (dropped % 3 === 0) scene.sfx.play('swing');
        }
        // 앞의 hits−1번은 비가 오는 동안, 마지막은 꽂힌 칼이 터질 때
        if ((hit < sk.hits - 1 && t >= (hit + 1) * step) || (hit === sk.hits - 1 && t >= end)) {
          const last = hit === sk.hits - 1;
          const hits = scene.monstersInCircle(c.x, c.y, sk.radius)
            .map((m) => scene.impactHit(m, scene.dirTo(m, c), base * mulAt(sk, hit), { kind: 'skill', knockbackPx: last ? sk.knockbackPx : 0, color: sk.color, quiet: true, gather: !last && hit % 3 !== 2, starScale: last ? 1.6 : 0.8 }));
          hit++;
          if (last) {
            bigBurst(scene, c.x, c.y, sk.radius, sk.color, 420);
            artStarBurst(scene, c.x, c.y - 10, A(scene).finalBurst, 0.5, 1.8, 420);
            scene.sfx.play('crit');
          }
          scene.multiHitFeedback(hits, last ? 1.6 : 0.3, last ? 2.4 : 0.8);
          if (last && !hits.length) scene.cameras.main.shake(140, scene.cfg.swingFx.shakeIntensity * 2);
        }
        return t < sk.rainMs ? RAISED : DOWN;
      },
    });
    return true;
  },

  // 분신난무: 그림자 분신이 사방에서 몬스터를 꿰뚫고 지나감. hits번, 번마다 방향이 돌아감
  shadows(scene, sk) {
    const base = scene.skillBase();
    const targets = scene.monstersInCircle(scene.pos.x, scene.pos.y, sk.radius).slice(0, sk.maxTargets);
    const [dx, dy] = DIR[scene.facing];
    const air = { x: scene.pos.x + dx * 50, y: scene.pos.y + dy * 40 };
    let i = 0;
    let next = null; // 분신이 몸을 지나는 순간에 맞음
    scene.setAct({
      dur: sk.hits * sk.gapMs + 320,
      lockMove: true,
      update: (dt, t) => {
        if (next && t >= next.t) {
          const n = next;
          next = null;
          const last = n.i === sk.hits - 1;
          const hits = targets.filter((m) => alive(scene, m)).map((m) => {
            slashMark(scene, m.x, m.y - 16, n.dir, last ? 60 : 44, last ? 6 : 4, sk.color, 240);
            return scene.impactHit(m, n.dir, base * mulAt(sk, n.i), { kind: 'skill', knockbackPx: last ? sk.knockbackPx : 0, color: sk.color, quiet: true, gather: !last && n.i % 2 === 0, starScale: last ? 1.7 : 1 });
          });
          scene.multiHitFeedback(hits, last ? 1.6 : 0.4, last ? 2.4 : 1);
        }
        if (i < sk.hits && t >= i * sk.gapMs) {
          const last = i === sk.hits - 1;
          const ang = (i * Math.PI * 4) / 5 + 0.3; // 다섯 번이 별 모양을 그림
          const vx = Math.cos(ang);
          const vy = Math.sin(ang) * 0.62;
          const live = targets.filter((m) => alive(scene, m));
          for (const m of live.length ? live : [air]) {
            const R = last ? 74 : 58;
            const parts = afterimage(scene, scene.playerView, last ? '#ffffff' : sk.ghostColor, 0.95, 230);
            for (const p of parts) {
              const ox = p.x - scene.pos.x;
              const oy = p.y - scene.pos.y;
              p.setPosition(m.x + ox - vx * R, m.y + oy - vy * R).setDepth(m.y + 1);
              scene.tweens.add({ targets: p, x: m.x + ox + vx * R, y: m.y + oy + vy * R, duration: 150, ease: 'Cubic.easeInOut' });
            }
            windStreak(scene, m.x - vx * R, m.y - vy * R, m.x + vx * R, m.y + vy * R, sk.color, last ? 380 : 240, { width: last ? 10 : 6 });
          }
          scene.sfx.play(last ? 'whoosh' : 'swing');
          next = { i, t: t + 75, dir: Math.abs(vx) > Math.abs(vy) ? (vx < 0 ? 'left' : 'right') : vy < 0 ? 'up' : 'down' };
          i++;
        }
        return DOWN;
      },
    });
    return true;
  },

  // 수룡파: 물의 용이 굽이치며 앞으로 나아가 몬스터를 휩쓸고, 끝에서 솟구쳐 물기둥으로 터짐
  dragon(scene, sk) {
    const facing = scene.facing;
    const [dx, dy] = DIR[facing];
    const start = { x: scene.pos.x + dx * 14, y: scene.pos.y + dy * 6 };
    const dist = clearDistance(scene, start, dx, dy, sk.distance);
    const travel = (dist / sk.speed) * 1000;
    const end = travel + sk.hits * sk.gapMs;
    const base = scene.skillBase();
    const got = new Map(); // 몬스터 → { n: 맞은 수, at: 다음에 맞을 때 }
    const g = scene.add.graphics().setDepth(TOP - 1);
    const path = [];
    let drop = 0;
    let done = false;
    scene.sfx.play('roar');
    scene.sfx.play('splash');
    scene.setAct({
      dur: end + 260,
      lockMove: true,
      update: (dt, t) => {
        const d = Math.min(dist, (t / 1000) * sk.speed);
        const sway = Math.sin(t / 85) * 13 * Math.min(1, t / 160);
        const head = { x: start.x + dx * d - dy * sway, y: start.y + dy * d + dx * sway * 0.7 - 14 };
        if (t < travel) path.push(head);
        else if (!done && path.length) {
          // 끝에 닿으면 똬리를 틀며 솟음
          const k = (t - travel) / (end - travel);
          path.push({ x: start.x + dx * dist + Math.cos(t / 70) * 20 * (1 - k * 0.5), y: start.y + dy * dist - 14 - k * 74 + Math.sin(t / 70) * 9 });
        }
        while (path.length > 30) path.shift();
        drawDragon(g, path, done ? Math.max(0, 1 - (t - end) / 200) : 1, sk.color, t < travel ? facing : 'up');
        for (; drop < 5 && t < travel && d >= (dist * (drop + 0.6)) / 5; drop++) waterBurst(scene, start.x + dx * d, start.y + dy * d, 15, 34, sk.color);
        const hits = [];
        const strike = (m, mul, opt) => hits.push(scene.impactHit(m, facing, base * mul, { kind: 'skill', color: sk.color, quiet: true, ...opt }));
        if (!done) {
          for (const m of scene.spawner.monsters) {
            if (m.hp <= 0 || got.has(m)) continue;
            const f = (m.x - start.x) * dx + (m.y - start.y) * dy;
            const s = Math.abs((m.x - start.x) * dy - (m.y - start.y) * dx);
            if (f >= -12 && f <= d + 10 && s <= sk.width / 2) got.set(m, { n: 0, at: t });
          }
          for (const [m, r] of got) {
            if (r.n >= sk.hits - 1 || t < r.at || !alive(scene, m)) continue;
            r.n++;
            r.at = t + sk.gapMs;
            strike(m, sk.damageMul, { knockbackPx: sk.knockbackPx, gather: r.n % 2 === 1 });
          }
          if (t >= end) {
            done = true;
            const p = { x: start.x + dx * dist, y: start.y + dy * dist };
            for (let i = 0; i < 5; i++) waterBurst(scene, p.x + (i ? Math.cos(i * 1.57) * 34 : 0), p.y + (i ? Math.sin(i * 1.57) * 20 : 0), i ? 18 : 30, i ? 64 : 120, sk.color);
            bigBurst(scene, p.x, p.y, 70, sk.color, 420);
            scene.sfx.play('splash');
            scene.cameras.main.shake(220, scene.cfg.swingFx.shakeIntensity * 2.4);
            for (const m of got.keys()) if (alive(scene, m)) strike(m, sk.lastDamageMul, { knockbackPx: sk.knockbackPx, starScale: 1.7 });
          }
        }
        if (hits.length) scene.multiHitFeedback(hits, done ? 1.4 : 0.35, done ? 2 : 0.9);
        return DOWN;
      },
      onEnd: () => g.destroy(),
    });
    return true;
  },

  // 무음참: 숨을 멈추고(chargeMs) 한 번에 긋고, 칼을 칼집에 넣는 '딸깍' 순간(sheathMs 뒤) 둘레가 한꺼번에 베임. 그사이 몬스터는 멈춤
  still(scene, sk) {
    const ring = scene.add.graphics().setDepth(-0.7).setBlendMode(Phaser.BlendModes.ADD);
    const base = scene.skillBase();
    let stage = 0;
    let marked = [];
    const cutAt = sk.chargeMs;
    const clickAt = sk.chargeMs + sk.sheathMs;
    const ang = scene.facing === 'left' ? Math.PI + 0.16 : -0.16;
    scene.setAct({
      dur: clickAt + 320,
      lockMove: true,
      update: (dt, t) => {
        ring.clear();
        if (t < cutAt) {
          // 모으기: 둘레의 빛 고리가 발밑으로 조여 듦(고리 처음 크기 = 맞는 범위)
          const k = t / cutAt;
          for (const o of [0, 0.35]) {
            const q = Math.max(0, Math.min(1, k * 1.35 - o));
            const r = sk.radius * (1 - q * q * 0.92);
            ring.lineStyle(1.5 + 2.5 * q, hex(sk.color), 0.25 + 0.7 * q);
            ring.strokeEllipse(scene.pos.x, scene.pos.y, r * 2, r * 1.2);
          }
        }
        if (stage === 0 && t >= cutAt) {
          stage = 1;
          marked = scene.monstersInCircle(scene.pos.x, scene.pos.y, sk.radius);
          for (const m of marked) m.stunMs = Math.max(m.stunMs || 0, sk.sheathMs + 200);
          scene.cameras.main.flash(60, 255, 255, 255);
          longCut(scene, scene.pos.x, scene.pos.y - 18, ang, sk.radius * 1.5, 7, sk.color, sk.sheathMs + 120);
          scene.sfx.play('swing');
        }
        if (stage === 1 && t >= clickAt) {
          stage = 2;
          scene.sfx.play('clack');
          const hits = marked.filter((m) => alive(scene, m)).map((m, i) => {
            longCut(scene, m.x, m.y - 18, ang + (i % 2 ? 0.9 : -0.9), 52, 5, sk.color, 380);
            artCrescent(scene, m.x, m.y - 16, scene.facing, 60, { flip: i % 2 === 1 });
            hitStar(scene, m.x, m.y - 18, 60, sk.color, 260);
            return scene.impactHit(m, scene.dirTo(m), base * sk.damageMul, { kind: 'skill', knockbackPx: sk.knockbackPx, color: sk.color, starScale: 2, quiet: true });
          });
          scene.skillFx.screenFlash('#ffffff', 0.45, 160);
          scene.multiHitFeedback(hits, 2, 2.8);
          if (!hits.length) scene.cameras.main.shake(120, scene.cfg.swingFx.shakeIntensity * 1.5);
        }
        // 낮게 겨눔 → 그음 → 다시 거둠
        return t < cutAt ? { theta: -70, lean: 0 } : t < cutAt + 140 ? DOWN : { theta: 150, lean: 0 };
      },
      onEnd: () => ring.destroy(),
    });
    return true;
  },

  // 천지개벽: 하늘이 울며 벼락이 waves번 치고, 지금 든 칼이 집채만 하게 내려와 꽂히며 땅이 사방으로 갈라짐
  heaven(scene, sk) {
    const c = { x: scene.pos.x, y: scene.pos.y };
    const base = scene.skillBase();
    const beam = scene.add.graphics().setDepth(-0.6).setBlendMode(Phaser.BlendModes.ADD);
    const fallAt = sk.waves * sk.waveGapMs + 200;
    const hitAt = fallAt + sk.fallMs;
    let sword = [];
    let wave = 0;
    let stage = 0;
    scene.sfx.play('rumble');
    scene.setAct({
      dur: hitAt + 620,
      lockMove: true,
      update: (dt, t) => {
        // 땅에 큰 칼이 떨어질 자리(맞는 범위 그대로)
        beam.clear();
        if (t < hitAt) {
          const k = t / hitAt;
          beam.fillStyle(hex(sk.color), 0.1 + 0.16 * k);
          beam.fillEllipse(c.x, c.y, sk.radius * 2, sk.radius * 1.2);
          beam.lineStyle(3, 0xffffff, 0.5 + 0.4 * Math.sin(t / 60));
          beam.strokeEllipse(c.x, c.y, sk.radius * 2 * k, sk.radius * 1.2 * k);
          beam.lineStyle(2, hex(sk.color), 0.9);
          beam.strokeEllipse(c.x, c.y, sk.radius * 2, sk.radius * 1.2);
        }
        if (wave < sk.waves && t >= (wave + 0.6) * sk.waveGapMs) {
          const foes = scene.monstersInCircle(c.x, c.y, sk.radius);
          const spots = foes.slice(0, 4).map((m) => ({ x: m.x, y: m.y }));
          for (let i = spots.length; i < 4; i++) {
            const a = wave * 1.1 + i * 1.57;
            spots.push({ x: c.x + Math.cos(a) * sk.radius * 0.7, y: c.y + Math.sin(a) * sk.radius * 0.42 });
          }
          for (const p of spots) lightning(scene, p.x, p.y, sk);
          artLightning(scene, spots[0].x, spots[0].y, A(scene).lightning);
          scene.sfx.play('thunder');
          scene.skillFx.screenFlash(sk.color, 0.3, 120);
          const hits = foes.map((m) => scene.impactHit(m, scene.dirTo(m, c), base * sk.damageMul, { kind: 'skill', knockbackPx: 0, color: sk.color, quiet: true }));
          scene.multiHitFeedback(hits, 0.6, 1.6);
          wave++;
        }
        if (stage === 0 && t >= fallAt) {
          stage = 1;
          sword = [bladeImage(scene, c.x, c.y - 900, sk.swordSize * 1.08, sk.color), bladeImage(scene, c.x, c.y - 900, sk.swordSize)].filter(Boolean);
          for (const s of sword) s.setDepth(TOP - 3);
          scene.sfx.play('whoosh');
        }
        if (stage === 1) {
          const k = Math.min(1, (t - fallAt) / sk.fallMs);
          const y = c.y + 8 - (1 - k * k * k) * 420;
          for (const s of sword) s.setPosition(c.x, y - s.displayHeight);
          if (t >= hitAt) {
            stage = 2;
            bigBurst(scene, c.x, c.y, sk.radius * 1.25, sk.color, 620);
            starCracks(scene, c.x, c.y, sk.radius, 9, sk.color);
            artStarBurst(scene, c.x, c.y - 14, A(scene).finalBurst * 1.5, 0.5, 2.6, 560);
            for (let i = 0; i < 6; i++) smokeBurst(scene, c.x + Math.cos(i) * sk.radius * 0.5, c.y + Math.sin(i) * sk.radius * 0.3, { smokeColor: '#c8b48c', smokeCount: 5, smokeMs: 620 });
            scene.skillFx.ultimateFinal();
            scene.sfx.play('thunder');
            scene.sfx.play('rumble');
            const hits = scene.monstersInCircle(c.x, c.y, sk.radius)
              .map((m) => scene.impactHit(m, scene.dirTo(m, c), base * sk.finalDamageMul, { kind: 'skill', knockbackPx: sk.knockbackPx, color: sk.color, starScale: 2.2, stunMs: sk.stunMs, quiet: true }));
            scene.multiHitFeedback(hits, 2.2, 3.4);
            if (!hits.length) scene.cameras.main.shake(320, scene.cfg.swingFx.shakeIntensity * 3.4);
          }
        } else if (stage === 2) for (const s of sword) s.setAlpha(Math.max(0, 1 - (t - hitAt - 260) / 340));
        return t < hitAt ? RAISED : DOWN;
      },
      onEnd: () => { beam.destroy(); sword.forEach((s) => s.destroy()); },
    });
    return true;
  },
};
