// 1장 이야기 시험(docs/spec/story.md 3): 자료(이어짐·글·보상·몬스터가 실제로 있는지) + 게임 안에서 처음부터 장 마무리까지, 저장·다시 열기.
// 쓰는 법: python3 -m http.server 8123 을 켠 뒤 node tools/test/story.mjs [사진 폴더]
import { readFileSync, readdirSync } from 'node:fs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';
import { currentQuest, questStage, acceptQuest, countKill, normalizeStory } from '../../src/core/quests.js';

const J = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url)));
const out = process.argv[2];
let bad = 0;
const ok = (c, m) => { if (!c) bad += 1; if (!c || process.env.V) console.log(c ? '좋음' : '틀림', m); };
const defs = J('quests.json').quests;
const story = J('story.json');
const npcs = J('npcs.json').npcs;
const items = J('items.json').items;
const spawned = new Set(readdirSync(new URL('../../data/maps/', import.meta.url)).filter((f) => f.endsWith('.json') && !/objects/.test(f)).flatMap((f) => (J(`maps/${f}`).spawnZones || []).map((z) => z.monster)));
{ // 자료
  const ids = new Set();
  for (const q of defs) {
    ok(!ids.has(q.id) && (!q.requires || ids.has(q.requires)), `${q.id} 앞 의뢰가 먼저 있음`);
    ids.add(q.id);
    ok(npcs.some((n) => n.id === q.giver), `${q.id} 맡기는 사람`);
    for (const m of Object.keys(q.kill || {})) ok(spawned.has(m), `${q.id} ${m}이 나오는 맵이 있음`);
    for (const i of [...Object.keys(q.need || {}), ...Object.keys(q.reward.items || {})]) ok(items.some((x) => x.id === i), `${q.id} 물건 ${i}`);
    for (const k of ['name', 'goal', 'offer', 'accept', 'done']) ok(!!q[k], `${q.id} ${k} 글`);
  }
  for (const [n, list] of Object.entries(story.npcs)) {
    ok(npcs.some((x) => x.id === n), `말하는 사람 ${n}`);
    for (const e of list) ok(ids.has(e.after), `${n} ${e.after}`);
  }
  // 규칙: 맡기 전에는 안 셈, 다 세면 멈춤
  const qs = { chief_rats: 'done' };
  const kills = {};
  const q = currentQuest(defs, qs);
  ok(countKill(defs, qs, kills, 'rat_king') === null, '맡기 전에는 안 셈');
  acceptQuest(q, qs);
  ok(questStage(q, qs, { bag: [] }, kills) === 'progress', '맡으면 하는 중');
  countKill(defs, qs, kills, 'rat_king');
  ok(questStage(q, qs, { bag: [] }, kills) === 'ready' && countKill(defs, qs, kills, 'rat_king') === null, '채우면 알릴 수 있음');
  ok(JSON.stringify(normalizeStory({ kills: { a: { b: 'x', c: 2 }, d: 3 }, seen: [1, 'm'] })) === '{"kills":{"a":{"c":2}},"seen":["m"]}', '망가진 저장도 되살림');
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: out ? 2 : 1 });
const page = await ctx.newPage();
page.on('pageerror', (e) => ok(false, `오류 ${e.message}`));
const load = async () => {
  await page.goto('http://localhost:8123/?nolegend');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
  await page.waitForFunction(() => { const s = seolhwa.game.scene.getScene('map'); return s.d.mapId !== 'village' || s.npcViews.length === 10; }, null, { timeout: 20000 });
};
await load();
const shot = async (n) => { if (out) await page.screenshot({ path: `${out}/story_${n}.png` }); };
const track = () => page.evaluate(() => { seolhwa.game.scene.getScene('map').story.refresh(); return document.querySelector('.st-quest').textContent; });
const talk = (id) => page.evaluate((id) => { const s = seolhwa.game.scene.getScene('map'); const v = s.npcViews.find((x) => x.npc.id === id); s.openNpc(v.npc); s.npcMenu.talk(); return { text: document.querySelector('#npc-panel .npc-text').textContent, seen: v.forceShow || !v.npc.minLevel, mark: v.markOn }; }, id);
const press = (label) => page.evaluate((l) => { const b = [...document.querySelectorAll('#npc-panel button')].find((x) => x.textContent === l); if (!b) return false; b.click(); return true; }, label);
await page.waitForTimeout(700);
await shot('start');
for (const q of defs) {
  const name = npcs.find((n) => n.id === q.giver).name;
  ok((await track()).includes(name), `${q.id} 할 일에 ${name}`);
  const t = await talk(q.giver);
  ok(t.text.startsWith(q.offer) && t.seen && t.mark, `${q.id} 맡기는 말·느낌표`);
  if (q.id === 'story_dog') await shot('offer');
  if (q.instant) { await page.evaluate(() => { const s = seolhwa.game.scene.getScene('map'); s.npcMenu.close(); }); await page.waitForTimeout(500); await shot('before'); await talk(q.giver); }
  ok(await press(q.accept), `${q.id} 맡기`);
  if (q.instant) break;
  ok((await track()).startsWith(q.goal), `${q.id} 할 일 글`);
  await page.evaluate((q) => {
    const s = seolhwa.game.scene.getScene('map');
    s.npcMenu.close();
    for (const [id, n] of Object.entries(q.need || {})) s.equip.bag.push({ id, n });
    for (const [m, n] of Object.entries(q.kill || {})) for (let i = 0; i < n; i++) s.onMonsterKilled({ type: m, x: s.pos.x, y: s.pos.y });
  }, q);
  if (q.clue) await page.waitForFunction((c) => document.getElementById('story-line').textContent === c, q.clue[0], { timeout: 5000 }).catch(() => ok(false, `${q.id} 단서 글`));
  if (q.id === 'story_dog') { await page.waitForTimeout(700); await shot('clue'); }
  if (q.id === 'story_snake') { await page.evaluate(() => seolhwa.game.scene.getScene('map').save()); await load(); ok((await track()).includes(name), '다시 열어도 이어짐'); }
  await page.evaluate(() => seolhwa.game.scene.getScene('map').story.clearLines());
  await talk(q.giver);
  ok(await press(q.turnIn), `${q.id} 알리기`);
  ok(await page.evaluate((id) => seolhwa.game.scene.getScene('map').quests[id] === 'done', q.id), `${q.id} 마침`);
  await page.evaluate(() => seolhwa.game.scene.getScene('map').npcMenu.close());
}
ok(await page.evaluate(() => !!document.getElementById('legend')), '장 마무리 화면');
const E = story.endings.chapter1;
for (let i = 0; i < E.pages.length; i++) {
  await page.waitForFunction(() => document.querySelector('#legend').classList.contains('full'), null, { timeout: 10000 });
  if (out) { await page.waitForTimeout(1200); await shot(`end${i + 1}`); }
  await page.touchscreen.tap(420, 200);
}
ok(await page.evaluate((t) => document.querySelector('#legend h1')?.textContent === t, E.title), '장 이름');
if (out) { await page.waitForTimeout(2600); await shot('endtitle'); }
await page.touchscreen.tap(420, 200);
await page.waitForFunction(() => !document.getElementById('legend'), null, { timeout: 10000 });
await page.waitForTimeout(out ? 4000 : 300);
await shot('after');
ok((await track()) === `${J('story/ch2.json').title}: 준비 중`, '마친 뒤 할 일 글');
ok((await talk('chief')).text === story.npcs.chief.at(-1).lines[0], '마친 뒤 촌장 말');
// 우두머리 방 글은 한 번만
const enter = await page.evaluate(() => { const s = seolhwa.game.scene.getScene('map'); const old = s.d.mapId; s.d.mapId = 'dungeon_tiger_2'; s.story.queue = []; s.story.entered(); const a = s.story.queue.length; s.story.queue = []; s.story.entered(); const b = s.story.queue.length; s.d.mapId = old; return [a, b]; });
ok(enter[0] === 2 && enter[1] === 0, `우두머리 방 글 ${enter}`);
await browser.close();
console.log(bad ? `틀림 ${bad}건` : '문제 없음');
process.exit(bad ? 1 : 0);
