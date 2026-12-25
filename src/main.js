// 시작점: 데이터 파일을 읽고 Phaser 게임을 만듦.
import { mergeChapters } from './core/quests.js';
import { mergePacks } from './core/chapterPack.js';
import { MapScene } from './scenes/MapScene.js';
import { loadSave } from './save/localSave.js';
import { legendSeen, markLegendSeen, playLegend } from './ui/legend.js';
import { Joystick } from './ui/joystick.js';
import { MoveInput } from './ui/input.js';
import { SoundPlayer } from './audio/sound.js';
import { MusicPlayer } from './audio/music.js';
import { setSlotCount } from './core/skills.js';

async function fetchJson(url) {
  const res = await fetch(url, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${url} 을 불러오지 못했습니다 (${res.status})`);
  return res.json();
}

// 아이폰 사파리의 확대·당겨서 새로고침·두 손가락 제스처 막기
function lockPageGestures() {
  // 창(장비창·관리자·무예창·사람 창·정보창)은 손가락으로 위아래로 밀어 볼 수 있게 둠(docs/spec/feedback_1020.md 3)
  const SCROLLABLE = '#equip-panel, #admin-panel, #skill-panel, #npc-panel, #item-info';
  document.addEventListener('touchmove', (e) => {
    if (!(e.target.closest && e.target.closest(SCROLLABLE))) e.preventDefault();
  }, { passive: false });
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());
}

// 투명한 webp를 그릴 수 있는지(1×1 반투명 무손실 webp를 읽어 봄)
function supportsWebpAlpha() {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img.width === 1 && img.height === 1);
    img.onerror = () => resolve(false);
    img.src = 'data:image/webp;base64,UklGRhoAAABXRUJQVlA4TA0AAAAvAAAAEAcQERGIiP4HAA==';
  });
}

async function boot() {
  lockPageGestures();
  const loading = document.getElementById('loading');

  const [game, outfits, monsters, weapons, sounds, items, economy, skills, npcs, quests, recipes, fusion, musicCfg, legend, storyData] = await Promise.all([
    fetchJson('data/game.json'),
    fetchJson('data/outfits.json'),
    fetchJson('data/monsters.json'),
    fetchJson('data/weapons.json'),
    fetchJson('data/sounds.json'),
    fetchJson('data/items.json'),
    fetchJson('data/economy.json'),
    fetchJson('data/skills.json'),
    fetchJson('data/npcs.json'),
    fetchJson('data/quests.json'),
    fetchJson('data/recipes.json'),
    fetchJson('data/fusion.json'),
    fetchJson('data/music.json'),
    fetchJson('data/legend.json'),
    fetchJson('data/story.json'),
  ]);
  const chapters = await Promise.all([2, 3, 4, 5, 6, 7].map((n) => fetchJson(`data/story/ch${n}.json`))); // 2~7장(docs/spec/story.md 4)
  mergeChapters(quests, storyData, chapters);
  // 장마다의 싸움 자료(몬스터·칼·전리품·레벨 표). 장이 준비되기 전엔 관리자 창에서만 만남
  mergePacks({ monsters, weapons, items, economy, npcs, skills }, await Promise.all([2, 3].map((n) => fetchJson(`data/packs/ch${n}.json`))), chapters);
  setSlotCount(game.skillSlots); // 무예 칸 수
  // 머리 장비 위치(옷·자세별, 모자 종류와 무관)
  const headAnchors = await fetchJson(items.headAnchors);
  // 레벨업 붓글씨 글꼴을 미리 받아 둠(못 받으면 기본 글꼴로 그려짐)
  if (document.fonts && document.fonts.load) document.fonts.load(`30px ${economy.levelUpFx.font}`, '레벨 업!').catch(() => {});
  // 효과음: 첫 터치 때 켜짐 (아이폰 사파리)
  const sfx = new SoundPlayer(sounds);
  const music = new MusicPlayer(musicCfg, sfx);
  // 맵 파일은 한 번 받은 것을 다시 씀
  const mapCache = new Map();
  // 물건 조각 목록(objects)이 있으면 함께 받아 objectsData로 붙임(파일로 내보낼 때는 빠지게 숨은 값으로).
  // 조각 그림은 아틀라스 한 장: webp 투명을 못 그리는 기기면 같은 내용의 png로
  const webpAlpha = supportsWebpAlpha();
  const fetchMap = (id) => {
    if (!mapCache.has(id)) {
      mapCache.set(id, fetchJson(`data/maps/${id}.json`).then(async (json) => {
        if (typeof json.objects === 'string') {
          const data = await fetchJson(json.objects);
          const image = (await webpAlpha) || !data.imagePng ? data.image : data.imagePng;
          Object.defineProperty(json, 'objectsData', { value: { ...data, image }, enumerable: false });
        }
        return json;
      }));
    }
    return mapCache.get(id);
  };
  // 마지막으로 있던 맵에서 시작 (없거나 못 읽으면 startMap)
  const save = loadSave();
  let mapId = (save && save.map) || (legend.start && legend.start.map) || game.startMap;
  let mapJson;
  try {
    mapJson = await fetchMap(mapId);
  } catch {
    mapId = game.startMap;
    mapJson = await fetchMap(mapId);
  }

  // 화면 선명도: 기기 픽셀 비율만큼 캔버스를 키우되, 성능을 위해 maxPixelRatio로 제한
  const getPixelRatio = () => Math.min(window.devicePixelRatio || 1, game.maxPixelRatio);
  // 캔버스 크기 = 게임 칸(#game, 화면 전체 inset 0)의 실제 크기(docs/spec/feedback_1024.md 2).
  // 예전에는 visualViewport 크기를 썼는데, 아이폰 사파리 주소창이 나와 있으면 이 값이 화면보다 작아 아래에 검은 띠가 생겼음.
  // 소수 크기는 올림(1px 틈 없게). 맵은 노치 옆·홈 막대 아래까지, 단추·체력바만 안전 영역 안(style.css env(safe-area-inset-*)).
  const gameEl = document.getElementById('game');
  // 홈 화면 앱(standalone)이면 window.screen(아이폰은 돌려도 세로 기준 값)과도 견줘 더 큰 쪽(docs/spec/feedback_1031.md 1)
  const standalone = () => !!(navigator.standalone || (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches));
  const viewSize = () => {
    gameEl.style.width = '';
    gameEl.style.height = '';
    const b = gameEl.getBoundingClientRect();
    let w = b.width || window.innerWidth;
    let h = b.height || window.innerHeight;
    if (standalone() && window.screen && w >= h) {
      const sw = Math.max(screen.width, screen.height);
      const sh = Math.min(screen.width, screen.height);
      if (sw > w || sh > h) {
        w = Math.max(w, sw);
        h = Math.max(h, sh);
        gameEl.style.width = `${w}px`;
        gameEl.style.height = `${h}px`;
      }
    }
    return { w: Math.ceil(w), h: Math.ceil(h) };
  };
  // 관리자 창 설정 탭의 화면 크기 줄(원인 찾기용)
  window.seolhwaScreenInfo = () => {
    const vv = window.visualViewport;
    const g = gameEl.getBoundingClientRect();
    const cv = gameEl.querySelector('canvas');
    const c = cv ? cv.getBoundingClientRect() : { width: 0, height: 0 };
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';
    document.body.appendChild(probe);
    const ps = getComputedStyle(probe);
    const safe = [ps.paddingTop, ps.paddingRight, ps.paddingBottom, ps.paddingLeft].map((v) => Math.round(parseFloat(v) || 0)).join('·');
    probe.remove();
    const r = (n) => Math.round(n * 10) / 10;
    return `inner ${innerWidth}×${innerHeight} · vv ${vv ? `${r(vv.width)}×${r(vv.height)}(+${r(vv.offsetTop)})` : '-'} · #game ${r(g.width)}×${r(g.height)} · 캔버스 ${r(c.width)}×${r(c.height)} · screen ${screen.width}×${screen.height} · 안전 ${safe}(위·오른·아래·왼) · standalone ${standalone() ? '예' : '아니오'} · dpr ${devicePixelRatio}`;
  };

  const joystick = new Joystick({
    zone: document.getElementById('joystick-zone'),
    base: document.getElementById('joystick-base'),
    knob: document.getElementById('joystick-knob'),
    radius: game.joystick.radius,
  });
  const input = new MoveInput(joystick);

  const dpr = getPixelRatio();
  const { w, h } = viewSize();
  const phaserGame = new Phaser.Game({
    type: Phaser.WEBGL,
    parent: 'game',
    width: w * dpr,
    height: h * dpr,
    backgroundColor: '#1d1a14',
    scale: { mode: Phaser.Scale.NONE, zoom: 1 / dpr },
    render: {
      antialias: true,
      roundPixels: false,
      // 한 번에 묶어 그리는 그림 수(0 = Phaser 기본). 기울인 그림이 잘려 보이는 기기에서는 1로
      ...(game.maxTextures > 0 ? { maxTextures: game.maxTextures } : {}),
    },
    input: { activePointers: 4 }, // 조이스틱 + 공격 + 무예 + 하나 더(docs/spec/feedback_1020.md 7)
    banner: false,
  });

  let last = '';
  const resize = () => {
    const r = getPixelRatio();
    const s = viewSize();
    const key = `${s.w}x${s.h}@${r}`;
    if (key === last) return;
    last = key;
    phaserGame.scale.setZoom(1 / r);
    phaserGame.scale.resize(s.w * r, s.h * r);
    joystick.placeHome();
  };
  last = `${w}x${h}@${dpr}`;
  window.addEventListener('resize', resize);
  // 돌린 뒤 아이폰이 크기를 늦게 알려 줄 때가 있어 몇 번 더 잼
  window.addEventListener('orientationchange', () => [100, 300, 700].forEach((ms) => setTimeout(resize, ms)));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  // 게임 칸 크기가 바뀌면(주소창이 나오고 들어감, 홈 화면 앱 상태 막대) 바로
  if (window.ResizeObserver) new ResizeObserver(resize).observe(gameEl);

  // 개발 중 확인용 (브라우저 콘솔에서 seolhwa.game)
  window.seolhwa = { game: phaserGame };

  // 첫 화면 전설(docs/spec/story.md 2): 이 기기에서 처음 한 번, 성황당 「돌 얹기」로 다시.
  // 떠 있는 동안 게임은 멈춤(던전에서 저장한 사람이 맞지 않게). 주소에 ?nolegend를 붙이면 건너뜀(시험용)
  // 장 마무리(data/story.json endings)도 같은 화면을 씀: 바꿀 것만 넘김
  const showLegend = (ending = null, after = null) => {
    const scene = phaserGame.scene.getScene('map');
    scene.scene.pause();
    music.play(legend.music);
    playLegend({ ...legend, ...ending }, {
      onDone: () => {
        if (!ending) markLegendSeen();
        scene.scene.resume();
        music.setMap(scene.d.mapId);
        if (after) after(); // 이야기 읽기 창에서 열었으면 다시 멈춰 둠
      },
    });
  };
  let first = !legendSeen() && !new URLSearchParams(window.location.search).has('nolegend');

  phaserGame.scene.add('map', MapScene, true, {
    game,
    outfits,
    monsters,
    weapons,
    items,
    headAnchors,
    economy,
    skills,
    npcs,
    questsData: quests,
    storyData,
    chapters,
    recipes,
    fusion,
    sfx,
    music,
    mapId,
    mapJson,
    fetchMap,
    input,
    joystick,
    getPixelRatio,
    // 저장이 없으면 전설 끝에 나온 나무(성황당) 앞에서 시작
    arrive: !save && legend.start && legend.start.map === mapId ? legend.start : undefined,
    showLegend,
    onReady: () => {
      if (first) showLegend();
      first = false;
      loading.classList.add('hide');
    },
  });
}

boot().catch((err) => {
  console.error(err);
  const loading = document.getElementById('loading');
  loading.textContent = `오류: ${err.message}`;
});
