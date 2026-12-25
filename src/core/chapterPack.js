// 장마다 따로 둔 싸움 자료(data/packs/chN.json: 몬스터·무기·물건·레벨 표·가게)를 본 표에 이어 붙임.
// 이야기(quests.js mergeChapters)와 같은 규칙: 그 장까지 모두 ready: true일 때만 정말 열림(레벨 상한·가게).
// 아직이면 관리자 창에서만 만날 수 있게 임시 그림(preview.like)으로 바꾸고, 경험치·전리품·엽전을 뺌.

// 그림을 빌려 온 몬스터 정의(옆모습 폭도 키에 맞춰 빌림)
function previewMonster(def, list) {
  const like = list.find((m) => m.id === def.preview.like);
  return { ...def, folder: like.folder, tint: def.preview.tint, sideWidth: Math.round((like.sideWidth * def.height) / like.height), exp: 0, drops: [], coins: null, isPreview: true };
}

function previewWeapon(def, list) {
  const like = list.find((w) => w.id === def.preview.like);
  return { ...def, image: like.image, tipFromGrip: like.tipFromGrip, isPreview: true };
}

// 준비 중인 무예: 관리자 창에서만 배움(배우기 전에는 무예창·늙은 군관 목록에 없음 — MapScene.ownSkills), 아이콘 그림 대신 한자
const previewSkill = (sk) => ({ ...sk, image: null, isPreview: true });

// d: { monsters, weapons, items, economy, npcs, skills }(읽은 json 그대로, 직접 바꿈). chapters: data/story/chN.json 목록
export function mergePacks(d, packs, chapters) {
  let open = true;
  for (const c of chapters) {
    open = open && !!c.ready;
    const p = packs.find((x) => x.chapter === c.chapter);
    if (!p) continue;
    d.monsters.monsters.push(...p.monsters.map((m) => (open ? m : previewMonster(m, d.monsters.monsters))));
    d.weapons.weapons.push(...p.weapons.map((w) => (open ? w : previewWeapon(w, d.weapons.weapons))));
    // 준비 중인 물건은 아이콘 그림이 없으므로 글자(iconText), 칼은 빌린 칼의 아이콘
    d.items.items.push(...p.items.map((it) => {
      if (open) return it;
      const w = p.weapons.find((x) => x.id === it.id);
      const like = w && d.items.items.find((x) => x.id === w.preview.like);
      return { ...it, icon: like ? like.icon : '', isPreview: true };
    }));
    if (p.skills) {
      d.skills.skills.push(...p.skills.map((k) => (open ? k : previewSkill(k))));
      d.skills.treeRows.push(...p.treeRows);
    }
    if (!open) continue;
    d.economy.levels.expToNext.push(...p.levels);
    for (const [id, s] of Object.entries(p.shop || {})) {
      const n = d.npcs.npcs.find((x) => x.id === id);
      n.shop.buys.push(...s.buys);
      n.shop.sells.push(...s.sells);
    }
  }
}
