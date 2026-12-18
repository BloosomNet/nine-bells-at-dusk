// rules.js — the duel itself: state, turns, combat, combos. Pure logic;
// main.js animates the events these functions return, render.js draws them.

import { buildDeck, cardById } from './cards.js';

let uid = 1;

export function newDuel(rng, wardenLevel = 1) {
  const mk = (life) => ({
    life, maxLife: life, energy: 0, maxEnergy: 0,
    deck: buildDeck(rng), hand: [], lanes: [null, null, null],
    suitsPlayedThisTurn: [], cardsPlayed: 0, damageDealt: 0,
  });
  const state = {
    rng, round: 0, phase: 'mulligan', wardenLevel,
    player: mk(24), warden: mk(22 + wardenLevel * 3),
    log: [], winner: null, intent: null,
  };
  drawCards(state, state.player, 5);
  drawCards(state, state.warden, 5);
  return state;
}

export function drawCards(state, side, n) {
  const events = [];
  for (let i = 0; i < n; i++) {
    if (side.deck.length === 0) { // the deck is spent: the silence tolls
      side.life -= 2;
      events.push({ type: 'fatigue', side: side === state.player ? 'player' : 'warden', amount: 2 });
      continue;
    }
    const id = side.deck.pop();
    if (side.hand.length < 7) { side.hand.push(id); events.push({ type: 'draw', side: side === state.player ? 'player' : 'warden' }); }
    else events.push({ type: 'burn', card: id });
  }
  return events;
}

// Harmony: the second card of a suit in one turn costs 1 less (never below 0).
export function effectiveCost(side, card) {
  const harmony = side.suitsPlayedThisTurn.includes(card.suit) ? 1 : 0;
  return Math.max(0, card.cost - harmony);
}

// Resonance: two or more creatures of one suit on a side sing +1 attack each.
export function resonanceSuits(side) {
  const counts = {};
  for (const c of side.lanes) if (c) counts[c.card.suit] = (counts[c.card.suit] || 0) + 1;
  return new Set(Object.keys(counts).filter((s) => counts[s] >= 2));
}
export function attackOf(side, creature) {
  return creature.card.atk + (resonanceSuits(side).has(creature.card.suit) ? 1 : 0);
}

export function startTurn(state, who) {
  const side = state[who];
  if (who === 'player') state.round += 1;
  side.maxEnergy = Math.min(8, 2 + state.round + (who === 'warden' ? state.wardenLevel - 1 : 0));
  side.energy = side.maxEnergy;
  side.suitsPlayedThisTurn = [];
  for (const c of side.lanes) if (c) c.ready = true;
  const events = state.round === 1 && who === 'player' ? [] : drawCards(state, side, 1);
  state.phase = who === 'player' ? 'player' : 'warden';
  log(state, who === 'player' ? `Round ${state.round} — your move.` : 'The Warden answers.');
  return events;
}

export function canPlay(state, who, handIndex, lane) {
  const side = state[who];
  const card = cardById(side.hand[handIndex]);
  if (!card || effectiveCost(side, card) > side.energy) return false;
  if (card.kind === 'creature') return lane >= 0 && lane < 3 && !side.lanes[lane];
  if (card.spell?.target === 'creature') {
    const foe = state[who === 'player' ? 'warden' : 'player'];
    return lane >= 0 && lane < 3 && !!foe.lanes[lane];
  }
  return true;
}

// Play hand[handIndex] into lane (lane is the target lane for aimed spells).
export function playCard(state, who, handIndex, lane) {
  const side = state[who];
  const foe = state[who === 'player' ? 'warden' : 'player'];
  const card = cardById(side.hand[handIndex]);
  const cost = effectiveCost(side, card);
  side.energy -= cost;
  side.hand.splice(handIndex, 1);
  side.suitsPlayedThisTurn.push(card.suit);
  side.cardsPlayed += 1;
  const events = [{ type: 'play', who, card: card.id, lane, cost, harmony: cost < card.cost }];
  log(state, `${who === 'player' ? 'You play' : 'Warden plays'} ${card.name}.`);

  if (card.kind === 'creature') {
    const creature = {
      uid: uid++, card, hp: card.hp, maxHp: card.hp,
      ready: card.kw.includes('swift'), wardUp: card.kw.includes('ward'), justPlayed: true,
    };
    side.lanes[lane] = creature;
    if (card.kw.includes('mend')) {
      const healed = Math.min(card.mend, side.maxLife - side.life);
      side.life += healed;
      events.push({ type: 'heal', who, amount: healed });
    }
    if (card.kw.includes('echo')) events.push(...drawCards(state, side, 1));
  } else if (card.spell) {
    const s = card.spell;
    if (s.heal) {
      const healed = Math.min(s.heal, side.maxLife - side.life);
      side.life += healed;
      events.push({ type: 'heal', who, amount: healed });
    }
    if (s.energy) { side.energy += s.energy; events.push({ type: 'energy', who, amount: s.energy }); }
    if (s.draw) events.push(...drawCards(state, side, s.draw));
    if (s.damage && foe.lanes[lane]) events.push(...hurtCreature(state, foe, lane, s.damage, who));
    if (s.damageAll) for (let l = 0; l < 3; l++) if (foe.lanes[l]) events.push(...hurtCreature(state, foe, l, s.damageAll, who));
  }
  checkWinner(state);
  return events;
}

// Damage a creature; ward negates the first hit. Returns events; removes the dead.
export function hurtCreature(state, ownerSide, lane, amount, sourceWho) {
  const c = ownerSide.lanes[lane];
  if (!c) return [];
  const owner = ownerSide === state.player ? 'player' : 'warden';
  if (c.wardUp && amount > 0) {
    c.wardUp = false;
    return [{ type: 'ward', who: owner, lane, card: c.card.id }];
  }
  c.hp -= amount;
  const events = [{ type: 'hurt', who: owner, lane, amount, card: c.card.id, hpLeft: c.hp }];
  if (c.hp <= 0) {
    ownerSide.lanes[lane] = null;
    events.push({ type: 'death', who: owner, lane, card: c.card.id });
    log(state, `${c.card.name} falls silent.`);
  }
  return events;
}

function hurtKeeper(state, who, amount, sourceWho) {
  const side = state[who];
  side.life -= amount;
  if (sourceWho) state[sourceWho].damageDealt += amount;
  const events = [{ type: 'face', who, amount, lifeLeft: side.life }];
  checkWinner(state);
  return events;
}

// One creature attacks: the creature opposite it, else a Guard intercepts,
// else the keeper. Pierce spills the excess onto the keeper.
export function creatureAttacks(state, who, lane) {
  const side = state[who];
  const foeWho = who === 'player' ? 'warden' : 'player';
  const foe = state[foeWho];
  const attacker = side.lanes[lane];
  if (!attacker || !attacker.ready || state.winner) return [];
  attacker.ready = false;
  const atk = attackOf(side, attacker);
  let targetLane = foe.lanes[lane] ? lane : foe.lanes.findIndex((c) => c && c.card.kw.includes('guard'));
  const events = [{ type: 'attack', who, lane, targetLane, atk, card: attacker.card.id }];
  if (targetLane >= 0) {
    const defender = foe.lanes[targetLane];
    const hpBefore = defender.hp;
    events.push(...hurtCreature(state, foe, targetLane, atk, who));
    if (attacker.card.kw.includes('pierce') && atk > hpBefore && !defender.wardUp) {
      events.push(...hurtKeeper(state, foeWho, atk - hpBefore, who));
    }
    // The defender strikes back if it still stands.
    if (foe.lanes[targetLane]) {
      events.push(...hurtCreature(state, side, lane, attackOf(foe, foe.lanes[targetLane]), foeWho));
    }
  } else {
    events.push(...hurtKeeper(state, foeWho, atk, who));
  }
  checkWinner(state);
  return events;
}

// All ready creatures of a side attack left to right; main.js paces them.
export function readyLanes(state, who) {
  return state[who].lanes.map((c, i) => (c && c.ready ? i : -1)).filter((i) => i >= 0);
}

export function checkWinner(state) {
  if (state.winner) return state.winner;
  if (state.warden.life <= 0) state.winner = 'player';
  else if (state.player.life <= 0) state.winner = 'warden';
  if (state.winner) state.phase = 'over';
  return state.winner;
}

export function log(state, line) {
  state.log.push(line);
  if (state.log.length > 6) state.log.shift();
}
