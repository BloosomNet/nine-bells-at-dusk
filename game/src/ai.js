// ai.js — the Warden: readable on purpose. Its intent banner is computed
// from the same plan it then executes, so the player can counter it.

import { cardById } from './cards.js';
import { attackOf, canPlay, effectiveCost } from './rules.js';

const LANE_NAME = ['left', 'middle', 'right'];

// What the Warden is about to do, in one honest sentence.
export function wardenIntent(state) {
  const w = state.warden;
  const p = state.player;
  const energyNext = Math.min(8, 3 + state.round + state.wardenLevel - 1);
  const affordable = w.hand.map(cardById).filter((c) => c.cost <= energyNext + 1);

  const removal = affordable.find((c) => c.spell?.damage &&
    p.lanes.some((x) => x && x.hp <= c.spell.damage && attackOf(p, x) >= 3));
  if (removal) {
    const lane = p.lanes.findIndex((x) => x && x.hp <= removal.spell.damage && attackOf(p, x) >= 3);
    return { icon: 'moon', text: `Intent: silence your ${p.lanes[lane].card.name} in the ${LANE_NAME[lane]} lane.`, kind: 'removal' };
  }
  const sweeper = affordable.find((c) => c.spell?.damageAll);
  if (sweeper && p.lanes.filter(Boolean).length >= 2)
    return { icon: 'moon', text: 'Intent: Moonfall — every creature you field will take 3.', kind: 'sweep' };

  const faceDamage = w.lanes.reduce((sum, c, i) => {
    if (!c) return sum;
    const blocked = p.lanes[i] || p.lanes.some((x) => x && x.card.kw.includes('guard'));
    return sum + (blocked ? 0 : attackOf(w, c));
  }, 0);
  if (faceDamage >= p.life)
    return { icon: 'bell', text: `Intent: strike for ${faceDamage} — lethal unless you block or heal.`, kind: 'lethal' };
  if (faceDamage >= 5)
    return { icon: 'bell', text: `Intent: ring your keeper for ${faceDamage}. A Guard would intercept.`, kind: 'face' };

  const big = affordable.filter((c) => c.kind === 'creature').sort((a, b) => b.cost - a.cost)[0];
  if (big && big.cost >= 4)
    return { icon: 'thorn', text: `Intent: summon ${big.name} (${big.atk}/${big.hp}). Save an answer.`, kind: 'summon' };
  if (w.life <= 8 && affordable.some((c) => c.spell?.heal || c.kw.includes('mend')))
    return { icon: 'tide', text: 'Intent: mend its wounds and stall.', kind: 'heal' };
  return { icon: 'tide', text: 'Intent: build its board and trade evenly.', kind: 'build' };
}

// One decision at a time so main.js can animate each play. Returns
// { handIndex, lane } or null when the Warden is done playing cards.
export function wardenChoosePlay(state) {
  const w = state.warden;
  const p = state.player;
  let best = null;

  const consider = (handIndex, lane, score) => {
    if (score > 0 && canPlay(state, 'warden', handIndex, lane) && (!best || score > best.score))
      best = { handIndex, lane, score };
  };

  w.hand.forEach((id, i) => {
    const card = cardById(id);
    const cost = effectiveCost(w, card);
    if (cost > w.energy) return;
    if (card.kind === 'creature') {
      for (let lane = 0; lane < 3; lane++) {
        if (w.lanes[lane]) continue;
        let score = card.atk * 2 + card.hp + (card.kw.includes('guard') ? 3 : 0) +
          (card.kw.includes('swift') ? 2 : 0) + (card.kw.includes('echo') ? 2 : 0) - cost;
        if (p.lanes[lane]) score += Math.min(attackOf(p, p.lanes[lane]), 4); // block the threat
        else score += 2; // open lane rings the keeper
        // Resonance: joining a suit already on board is worth real attack.
        if (w.lanes.some((c) => c && c.card.suit === card.suit)) score += 3;
        consider(i, lane, score);
      }
    } else if (card.spell?.damage) {
      p.lanes.forEach((c, lane) => {
        if (!c) return;
        const kills = c.hp <= card.spell.damage && !c.wardUp;
        consider(i, lane, kills ? 6 + attackOf(p, c) * 2 - cost : (attackOf(p, c) >= 5 ? 2 : 0));
      });
    } else if (card.spell?.damageAll) {
      const hits = p.lanes.filter(Boolean).length;
      const kills = p.lanes.filter((c) => c && c.hp <= card.spell.damageAll && !c.wardUp).length;
      consider(i, -1, hits >= 2 ? 3 + kills * 4 - cost : 0);
    } else if (card.spell?.heal) {
      consider(i, -1, w.life <= w.maxLife - 5 ? 5 : 0);
    } else if (card.spell?.energy) {
      consider(i, -1, w.hand.length >= 3 ? 4 : 1);
    }
  });
  return best;
}
