// 무예창 표 시험(docs/spec/feedback_1104.md 1): 아이폰 가로(844×390, 안전 영역 좌우 47)와 「칸에 넣기」 중(창이 좁아짐)
// ① 같은 레벨 행의 무예는 같은 높이 ② 끝 무예 가운데 x = 두 앞 무예 가운데 x의 평균, 두 무예보다 아래 ③ 모든 선의 두 끝이 칸에 닿음
// ④ 칸끼리 안 겹침·창 밖으로 안 나감 ⑤ 배운 앞 무예의 선만 금빛 ⑥ 아래로 넘긴 뒤 칸을 눌러도 자리 그대로
// 쓰는 법: python3 -m http.server 8123 & 을 켠 뒤 node tools/test/skilltree.mjs [그림 폴더]
import { chromium } from '/opt/node22/lib/node_modules/playwright/index.mjs';

const OUT = process.argv[2];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: 0, left: 47, right: 47, bottom: 21 } });
await page.addInitScript(() => {
  if (sessionStorage.getItem('seeded')) return;
  sessionStorage.setItem('seeded', '1');
  localStorage.setItem('seolhwa-rpg:save:v1', JSON.stringify({ version: 1, map: 'village', x: 690, y: 500, facing: 'down', progress: { level: 40, exp: 0 },
    skills: ['power_slash', 'triple_cut', 'earth_split', 'tiger_flash', 'whirl', 'dash_cut', 'breath', 'p_body', 'p_blade', 'p_vital'], skillMastery: { power_slash: 900 },
    equipment: { equipped: { weapon: 'seven_star', outfit: 'outfit1_hotot', head: '', arms: '', feet: '' }, bag: [], coins: 0 } }));
});
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto('http://localhost:8123/?nolegend');
await page.waitForFunction(() => document.getElementById('loading').classList.contains('hide'), null, { timeout: 60000 });
await page.waitForTimeout(1200);
const rows = [];
let bad = 0;
const ok = (name, cond, detail) => { rows.push(`| ${name} | ${cond ? '좋음' : '문제'} | ${detail} |`); if (!cond) bad++; };
for (const mode of ['보통', '넣기 중']) {
  await page.evaluate((mode) => { const p = seolhwa.game.scene.getScene('map').d.skillPanel; p.show(); p.sel = 'triple_cut'; p.placing = mode === '넣기 중'; p.render(); }, mode);
  await page.waitForTimeout(400);
  const r = await page.evaluate(() => {
    const s = seolhwa.game.scene.getScene('map');
    const starts = s.d.skills.treeRows;
    const cols = document.querySelector('.sk-cols');
    const o = cols.getBoundingClientRect();
    const box = {};
    for (const n of cols.querySelectorAll('.sk-node')) { const b = n.getBoundingClientRect(); box[n.dataset.id] = { l: b.left - o.left, r: b.right - o.left, t: b.top - o.top, b: b.bottom - o.top }; }
    const out = { n: Object.keys(box).length, want: s.skills.length, rowBad: [], links: 0, linkBad: [], goldBad: [], overlap: [], outside: [] };
    const byRow = {};
    for (const k of s.skills) (byRow[starts.findLastIndex((v) => k.requires.level >= v)] ||= []).push(k.id);
    for (const [row, ids] of Object.entries(byRow)) { const br = {}; for (const id of ids) { const b = s.skills.find((k) => k.id === id).branch; br[b] = Math.min(br[b] ?? 1e9, box[id].t); } const t = Object.values(br); // 가지마다 그 행의 첫 칸(넣기 중 심법은 세로로 쌓임)
      if (Math.max(...t) - Math.min(...t) > 0.6) out.rowBad.push(`${row}: ${t.map(Math.round)}`); }
    const cx = (id) => (box[id].l + box[id].r) / 2;
    const f = s.skills.find((k) => k.branch === 'final');
    out.final = { x: cx(f.id), avg: f.requiresSkill.reduce((a, id) => a + cx(id), 0) / f.requiresSkill.length, below: f.requiresSkill.every((id) => box[id].b < box[f.id].t), w: (box[f.id].r - box[f.id].l) / (box[f.requiresSkill[0]].r - box[f.requiresSkill[0]].l) };
    const touch = (p, b) => p.x >= b.l - 1 && p.x <= b.r + 1 && p.y >= b.t - 1 && p.y <= b.b + 1;
    for (const p of cols.querySelectorAll('.sk-lines path')) {
      const [a, b] = p.dataset.link.split('>');
      out.links++;
      if (!touch(p.getPointAtLength(0), box[a]) || !touch(p.getPointAtLength(p.getTotalLength()), box[b])) out.linkBad.push(p.dataset.link);
      if (p.classList.contains('on') !== s.learned.includes(a)) out.goldBad.push(p.dataset.link);
    }
    out.wantLinks = s.skills.reduce((n, k) => n + (k.requiresSkill || []).length, 0);
    const e = Object.entries(box);
    e.forEach(([a, x], i) => { if (x.l < -0.5 || x.r > o.width + 0.5) out.outside.push(a); for (const [b, y] of e.slice(i + 1)) if (x.l < y.r && y.l < x.r && x.t < y.b && y.t < x.b) out.overlap.push(`${a}/${b}`); });
    return out;
  });
  ok(`${mode}: 레벨 행마다 같은 높이`, r.n === r.want && !r.rowBad.length, `무예 ${r.n}개, 어긋난 행 ${r.rowBad.join(' ') || '없음'}`);
  ok(`${mode}: 끝 무예 = 두 앞 무예 가운데 아래`, Math.abs(r.final.x - r.final.avg) < 0.6 && r.final.below, `x ${r.final.x.toFixed(1)} / 평균 ${r.final.avg.toFixed(1)}, 크기 ${r.final.w.toFixed(2)}배`);
  ok(`${mode}: 선이 두 칸에 닿음`, r.links === r.wantLinks && !r.linkBad.length, `선 ${r.links}/${r.wantLinks}, 안 닿음 ${r.linkBad.join(' ') || '없음'}`);
  ok(`${mode}: 배운 앞 무예만 금빛`, !r.goldBad.length, r.goldBad.join(' ') || '맞음');
  ok(`${mode}: 안 겹침·안 넘침`, !r.overlap.length && !r.outside.length, `겹침 ${r.overlap.join(' ') || '없음'}, 넘침 ${r.outside.join(' ') || '없음'}`);
  if (OUT) await page.screenshot({ path: `${OUT}/tree_${mode === '보통' ? 'a' : 'placing'}.png` });
}
await page.evaluate(() => { const p = seolhwa.game.scene.getScene('map').d.skillPanel; p.placing = false; p.render(); document.querySelector('.sk-tree').scrollTop = 9999; });
await page.waitForTimeout(200);
if (OUT) await page.screenshot({ path: `${OUT}/tree_b.png` });
const sc = await page.evaluate(() => { const a = document.querySelector('.sk-tree').scrollTop; document.querySelector('.sk-node[data-id="seven_star_dance"]').click(); return [a, document.querySelector('.sk-tree').scrollTop, document.querySelector('.sk-info-name').textContent]; });
ok('넘긴 뒤 칸을 눌러도 자리 그대로', sc[0] > 0 && sc[0] === sc[1], `${sc[0]} → ${sc[1]} (${sc[2]})`);
console.log(`| 시험 | 결과 | 자세히 |\n|---|---|---|\n${rows.join('\n')}`);
console.log(errors.length ? errors.join('\n') : '오류 없음');
console.log(bad || errors.length ? `문제 ${bad + errors.length}개` : '문제 없음');
await browser.close();
process.exitCode = bad || errors.length ? 1 : 0;
