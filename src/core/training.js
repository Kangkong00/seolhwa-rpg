// 능력치 숙련(docs/spec/mastery_fusion.md "숙련 제안 v1")과 수련 나무(secrets.md 3) — 게임 규칙만. 값은 data/fusion.json training.
// 하는 일만큼 조금씩: 맞은 만큼 체력, 평타로 힘, 맞은 횟수로 방어, 걸은 거리로 걸음. 저장: training { hp, power, guard, walk, tree }(센 양)
import { gradeOf, masteryProgress } from './mastery.js';

export const TRAIN_KEYS = ['hp', 'power', 'guard', 'walk'];

const gcfg = (cfg, k) => ({ maxGrade: cfg.maxGrade, perGrade: cfg.stats[k].perGrade });

export function normalizeTraining(saved) {
  const out = {};
  for (const k of [...TRAIN_KEYS, 'tree']) {
    const v = saved && saved[k];
    out[k] = Number.isFinite(v) && v > 0 ? v : 0;
  }
  return out;
}

export function trainGrade(t, k, cfg) {
  return gradeOf(t[k], gcfg(cfg, k));
}

export function trainProgress(t, k, cfg) {
  return masteryProgress(t[k], gcfg(cfg, k));
}

// 센 양을 더함. 반환: 오른 등급(안 올랐으면 0)
export function addTraining(t, k, n, cfg) {
  if (!(n > 0) || !Number.isFinite(n)) return 0;
  const before = trainGrade(t, k, cfg);
  t[k] += n;
  const after = trainGrade(t, k, cfg);
  return after > before ? after : 0;
}

// 수련 나무: 한 번 휘두를 때마다. 반환: 이번에 넘은 단계 번호(1부터) 또는 0
export function addTreeSwing(t, cfg) {
  t.tree += 1;
  return cfg.tree.steps.findIndex((s) => s.count === t.tree) + 1;
}

export function treeAttack(t, cfg) {
  return cfg.tree.steps.reduce((a, s) => (t.tree >= s.count ? s.attack : a), 0);
}

// 능력치 덤: 패시브 합(passiveSum)에 더할 값
export function trainingBonus(t, cfg) {
  const up = (k) => (trainGrade(t, k, cfg) - 1) * cfg.stats[k].perUp;
  return { maxHpMul: up('hp'), attackMul: up('power'), damageCut: up('guard'), speed: up('walk'), attackFlat: treeAttack(t, cfg) };
}
