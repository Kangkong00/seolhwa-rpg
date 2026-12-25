// 레벨 42~50 무예 시험(docs/spec/skills_impact.md "레벨 42~50 무예"): data/packs/ch2.json skills, src/scenes/skillGrand.js.
// ① 열리기 전에는 무예창·군관 목록에 없음, 관리자 「미리 배우기」·「되돌리기」 ② 하나씩 쓰면 맞는 횟수·합계 = 자료 값, 범위 밖은 안 맞음,
// 빈 곳에 써도 괜찮음, 끝난 뒤 남는 그림 없음, 네 방향 ③ 장이 열린 셈 치면 레벨 50에서 군관에게 배움
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/grandskills.mjs [그림 폴더 — 주면 찍음] [무예 id들 — 쉼표, 나눠 돌릴 때]
import { readFileSync } from 'node:fs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const OUT = process.argv[2];
const read = (p) => JSON.parse(readFileSync(new URL(`../../${p}`, import.meta.url)));
const pack = read('data/packs/ch2.json');
const ONLY = process.argv[3] ? process.argv[3].split(',') : null;
const acts = pack.skills.filter((k) => k.type === 'active');
const bad = [];
const ok = (c, m) => { if (!c) bad.push(m); };
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
const start = async (ready) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 } });
  await ctx.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'dungeon_rat_1', x: 690, y: 400, facing: 'right', progress: { level: 40, exp: 0 }, skills: ['tiger_flash'],
      equipment: { equipped: { weapon: 'seven_star', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, bag: [], coins: 9999999 } }));
  });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error' || /devWatch|감시/.test(m.text())) errors.push(m.text()); });
  if (ready) await page.route('**/data/story/ch2.json*', (r) => r.fulfill({ json: { ...read('data/story/ch2.json'), ready: true } }));
  await page.goto('http://localhost:8123/?nolegend');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 30000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => {
    const s = (window.__s = seolhwa.game.scene.getScene('map'));
    s.d.admin.noDie = true;
    s.d.admin.noCooldown = true;
    s.cfg.impact.crit.chance = 0;
  });
  return page;
};
const page = await start(false);
ok(await page.evaluate(() => !__s.skills.some((k) => k.isPreview) && __s.d.skills.skills.filter((k) => k.isPreview).length === 6), '열리기 전에 목록에 보임');
const press = async (label) => {
  await page.evaluate(() => { const a = __s.d.adminPanel; a.show(); a.tab = 'me'; a.render(); });
  await page.locator('.ad-row', { hasText: '다음 장 무예' }).getByRole('button', { name: label }).click();
  await page.evaluate(() => __s.d.adminPanel.close());
};
await press('미리 배우기');
ok(await page.evaluate((ids) => ids.every((id) => __s.learned.includes(id)) && ids.slice(0, 5).every((id) => __s.skillSlots.includes(id)), [...acts.map((k) => k.id), 'p_river']), '미리 배우기');
await press('되돌리기');
ok(await page.evaluate((ids) => !ids.some((id) => __s.learned.includes(id) || __s.skillSlots.includes(id)) && __s.learned.includes('tiger_flash'), pack.skills.map((k) => k.id)), '되돌리기');
await press('미리 배우기');
if (OUT) {
  await page.evaluate(() => { __s.d.skillPanel.show(); const t = document.querySelector('.sk-tree'); t.scrollTop = 1e5; });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${OUT}/tree.jpg`, type: 'jpeg', quality: 85 });
  await page.evaluate(() => __s.d.skillPanel.close());
}
await page.evaluate(() => {
  const s = __s;
  const type = s.map.spawnZones[0].monster;
  s.spawner.update = () => ({ born: [], bites: [], gone: [] });
  const wrap = s.impactHit.bind(s);
  window.__log = [];
  s.impactHit = (m, d, dmg, o) => { const r = wrap(m, d, dmg, o); window.__log.push({ id: m.id, dmg, r: r.damage }); return r; };
  window.__set = (spots) => {
    for (const m of [...s.spawner.monsters]) { s.spawner.remove(m); s.monsterViews.get(m.id)?.destroy(); s.monsterViews.delete(m.id); }
    window.__log.length = 0;
    for (const [dx, dy] of spots) {
      const m = s.spawner.spawnAt(type, s.pos.x, s.pos.y);
      m.x = s.pos.x + dx; m.y = s.pos.y + dy; m.hp = m.maxHp = 1e9;
      s.addMonsterView(m);
    }
    return s.spawner.monsters.map((m) => m.id);
  };
});
const near = [[46, 0], [70, 14], [84, -12], [40, -14]];
const sheet = [];
for (const sk of acts.filter((k) => !ONLY || ONLY.includes(k.id))) {
  const ids = await page.evaluate(({ near }) => { __s.facing = 'right'; return __set([...near, [-230, 60]]); }, { near });
  const base = await page.evaluate(() => { window.__n0 = __s.children.list.length; return __s.skillBase(); });
  const begun = await page.evaluate((id) => { __s.useSkill(id); return !!__s.act; }, sk.id);
  ok(begun, `${sk.id} 안 써짐`);
  // 진행 시간(act.t) 기준으로 찍음 — 화면이 느려도 같은 장면
  const dur = await page.evaluate(() => __s.act && __s.act.dur);
  for (let i = 0; OUT && i < 8; i++) {
    await page.waitForFunction((t) => !__s.act || __s.act.t >= t, (dur * (i + 0.5)) / 8, { polling: 16 });
    await page.screenshot({ path: `${OUT}/${sk.id}_${i}.jpg`, type: 'jpeg', quality: 80, clip: { x: 182, y: 30, width: 520, height: 330 } });
  }
  await page.waitForFunction(() => !__s.act, null, { timeout: 60000 });
  const log = await page.evaluate(() => __log);
  const want = sk.kind === 'still' ? [sk.damageMul] : sk.kind === 'heaven' ? [...Array(sk.waves).fill(sk.damageMul), sk.finalDamageMul] : [...Array(sk.hits - 1).fill(sk.damageMul), sk.lastDamageMul];
  const sum = want.reduce((a, b) => a + b, 0);
  for (const id of ids.slice(0, 4)) {
    const l = log.filter((x) => x.id === id);
    ok(l.length === want.length && Math.abs(l.reduce((a, x) => a + x.dmg, 0) / base - sum) < 0.01, `${sk.id} 맞음 ${l.length}/${want.length}번 합 ${(l.reduce((a, x) => a + x.dmg, 0) / base).toFixed(2)}/${sum.toFixed(2)}`);
  }
  ok(!log.some((x) => x.id === ids[4]), `${sk.id} 먼 몬스터가 맞음`);
  // 빈 곳 + 네 방향
  for (const f of ['up', 'down', 'left']) {
    await page.evaluate(({ f, id }) => { __set([]); __s.facing = f; __s.useSkill(id); }, { f, id: sk.id });
    await page.waitForFunction(() => !__s.act, null, { timeout: 30000 });
  }
  await page.waitForTimeout(2600);
  const left = await page.evaluate(() => __s.children.list.length - window.__n0);
  ok(left <= 0, `${sk.id} 남은 그림 ${left}`);
  sheet.push(`${sk.name} ${sum.toFixed(1)}배/${sk.cooldownMs / 1000}초`);
}
// 쓰는 도중 맵을 옮겨도 오류 없음
await page.evaluate(() => { __set([]); __s.useSkill('heaven_split'); });
await page.waitForTimeout(500);
await page.evaluate(async () => { const json = await __s.d.fetchMap('village'); __s.scene.restart({ ...__s.d, mapId: 'village', mapJson: json, arrive: undefined }); });
await page.waitForTimeout(1500);
ok(await page.evaluate(() => !seolhwa.game.scene.getScene('map').act), '맵 옮긴 뒤 무예가 남음');

const p2 = await start(true);
ok(await p2.evaluate(() => { __s.setLevelNow(50); return __s.progress.level === 50 && __s.skills.filter((k) => k.requires && k.requires.level > 40).length === 6 && !__s.skills.some((k) => k.isPreview); }), '열린 뒤 목록·레벨 50');
ok(await p2.evaluate(() => { __s.openNpc(__s.d.npcs.npcs.find((n) => n.menu.includes('learn'))); __s.npcMenu.learn(); return document.body.textContent.includes('낙화검우'); }), '군관 목록에 없음');
await browser.close();
const real = errors.filter((e) => !/404/.test(e));
if (bad.length || real.length) { console.log('실패\n' + [...new Set([...bad, ...real])].join('\n')); process.exit(1); }
console.log('통과: ' + sheet.join(' · '));
