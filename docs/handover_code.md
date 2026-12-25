# Claude Code 인수인계서 (2026-10-15)

새 Claude Code 대화를 시작하면 `CLAUDE.md` → 이 파일 → 작업할 주제의 `docs/spec/*.md` 순서로 읽습니다. 기획 쪽 인수인계는 `docs/handover_planning.md`.

## 1. 일하는 방식 (강콩과 약속한 것)

- **존댓말·결론부터**, 확인 못 한 것은 "확인 필요", 추측은 추측이라고. 쉬운 말로, 답변 끝에 이어서 물어볼 질문 **하나만**.
- 요청 형식: 강콩이 "`docs/spec/xxx.md`를 읽고 1~N번 반영"처럼 보냄. 그 문서가 규격이고, **값은 문서대로**, 문서에 없는 값은 임시로 정하고 답변에 "제가 정한 것(확인 필요)"로 따로 알림.
- 문서 제안이 실제로 안 맞으면(예: 입구가 문 통로라 지나가면 빨려 들어감) 고치고 이유를 알림. 기각된 안은 다시 제안하지 않음(계획서).
- **끝나면**: 해당 `docs/spec/*.md`에 "반영됨" 절을 덧붙이고, `CLAUDE.md` "지금 단계"의 해당 줄에 체크. CLAUDE.md는 **필요한 줄만 고침**(통째로 다시 쓰다 뒷부분이 잘린 사고가 있었음 — Python으로 고칠 땐 `s[:i] + 새것 + s[j:]` 꼴로 뒤를 꼭 붙임).
- 그림·`tools/art/`·`assets/`는 기획 쪽 몫. 코드는 그림을 고치지 않음(물들이기 같은 임시 처리는 코드에서).

## 2. 저장소·배포·커밋

- 저장소 `Kangkong00/seolhwa-rpg`, 브랜치 **main에 바로 올림**(PR 안 씀), GitHub Pages가 자동 배포 → https://kangkong00.github.io/seolhwa-rpg/ (1~2분).
- 기획 쪽도 main에 올리므로 **작업 시작 전 `git pull origin main`, 올리기 전 `git pull --rebase origin main`**.
- 커밋은 작은 단위, 한국어 메시지. 끝에 세션이 알려 주는 attribution 줄(Co-Authored-By / Claude-Session)을 붙임. 커밋 메시지·코드에 모델 이름을 쓰지 않음.

## 3. 코드 지도

- `index.html`(DOM 단추·창 자리) + `lib/phaser.min.js`(Phaser 4.2.1, 저장소에 포함) + `src/main.js`(데이터 파일을 모두 읽고 `MapScene` 시작, 맵 JSON + 물건 조각 목록 받기, webp 투명 검사).
- `src/core/` — **화면과 무관한 규칙**(나중에 서버로): `grid`·`movement`(격자·이동), `mapData`, `monsters`(돌아다니기·반격·쥐왕 돌진·생김), `combat`(맞히기·맞히기 도움 `aimAssist`), `progress`(경험치·레벨·최대 체력·레벨 데미지), `stats`(공격력·방어력·걸음·레벨 제한), `equipment`(장비·가방 겹침·엽전·한 번 주는 선물), `loot`(드랍·바닥 물건, 시험 배율 `killRewards`), `shop`, `skills`(배우기·재사용 시간), `quests`, `money`(푼·전·냥 표시).
- `src/scenes/MapScene.js` — 한 장면이 모든 맵을 맡음(맵을 옮기면 `scene.restart`, 이어지는 상태는 `this.d`에). 큼(약 1300줄): 겉모습(옷+두건 합성·무기), 공격·무예·휘두르기, 쓰러뜨림·경험치·드랍, NPC·가게·정보창 연결, 귀환, 맵 이동(`travel`, 잠긴 출구 `unlockOnKill`), 저장, 매 프레임 `update`.
- 그리기: `PlayerView`(몸·무기·손 덮개·빛남), `characterFrames`(그림 불러와 줄이기·외곽선·다리 반전·두건 합성), `weaponPose`(3D 칼 방향), `weaponFx`(궤적·먹 튐), `MonsterView`(물들임·돌진 예고·밀려나 보이기), `NpcView`, `dropView`(바닥 전리품), `mapObjects`(앞뒤 가림 조각·가려짐 윤곽 — 지금 꺼 둠), `levelUpFx`, `skillFx`(무예 연출), `progressFx`(빛 고리·빛기둥·반짝이 그림), `damageText`, `pickupFeed`, `portalFx`, `npcMenu`(사람 창 내용), `itemInfoView`(정보창 내용).
- 타격·무예(10-18): 모든 맞힘은 `MapScene.impactHit`(회심·섬광·베인 자국·쓰러뜨림), 무예 동작은 `src/scenes/skillKinds.js`(kind별, 오래 걸리는 것은 `scene.setAct`), 연출 그림은 `skillFx.js`·`impactFx.js`, 무예 칸·무예창은 `src/ui/skillButtons.js`·`skillPanel.js`.
- 시험 함정: 느리게 돌려 찍으려면 `s.sys.sceneUpdate`를 감싸야 함(`s.update`를 바꾸면 안 먹음) + `s.tweens.timeScale`·`s.time.timeScale`.
- 구간 3(10-18): 우두머리 꼬리·성남은 `src/core/monsters.js`(`def.tail`·`def.enrage`·`biteWindupMs`), 꿈틀·예고 그림은 `MonsterView`. 팔찌 능력치는 `stats.totalStats`(maxHp·healMul·critChance·attack·cooldownMul) → `MapScene.maxHpNow`·`levelDamage`·`healPlayer`·`impactHit`·`useSkill`. 오가는 이름표는 `NpcView.update`.
- 시험 함정: 마을처럼 몬스터 구역이 없는 맵에서 시험용 몬스터를 세우려면 구역을 하나 넣어 줘야 함(`spawner.spawn`이 구역을 씀). 무예창이 열려 있으면 바깥 어두운 곳이 위쪽 단추를 덮음(닫기·바깥 누르기로 닫음).
- 구간 4~9(10-19): 몬스터 특기는 `def.moves`(sweep·charge·summon·clones·shoot·roar) — 규칙 `core/monsters.js`(`updateMove`·`actMove`, 여우불은 `spawner.shots`, 부른 것·분신은 `extra`로 구역 마릿수에서 뺌), 그림 `MonsterView.moveFx`. 우두머리는 `superArmor`(맞아도 멈칫 없음). 무기 연출은 `impactFx.weaponHitFx`·`trailParticle`, 칼끝은 `SwingTrail.pointAt`.
- 시험 함정: 몬스터를 멈추려고 `spawner.update`를 바꾸면 `{ born, bites, gone }`을 돌려줘야 함. 입구 `fx`의 x·y는 왼쪽 위 기준(가운데 아님).
- 10-20 피드백: 무예 공통 연출은 `src/scenes/skillCommonFx.js`(`scene.skillFx`, `useSkill`에서 `start`, 매 프레임 `update`, 맞힘 `hit`·`shards`·`edgeFlash`), 값은 `skills.json` `fxCommon`. 화면에 붙는 그림은 카메라 확대(= 픽셀 배율)를 고려해 `skillFx.view()` 좌표로. 패시브는 `stats.passiveSum` → `totalStats`(`MapScene.passive()`가 배운 수로 캐시), 버프·저절로 차는 체력은 `MapScene.updateRecovery`. 버리기는 `MapScene.dropFromBag` + `GroundDrops.drop`(`held`). 단추 누름은 `src/ui/press.js`(`onPress`·`vibrate`).
- 시험 함정(10-20): CDP 멀티터치에서 한 손가락만 떼려면 `touchEnd`에 **뗄 손가락**만 넣음(남는 손가락을 넣으면 그게 떼어짐). 무예 목록을 돌 때 패시브(`type: 'passive'`)는 빼야 함.
- `src/ui/adminPanel.js` — 관리자 창(나·물건·맵·설정, `docs/spec/admin_mode.md`). 안 죽기·한 방은 `this.d.admin`(저장 안 함), 저장 지우기 중엔 `this.d.noSave`.
- `src/ui/` — DOM 화면: 조이스틱(왼쪽에 선 NPC를 누르면 `tapHandler`), 공격·무예 단추, `hud`(소리·귀환·가방·격자), 장비창·가방, 사람 창, 정보창, 왼쪽 위 상태, 알림, `josa`(조사 고르기).
- `src/save/localSave.js` — 자동 저장(localStorage `seolhwa-rpg:save:v1`). 저장 내용: 맵·위치·장비/가방/엽전/선물·레벨·배운 무예·의뢰. 체력·재사용 시간은 저장 안 함.
- `src/audio/sound.js` — 효과음은 파일 없이 Web Audio로 만든 소리(`data/sounds.json`에 파일 경로를 넣으면 파일 사용). 아이폰 무음 모드 대응 포함.
- `data/` — **모든 수치**(코드 수정 없이 조정): `game.json`(카메라·주인공·공격·맞히기 도움·숫자·귀환·외곽선…), `items.json`, `weapons.json`(무기·쥐는 점·휘두르기·궤적), `monsters.json`, `skills.json`, `npcs.json`, `quests.json`, `economy.json`(레벨 표·바닥 물건·글자·레벨업 연출), `outfits.json`, `sounds.json`, `maps/*.json`(격자·입구·몬스터 구역).

## 4. 꼭 지킬 것 (코드)

- 카메라 1.0배, 발밑 그림자(서는 모든 것), `src/core`는 화면 코드 참조 금지, 수치는 `data/`.
- 깊이(앞뒤): 서는 것은 깊이 = 발 y, 물건 조각은 깊이 = `baseY`, 그림자는 -0.9(땅 위), 글자 연출 1e6.
- 옷 6종 모두 무기 자세가 있음(10-18). 그림이 빠진 옷이 생기면 `canSwing` false로 주먹(안전장치).

## 5. 시험하는 법 (Playwright, 저장소의 `tools/test/`)

- 서버: `python3 -m http.server 8123`(백그라운드). 크롬은 `/opt/node22/lib/node_modules/playwright` + swiftshader.
- `node tools/test/smoke.mjs <출력폴더> [맵] [레벨]` — 저장을 심어 열고, 오류가 없는지·화면을 찍음. 다른 시험은 이걸 고쳐 씀.
- 함정(실제로 겪음):
  - **저장 심기는 `addInitScript`로**(첫 로드 때 한 번만). 페이지에서 `localStorage`를 바꾸고 새로고침하면 게임이 닫힐 때 자동 저장해서 덮어씀.
  - 헤드리스는 느리고 게임은 한 프레임 시간을 50ms로 자르므로 **게임 시간이 실제 시간보다 느림** → 기다리는 시간을 넉넉히, 또는 `scene.updateSpin(50)`처럼 직접 돌려 숫자를 확인.
  - 몬스터가 돌아다녀 맞히기 시험이 흔들림 → `s.spawner.update = () => ({ born: [], bites: [] })`로 멈춤.
  - 카메라가 맵 끝에서 멈추므로 주인공은 화면 가운데가 아닐 수 있음 → `cameras.main.worldView`로 화면 좌표를 계산해 찍음.
  - 개발용 전역 `window.seolhwa.game` → `seolhwa.game.scene.getScene('map')`.
- 아이폰 확인은 강콩이 함. 그래서 "확인 필요"를 분명히 남김.

## 6. 남은 일·알려진 문제

**2026-10-23 정리(컨텍스트 정리 전)** — 한 일: 10-20 피드백 11·10-21 무예 칸 8·빛 번짐 끔·어두워지는 범위·10-22 피드백 1~10(무예 배율·맵 검사·막힘 상자·효과 그림 12·숫자 ×10·방어력 비율식·회복 글자 모으기·chaos 시험)·아이템 고치기·10-23 피드백 1~5(격자 편집 짝짓기·입구 검사·몬스터 바닥 시험·쥐는 점 시험·휘두르기 `swing.keys`) 모두 main에 반영·푸시. 남은 일: ①② `feedback_1023.md` 6 숫자패드·7 방물장수 — 10-23 밤 반영됨, `feedback_1024.md` 1~4 — 10-24 반영됨(숙련 다음 단계 = 무예 합성, `skillsEverLearned`로 트리 검사) ③ 합성(`fusion_design.md`)·숙련은 강콩 확인 전이라 코드 안 함 ④ 손때 보류 ⑤ 모든 반영은 강콩 아이폰 확인 필요 ⑥ 방물장수 옆모습(Flow 대기)이 오면 걷기 두 장 번갈아.

- 새 무기 3종·대장장이: 10-16 반영됨(`feedback_1015.md` "반영됨 (2026-10-16)"). 가게 `sells`에 `price`가 없으면 `items.json` `shopPrice`(엽전 + 재료)로 팖. 쥐왕이 새 무기를 떨어뜨릴지는 강콩 답 기다림.
- 옷 2~6 무기 자세: 미룸.
- 우물 바로 뒤(690,368)에서 아랫몸이 베이지색 네모에 가려짐 — 우물 조각이 흙바닥까지 품고 있음(그림 문제, 기획 쪽에 알림, `docs/spec/maps.md` v2).
- 가려짐 윤곽(`occlusionGhost`)은 꺼 둠. 켜면 동작은 함(시험 완료).
- 새 굴 3개 격자는 초안 — 어긋난 곳은 게임 안 격자 편집(G)으로 고친 파일을 받아 교체.
- 족제비굴 입구를 문서 제안(나무 문 통로)에서 닭장 마당 안쪽으로 옮김 — 강콩 확인 필요.
- 예전 데미지 숫자가 아이폰에서 안 보였던 까닭은 못 찾음(크기를 키움, 확인 필요).
- 레벨 15·몬스터·경험치·가격 등 수치는 모두 임시값.

## 7. 최근 흐름 (무엇을 언제 했나 — 자세한 건 각 spec의 "반영됨")

- 10-10~11: 시제품(걷기·격자·지붕 가림)·들쥐굴 1층·싸움·목검 휘두르기·궤적·소리.
- 10-11~12: 장비창·두건·초보 구간(경험치·드랍·가게·무예·의뢰)·맞히기 도움·레벨업 연출·앞뒤 가림 v1/v2·2차 다듬기·레벨 15.
- 10-14~15: 새 그림체 값, 굴 들쥐·쥐왕·족제비·새 맵 3·마을 사람 그림·성황당, 10-15 피드백(무예 연출·숫자·귀환·정보창·능력치·새 무기 데이터).
- 10-20: 피드백 11가지(정밀 격자 4px·몬스터 걷기·관리자 창·무예 공통 연출·숨 고르기·단추·패시브 9·타격·버리기·몬스터 수).
- 10-21: 무예 칸 8개(`setSlotCount`, `game.json skillSlots`), 공격 단추 78, 마을 가림 v4(파일만), 경험치 글자(`MapScene.showExpGain`, `game.json expText`)·막대 %(`statusPanel.flashExp`), 무기 `job`.
- 10-21 밤: 아이폰 평타 검은 화면 → 빛 번짐 기본 끔·무예 중에만(`skillCommonFx.setBloom`·`isAppleWebkit`), 관리자 칸 채우기·무예 기다림 없음. 함정: 이 환경엔 Playwright webkit이 없음(아이폰 화면 문제는 강콩 확인).
- 10-22: 무예 배율·트리(`skillPanel`, `canLearn` tree), 맵 검사 `tools/test/mapcheck.mjs`(--fix), 벽 위 몬스터 `tools/test/monsterwalls.mjs`·막힘 상자(`monsters.json bodyBox`·`sideWidth` ← `tools/data/monster_side_width.py`), 무예 데미지 `tools/test/skilldmg.mjs`, 효과 그림 `fxSprite`, 숫자 ×10·`defenseK`·`formatNum`. 맵·몬스터 그림을 바꾸면 mapcheck·monster_side_width·monsterwalls를 다시 돌림.
- 10-22 밤: 회복 숫자 모아 띄우기(`flushHeal`·`showHeal` follow), 개발용 감시 `devWatch.js`, 무작위 시험 `tools/test/chaos.mjs`. 함정: `scene.restart`는 같은 장면 객체 — 맵을 옮길 때 남으면 안 되는 필드는 `create`에서 비울 것(기세·hot·rootMs·shotG 등).
- 10-22 밤: 아이템 고치기 — 쓰는 물건 규칙 `src/core/consumables.js`(기다림 묶음·술·산삼), 상태 `this.d.useState`, 저장 `sansamEaten`·`secretsFound`, 시험 `tools/test/items.mjs`·`itemsplay.mjs`. 숨은 것은 `secret: true`(가게·도움말에서 뺌, 관리자에는 보임).
- 10-23: 격자 편집 `{ base: gridHash(blocked), rows }`(옛 편집은 지우고 알림), 관리자 '이 기기 격자 편집 모두 지우기', mapcheck 입구 안 검사, chaos 몬스터 바닥 검사·맵 정해 돌리기, 무기 쥐는 점 `python3 tools/test/weapongrip.py`. 맵 격자를 바꾸면 mapcheck·monsterwalls, 무기 그림이 오면 weapongrip.
- 10-23 저녁: 휘두르기 `swing.timing` keys(자세가 칼 각도를 이끎, `weaponPose.swingPose`)·ease(예전), 관리자 설정에서 바꿈, 시험 `tools/test/swingsync.mjs`(옷 6 × 방향 3). 휘두르기 값을 바꾸면 swingsync·skilldmg.
- 10-23 밤: 숫자패드 배치 `src/ui/actionPad.js`(`game.json` `actionPad`, 관리자 「단추 배치」), 무예 9칸, 숫자패드 키, 시험 `tools/test/actionpad.mjs`(겹침·멀티터치·초 글자·키·방물장수). 방물장수 `wander` 끔(옆모습 오면 다시). 단추 자리를 바꾸면 actionpad.
- 10-24: 지축 가르기 금은 누운 채 뻗음·그림은 솟음(`artEarthBurst`, `groundCrack(len)`, `noTrail`), 시험 `earthsplit.mjs`(docs/fx_check 찍기). 캔버스 = `#game` 크기(`main.js` ResizeObserver), 시험 `screenfill.mjs`. 숫자패드 40·3·6·46, 글자 `--pad-*`. **무예 숙련** `src/core/mastery.js`·`skills.json mastery`·`monsters.json tier`, MapScene `masteryCast`·`noteMastery`·`skillCooldownMul`, 무예창 막대, 관리자 숙련, 저장 `skillMastery`·`skillsEverLearned`, 시험 `mastery.mjs`·`masteryplay.mjs`. 무예 값을 바꾸면 mastery·masteryplay·skilldmg, 단추 자리를 바꾸면 actionpad, 화면 크기 코드를 바꾸면 screenfill.
- 10-31: 화면 높이 `100lvh`·홈 화면 앱 screen 견주기(`main.js` `viewSize`), 관리자 설정 화면 크기 줄(`window.seolhwaScreenInfo`). 무예창 칸 3×3 = 화면 숫자패드(`SkillButtons.setPlacing`·길게 누르기 `onLongPress` → `SkillPanel.showSlot`, 뗀 자리 click 삼킴 `swallowNextClick`). 숙련 이름 `names`·`nameRank`·`masteryName`(MapScene `skillDisplayName`·`skillRank`), 테두리 `rank-silver/gold`. 시험 `skillslots.mjs`. **남은 일**: `feedback_1031.md` 4 숙련 단계별 연출(아직 안 함), 아이폰 검은 띠 원인 확정(강콩이 관리자 화면 크기 줄을 보내면). 헤드리스 함정: CDP 터치는 무예 처리 시간만큼 뗌이 늦어 길게 누르기로 잡힘 → 탭 시험은 `skillButtons.longMs = 1e9`.
- 10-31 저녁: 숙련 단계별 연출 — `mastery.fxStage`·`tierColors`·`applyTierColors`, MapScene `useSkill`이 `skillFx.prepare(style)`(무예 전에), `fxSprite`가 style로 꾸밈 크기·물들임(`fixed: true`는 범위 그림), 공통 층 `beam`·`finale`(fx_t3_*·빛살)·`stageShake`·`objBudget`. 시험 `fxtiers.mjs`(찍기 docs/fx_tiers). 함정: 연속으로 무예를 쓰면 앞 연출 잔여물이 물체 수에 섞임 → 알갱이 0까지 기다린 뒤 잼. **남은 일**: Flow 140~142 `fx_t3_*.png` 13장이 오면 확인만(코드 그대로).
- 11-10: 가려지면 비쳐 보이기 `OcclusionFade`(`mapObjects.js`, `game.json occlusionFade`), 휘두르기 끝 동작 `this.settle`·`updateSettle`(swing과 따로라 공격 속도 그대로)·칼 잔상 `weaponSmear`·발밑 먼지 `strikeDust`·궤적 빛 겹(`weapons.json swing.settle/smear/dust`, `trail.glowAlpha`), `SwingTrail`은 장면 shutdown에서 스스로 지움(텍스처 누수). 조각을 세로 띠로 더 나누는 것은 해 봤으나 효과 없어 버림. (그때 남은 일 둘은 12-24에 함)
- 12-24: 무예창 = 가지 × 레벨 행 표(`skills.json treeRows`, 선은 `SkillPanel.drawLinks` SVG), 시험 `skilltree.mjs`. 맵 옮길 때 옷 그림 재사용(`refreshLook`의 `lookKey`), 시험 `travelspeed.mjs`. **남은 일**: 확정된 코드 일은 없음. 강콩 확인을 기다리는 것 = 조합·특수 무기(`feedback_1104.md` 3), 무예·무기 합성(`fusion_design.md`). 그림을 기다리는 것 = 약·술 아이콘 6, `fx_t3_*` 13, 방물장수 옆모습.
- 12-24 저녁: 궤적 물감(`recipes.json paints`, `core/paint.js`, `equip.weaponPaint`·가방 칸 `paint`, `MapScene.weaponDef`는 물감을 바르면 `paintedWeapon` 사본), 시험 `paint.mjs`·`paintplay.mjs`. 마을 사람 그림 한꺼번에 받기. 조합 가운데 3-1만 확정·반영, **나머지(3-2 약·음식, 3-3 다듬기, 숨은 조합, 4 특수 무기)와 합성은 아직 강콩 확인 전**. 함정: 시험을 넷 넘게 동시에 돌리면 느려져 글자 수 경고·늦은 NPC로 잘못 걸림(둘셋씩).
- 12-24 밤: 약·음식 만들기(`recipes.json crafts`, `core/craft.js`), 먹은 덤 `useState.effects`(`consumables.withEffects`가 `stats()`에 더함), 상태 표시 `StatusPanel.setBuffs`(체력창 아래), 시험 `craft.mjs`·`craftplay.mjs`. 조합 남은 것: 3-3 다듬기, 3-4 숨은 조합(강콩이 고름), 4 특수 무기(그림 필요) — 모두 강콩 확인 전.
- 12-24 밤 2: 다듬기(`core/refine.js`, `recipes.json refine`), 장비에 붙는 것은 `equipment.js`의 표시(mark) `{ paint, plus }`로 묶음(새로 붙일 것이 생기면 여기에), `totalStats` 마지막 인자 `refined`. 시험 `refine.mjs`·`refineplay.mjs`. **남은 일**: 확정된 코드 일 없음. 강콩 결정 대기 = 다듬기 효과 크기, 3-4 숨은 조합 고르기, 4 특수 무기(Flow 칼 그림 필요), 합성(`fusion_design.md`).
- 2026-12-24: 다듬기 15%, 숨은 조합(`core/craft.js tryMix`, 창 「섞어 보기」), 무예 합성(`core/fusion.js` — 합친 무예 정의는 저장하지 않고 일지 `fusions`에서 매번 다시 만듦, `MapScene.refreshFused`로 갱신, 보통 무예는 `d.skills.skills`·가진 것 모두는 `this.skills`), 무기 새김(`core/engrave.js`, 표시 mark에 `runes` 추가, 능력치는 `this.statWeapons`), 기운 맞춤(`this.resonance`), 능력치 숙련·수련 나무(`core/training.js`, `passive()`에 더해짐 — 바뀌면 `d.passiveCache = null`). 시험: mixplay·fusion·fuseplay·engrave·engraveplay·training.
- **2026-12-24 걷는 길·배경음악**: 격자는 `tools/data/walkfix_1224.py`(다각형)로 고치고 `walkpaths.mjs`·`mapcheck.mjs`·`walkview.py`로 확인(맵 그림이 바뀌면 셋 다 다시). 배경음악은 `data/music.json` + `src/audio/musicSynth.js`(순수 계산, 브라우저 OfflineAudioContext는 곡당 14초라 쓰지 않음), 시험 `music.mjs`.
- **2026-12-24 첫 화면 전설**: 게임 이름 「서낭길의 전설」. `src/ui/legend.js`·`data/legend.json`·`docs/spec/story.md`. `main.js showLegend`가 장면을 멈추고 띄움(처음 한 번, 성황당 「돌 얹기」). **시험은 주소에 `?nolegend`**(없으면 전설이 화면을 덮어 누르기가 안 됨), 전설 시험은 `legend.mjs`. 글을 바꾸면 `tools/data/legend_font.py`. 
- **2026-12-24 1장 이야기**: `core/quests.js`(requires·kill·countKill), `scenes/story.js`(할 일·느낌표·단서 글·서낭나무 빛), 글은 `data/quests.json`·`data/story.json`. 의뢰는 이제 `npcs.json`이 아니라 의뢰의 `giver`로 찾음. 시험 `story.mjs`. **남은 일**: 2장 강나루는 맵·몬스터 그림이 필요(기획 쪽), 관리자 「지금 할 일 이루기」로 이야기만 빨리 볼 수 있음.
- **2026-12-24 2장 준비**: 설계 초안 `docs/spec/chapter2_river.md`, Flow 151~172 `docs/prompts_2026-12-24_chapter2.md`. 강콩 확인과 그림을 기다림. 그림이 오면 초안의 "Claude Code가 할 일" 순서로.
- **2026-12-25 2~7장 이야기**: 글은 `data/story/ch2~7.json`, `core/quests.js mergeChapters`가 `ready: true`인 장만 이어 붙임(지금은 모두 false). 읽기 창 `ui/storyReader.js`, 시험 `storychapters.mjs`. **남은 일**: 장마다 맵 7·몬스터 6·사람 그림, 레벨 표 40 이후, 3~7장 Flow 프롬프트는 만들어 둠(173~282, `tools/data/prompts_chapters.py`), 첫 길지기 싸움 연출. 재검수로 정한 이야기 규칙은 `story.md` 4 "지킬 규칙". 2장 배경음악 4곡은 `music.json`에 있음(맵만 오면 됨).
- **2026-12-25 2장 싸움·3~7장 음악**: 장마다의 싸움 자료 `data/packs/chN.json` + `core/chapterPack.js`(장이 `ready`가 아니면 임시 그림·보상 없음, `isPreview`), 새 특기 vanish·guard·strafe·pillar(`monsters.js` `HOLD`·`stopMove`, `m.hidden`·`m.guard`, `spawner.pillars`), 연출 `impactFx.js waterBurst`·`WATER`, 관리자 「미리 싸워 보기」(`MapScene.spawnPreview`), 시험 `packplay.mjs`. 음악은 `tools/data/music_ch3_7.py`. **남은 일**: 3~7장 싸움 자료(ch3~7.json), 새 장을 더하면 `main.js`의 packs 목록에도 넣기.
- **2026-12-25 레벨 42~50 무예·3장 싸움**: 무예는 `data/packs/ch2.json` `skills` + `scenes/skillGrand.js`(시험 `grandskills.mjs`), 3장은 `data/packs/ch3.json`·`docs/spec/chapter3_market.md`(시험 `packplay.mjs 3`). 배운 무예 목록을 직접 바꾼 뒤에는 `s.skills = s.ownSkills()`를 불러야 함.
- **2026-12-25 출시 평가**: `docs/release_review_2026-12-25.md`. 공개 시험판 전에 할 일 1순위는 저장 파일 내보내기·불러오기(아직 없음).
