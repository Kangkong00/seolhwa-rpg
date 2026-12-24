// 합친 무예가 몬스터를 맞힐 때(docs/spec/fusion_design.md 1-2): 부의 기운 그림을 겹치고, 덧효과·덧붙임을 적용.
// scene.fuseCast = { sk, seen(이번에 맞힌 몬스터), art, tails, healed } — useSkill이 만들고 다음 무예까지 남음(늦게 터지는 무예도 셈)
import { artCrescent, artWindCrescent, artLightning, artEarthBurst, artStarBurst, artTiger, artHeal, artShockRing } from './skillArt.js';

const REVERSE = { up: 'down', down: 'up', left: 'right', right: 'left' };

export function energyArt(scene, energy, x, y, dir) {
  const A = scene.d.game.fxImages.art;
  switch (energy) {
    case 'blade': return artCrescent(scene, x, y - 14, dir, 60);
    case 'wind': {
      const img = artWindCrescent(scene, x, y - 14, dir, 54);
      if (img) scene.tweens.add({ targets: img, alpha: 0, scale: img.scaleX * 1.5, duration: 280, onComplete: () => img.destroy() });
      return img;
    }
    case 'thunder': return artLightning(scene, x, y, A.lightning * 0.7);
    case 'earth': return artEarthBurst(scene, x, y, 60, { holdMs: 200, fadeMs: 250 });
    case 'star': return artStarBurst(scene, x, y - 14, 60, 0.4, 1.2, 320);
    case 'tiger': return artTiger(scene, x, y, dir, 70, 24);
    case 'breath': return artHeal(scene, () => ({ x, y }), 60);
    default: return artShockRing(scene, x, y, 60);
  }
}

// 맞히기 전: 회심·멈칫·밀치기를 더한 값
export function fuseHitMods(scene, o) {
  const c = scene.fuseCast;
  if (!c || o.kind !== 'skill' || o.echo) return null;
  const f = scene.d.fusion.skill;
  const e = f.effects;
  const { sk } = c;
  return {
    crit: (sk.effect === 'crit' ? e.crit.chance : 0) + (sk.perks.includes('crit') ? f.perk.crit : 0),
    stunMs: sk.effect === 'stun' ? e.stun.ms : 0,
    knock: sk.effect === 'push' ? e.push.px : 0,
  };
}

// 맞힌 뒤. damage = impactHit에 들어온 데미지(패시브 배율 앞)
export function fuseAfterHit(scene, m, dir, damage, result) {
  const c = scene.fuseCast;
  const f = scene.d.fusion.skill;
  const e = f.effects;
  const { sk } = c;
  const first = !c.seen.has(m.id);
  c.seen.add(m.id);
  if (first && c.art < f.artPerCast) {
    c.art++;
    energyArt(scene, sk.fuse.energy, m.x, m.y, dir);
  }
  if (sk.effect === 'pull' && !result.killed && Math.hypot(m.x - scene.pos.x, m.y - scene.pos.y) > 24) {
    m.knockDir = REVERSE[scene.dirTo(m)];
    m.knockLeft = m.superArmor ? 4 : e.pull.px;
  }
  if (sk.effect === 'heal' && !c.healed) {
    c.healed = true;
    scene.healPlayer(scene.player.maxHp * e.heal.ratio);
  }
  if (sk.effect === 'guard') scene.fuseGuardMs = e.guard.ms;
  if (sk.perks.includes('drain')) scene.healPlayer(result.damage * f.perk.drain, true);
  const near = (r, ok) => scene.monstersInCircle(m.x, m.y, r).find((x) => x !== m && x.hp > 0 && ok(x));
  const extra = (t, mul) => scene.impactHit(t, scene.dirTo(t), damage * mul, { kind: 'skill', knockbackPx: 0, quiet: true, echo: true });
  // 꿰뚫음: 뒤에 선 한 마리까지
  if (sk.effect === 'pierce' && first) {
    const d = Math.hypot(m.x - scene.pos.x, m.y - scene.pos.y);
    const t = near(e.pierce.range, (x) => !c.seen.has(x.id) && Math.hypot(x.x - scene.pos.x, x.y - scene.pos.y) > d);
    if (t) extra(t, e.pierce.mul);
  }
  if (sk.perks.includes('tail') && c.tails < f.perk.tailMax) {
    const t = near(f.perk.tailRange, () => true);
    if (t) {
      c.tails++;
      energyArt(scene, 'thunder', t.x, t.y, dir);
      extra(t, f.perk.tail);
    }
  }
  if (sk.echo && first && !result.killed) {
    const map = scene.map;
    scene.time.delayedCall(f.perk.echoMs, () => {
      if (scene.map === map && m.hp > 0 && scene.spawner.monsters.includes(m) && !scene.dead) extra(m, sk.echo);
    });
  }
}
