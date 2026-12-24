// 무예 합성 게임 안 시험(docs/spec/fusion_design.md 1): 늙은 군관 「합치기」를 눌러 끝까지 → 장면 → 무예창(이름 바꾸기) → 다시 열기,
// 이어서 첫째 12개 × 기운 8개 가운데 골고루 + 덧효과 7·덧붙임 전부를 실제로 써서 몬스터가 맞는지·오류·NaN
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/fuseplay.mjs [찍을 폴더]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const shots = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await (await browser.newContext({ viewport: { width: 844, height: 390 } })).newPage();
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'dungeon_rat_1', x: 690, y: 400, facing: 'down', progress: { level: 40, exp: 0 },
    skills: ['tiger_flash', 'thunder_cut', 'breath'], skillSlots: ['tiger_flash', 'thunder_cut', 'breath'], skillMastery: { tiger_flash: 900, thunder_cut: 900 },
    equipment: { equipped: { weapon: 'steel_hwando', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, coins: 100000, bag: [{ id: 'loot_tiger_fang', n: 3 }] } }));
});
page.setDefaultTimeout(6000);
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/404|Failed to load/.test(m.text())) errors.push(m.text()); });
const ready = async () => {
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 40000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => { window.__s = seolhwa.game.scene.getScene('map'); window.__s.spawner.update = () => ({ born: [], bites: [] }); });
};
await page.goto('http://localhost:8123/?nolegend');
await ready();
const rows = [];
let bad = 0;
const ok = (name, cond, detail = '') => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
const btn = (t) => page.locator('#npc-panel button', { hasText: t }).first();
const shot = (n) => (shots ? page.screenshot({ path: `${shots}/${n}.png` }) : null);

await page.evaluate(() => { const s = window.__s; s.openNpc(s.d.npcs.npcs.find((n) => n.id === 'gungwan')); });
await btn('합치기').click();
await shot('fuse1');
await btn('백호').click();
await btn('만뢰격').click();
await shot('fuse2');
const ask = await page.evaluate(() => document.querySelector('.npc-text').textContent);
await page.locator('#npc-panel button', { hasText: /^합치기$/ }).click();
const sure = await page.evaluate(() => document.querySelector('.npc-text').textContent);
ok('값·확률 → 한 번 더 묻기', ask.includes('80%') && ask.includes('산군 송곳니') && sure.includes('다시 배울 수 없습니다'), sure);
await page.evaluate(() => { const r = Math.random; Math.random = () => { Math.random = r; return 2 / 4294967296; }; }); // 씨앗 2로
await btn('합친다').click();
const now = await page.evaluate(() => JSON.parse(localStorage.getItem('seolhwa-rpg:save:v1')));
await page.waitForTimeout(500);
await shot('fuse3');
await page.waitForTimeout(1300);
await shot('fuse4');
const rec = now.fusions.list[0];
ok('장면 앞에 이미 저장', now.fusions.list.length === 1 && rec.ok && now.skills.join() === 'tiger_flash,breath,fuse_1', `${rec.name}, 덧붙임 ${rec.adds.join()}`);
await page.waitForFunction(() => !document.getElementById('fusion-scene'), null, { timeout: 8000 });
await btn('닫기').click();
await page.evaluate(() => window.__s.d.skillPanel.show());
await page.locator('.sk-fused .sk-node').click();
await page.waitForTimeout(300);
await shot('fuse5');
await page.locator('.sk-rename input').fill('번개범');
await page.locator('.sk-rename button', { hasText: '이름' }).click();
const pan = await page.evaluate(() => ({ n: document.querySelector('.sk-fused .sk-node-name').textContent, gone: document.querySelector('.sk-node[data-id="thunder_cut"]').textContent, img: !!document.querySelector('.sk-fused img[src^="data:"]') }));
ok('무예창: 이름 바꾸기·사라진 무예·섞인 아이콘', pan.n === '번개범' && pan.gone.includes('번개범에 들어감') && pan.img, pan.gone);
await page.evaluate(() => window.__s.d.skillPanel.close());
await page.reload();
await ready();
const re = await page.evaluate(() => { const s = window.__s; return { n: s.skills.at(-1).name, slots: s.skillSlots.join(), m: s.d.skillMastery.fuse_1 }; });
ok('다시 열어도 그대로', re.n === '번개범' && re.slots.includes('fuse_1') && re.m === 90, JSON.stringify(re));

// 실제로 쓰기: 첫째마다 기운을 돌려 가며, 덧효과·덧붙임도 골고루
const cases = await page.evaluate(() => {
  const s = window.__s;
  const f = s.d.fusion.skill;
  const acts = s.d.skills.skills.filter((k) => k.type !== 'passive');
  const effects = Object.keys(f.effects);
  const adds = f.adds.map((a) => a.id);
  s.d.fusions.list.length = 0;
  let i = 0;
  for (const a of acts.filter((k) => k.kind !== 'ultimate')) {
    const others = acts.filter((k) => k !== a);
    s.d.fusions.list.push({ id: `fuse_${i + 1}`, main: a.id, sub: others[(i * 5 + 3) % others.length].id, ok: true, great: true, effect: effects[i % 7], adds: [adds[i % 7], adds[(i + 3) % 7]], gen: 1, name: `시험 ${a.name}` });
    i++;
  }
  s.learned.length = 0;
  s.d.fusions.list.forEach((r) => s.learned.push(r.id));
  s.d.skillMastery = Object.fromEntries(s.learned.map((id, k) => [id, [0, 200, 900][k % 3]]));
  s.d.admin.noDie = true;
  s.refreshFused();
  window.put = (type, dx, dy) => {
    let zi = s.map.spawnZones.findIndex((z) => z.monster === type);
    if (zi < 0) { s.map.spawnZones.push({ monster: type, count: 0, respawnMs: 1e9, x: 0, y: 0, w: s.map.width, h: s.map.height }); s.spawner.timers.push(0); zi = s.map.spawnZones.length - 1; }
    const m = s.spawner.spawn(zi);
    m.x = s.pos.x + dx; m.y = s.pos.y + dy; m.hp = m.maxHp = 1e7; m.state = 'rest'; m.timer = 1e9;
    s.addMonsterView(m);
    return m;
  };
  return s.learned.map((id) => ({ id, kind: s.d.fused[id].kind, n: s.d.fused[id].name, e: s.d.fused[id].fuse.energy }));
});
const res = [];
for (const [i, c] of cases.entries()) {
  await page.evaluate((id) => {
    const s = window.__s;
    for (const m of [...s.spawner.monsters]) { s.monsterViews.get(m.id)?.destroy(); s.monsterViews.delete(m.id); }
    s.spawner.monsters = [];
    s.pos.x = 690; s.pos.y = 400; s.facing = 'right'; s.cooldowns.left = {}; s.act = null; s.swing = null; s.spin = null; s.punchMs = 0; s.hitStopMs = 0;
    s.player.hp = Math.round(s.player.maxHp / 2);
    window.ms = [put('dog', 26, 0), put('dog', 48, 6), put('dog', 24, 16)];
    s.useSkill(id);
    if (s.act && s.act.guard) s.onBitten({ monster: window.ms[0], damage: 10, dir: 'left' });
  }, c.id);
  if (i === 5 || i === 10) { await page.waitForTimeout(350); await shot(`cast${i}`); }
  await page.waitForFunction(() => { const s = window.__s; return !s.act && !s.spin && !s.swing; }, null, { timeout: 12000 });
  await page.waitForTimeout(600);
  res.push(await page.evaluate((k) => { const s = window.__s; return { ...k, hit: Math.round(window.ms.reduce((a, m) => a + m.maxHp - m.hp, 0)), hp: s.player.hp, fin: [s.pos.x, s.pos.y, ...window.ms.flatMap((m) => [m.x, m.y, m.hp])].every(Number.isFinite) }; }, c));
}
ok('첫째 12가지 모두 맞음·NaN 없음', res.every((r) => r.hit > 0 && r.fin && Number.isFinite(r.hp)), res.map((r) => `${r.kind}+${r.e} ${r.hit}`).join(', '));
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? [...new Set(errors)].slice(0, 5).join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
