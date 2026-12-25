// 2~7장 이야기 시험(docs/spec/story.md 4): 자료 검사 + 모든 장을 켠 셈 치고 게임 안에서 끝까지 + 「이야기 읽기」 창.
// 쓰는 법: python3 -m http.server 8123 을 켠 뒤 node tools/test/storychapters.mjs [사진 폴더]
import { readFileSync, existsSync } from 'node:fs';
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const J = (f) => JSON.parse(readFileSync(new URL(`../../data/${f}`, import.meta.url)));
const out = process.argv[2];
let bad = 0;
const ok = (c, m) => { if (!c) { bad += 1; console.log('틀림', m); } };
const base = J('quests.json').quests;
const npcFile = J('npcs.json');
const items = new Set(J('items.json').items.map((x) => x.id));
const monsters = JSON.stringify(J('monsters.json'));
const chapters = [2, 3, 4, 5, 6, 7].map((n) => J(`story/ch${n}.json`));
const ids = new Set(base.map((q) => q.id));
let last = base.at(-1).id;
for (const c of chapters) {
  const used = new Set();
  for (const q of c.quests) {
    ok(!ids.has(q.id) && q.requires === last, `${q.id} 이어짐`);
    ids.add(q.id);
    last = q.id;
    ok(c.npcs[q.giver], `${q.id} 맡기는 사람 ${q.giver}`);
    for (const m of Object.keys(q.kill || {})) { ok(c.monsters[m], `${q.id} 몬스터 ${m}`); used.add(m); }
    for (const i of Object.keys(q.reward.items)) ok(items.has(i), `${q.id} 물건 ${i}`);
    for (const k of ['name', 'goal', 'offer', 'accept', 'done', ...(q.kill ? ['progress', 'turnIn', 'clue'] : [])]) ok(q[k] && q[k].length, `${q.id} ${k}`);
  }
  ok(used.size === Object.keys(c.monsters).length, `${c.title} 안 쓰인 몬스터`);
  for (const id of Object.keys(c.enter)) ok(c.maps.includes(id), `${c.title} 방 ${id}`);
  for (const l of Object.values(c.npcTalk)) for (const e of l) ok(ids.has(e.after), `${c.title} ${e.after}`);
  if (c.ready) { // 켠 장은 사람·맵·몬스터가 정말 있어야 함
    for (const id of Object.keys(c.npcs)) ok(npcFile.npcs.some((n) => n.id === id), `${c.title} 사람 자료 ${id}`);
    for (const id of c.maps) ok(existsSync(new URL(`../../data/maps/${id}.json`, import.meta.url)), `${c.title} 맵 자료 ${id}`);
    for (const id of Object.keys(c.monsters)) ok(monsters.includes(`"${id}"`), `${c.title} 몬스터 자료 ${id}`);
  }
}
// 이야기 규칙(docs/spec/story.md 4 "지킬 규칙"): 나무에 건네는 불씨가 그 전에 나옴, 이름·노래를 잊는 순서, 한길의 이름은 6장에서 처음
for (const c of chapters) {
  const before = c.quests.slice(0, -1).flatMap((q) => [q.offer, q.done, ...(q.clue || [])]).join(' ') + c.quests.at(-1).offer;
  ok(before.includes('불씨'), `${c.title} 불씨가 어디서 났는지`);
  const all = JSON.stringify(c);
  ok(c.chapter >= 6 || !all.includes('한길'), `${c.title}에서 한길의 이름이 먼저 나옴`);
  ok(c.chapter >= 4 || !/이름이 뭐|이름 자리/.test(JSON.stringify(c.npcTalk)), `${c.title} 이름을 바치기 전에 잊음`);
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const open = async (all) => {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => ok(false, `오류 ${e.message}`));
  if (all) {
    for (const c of chapters) await page.route(`**/data/story/ch${c.chapter}.json*`, (r) => r.fulfill({ json: { ...c, ready: true } }));
  }
  await page.goto('http://localhost:8123/?nolegend');
  await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
  await page.waitForFunction(() => seolhwa.game.scene.getScene('map').npcViews.length === 10, null, { timeout: 20000 });
  return page;
};
const legendThrough = async (page, E, tag) => {
  for (let i = 0; i < E.pages.length; i++) {
    await page.waitForFunction((t) => { const l = document.querySelector('#legend'); return l && l.classList.contains('full') && l.textContent.includes(t); }, E.pages[i].lines[0], { timeout: 12000 }).catch(() => ok(false, `${tag} 마무리 ${i + 1}`));
    const fit = await page.evaluate(() => { const r = document.querySelector('#legend .lg-text').getBoundingClientRect(); const ps = [...document.querySelectorAll('#legend .lg-text p')].map((p) => p.getBoundingClientRect()); const h = document.querySelector('#legend .lg-hint').getBoundingClientRect(); return ps.every((p) => p.left >= 0 && p.right <= innerWidth && p.bottom <= h.top + 2) && r.width > 0; });
    ok(fit, `${tag} 마무리 ${i + 1} 글이 넘침`);
    if (out) { await page.waitForTimeout(900); await page.screenshot({ path: `${out}/end_${tag}_${i + 1}.png` }); }
    await page.touchscreen.tap(420, 200);
  }
  ok(await page.evaluate((t) => document.querySelector('#legend h1')?.textContent === t, E.title), `${tag} 장 이름`);
  await page.touchscreen.tap(420, 200);
  await page.waitForFunction(() => !document.getElementById('legend'), null, { timeout: 10000 });
};
{ // 1) 읽기 창: 장마다 글이 다 있고, 마무리 화면을 보고 돌아옴
  const page = await open(false);
  ok(await page.evaluate(() => { const d = seolhwa.game.scene.getScene('map').d; const on = d.chapters.filter((c) => c.ready).length; return d.questsData.quests.length === 11 + on * 7; }), '안 켠 장은 게임에 없음');
  await page.evaluate(() => { const s = seolhwa.game.scene.getScene('map'); s.d.admin && 0; });
  await page.keyboard.press('F2');
  await page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.textContent === '설정').click(); });
  await page.evaluate(() => { [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('읽기')).click(); });
  for (const c of chapters) {
    await page.locator('#story-reader .sr-bar button', { hasText: `${c.chapter}장` }).tap();
    const text = await page.locator('#story-reader .sr-body').textContent();
    for (const q of c.quests) ok(text.includes(q.offer) && text.includes(q.done), `읽기 ${q.id}`);
    if (out) await page.screenshot({ path: `${out}/reader_${c.chapter}.png` });
    if (c.chapter === 2) {
      await page.locator('#story-reader .sr-body > button').tap();
      await legendThrough(page, c.ending, 'reader2');
      ok(await page.evaluate(() => seolhwa.game.scene.getScene('map').scene.isPaused()), '읽기 창으로 돌아오면 멈춰 있음');
    }
  }
  await page.locator('#story-reader .sr-close').tap();
  ok(await page.evaluate(() => !document.getElementById('story-reader') && seolhwa.game.scene.getScene('map').scene.isActive()), '닫으면 이어짐');
}
{ // 2) 모든 장을 켠 셈: 새 사람은 촌장 자료를 빌려 끝까지
  const page = await open(true);
  await page.evaluate(({ base, chapters }) => {
    const s = seolhwa.game.scene.getScene('map');
    for (const id of base) s.quests[id] = 'done';
    const chief = s.d.npcs.npcs.find((n) => n.id === 'chief');
    for (const c of chapters) for (const [id, name] of Object.entries(c.npcs)) if (!s.d.npcs.npcs.some((n) => n.id === id)) s.d.npcs.npcs.push({ ...chief, id, name });
  }, { base: base.map((q) => q.id), chapters });
  const press = (l) => page.evaluate((l) => { const b = [...document.querySelectorAll('#npc-panel button')].find((x) => x.textContent === l); if (b) b.click(); return !!b; }, l);
  const talk = (id) => page.evaluate((id) => { const s = seolhwa.game.scene.getScene('map'); s.openNpc(s.d.npcs.npcs.find((n) => n.id === id)); s.npcMenu.talk(); const p = document.getElementById('npc-panel'); return document.querySelector('#npc-panel .npc-text').textContent + (p.getBoundingClientRect().bottom > innerHeight ? '(넘침)' : ''); }, id);
  for (const c of chapters) {
    for (const q of c.quests) {
      const t = await talk(q.giver);
      ok(t.startsWith(q.offer) && !t.includes('(넘침)'), `${q.id} 맡기는 말`);
      if (out && q === c.quests[5]) await page.screenshot({ path: `${out}/talk_${c.chapter}.png` });
      ok(await press(q.accept), `${q.id} 맡기`);
      if (q.instant) break;
      await page.evaluate((q) => { const s = seolhwa.game.scene.getScene('map'); s.npcMenu.close(); for (const [m, n] of Object.entries(q.kill)) for (let i = 0; i < n; i++) s.story.killed(m); s.story.clearLines(); }, q);
      await talk(q.giver);
      if (q.id === 'c2_crab') await page.evaluate(() => document.getElementById('toast').classList.remove('show'));
      ok(await press(q.turnIn), `${q.id} 알리기`);
      if (q.id === 'c2_crab') { // 레벨이 올라도 알림이 대사를 가리지 않고, 창을 닫으면 나옴
        await page.waitForTimeout(600);
        ok(await page.evaluate(() => !document.getElementById('toast').classList.contains('show') && !!seolhwa.game.scene.getScene('map').lateToast), '대화 중에는 알림을 미룸');
        await page.evaluate(() => seolhwa.game.scene.getScene('map').npcMenu.close());
        ok(await page.waitForFunction(() => document.getElementById('toast').classList.contains('show'), null, { timeout: 5000 }).then(() => true, () => false), '창을 닫으면 알림이 나옴');
      }
      ok(await page.evaluate((id) => seolhwa.game.scene.getScene('map').quests[id] === 'done', q.id), `${q.id} 마침`);
      await page.evaluate(() => seolhwa.game.scene.getScene('map').npcMenu.close());
    }
    await legendThrough(page, c.ending, `${c.chapter}`);
    if (c.npcTalk.chief) ok((await talk('chief')).length > 0 && await page.evaluate((l) => seolhwa.game.scene.getScene('map').story.npcTalk('chief').lines[0] === l, c.npcTalk.chief.at(-1).lines[0]), `${c.title} 뒤 촌장 말`);
    await page.evaluate(() => seolhwa.game.scene.getScene('map').npcMenu.close());
  }
  ok(await page.evaluate(() => { const s = seolhwa.game.scene.getScene('map'); return s.story.trackText() === '모든 이야기를 마쳤습니다'; }), '끝까지 마친 뒤 글');
}
await browser.close();
console.log(bad ? `틀림 ${bad}건` : '문제 없음');
process.exit(bad ? 1 : 0);
