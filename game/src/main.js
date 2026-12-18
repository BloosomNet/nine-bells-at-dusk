// main.js — input and pacing: clicks, keys, the Warden's animated turn,
// combat choreography, screens. Rules live in rules.js, drawing in render.js.

import { SUITS, cardById, mulberry32 } from './cards.js';
import {
  canPlay, checkWinner, creatureAttacks, effectiveCost, log, newDuel,
  playCard, readyLanes, startTurn, drawCards,
} from './rules.js';
import { wardenChoosePlay, wardenIntent } from './ai.js';
import { render, spawnFloat } from './render.js';
import { audioReady, isMuted, sfx, toggleMute } from './audio.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || (Math.random() * 1e9) | 0;
const shot = params.get('shot'); // title | table | win | loss — screenshot states

let state = null;
let ui = freshUi('title');

function freshUi(screen) {
  return {
    screen, selected: null, mulligan: [], busy: false, fx: {}, banner: '',
    hint: '', shake: false, dealing: false, muted: isMuted(),
    best: Number(localStorage.getItem('nine-bells-best') || 0),
    helpFromTitle: false, targetLanes: [],
  };
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const draw = () => render(state, ui);

function fitStage() {
  const scale = Math.min(innerWidth / 1280, innerHeight / 800);
  document.getElementById('app').style.transform = `scale(${scale})`;
}
addEventListener('resize', fitStage);

function startDuel(level = 1, duelSeed = seed) {
  state = newDuel(mulberry32(duelSeed + level * 7919), level);
  ui = freshUi('mulligan');
  ui.dealing = true;
  draw();
  setTimeout(() => { ui.dealing = false; }, 900);
}

// ---- event choreography: rules return events, we pace and voice them ----
async function playEvents(events) {
  for (const ev of events) {
    if (ev.type === 'attack') {
      ui.fx[`${ev.who}-${ev.lane}`] = ev.who === 'player' ? 'lunge-up' : 'lunge-down';
      sfx.attack(); draw(); await wait(300);
      delete ui.fx[`${ev.who}-${ev.lane}`];
    } else if (ev.type === 'hurt') {
      ui.fx[`${ev.who}-${ev.lane}`] = 'hit';
      sfx.hurt(); draw(); spawnFloat(`-${ev.amount}`, 'damage', ev.who, ev.lane);
      await wait(340); delete ui.fx[`${ev.who}-${ev.lane}`];
    } else if (ev.type === 'death') {
      ui.fx[`${ev.who}-${ev.lane}`] = 'dying';
      sfx.death(); draw(); await wait(430); delete ui.fx[`${ev.who}-${ev.lane}`];
    } else if (ev.type === 'ward') {
      sfx.ward(); draw(); spawnFloat('Ward!', 'ward', ev.who, ev.lane); await wait(330);
    } else if (ev.type === 'face') {
      ui.fx[`${ev.who}-face`] = 'face-hit'; ui.shake = true;
      sfx.face(); draw(); spawnFloat(`-${ev.amount} ♥`, 'damage', ev.who, -1);
      await wait(460); delete ui.fx[`${ev.who}-face`]; ui.shake = false;
    } else if (ev.type === 'heal' && ev.amount > 0) {
      sfx.heal(); draw(); spawnFloat(`+${ev.amount} ♥`, 'heal', ev.who, -1); await wait(330);
    } else if (ev.type === 'fatigue') {
      draw(); spawnFloat('-2 ♥ silence', 'damage', ev.side, -1); await wait(330);
    } else if (ev.type === 'play') {
      const card = cardById(ev.card);
      sfx.play(SUITS[card.suit].note);
      if (ev.harmony) { sfx.harmony(); }
      draw();
      if (ev.harmony) spawnFloat('Harmony -1', 'info', ev.who, ev.lane >= 0 ? ev.lane : -1);
      await wait(430);
      for (const side of [state.player, state.warden])
        for (const c of side.lanes) if (c) c.justPlayed = false;
    } else if (ev.type === 'draw') {
      sfx.draw();
    } else if (ev.type === 'energy') {
      draw(); spawnFloat(`+${ev.amount} energy`, 'info', ev.who, -1); await wait(280);
    }
    draw();
    if (checkWinner(state)) return;
  }
}

async function combatPhase(who) {
  for (const lane of readyLanes(state, who)) {
    if (state.winner) break;
    if (!state[who].lanes[lane]?.ready) continue;
    await playEvents(creatureAttacks(state, who, lane));
    await wait(140);
  }
}

async function beginPlayerTurn(first = false) {
  const events = startTurn(state, 'player');
  state.intent = wardenIntent(state);
  ui.banner = first ? 'Round 1 — ring true!' : `Round ${state.round}`;
  ui.hint = '';
  sfx.turn(); draw();
  await playEvents(events);
  setTimeout(() => { ui.banner = ''; draw(); }, 1500);
}

async function endPlayerTurn() {
  if (ui.busy || state.phase !== 'player' || state.winner) return;
  ui.busy = true; ui.selected = null; ui.targetLanes = []; ui.hint = 'Your creatures attack…';
  draw();
  await combatPhase('player');
  if (await maybeGameOver()) return;
  // The Warden's turn: draw, play its plan card by card, then attack.
  ui.banner = 'The Warden answers'; draw();
  await playEvents(startTurn(state, 'warden'));
  await wait(420);
  let guard = 0;
  while (!state.winner && guard++ < 8) {
    const move = wardenChoosePlay(state);
    if (!move) break;
    await playEvents(playCard(state, 'warden', move.handIndex, move.lane));
    await wait(220);
  }
  ui.hint = 'The Warden attacks…'; draw();
  await combatPhase('warden');
  if (await maybeGameOver()) return;
  ui.busy = false;
  await beginPlayerTurn();
}

async function maybeGameOver() {
  if (!checkWinner(state)) return false;
  ui.busy = false;
  await wait(650);
  if (state.winner === 'player') {
    sfx.win();
    const best = Math.max(ui.best, state.wardenLevel);
    localStorage.setItem('nine-bells-best', String(best));
    ui.best = best;
  } else sfx.lose();
  ui.screen = 'over';
  draw();
  return true;
}

// ---- player actions ----
function selectCard(index) {
  if (ui.busy || state.phase !== 'player') return;
  const card = cardById(state.player.hand[index]);
  if (!card) return;
  if (effectiveCost(state.player, card) > state.player.energy) {
    sfx.deny();
    ui.hint = `${card.name} needs ${effectiveCost(state.player, card)} energy — chain a ${SUITS[card.suit].name} card first for Harmony.`;
    draw(); return;
  }
  if (ui.selected === index && card.kind === 'spell' && !card.spell?.target) {
    commitPlay(index, -1); return;
  }
  ui.selected = ui.selected === index ? null : index;
  sfx.select();
  ui.targetLanes = [];
  if (ui.selected !== null) {
    if (card.kind === 'creature')
      ui.targetLanes = [0, 1, 2].filter((l) => !state.player.lanes[l]).map((l) => `player-${l}`);
    else if (card.spell?.target === 'creature')
      ui.targetLanes = [0, 1, 2].filter((l) => state.warden.lanes[l]).map((l) => `warden-${l}`);
    ui.hint = card.kind === 'spell' && !card.spell?.target
      ? `Click ${card.name} again (or press Enter) to cast it.`
      : `Choose a glowing lane for ${card.name}.`;
    if (card.kind === 'creature' && ui.targetLanes.length === 0) ui.hint = 'All your lanes are full.';
    if (card.spell?.target && ui.targetLanes.length === 0) ui.hint = 'No enemy creature to target.';
  } else ui.hint = '';
  draw();
}

async function commitPlay(index, lane) {
  if (!canPlay(state, 'player', index, lane)) { sfx.deny(); return; }
  ui.busy = true; ui.selected = null; ui.targetLanes = []; ui.hint = '';
  const events = playCard(state, 'player', index, lane);
  await playEvents(events);
  ui.busy = false;
  draw();
  await maybeGameOver();
}

function clickLane(who, lane) {
  if (ui.selected === null || ui.busy) return;
  const card = cardById(state.player.hand[ui.selected]);
  const wantWho = card.kind === 'creature' ? 'player' : 'warden';
  if (who === wantWho) commitPlay(ui.selected, lane);
  else sfx.deny();
}

async function finishMulligan() {
  const picks = [...ui.mulligan].sort((a, b) => b - a);
  const returned = picks.map((i) => state.player.hand.splice(i, 1)[0]);
  state.player.deck.push(...returned);
  // reshuffle the returned cards in
  for (let i = state.player.deck.length - 1; i > 0; i--) {
    const j = Math.floor(state.rng() * (i + 1));
    [state.player.deck[i], state.player.deck[j]] = [state.player.deck[j], state.player.deck[i]];
  }
  ui.screen = 'play'; ui.mulligan = []; ui.dealing = true;
  log(state, picks.length ? `You redraw ${picks.length}. The duel begins.` : 'You keep your hand. The duel begins.');
  draw();
  await playEvents(drawCards(state, state.player, picks.length));
  setTimeout(() => { ui.dealing = false; draw(); }, 700);
  await beginPlayerTurn(true);
}

// ---- wiring ----
document.getElementById('app').addEventListener('click', (e) => {
  audioReady();
  const el = e.target.closest('[data-action]');
  if (!el) return;
  const action = el.dataset.action;
  if (action === 'start') { sfx.turn(); startDuel(1, (Math.random() * 1e9) | 0); }
  else if (action === 'again') startDuel(state.wardenLevel, (Math.random() * 1e9) | 0);
  else if (action === 'next') startDuel(state.wardenLevel + 1, (Math.random() * 1e9) | 0);
  else if (action === 'title') { ui = freshUi('title'); draw(); }
  else if (action === 'help') {
    if (ui.screen === 'title') { ui.helpFromTitle = true; draw(); }
    else { ui.prevScreen = ui.screen; ui.screen = 'help'; draw(); }
  } else if (action === 'close-help') {
    if (ui.helpFromTitle) { ui.helpFromTitle = false; draw(); }
    else { ui.screen = ui.prevScreen || 'play'; draw(); }
  } else if (action === 'mute') { ui.muted = toggleMute(); draw(); }
  else if (action === 'card') selectCard(Number(el.dataset.index));
  else if (action === 'lane') clickLane(el.dataset.who, Number(el.dataset.lane));
  else if (action === 'end') endPlayerTurn();
  else if (action === 'mulligan') {
    const i = Number(el.dataset.index);
    if (ui.mulligan.includes(i)) ui.mulligan = ui.mulligan.filter((x) => x !== i);
    else if (ui.mulligan.length < 2) ui.mulligan.push(i);
    else sfx.deny();
    sfx.select(); draw();
  } else if (action === 'mulligan-done') finishMulligan();
});

addEventListener('keydown', (e) => {
  audioReady();
  const k = e.key.toLowerCase();
  if (k === 'm') { ui.muted = toggleMute(); draw(); return; }
  if (k === 'h') { document.querySelector('[data-action="help"]')?.click(); return; }
  if (ui.screen === 'title' && (k === 'enter' || k === ' ')) {
    e.preventDefault(); startDuel(1, (Math.random() * 1e9) | 0); return;
  }
  if (ui.screen !== 'play') return;
  if (k >= '1' && k <= '7') selectCard(Number(k) - 1);
  else if (k === 'q') clickLane(ui.selected !== null && cardById(state.player.hand[ui.selected])?.kind === 'spell' ? 'warden' : 'player', 0);
  else if (k === 'w') clickLane(ui.selected !== null && cardById(state.player.hand[ui.selected])?.kind === 'spell' ? 'warden' : 'player', 1);
  else if (k === 'e') clickLane(ui.selected !== null && cardById(state.player.hand[ui.selected])?.kind === 'spell' ? 'warden' : 'player', 2);
  else if (k === 'enter' && ui.selected !== null) {
    const card = cardById(state.player.hand[ui.selected]);
    if (card.kind === 'spell' && !card.spell?.target) commitPlay(ui.selected, -1);
  } else if (k === ' ') { e.preventDefault(); endPlayerTurn(); }
  else if (k === 'escape') { ui.selected = null; ui.targetLanes = []; ui.hint = ''; draw(); }
});

// ---- screenshot states: real renders of a seeded mid-duel ----
function shotState(kind) {
  state = newDuel(mulberry32(20261218), 2);
  ui = freshUi('play');
  const put = (side, lane, id, hp, ready = true) => {
    const card = cardById(id);
    side.lanes[lane] = { uid: lane * 10 + (side === state.player ? 1 : 2), card, hp: hp ?? card.hp,
      maxHp: card.hp, ready, wardUp: card.kw.includes('ward'), justPlayed: false };
  };
  state.round = 5;
  state.player.life = 17; state.warden.life = 14;
  state.player.maxEnergy = 7; state.player.energy = 5;
  state.warden.maxEnergy = 7; state.warden.energy = 2;
  state.player.hand = ['revenant', 'chime', 'lancer', 'secondbell', 'stag'];
  state.warden.hand = ['moonfall', 'pup', 'cantor'];
  put(state.player, 0, 'knight', 3);
  put(state.player, 1, 'serpent', 3);
  put(state.player, 2, 'cantor', 2);
  put(state.warden, 0, 'stag', 4);
  put(state.warden, 1, 'oracle', 4);
  put(state.warden, 2, 'moth', 1);
  state.phase = 'player';
  state.intent = wardenIntent(state);
  state.log = ['Warden plays Moon Oracle.', 'You play Tide Serpent.', 'Round 5 — your move.'];
  state.player.cardsPlayed = 9; state.player.damageDealt = 11;
  ui.selected = 0;
  ui.targetLanes = [];
  ui.hint = 'Moon Revenant is Swift — it attacks the turn it lands. Q W E picks a lane.';
  if (kind === 'win' || kind === 'loss') {
    state.winner = kind === 'win' ? 'player' : 'warden';
    state.phase = 'over';
    if (kind === 'win') { state.warden.life = 0; state.player.life = 9; }
    else { state.player.life = 0; state.warden.life = 6; }
    ui.screen = 'over'; ui.selected = null; ui.hint = '';
  }
  draw();
}

fitStage();
if (shot === 'table' || shot === 'win' || shot === 'loss') shotState(shot);
else draw();
