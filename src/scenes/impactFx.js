// 타격감 연출(docs/spec/skills_impact.md 1, 그림 없이 코드로). 값은 data/game.json impact.
// 맞는 순간: 흰 섬광 별(4갈래) + 베인 자국(칼 방향 사선, 흰 → 무기 궤적 색) — 먹 방울은 weaponFx.inkSplash.
// 쓰러뜨릴 때: 흰 연기 폭발(MonsterView.dieFly가 부름).
const hex = (c) => Phaser.Display.Color.HexStringToColor(c).color;
const TOP = 1e6 - 1; // 몬스터·주인공 위, 숫자(1e6) 아래

// 4갈래 섬광 별: 지름 size → 0으로 줄며 ms에 사라짐(가운데 둥근 빛 포함)
export function hitStar(scene, x, y, size, color, ms) {
  const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
  const c = hex(color);
  const o = { k: 0 };
  const draw = () => {
    const r = (size / 2) * (1 - o.k * 0.85);
    const w = Math.max(1, r * 0.22);
    const a = 1 - o.k;
    g.clear();
    g.fillStyle(c, a);
    // 위아래·좌우로 긴 마름모 4갈래(가로가 조금 김)
    for (const [dx, dy, len] of [[1, 0, 1.15], [-1, 0, 1.15], [0, 1, 0.9], [0, -1, 0.9]]) {
      const tx = x + dx * r * len;
      const ty = y + dy * r * len;
      const px = -dy * w;
      const py = dx * w;
      g.fillTriangle(x + px, y + py, x - px, y - py, tx, ty);
    }
    g.fillStyle(0xffffff, a);
    g.fillCircle(x, y, w * 1.3);
  };
  draw();
  scene.tweens.add({ targets: o, k: 1, duration: ms, ease: 'Quad.easeOut', onUpdate: draw, onComplete: () => g.destroy() });
}

// 베인 자국: 몬스터 위에 칼 방향 사선 한 줄. 처음 40% 동안 길어지고(흰색) 나머지 동안 무기 색으로 가늘어지며 사라짐
export function slashMark(scene, x, y, dir, len, width, color, ms) {
  const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
  // 바라보는 쪽에 비스듬히(옆면은 위→아래로 내려 벤 사선, 정면·뒷면은 왼쪽 위→오른쪽 아래)
  const ang = dir === 'left' ? -2.2 : dir === 'right' ? -0.95 : dir === 'up' ? 0.6 : -0.6 + Math.PI;
  const cx = Math.cos(ang);
  const cy = Math.sin(ang);
  const c = hex(color);
  const o = { k: 0 };
  const draw = () => {
    const grow = Math.min(1, o.k / 0.4);
    const fade = o.k < 0.4 ? 1 : 1 - (o.k - 0.4) / 0.6;
    const half = (len / 2) * grow;
    const w = width * (0.4 + 0.6 * fade);
    g.clear();
    g.lineStyle(w * 1.8, c, 0.7 * fade);
    g.lineBetween(x - cx * half, y - cy * half, x + cx * half, y + cy * half);
    g.lineStyle(w * 0.7, 0xffffff, fade);
    g.lineBetween(x - cx * half * 0.9, y - cy * half * 0.9, x + cx * half * 0.9, y + cy * half * 0.9);
  };
  draw();
  scene.tweens.add({ targets: o, k: 1, duration: ms, onUpdate: draw, onComplete: () => g.destroy() });
}

// 먹물 터짐(docs/spec/feedback_1020.md 9): inkCount방울이 사방으로 튀며 작아지고 흐려짐
export function inkBurst(scene, x, y, cfg) {
  const c = hex(cfg.inkColor);
  for (let i = 0; i < cfg.inkCount; i++) {
    const a = Math.random() * Math.PI * 2;
    const d = 10 + Math.random() * 22;
    const r = 1.5 + Math.random() * 3;
    const g = scene.add.circle(x, y, r, c, 0.9).setDepth(TOP - 1);
    scene.tweens.add({ targets: g, x: x + Math.cos(a) * d, y: y + Math.sin(a) * d * 0.7 + 6, scale: 0.3, alpha: 0, duration: cfg.inkMs * (0.6 + Math.random() * 0.5), ease: 'Cubic.easeOut', onComplete: () => g.destroy() });
  }
}

// 흰 연기 폭발: count방울이 사방으로 퍼지며 부풀고 흐려짐
export function smokeBurst(scene, x, y, cfg) {
  const c = hex(cfg.smokeColor);
  for (let i = 0; i < cfg.smokeCount; i++) {
    const a = (i / cfg.smokeCount) * Math.PI * 2 + Math.random() * 0.5;
    const dist = 8 + Math.random() * 8;
    const puff = scene.add.circle(x, y, 3 + Math.random() * 2, c, 0.85).setDepth(TOP);
    scene.tweens.add({
      targets: puff,
      x: x + Math.cos(a) * dist,
      y: y + Math.sin(a) * dist * 0.6 - 4,
      scale: 2.2,
      alpha: 0,
      duration: cfg.smokeMs * (0.8 + Math.random() * 0.4),
      ease: 'Cubic.easeOut',
      onComplete: () => puff.destroy(),
    });
  }
}

// 독안개(구렁이 비늘검 hitFx "poison"): 맞힌 자리에서 작은 초록 원 5개가 퍼지며 부풀고 0.5초에 사라짐
export function poisonPuff(scene, x, y, color) {
  const c = hex(color);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + Math.random() * 0.6;
    const dist = 6 + Math.random() * 8;
    const puff = scene.add.circle(x, y, 3 + Math.random() * 2, c, 0.6).setDepth(TOP);
    scene.tweens.add({
      targets: puff,
      x: x + Math.cos(a) * dist,
      y: y + Math.sin(a) * dist * 0.6 - 3,
      scale: 2.4,
      alpha: 0,
      duration: 500,
      ease: 'Sine.easeOut',
      onComplete: () => puff.destroy(),
    });
  }
}

// ---------- 무기 고유 연출(docs/spec/tier4_9.md 4, weapon_list.md) ----------
const rnd = (a, b) => a + Math.random() * (b - a);

// 작은 별(4갈래) 한 개를 그리는 그림
function starDot(scene, x, y, size, color, ms, depth = TOP) {
  const g = scene.add.graphics().setDepth(depth).setBlendMode(Phaser.BlendModes.ADD);
  const c = hex(color);
  const draw = (k) => {
    g.clear();
    const r = size * (1 - k * 0.6);
    g.fillStyle(c, 1 - k);
    g.fillTriangle(x - r * 0.25, y, x + r * 0.25, y, x, y - r);
    g.fillTriangle(x - r * 0.25, y, x + r * 0.25, y, x, y + r);
    g.fillTriangle(x, y - r * 0.25, x, y + r * 0.25, x - r, y);
    g.fillTriangle(x, y - r * 0.25, x, y + r * 0.25, x + r, y);
    g.fillStyle(0xffffff, 1 - k);
    g.fillCircle(x, y, r * 0.22);
  };
  const o = { k: 0 };
  draw(0);
  scene.tweens.add({ targets: o, k: 1, duration: ms, onUpdate: () => draw(o.k), onComplete: () => g.destroy() });
}

// 휘두를 때 칼끝을 따라 뿌리는 알갱이 하나(kind: cloud·petal·flame·dust·star)
// 단풍잎 윤곽(폭 약 10px, x·y 번갈아): 가운데 큰 갈래, 옆 두 갈래씩, 아래 잎자루
const MAPLE = [5, 0, 6.2, 3, 8.6, 1.8, 8, 4.4, 10.4, 5, 7.4, 7.2, 7.8, 8.8, 5.5, 8.4, 5.3, 11, 4.7, 11, 4.5, 8.4, 2.2, 8.8, 2.6, 7.2, -0.4, 5, 2, 4.4, 1.4, 1.8, 3.8, 3];

// 궤적 물감 흩날림(docs/spec/feedback_1104.md 3-1). 한 번 부르면 한두 알
const PAINT = {
  // 먹빛: 검붉은 먹 방울이 번지며 흘러내림(보통 섞기 — 어둡게)
  ink(scene, x, y) {
    for (const [r, c, a] of [[rnd(3, 5.5), '#3a0a14', 0.7], [rnd(1.5, 2.5), '#8c1a2e', 0.9]]) {
      const d = scene.add.ellipse(x + rnd(-3, 3), y + rnd(-3, 3), r * 2, r * 1.7, hex(c), a).setDepth(TOP - 1);
      scene.tweens.add({ targets: d, y: d.y + rnd(5, 14), scaleX: rnd(1.3, 2), scaleY: rnd(1.6, 2.4), alpha: 0, duration: rnd(420, 680), ease: 'Quad.easeOut', onComplete: () => d.destroy() });
    }
  },
  // 은가루: 작은 별과 가루가 흩어지며 반짝
  silver(scene, x, y) {
    starDot(scene, x + rnd(-5, 5), y + rnd(-5, 5), rnd(2.5, 5), Math.random() < 0.6 ? '#ffffff' : '#c9dcf2', rnd(360, 620));
    const d = scene.add.circle(x, y, rnd(0.8, 1.6), 0xeef4ff, 0.95).setDepth(TOP - 1).setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({ targets: d, x: x + rnd(-16, 16), y: y + rnd(2, 18), alpha: 0, duration: rnd(450, 750), ease: 'Sine.easeOut', onComplete: () => d.destroy() });
  },
  // 단풍: 다섯 갈래 잎이 빙글 돌며 떨어짐
  maple(scene, x, y) {
    const c = ['#d8341f', '#e8652a', '#f0a02e'][Math.floor(Math.random() * 3)];
    const k = rnd(0.7, 1.15);
    const d = scene.add.polygon(x, y, MAPLE.map((v) => v * k), hex(c), 0.95).setDepth(TOP - 1).setAngle(rnd(0, 360));
    scene.tweens.add({ targets: d, x: x + rnd(-18, 18), y: y + rnd(12, 26), angle: d.angle + rnd(-260, 260), scaleX: rnd(0.3, 0.9), duration: rnd(700, 1000), ease: 'Sine.easeInOut', onComplete: () => d.destroy() });
    scene.tweens.add({ targets: d, alpha: 0, delay: 450, duration: 250 });
  },
  // 여우불: 푸른 불꽃이 위로 길게 타오름(속은 희게)
  foxfire(scene, x, y) {
    for (const [r, c, a, up] of [[rnd(3.5, 5.5), '#1f6bff', 0.7, 20], [rnd(1.6, 2.4), '#d6ecff', 0.95, 13]]) {
      const d = scene.add.ellipse(x + rnd(-2, 2), y, r * 1.7, r * 2.4, hex(c), a).setDepth(TOP - 1); // 보통 섞기 — 밝은 모래 바닥에서도 푸르게
      scene.tweens.add({ targets: d, y: y - up * rnd(0.7, 1.2), scaleX: 0.15, scaleY: 1.3, alpha: 0, duration: rnd(320, 520), ease: 'Sine.easeOut', onComplete: () => d.destroy() });
    }
  },
};

// 2장 칼의 흩날림(docs/spec/chapter2_river.md): 물방울·등불·비늘빛
const WATER = {
  // 물방울: 속이 빈 동그란 거품이 떠오르다 톡 터짐
  bubble(scene, x, y) {
    const r = rnd(2, 4.5);
    const d = scene.add.circle(x + rnd(-4, 4), y + rnd(-4, 4), r, 0xffd8c4, 0.25).setStrokeStyle(1.2, 0xffffff, 0.95).setDepth(TOP - 1);
    scene.tweens.add({ targets: d, x: d.x + rnd(-6, 6), y: d.y - rnd(10, 20), duration: rnd(380, 560), ease: 'Sine.easeOut', onComplete: () => {
      scene.tweens.add({ targets: d, scale: 1.7, alpha: 0, duration: 90, onComplete: () => d.destroy() });
    } });
  },
  // 등불: 따뜻한 불빛이 푸른 물빛 테를 두르고 천천히 떠감
  lantern(scene, x, y) {
    const halo = scene.add.circle(x, y, rnd(6, 8.5), 0x4fd0e8, 0.32).setDepth(TOP - 2).setBlendMode(Phaser.BlendModes.ADD);
    const core = scene.add.ellipse(x, y, 4.5, 6, 0xffd27a, 1).setDepth(TOP - 1);
    const to = { x: x + rnd(-14, 14), y: y - rnd(4, 14) };
    scene.tweens.add({ targets: [halo, core], ...to, duration: 760, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: [halo, core], alpha: 0, scale: 0.5, delay: 380, duration: 380, onComplete: () => { halo.destroy(); core.destroy(); } });
  },
  // 비늘빛: 은빛·남청 마름모 비늘이 반짝이며 뒤집힘
  scale(scene, x, y) {
    const k = rnd(0.7, 1.2);
    const c = ['#e8f6ff', '#6fd8ff', '#3f7cf0'][Math.floor(Math.random() * 3)];
    const d = scene.add.polygon(x + rnd(-3, 3), y + rnd(-3, 3), [4 * k, 0, 8 * k, 5 * k, 4 * k, 10 * k, 0, 5 * k], hex(c), 0.95).setDepth(TOP - 1).setAngle(rnd(-40, 40));
    scene.tweens.add({ targets: d, scaleX: -1, duration: 210, yoyo: true, repeat: 1, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: d, x: d.x + rnd(-14, 14), y: d.y + rnd(4, 16), alpha: 0, duration: rnd(560, 820), ease: 'Quad.easeIn', onComplete: () => d.destroy() });
  },
};

// 물기둥이 솟음(이무기 특기·이무기 여의도): 흰 속·푸른 겉 물줄기 + 물방울 + 땅 물결 고리
export function waterBurst(scene, x, y, radius, height, color = '#4fb8ff') {
  const g = scene.add.graphics().setDepth(y + 0.5);
  const ring = scene.add.graphics().setDepth(-0.7);
  const c = hex(color);
  const o = { k: 0 };
  scene.tweens.add({
    targets: o,
    k: 1,
    duration: 520,
    onUpdate: () => {
      const up = Math.sin(Math.min(1, o.k * 1.25) * Math.PI * 0.5) * (o.k < 0.55 ? 1 : 1 - (o.k - 0.55) / 0.6);
      const a = o.k < 0.5 ? 1 : 1 - (o.k - 0.5) * 2;
      g.clear();
      for (const [w, h, col, al] of [[1, 1, c, 0.6], [0.66, 0.93, 0xa8ecff, 0.75], [0.3, 0.84, 0xffffff, 0.95]]) {
        // 아래는 넓고 위는 좁은 물줄기, 꼭대기는 둥글게 퍼짐
        const hw = radius * 0.5 * w;
        const top = y - height * h * up;
        g.fillStyle(col, al * a);
        g.fillPoints([{ x: x - hw * 1.25, y }, { x: x - hw * 0.82, y: (y + top) / 2 }, { x: x - hw * 0.8, y: top }, { x: x + hw * 0.8, y: top }, { x: x + hw * 0.82, y: (y + top) / 2 }, { x: x + hw * 1.25, y }], true);
        g.fillEllipse(x, top, hw * 2.1, hw * 1.1);
        g.fillEllipse(x, y, hw * 2.6, hw * 1);
      }
      ring.clear();
      ring.lineStyle(3.5 * (1 - o.k) + 0.5, 0xd8f6ff, 0.9 * (1 - o.k));
      ring.strokeEllipse(x, y, radius * 2 * (0.4 + o.k), radius * 1.2 * (0.4 + o.k));
    },
    onComplete: () => { g.destroy(); ring.destroy(); },
  });
  for (let i = 0; i < 8; i++) {
    const d = scene.add.circle(x + rnd(-6, 6), y - height * 0.7, rnd(1.5, 3), i % 3 ? 0xa8ecff : 0xffffff, 0.95).setDepth(y + 0.6);
    const dx = rnd(-1, 1) * radius * 1.1;
    scene.tweens.add({ targets: d, x: x + dx, duration: 520 });
    scene.tweens.add({ targets: d, y: y - height * rnd(0.9, 1.25), duration: 200, ease: 'Quad.easeOut', onComplete: () => scene.tweens.add({ targets: d, y: y + rnd(-3, 6), alpha: 0.2, duration: 320, ease: 'Quad.easeIn', onComplete: () => d.destroy() }) });
  }
}

// 불길이 솟음(큰불 도깨비): 바깥 주황·속 노랑 불꽃이 확 치솟고 불티가 오름
export function fireBurst(scene, x, y, radius, height) {
  const g = scene.add.graphics().setDepth(y + 0.5);
  const o = { k: 0 };
  const seeds = Array.from({ length: 7 }, (_, i) => ({ dx: (i - 3) / 3.4, h: rnd(0.55, 1) * (1 - Math.abs(i - 3) * 0.13), p: rnd(0, 6) }));
  scene.tweens.add({
    targets: o,
    k: 1,
    duration: 480,
    onUpdate: () => {
      const up = Math.sin(Math.min(1, o.k * 1.6) * Math.PI * 0.5) * (1 - o.k * 0.35);
      const a = o.k < 0.5 ? 1 : 1 - (o.k - 0.5) * 2;
      g.clear();
      for (const [m, c] of [[1, 0xff4a1a], [0.68, 0xff9a2e], [0.36, 0xffe58a]]) {
        g.fillStyle(c, 0.9 * a);
        for (const s of seeds) {
          const bx = x + s.dx * radius;
          const w = radius * 0.34 * m;
          g.fillTriangle(bx - w, y, bx + w, y, bx + Math.sin(o.k * 16 + s.p) * 6, y - height * s.h * up * (0.5 + m * 0.5));
        }
        g.fillEllipse(x, y, radius * 2 * m, radius * 0.9 * m);
      }
    },
    onComplete: () => g.destroy(),
  });
  for (let i = 0; i < 7; i++) {
    const d = scene.add.circle(x + rnd(-1, 1) * radius * 0.7, y - 8, rnd(1.2, 2.4), i % 2 ? 0xffd34d : 0xff7a2a, 1).setDepth(y + 0.6).setBlendMode(Phaser.BlendModes.ADD);
    scene.tweens.add({ targets: d, x: d.x + rnd(-14, 14), y: y - height * rnd(0.8, 1.5), alpha: 0, duration: rnd(420, 700), ease: 'Sine.easeOut', onComplete: () => d.destroy() });
  }
}

// 부릅뜬 눈 하나: 가늘게 뜨였다 커졌다 감김(두억시니 야행도)
function eyeBlink(scene, x, y, w, ms, tilt = 0) {
  const g = scene.add.graphics({ x, y }).setDepth(TOP).setRotation(tilt);
  const o = { k: 0 };
  const draw = () => {
    const open = Math.sin(Math.PI * Math.min(1, o.k * 1.02)) ** 0.6 || 0;
    const h = w * 0.5 * open;
    g.clear();
    const lid = (s, c, a) => {
      g.fillStyle(c, a);
      const pts = [];
      for (let i = 0; i <= 12; i++) pts.push({ x: -w * s + (2 * w * s * i) / 12, y: -Math.sin((i / 12) * Math.PI) * h * s });
      for (let i = 12; i >= 0; i--) pts.push({ x: -w * s + (2 * w * s * i) / 12, y: Math.sin((i / 12) * Math.PI) * h * s });
      g.fillPoints(pts, true);
    };
    lid(1.3, 0x2a0d4a, 0.8);
    lid(1, 0xffd93a, 1);
    g.fillStyle(0x1a0830, 1);
    g.fillEllipse(0, 0, w * 0.28, h * 1.7);
    g.fillStyle(0xffffff, 0.9);
    g.fillCircle(-w * 0.2, -h * 0.35, w * 0.08 * open);
  };
  draw();
  scene.tweens.add({ targets: o, k: 1, duration: ms, onUpdate: draw, onComplete: () => g.destroy() });
}

// 3장 칼의 흩날림(docs/spec/chapter3_market.md): 도깨비불·오색 천·눈
const MARKET = {
  // 도깨비불: 눈·입이 있는 작은 푸른 불이 갈지자로 떠오름
  wisp(scene, x, y) {
    const k = rnd(0.75, 1.25);
    const g = scene.add.graphics({ x: x + rnd(-4, 4), y: y + rnd(-3, 3) }).setDepth(TOP - 1).setScale(k);
    for (const [r, c, a] of [[8, 0x2f8fff, 0.35], [5, 0x59c8ff, 0.95], [3, 0xe6fbff, 1]]) {
      g.fillStyle(c, a);
      g.fillCircle(0, 0, r);
      g.fillTriangle(-r * 0.8, -r * 0.4, r * 0.8, -r * 0.4, rnd(-1, 1), -r * 2.1);
    }
    g.fillStyle(0x123a7a, 1);
    g.fillCircle(-1.4, -0.4, 0.8);
    g.fillCircle(1.4, -0.4, 0.8);
    const o = { k: 0 };
    const x0 = g.x;
    const y0 = g.y;
    const s = Math.random() < 0.5 ? -1 : 1;
    scene.tweens.add({ targets: o, k: 1, duration: rnd(560, 800), onUpdate: () => g.setPosition(x0 + Math.sin(o.k * 9) * 6 * s, y0 - 24 * o.k).setAlpha(o.k < 0.6 ? 1 : 1 - (o.k - 0.6) / 0.4), onComplete: () => g.destroy() });
  },
  // 오색 천: 다섯 빛깔 천 조각이 나부낌
  ribbon(scene, x, y) {
    const c = [0xd83a34, 0xf2c230, 0x2f6fd0, 0xf6f2e6, 0x2f9a5a][Math.floor(Math.random() * 5)];
    const d = scene.add.rectangle(x + rnd(-4, 4), y + rnd(-4, 4), rnd(9, 13), 3.4, c, 1).setDepth(TOP - 1).setAngle(rnd(-60, 60));
    scene.tweens.add({ targets: d, scaleY: -1, duration: 150, yoyo: true, repeat: 2, ease: 'Sine.easeInOut' });
    scene.tweens.add({ targets: d, x: d.x + rnd(-22, 22), y: d.y + rnd(6, 22), angle: d.angle + rnd(-140, 140), alpha: 0, duration: rnd(620, 900), ease: 'Quad.easeIn', onComplete: () => d.destroy() });
  },
  // 눈: 어둠 속에서 노란 눈이 떴다 감김
  eye(scene, x, y) {
    eyeBlink(scene, x + rnd(-5, 5), y + rnd(-5, 5), rnd(5, 8), rnd(380, 560), rnd(-0.4, 0.4));
  },
};

export function trailParticle(scene, x, y, kind, color) {
  if (MARKET[kind]) return MARKET[kind](scene, x, y);
  if (kind === 'star') {
    starDot(scene, x + rnd(-3, 3), y + rnd(-3, 3), rnd(3, 5), Math.random() < 0.5 ? '#ffffff' : '#9fc4ff', 420);
    return;
  }
  if (PAINT[kind]) return PAINT[kind](scene, x, y);
  if (WATER[kind]) return WATER[kind](scene, x, y, color);
  const spec = {
    cloud: { c: '#ffffff', r: [3, 5], a: 0.55, ms: 600, dy: -8, grow: 2.2, add: false },
    petal: { c: '#ffc4dc', r: [2, 3], a: 0.9, ms: 800, dy: 12, grow: 1, add: false },
    flame: { c: color || '#58a8ff', r: [2, 3.5], a: 0.85, ms: 360, dy: -14, grow: 0.4, add: true },
    dust: { c: '#b49a72', r: [2.5, 4], a: 0.6, ms: 520, dy: -4, grow: 2, add: false },
  }[kind];
  if (!spec) return;
  const dot = kind === 'petal'
    ? scene.add.ellipse(x, y, rnd(...spec.r) * 2, rnd(...spec.r), hex(spec.c), spec.a).setAngle(rnd(0, 180))
    : scene.add.circle(x, y, rnd(...spec.r), hex(spec.c), spec.a);
  dot.setDepth(TOP - 1);
  if (spec.add) dot.setBlendMode(Phaser.BlendModes.ADD);
  scene.tweens.add({
    targets: dot,
    x: x + rnd(-10, 10),
    y: y + spec.dy + rnd(-4, 4),
    scale: spec.grow,
    angle: kind === 'petal' ? dot.angle + rnd(90, 270) : 0,
    alpha: 0,
    duration: spec.ms * rnd(0.8, 1.2),
    ease: 'Sine.easeOut',
    onComplete: () => dot.destroy(),
  });
}

// 칠성검: 궤적을 따라 별 일곱 개가 차례로 빛남(i번째 별)
export function sevenStar(scene, x, y) {
  starDot(scene, x, y, 7, '#ffe680', 650);
}

// 줄 3개(할퀸 자국·발톱): 비스듬히 나란한 줄
function clawLines(scene, x, y, color, width, len, ms) {
  const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
  const c = hex(color);
  const o = { k: 0 };
  const draw = () => {
    g.clear();
    const grow = Math.min(1, o.k / 0.35);
    const fade = o.k < 0.35 ? 1 : 1 - (o.k - 0.35) / 0.65;
    for (let i = -1; i <= 1; i++) {
      const ox = i * width * 2.4;
      g.lineStyle(width * fade, c, fade);
      g.lineBetween(x + ox - len * 0.35, y - len * 0.5, x + ox - len * 0.35 + len * 0.7 * grow, y - len * 0.5 + len * grow);
    }
  };
  draw();
  scene.tweens.add({ targets: o, k: 1, duration: ms, onUpdate: draw, onComplete: () => g.destroy() });
}

// 맞힌 자리의 무기 고유 연출(hitFx). k = 무기 구간 크기 배율. 반환 없음(소리·흔들림은 여기서)
export function weaponHitFx(scene, kind, x, y, dir, color, k = 1) {
  switch (kind) {
    case 'poison':
      poisonPuff(scene, x, y, color);
      break;
    case 'sparks':
      // 쇠 불꽃: 주황·흰 짧은 선이 사방으로
      for (let i = 0; i < 9; i++) {
        const a = rnd(0, Math.PI * 2);
        const d = rnd(10, 22) * k;
        const ln = scene.add.line(0, 0, x, y, x + Math.cos(a) * 4, y + Math.sin(a) * 4, i % 3 ? 0xffb347 : 0xffffff, 1).setOrigin(0, 0).setLineWidth(1.5).setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
        scene.tweens.add({ targets: ln, x: Math.cos(a) * d, y: Math.sin(a) * d + 4, alpha: 0, duration: rnd(200, 320), ease: 'Quad.easeOut', onComplete: () => ln.destroy() });
      }
      break;
    case 'claw3':
      clawLines(scene, x, y, color, 2.2 * k, 22 * k, 320);
      break;
    case 'goldClaw':
      clawLines(scene, x, y, '#ffd34d', 3 * k, 28 * k, 380);
      break;
    case 'tigerClaw':
      clawLines(scene, x, y, '#ffb347', 3.4 * k, 32 * k, 420);
      if (scene.sfx) scene.sfx.play('roar');
      break;
    case 'foxfire':
      for (let i = 0; i < 6; i++) {
        const a = rnd(0, Math.PI * 2);
        const f = scene.add.circle(x, y, rnd(2.5, 4) * k, hex(color || '#58a8ff'), 0.9).setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
        scene.tweens.add({ targets: f, x: x + Math.cos(a) * rnd(12, 22) * k, y: y + Math.sin(a) * rnd(8, 16) * k - 8, scale: 0.3, alpha: 0, duration: rnd(350, 520), ease: 'Sine.easeOut', onComplete: () => f.destroy() });
      }
      break;
    case 'crack': {
      // 맞은 자리 아래 땅에 작은 금
      const g = scene.add.graphics().setDepth(-0.8);
      const gy = y + 18;
      g.lineStyle(2.5, 0x3a2a18, 0.9);
      g.beginPath();
      g.moveTo(x - 16 * k, gy);
      for (let i = 1; i <= 6; i++) g.lineTo(x - 16 * k + (32 * k * i) / 6, gy + (i % 2 ? -3 : 3));
      g.strokePath();
      scene.tweens.add({ targets: g, alpha: 0, delay: 500, duration: 600, onComplete: () => g.destroy() });
      smokeBurst(scene, x, gy, { smokeColor: '#b49a72', smokeCount: 5, smokeMs: 420 });
      break;
    }
    case 'pincer': {
      // 집게도: 위아래 두 줄 빛이 벌어졌다 맞물리고, 맞물린 순간 불티
      const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
      const o = { k: 0 };
      const turn = dir === 'up' || dir === 'down' ? Math.PI / 2 : 0;
      scene.tweens.add({
        targets: o,
        k: 1,
        duration: 340,
        onUpdate: () => {
          const shut = Math.min(1, o.k / 0.4);
          const a = o.k < 0.4 ? 1 : 1 - (o.k - 0.4) / 0.6;
          g.clear();
          for (const s of [-1, 1]) {
            const open = (1 - shut * shut) * 0.9;
            for (const [w, col] of [[6 * k, hex(color)], [2.4 * k, 0xffffff]]) {
              g.lineStyle(w * a, col, a);
              g.beginPath();
              for (let i = 0; i <= 10; i++) {
                const u = i / 10;
                const ang = turn + s * (open + Math.sin(u * Math.PI) * 0.75);
                const r = (-22 + 44 * u) * k;
                const bow = s * Math.sin(u * Math.PI) * 13 * k * (0.35 + open);
                const px = x + Math.cos(turn) * r - Math.sin(turn) * bow - Math.sin(ang) * open * 10 * s;
                const py = y + Math.sin(turn) * r + Math.cos(turn) * bow + Math.cos(ang) * open * 10 * s;
                if (i === 0) g.moveTo(px, py);
                else g.lineTo(px, py);
              }
              g.strokePath();
            }
          }
        },
        onComplete: () => g.destroy(),
      });
      scene.time.delayedCall(130, () => {
        weaponHitFx(scene, 'sparks', x, y, dir, color, k);
        if (scene.sfx) scene.sfx.play('clack');
      });
      break;
    }
    case 'ripple':
      // 물등검: 푸른 물결 고리 셋이 번지고 가운데 등불 하나가 떠오름
      for (let n = 0; n < 3; n++) {
        const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
        const o = { k: 0 };
        scene.tweens.add({
          targets: o,
          k: 1,
          delay: n * 90,
          duration: 460,
          ease: 'Cubic.easeOut',
          onUpdate: () => {
            g.clear();
            g.lineStyle(3.5 * (1 - o.k) + 0.8, n % 2 ? 0xd8fbff : hex(color), 1 - o.k);
            g.strokeEllipse(x, y + 6, (12 + 46 * o.k) * k, (6 + 24 * o.k) * k);
          },
          onComplete: () => g.destroy(),
        });
      }
      for (let i = 0; i < 3; i++) WATER.lantern(scene, x + rnd(-8, 8), y + rnd(-6, 4));
      break;
    case 'waterspout':
      // 이무기 여의도: 맞은 자리에서 물줄기가 솟고 비늘빛이 흩어짐
      waterBurst(scene, x, y + 16 * k, 17 * k, 48 * k, color);
      for (let i = 0; i < 6; i++) WATER.scale(scene, x + rnd(-10, 10), y + rnd(-14, 8));
      break;
    case 'wispPop': {
      // 도깨비불검: 푸른 불길이 확 일고 작은 도깨비불 넷이 튀어나옴
      const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
      const o = { k: 0 };
      scene.tweens.add({
        targets: o,
        k: 1,
        duration: 420,
        onUpdate: () => {
          const a = 1 - o.k;
          g.clear();
          for (const [m, c] of [[1, 0x2f7cff], [0.62, 0x7fdcff], [0.3, 0xffffff]]) {
            g.fillStyle(c, 0.85 * a);
            for (let i = 0; i < 7; i++) {
              const an = (i / 7) * Math.PI * 2 + o.k * 1.6;
              const r = (12 + 22 * o.k) * k * m;
              g.fillTriangle(x + Math.cos(an - 0.35) * r * 0.45, y + Math.sin(an - 0.35) * r * 0.45, x + Math.cos(an + 0.35) * r * 0.45, y + Math.sin(an + 0.35) * r * 0.45, x + Math.cos(an + 0.3) * r * 1.35, y + Math.sin(an + 0.3) * r * 1.35 - 5);
            }
          }
        },
        onComplete: () => g.destroy(),
      });
      for (let i = 0; i < 4; i++) MARKET.wisp(scene, x + Math.cos(i * 1.57) * 18 * k, y + Math.sin(i * 1.57) * 12 * k);
      if (scene.sfx) scene.sfx.play('fireWhoosh');
      break;
    }
    case 'slamRing': {
      // 씨름꾼 대도: '둥' 북소리와 함께 땅에 두꺼운 울림 고리 둘, 흙먼지와 오색 천
      const gy = y + 16;
      for (let n = 0; n < 2; n++) {
        const g = scene.add.graphics().setDepth(-0.7);
        const o = { k: 0 };
        scene.tweens.add({
          targets: o,
          k: 1,
          delay: n * 90,
          duration: 380,
          ease: 'Cubic.easeOut',
          onUpdate: () => {
            const r = (10 + 34 * o.k) * k;
            g.clear();
            g.lineStyle(9 * (1 - o.k) + 1, 0x6a3a14, 0.7 * (1 - o.k));
            g.strokeEllipse(x, gy, r * 2, r * 1.1);
            g.lineStyle(4 * (1 - o.k) + 1, 0xffd08a, 1 - o.k);
            g.strokeEllipse(x, gy, r * 1.9, r * 1.02);
          },
          onComplete: () => g.destroy(),
        });
      }
      smokeBurst(scene, x, gy, { smokeColor: '#c8a878', smokeCount: 9, smokeMs: 480 });
      for (let i = 0; i < 5; i++) MARKET.ribbon(scene, x + rnd(-12, 12) * k, y + rnd(-10, 6));
      if (scene.sfx) scene.sfx.play('drum');
      scene.cameras.main.shake(140, 0.005);
      break;
    }
    case 'nightEye': {
      // 두억시니 야행도: 보랏빛으로 찢긴 자리에서 큰 눈이 부릅뜨고, 작은 눈 둘이 따라 뜸
      const g = scene.add.graphics().setDepth(TOP - 1);
      const o = { k: 0 };
      const up = dir === 'up' || dir === 'down' ? 0.5 : -0.5;
      const vx = Math.cos(up) * 34 * k;
      const vy = Math.sin(up) * 34 * k;
      scene.tweens.add({
        targets: o,
        k: 1,
        duration: 460,
        onUpdate: () => {
          const w = 9 * k * (1 - o.k);
          g.clear();
          for (const [m, c] of [[1.7, 0x5a1a9a], [1, 0x1a0630]]) {
            g.fillStyle(c, 0.85 * (1 - o.k * 0.6));
            g.fillPoints([{ x: x - vx, y: y - vy }, { x: x + Math.sin(up) * w * m, y: y - Math.cos(up) * w * m }, { x: x + vx, y: y + vy }, { x: x - Math.sin(up) * w * m, y: y + Math.cos(up) * w * m }], true);
          }
        },
        onComplete: () => g.destroy(),
      });
      eyeBlink(scene, x, y, 15 * k, 420, up);
      scene.time.delayedCall(90, () => {
        eyeBlink(scene, x - vx * 0.8, y - vy * 0.8 - 6, 7 * k, 340, up);
        eyeBlink(scene, x + vx * 0.8, y + vy * 0.8 - 6, 7 * k, 340, up);
      });
      break;
    }
    case 'bigShake':
      scene.cameras.main.shake(200, 0.009);
      smokeBurst(scene, x, y + 14, { smokeColor: '#b49a72', smokeCount: 6, smokeMs: 420 });
      break;
    case 'starBurst': {
      const g = scene.add.graphics().setDepth(TOP).setBlendMode(Phaser.BlendModes.ADD);
      const o = { k: 0 };
      scene.tweens.add({
        targets: o,
        k: 1,
        duration: 420,
        ease: 'Cubic.easeOut',
        onUpdate: () => {
          g.clear();
          g.lineStyle(4 * (1 - o.k) + 1, 0xffe680, 1 - o.k);
          g.strokeCircle(x, y, 6 + 26 * k * o.k);
        },
        onComplete: () => g.destroy(),
      });
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        starDot(scene, x + Math.cos(a) * 18 * k, y + Math.sin(a) * 14 * k, 5, i % 2 ? '#ffffff' : '#ffe680', 520);
      }
      break;
    }
    default:
      break;
  }
}

