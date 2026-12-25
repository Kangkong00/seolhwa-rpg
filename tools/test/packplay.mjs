// 장마다의 싸움 자료 시험(docs/spec/chapter2_river.md "싸움 자료"): data/packs/chN.json, src/core/chapterPack.js, 새 특기 vanish·guard·strafe·pillar.
// ① 규칙만: 특기마다 하는 일, 벽 안 뚫음, 자료 짝(전리품·칼·가게), 레벨 표 늘어남 ② 게임 안: 아직 안 열린 장은 레벨 40·가게에 없음,
// 관리자 「미리 싸워 보기」, 사라진 동안 안 맞음·웅크리면 덜 아픔·물기둥 피하기, 새 칼 3자루 ③ 장이 준비된 셈 치면 레벨 50·가게에 나옴
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/packplay.mjs [장 번호 2·3] [그림 폴더 — 주면 찍음]
import { readFileSync } from 'node:fs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { parseMap } from '../../src/core/mapData.js';
import { isStandable } from '../../src/core/movement.js';
import { MonsterSpawner } from '../../src/core/monsters.js';
import { hitMonster, findTarget } from '../../src/core/combat.js';
import { mergePacks } from '../../src/core/chapterPack.js';

const N = Number(process.argv[2]) || 2;
const OUT = process.argv[3];
const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url)));
const bad = [];
const ok = (c, m) => { if (!c) bad.push(m); };
const tables = () => ({ monsters: read('data/monsters.json'), weapons: read('data/weapons.json'), items: read('data/items.json'), economy: read('data/economy.json'), npcs: read('data/npcs.json'), skills: read('data/skills.json') });
const packs = [2, 3].map((n) => read(`data/packs/ch${n}.json`));
const pack = packs.find((p) => p.chapter === N);
const CAP = 40 + 10 * (N - 1); // 이 장까지 열렸을 때 레벨 상한
const BOSS = pack.monsters.filter((m) => m.boss).at(-1);
const LAST = pack.weapons.at(-1).id;
const chapters = [2, 3, 4, 5, 6, 7].map((n) => read(`data/story/ch${n}.json`));

// ---------- ① 자료 ----------
const open = tables();
const upto = chapters.map((c) => (c.chapter <= N ? { ...c, ready: true } : c));
mergePacks(open, packs, upto);
const itemIds = new Set(open.items.items.map((i) => i.id));
ok(itemIds.size === open.items.items.length, '물건 id 겹침');
for (const m of pack.monsters) {
  ok(chapters[N - 2].monsters[m.id] === m.name, `${m.id} 이름이 이야기와 다름`);
  for (const d of m.drops) ok(itemIds.has(d.item), `${m.id} 전리품 ${d.item} 없음`);
  for (const mv of m.moves) ok(!mv.sound || read('data/sounds.json').sounds[mv.sound], `소리 ${mv.sound} 없음`);
}
for (const w of pack.weapons) {
  const it = open.items.items.find((i) => i.id === w.id);
  ok(it && it.slot === 'weapon' && Object.keys(it.shopPrice.items).every((i) => itemIds.has(i)), `${w.id} 물건·값`);
}
for (const n of open.npcs.npcs) if (n.shop) for (const s of [...n.shop.buys, ...n.shop.sells.map((x) => x.id)]) ok(itemIds.has(s), `${n.id} 가게 ${s} 없음`);
const loot = pack.items.filter((i) => !i.slot).map((i) => i.id);
for (const l of loot) ok(open.npcs.npcs.some((n) => n.shop && n.shop.buys.includes(l)), `${l} 사 주는 곳 없음`);
const lv = open.economy.levels.expToNext;
ok(lv.length === CAP - 1 && lv.every((v, i) => !i || v > lv[i - 1]), `레벨 표 ${CAP}까지 늘어남`);
const shut = tables();
mergePacks(shut, packs, chapters);
ok(shut.economy.levels.expToNext.length === 39 && !shut.npcs.npcs.some((n) => n.shop && n.shop.sells.some((s) => s.id === LAST)), '준비 전인데 열림');
ok(shut.monsters.monsters.filter((m) => m.isPreview).every((m) => !m.exp && !m.drops.length && !m.coins), '미리 보기에 보상이 있음');

// ---------- ① 특기 ----------
let seed = 7;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const map = parseMap(read('data/maps/dungeon_tiger_1.json'));
const defs = Object.fromEntries(open.monsters.monsters.map((d) => [d.id, d]));
for (const pm of pack.monsters) {
  const sp = new MonsterSpawner(map, defs, rng, open.monsters.bodyBox);
  sp.monsters = [];
  const hero = { x: map.spawn.x, y: map.spawn.y - 40, alive: true, facing: 'down' };
  const m = sp.spawnAt(pm.id, hero.x, hero.y);
  ok(!!m, `${pm.id} 세우지 못함`);
  if (!m) continue;
  const saw = new Set();
  let pillars = 0;
  let walls = 0;
  hitMonster(m, 'up', 1, 0, 0);
  for (let t = 0; t < 90000; t += 16) {
    hero.x += Math.sin(t / 900) * 0.5;
    if (t % 24000 === 8000 && pm.moves.some((mv) => mv.minRange)) { hero.x = m.x + (m.x > map.spawn.x ? -130 : 130); hero.y = m.y; } // 거리를 벌려야 쓰는 돌진
    const before = { x: m.x, y: m.y, hidden: m.hidden };
    m.calmMs = 0;
    const r = sp.update(16, hero);
    pillars += r.burst.length;
    if (m.move) saw.add(`${defs[m.type].moves[m.move.i].kind}:${m.move.state}`);
    if (!isStandable(map.grid, m.x, m.y, defs[m.type].footBox)) walls++;
    if (m.hidden) ok(findTarget({ x: m.x, y: m.y }, 'down', [m], 50, 50) === null, `${pm.id} 사라졌는데 겨눠짐`);
    else if (before.hidden) ok(Math.hypot(m.x - hero.x, m.y - hero.y) < 60, `${pm.id} 나타난 자리가 멈`);
    if (m.guard) {
      const hp = m.hp;
      hitMonster(m, 'up', 400, 10, 200);
      ok(hp - m.hp === 100 && !m.stunMs, `${pm.id} 웅크림 데미지 ${hp - m.hp}`);
      m.hp = m.maxHp;
    }
    if (m.stunMs > 0) ok(!m.guard && !m.hidden, `${pm.id} 멈칫인데 숨음·웅크림`);
  }
  for (const mv of pm.moves) {
    const st = { vanish: 'vanish', guard: 'guard', strafe: 'strafe', lure: 'lure', charge: 'charge' }[mv.kind] || 'windup';
    ok(saw.has(`${mv.kind}:${st}`), `${pm.id} ${mv.kind} 안 씀 (${[...saw]})`);
  }
  if (pm.id === 'imugi_boss') ok(pillars >= 30, `물기둥 ${pillars}`);
  ok(walls === 0, `${pm.id} 벽에 걸림 ${walls}`);
  // 포기하면 숨김·웅크림이 풀림
  hero.alive = false;
  sp.update(16, hero);
  ok(!m.hidden && !m.guard && !m.move, `${pm.id} 포기 뒤에도 특기가 남음`);
}

// 3장: 샅바 잡기 — 앞이면 등 뒤로 메다꽂힘, 왼쪽으로 돌면 헛잡고 오래 비틀. 등 뒤의 목소리 — 돌아보면 맞고, 안 돌아보면 비틀. 타는 땅 — 서 있으면 여러 번
if (N === 3) {
  const run = (id, kind, move, ms = 6000) => {
    const sp = new MonsterSpawner(map, defs, rng, open.monsters.bodyBox);
    sp.monsters = [];
    const hero = { x: map.spawn.x, y: map.spawn.y - 40, alive: true, facing: 'down' };
    const m = sp.spawnAt(id, hero.x, hero.y);
    hitMonster(m, 'up', 1, 0, 0);
    const i = defs[id].moves.findIndex((v) => v.kind === kind);
    m.moveTimers = m.moveTimers.map((_, k) => (k === i ? 0 : 1e9));
    m.biteCooldown = 1e9;
    m.stunMs = 0;
    m.x = hero.x - 40; m.y = hero.y;
    const got = { bites: [], notes: [], stun: 0 };
    let used = false;
    for (let t = 0; t < ms; t += 16) {
      if (m.move && !used) { used = true; m.moveTimers = m.moveTimers.map(() => 1e9); }
      move(hero, m, t);
      const r = sp.update(16, hero);
      got.bites.push(...r.bites);
      got.notes.push(...r.notes.map((n) => n.text));
      got.stun = Math.max(got.stun, m.stunMs || 0);
    }
    return { ...got, pools: sp.pools.length };
  };
  const g = defs.jangsa_boss.moves[0];
  let r = run('jangsa_boss', 'grab', () => {}, 1500);
  ok(r.bites.length === 1 && r.bites[0].damage === g.damage && r.bites[0].dir === 'left' && !r.stun, `샅바 잡기 앞 ${JSON.stringify(r)}`);
  r = run('jangsa_boss', 'grab', (h, m) => { if (m.move) { h.x = m.x; h.y = m.y - 30; } }, 1500); // 오른쪽을 보는 장사의 왼쪽 = 위
  ok(!r.bites.length && r.stun > 2000 && r.notes[0] === g.weakText, `왼다리 ${JSON.stringify(r)}`);
  r = run('jangsa_boss', 'grab', (h, m) => { if (m.move) { h.x = m.x; h.y = m.y + 30; } }, 1500); // 오른쪽으로 돌면 짧게
  ok(!r.bites.length && r.stun > 0 && r.stun <= g.missMs && r.notes[0] === g.missText, `헛잡기 ${JSON.stringify(r)}`);
  const l = defs.dueok_boss.moves[0];
  const back = { up: 'down', down: 'up', left: 'right', right: 'left' };
  r = run('dueok_boss', 'lure', () => {}, 5000);
  ok(!r.bites.length && r.stun > 2000 && r.notes.join() === [l.callText, l.missText].join(), `안 돌아봄 ${JSON.stringify(r)}`);
  r = run('dueok_boss', 'lure', (h, m) => { if (m.move && m.move.state === 'lure') h.facing = back.down; }, 5000);
  ok(r.bites.length === 1 && r.bites[0].damage === l.damage && r.stun < 100, `돌아봄 ${JSON.stringify(r)}`);
  const f = defs.bigfire_boss.moves[0];
  r = run('bigfire_boss', 'pillar', () => {}, 9000);
  const burns = r.bites.filter((b) => b.damage === f.stayDamage).length;
  ok(burns >= 5 && burns <= 9 && r.pools === 0, `타는 땅 ${burns}번, 남은 불 ${r.pools}`);
}

// ---------- ②③ 게임 안 ----------
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const start = async (ready) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'dungeon_tiger_1', progress: { level: 40, exp: 0 }, skills: ['power_slash', 'whirl'],
      equipment: { equipped: { weapon: 'seven_star', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, bag: [], coins: 0 } }));
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /devWatch|감시/.test(m.text())) errors.push(m.text()); });
  if (ready) for (const c of chapters.filter((x) => x.chapter <= N)) await page.route(`**/data/story/ch${c.chapter}.json*`, (r) => r.fulfill({ json: { ...c, ready: true } }));
  await page.goto('http://localhost:8123/?nolegend');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  await page.evaluate(() => { const s = seolhwa.game.scene.getScene('map'); window.__s = s; s.d.admin.noDie = true; });
  return page;
};
const page = await start(false);
const shot = async (name) => { if (OUT) await page.screenshot({ path: `${OUT}/${name}.jpg`, type: 'jpeg', quality: 80 }); };
ok(await page.evaluate(() => __s.d.economy.levels.expToNext.length === 39), '게임: 준비 전 레벨 40');
// 관리자 창 단추로 하나 부르기
await page.evaluate(() => { for (const m of [...__s.spawner.monsters]) { __s.spawner.remove(m); __s.monsterViews.get(m.id)?.destroy(); __s.monsterViews.delete(m.id); } __s.spawner.timers.fill(-1e9); });
for (const m of pack.monsters) {
  const r = await page.evaluate(async (id) => {
    const made = await __s.spawnPreview(id);
    const mon = __s.spawner.monsters.find((x) => x.type === id);
    return { made, view: !!mon && __s.monsterViews.has(mon.id) };
  }, m.id);
  ok(r.made && r.view, `게임: ${m.name} 못 부름`);
  // 특기를 하나씩 바로 쓰게 하고 가운데를 찍음
  for (const [i, mv] of m.moves.entries()) {
    await page.evaluate(({ id, i, wide }) => {
      const mon = __s.spawner.monsters.find((x) => x.type === id);
      mon.hp = mon.maxHp - 1; mon.aggro = true; mon.calmMs = 0; mon.stunMs = 0; mon.hidden = false; mon.guard = 0; mon.move = null; mon.chargeState = null;
      mon.moveTimers = mon.moveTimers.map((_, k) => (k === i ? 0 : 1e9));
      mon.biteCooldown = 1e9;
      const d = wide ? 85 : 42;
      mon.x = __s.pos.x + d; mon.y = __s.pos.y - 4;
    }, { id: m.id, i, wide: !!mv.minRange });
    await page.waitForFunction(({ id, i }) => { const mon = __s.spawner.monsters.find((x) => x.type === id); return mon && mon.moveLast === i && mon.moveCount > (mon.__c || 0) && ((mon.__c = mon.moveCount), true); }, { id: m.id, i }, { timeout: 15000 }).catch(() => ok(false, `게임: ${m.name} ${mv.kind} 안 씀`));
    await page.waitForTimeout(mv.kind === 'pillar' ? 500 : 60);
    await shot(`${m.id}_${i}_${mv.kind}`);
    if (mv.kind === 'pillar') { await page.waitForTimeout(500); await shot(`${m.id}_${i}_pillar_burst`); }
    if (mv.kind === 'vanish') {
      const h = await page.evaluate((id) => {
        const mon = __s.spawner.monsters.find((x) => x.type === id);
        const hp = mon.hp;
        const r = __s.impactHit(mon, 'up', 500, {});
        return { hidden: mon.hidden, same: mon.hp === hp && r.damage === 0, seen: __s.monsterViews.get(mon.id).sprite.visible };
      }, m.id);
      ok(h.hidden && h.same && !h.seen, `게임: 사라짐 ${JSON.stringify(h)}`);
      await page.waitForFunction((id) => !__s.spawner.monsters.find((x) => x.type === id).hidden, m.id, { timeout: 8000 });
      await page.waitForTimeout(60);
      ok(await page.evaluate((id) => __s.monsterViews.get(__s.spawner.monsters.find((x) => x.type === id).id).sprite.visible, m.id), '게임: 다시 안 보임');
      await shot(`${m.id}_back`);
    }
  }
  // 한 방으로 물리치기(웅크려도), 보상 없음
  const k = await page.evaluate((id) => {
    const mon = __s.spawner.monsters.find((x) => x.type === id);
    mon.hidden = false;
    __s.d.admin.oneHit = true;
    const exp = __s.progress.exp;
    const drops = __s.dropViews.size;
    const r = __s.impactHit(mon, 'right', 10, {});
    __s.d.admin.oneHit = false;
    return { killed: r.killed, exp: __s.progress.exp - exp, drops: __s.dropViews.size - drops };
  }, m.id);
  ok(k.killed && !k.exp && !k.drops, `게임: ${m.name} 물리침 ${JSON.stringify(k)}`);
  await page.evaluate(() => { for (const m of [...__s.spawner.monsters]) { __s.spawner.remove(m); __s.monsterViews.get(m.id)?.destroy(); __s.monsterViews.delete(m.id); } });
  await page.waitForTimeout(500);
}
// 새 칼 3자루
await page.evaluate((id) => __s.spawnPreview(id), pack.monsters[0].id);
for (const w of pack.weapons) {
  await page.evaluate(async (id) => {
    __s.equip.equipped.weapon = id;
    await __s.setWeapon(id);
    __s.facing = 'right';
    const m = __s.spawner.monsters[0];
    m.moveTimers = m.moveTimers.map(() => 1e9); m.move = null; m.guard = 0; m.hp = m.maxHp; m.knockLeft = 0; m.stunMs = 5000; m.x = __s.pos.x + 38; m.y = __s.pos.y; m.biteCooldown = 1e9;
  }, w.id);
  await page.waitForTimeout(200);
  const hp = await page.evaluate(() => { const h = __s.spawner.monsters[0].hp; __s.attackCooldown = 0; __s.attackWithAssist(); return h; });
  await page.waitForTimeout(170);
  await shot(`weapon_${w.id}_1`);
  await page.waitForTimeout(170);
  await shot(`weapon_${w.id}_2`);
  await page.waitForTimeout(500);
  ok(await page.evaluate((h) => __s.spawner.monsters[0].hp < h, hp), `게임: ${w.name} 안 맞음`);
}
// 관리자 창에 보이는지
await page.evaluate(() => { __s.d.adminPanel.show(); __s.d.adminPanel.tab = 'maps'; __s.d.adminPanel.render(); });
const before = await page.evaluate(() => __s.spawner.monsters.length);
await page.locator('.ad-row', { hasText: `★ ${BOSS.name}` }).getByRole('button', { name: '나오게' }).click();
await page.waitForFunction((n) => { const t = document.querySelector('.ad-msg')?.textContent || ''; return t.includes(n) && t.includes('나타났습니다'); }, BOSS.name, { timeout: 8000 }).catch(() => ok(false, '관리자 단추로 우두머리 안 나옴'));
ok(await page.evaluate((n) => __s.spawner.monsters.length === n + 1, before), '관리자 단추: 마릿수');
await shot('admin');
const page2 = await start(true);
ok(await page2.evaluate(([cap, boss, last]) => __s.d.economy.levels.expToNext.length === cap - 1 && !__s.monsterDefs[boss].isPreview && __s.d.npcs.npcs.find((n) => n.id === 'blacksmith').shop.sells.some((x) => x.id === last), [CAP, BOSS.id, LAST]), '게임: 열어도 레벨·가게 그대로');
ok(await page2.evaluate((cap) => { __s.setLevelNow(cap); return __s.progress.level; }, CAP) === CAP, `게임: 레벨 ${CAP} 안 됨`);
await browser.close();
// 그림 파일이 없는 404는 준비된 셈 친 시험에서만 생김
const real = errors.filter((e) => !/404/.test(e));
if (bad.length || real.length) { console.log('실패\n' + [...new Set([...bad, ...real])].join('\n')); process.exit(1); }
console.log(`통과(${N}장): 몬스터 ${pack.monsters.length} · 특기 ${pack.monsters.reduce((a, m) => a + m.moves.length, 0)} · 칼 ${pack.weapons.length} · 전리품 ${loot.length}`);
