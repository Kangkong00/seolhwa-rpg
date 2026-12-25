// 이야기 읽기: 1~7장 의뢰 글과 장 마무리 화면을 처음부터 끝까지 봄(관리자 설정 탭에서만 — 결말이 다 나옴).
// 글은 data/quests.json·data/story.json(1장), data/story/chN.json(2~7장). 저장이나 의뢰 상태는 건드리지 않음
function el(tag, cls = '', text = '') {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function openStoryReader(scene) {
  const d = scene.d;
  const name1 = Object.fromEntries(d.npcs.npcs.map((n) => [n.id, n.name]));
  const books = [
    { chapter: 1, title: '1장 산골 고을', question: '', npcs: name1, quests: d.questsData.quests.filter((q) => !q.chapter), ending: d.storyData.endings.chapter1 },
    ...d.chapters,
  ];
  const root = el('div');
  root.id = 'story-reader';
  const bar = el('div', 'sr-bar');
  const body = el('div', 'sr-body');
  root.append(bar, body);
  const button = (label, onClick, cls = '') => {
    const b = el('button', cls, label);
    b.type = 'button';
    b.addEventListener('click', onClick);
    return b;
  };
  const onKey = (e) => {
    if (document.getElementById('legend')) return; // 마무리 화면이 떠 있으면 그쪽이 받음
    e.stopPropagation();
    if (e.code === 'Escape') close();
  };
  const close = () => {
    window.removeEventListener('keydown', onKey, true);
    root.remove();
    scene.scene.resume();
  };
  const show = (b) => {
    [...bar.children].forEach((c, i) => c.classList.toggle('on', i === b.chapter - 1));
    body.replaceChildren(el('h2', '', b.title));
    if (b.question) body.appendChild(el('p', '', b.question + '?'));
    b.quests.forEach((q, i) => {
      body.append(el('h3', '', `${i + 1}. ${q.name} — ${b.npcs[q.giver] || q.giver}`), el('p', '', q.offer), el('p', 'sr-me', q.accept));
      if (q.clue) body.appendChild(el('p', 'sr-clue', q.clue.join('\n')));
      body.appendChild(el('p', '', q.done));
    });
    body.appendChild(button('장 마무리 화면 보기', () => d.showLegend(b.ending, () => scene.scene.pause())));
    body.scrollTop = 0;
  };
  for (const b of books) bar.appendChild(button(`${b.chapter}장`, () => show(b)));
  bar.appendChild(button('닫기', close, 'sr-close'));
  document.body.appendChild(root);
  window.addEventListener('keydown', onKey, true);
  scene.scene.pause();
  show(books[0]);
}
