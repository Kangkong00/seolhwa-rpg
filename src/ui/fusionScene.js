// 합치는 장면(docs/spec/fusion_design.md 1-4): 두 아이콘이 소용돌이로 돌며 합쳐짐 → 성공 금빛 터짐 + 이름 붓글씨, 대성공 별빛 더, 실패 먹물 번짐.
// 결과는 이미 정해지고 저장된 뒤에 보여 줌. 누르면 바로 넘어감
export function playFusion({ a, b, result, name, sub = '', onReveal = () => {}, onDone = () => {}, spinMs = 1300 }) {
  const root = document.createElement('div');
  root.id = 'fusion-scene';
  const stage = document.createElement('div');
  stage.className = 'fs-stage';
  for (const [icon, cls] of [[a, 'fs-a'], [b, 'fs-b']]) {
    const arm = document.createElement('div');
    arm.className = `fs-arm ${cls}`;
    arm.appendChild(icon);
    stage.appendChild(arm);
  }
  root.appendChild(stage);
  document.body.appendChild(root);
  let step = 0;
  let timer = 0;
  const end = () => {
    if (step === 2) return;
    step = 2;
    clearTimeout(timer);
    root.remove();
    onDone();
  };
  const reveal = () => {
    if (step) return;
    step = 1;
    clearTimeout(timer);
    root.classList.add('shown', result);
    const burst = document.createElement('div');
    burst.className = 'fs-burst';
    stage.replaceChildren(burst);
    if (result === 'great' || result === 'vision') for (let i = 0; i < 12; i++) {
      const s = document.createElement('i');
      s.className = 'fs-star';
      s.style.setProperty('--a', `${i * 30}deg`);
      stage.appendChild(s);
    }
    const t = document.createElement('div');
    t.className = 'fs-name';
    t.textContent = name;
    const l = document.createElement('div');
    l.className = 'fs-sub';
    l.textContent = sub;
    root.append(t, l);
    onReveal();
    timer = setTimeout(end, 2600);
  };
  timer = setTimeout(reveal, spinMs);
  root.addEventListener('click', (e) => {
    e.stopPropagation();
    if (step) end();
    else reveal();
  });
}
