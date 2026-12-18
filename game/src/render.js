// render.js — draws the whole table as DOM: title, hands, lanes, keepers,
// intent banner, win/loss. Card art is inline SVG drawn per suit and motif,
// so the game ships no image files and every card reads at thumbnail size.

import { SUITS, KEYWORD_LABEL, cardById } from './cards.js';
import { attackOf, effectiveCost, resonanceSuits } from './rules.js';


// Suit marks as inline SVG shapes (diamond, disc, thorn, crescent) so they
// render identically in every browser font.
export function suitGlyph(suit, size = 17) {
  const color = SUITS[suit].color;
  const shapes = {
    bell: '<polygon points="10,1 19,10 10,19 1,10"/>',
    tide: '<circle cx="10" cy="10" r="8"/>',
    thorn: '<polygon points="10,2 19,18 1,18"/>',
    moon: '<path d="M14 1 a9 9 0 1 0 5 13 a7.2 7.2 0 1 1-5-13z"/>',
  };
  return `<svg class="glyph" width="${size}" height="${size}" viewBox="0 0 20 20" fill="${color}" aria-hidden="true">${shapes[suit]}</svg>`;
}
export const glyphRow = (size = 17) =>
  ['bell', 'tide', 'thorn', 'moon'].map((s) => suitGlyph(s, size)).join(' ');

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// One motif per card, drawn from the suit's two colours over a dusk gradient.
function motifArt(card) {
  const s = SUITS[card.suit];
  const c = s.color, d = s.deep;
  const shapes = {
    bell: `<path d="M50 18 q16 6 16 26 l6 14 h-44 l6-14 q0-20 16-26z" fill="${c}"/><circle cx="50" cy="66" r="7" fill="${d}"/><rect x="44" y="8" width="12" height="8" rx="3" fill="${d}"/>`,
    cantor: `<circle cx="50" cy="30" r="13" fill="${c}"/><path d="M28 78 q22-34 44 0z" fill="${d}"/><path d="M50 12 v-6 M34 18 l-5-5 M66 18 l5-5" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`,
    knight: `<path d="M50 10 l24 10 v26 q0 24-24 34 q-24-10-24-34 v-26z" fill="${d}"/><path d="M50 18 l16 7 v20 q0 17-16 24 q-16-7-16-24 v-20z" fill="${c}"/><path d="M50 26 v34 M36 40 h28" stroke="${d}" stroke-width="5"/>`,
    colossus: `<path d="M50 6 q26 10 26 40 l8 22 h-68 l8-22 q0-30 26-40z" fill="${d}"/><path d="M50 16 q17 7 17 30 l5 14 h-44 l5-14 q0-23 17-30z" fill="${c}"/><circle cx="50" cy="76" r="8" fill="${c}"/>`,
    chime: `<path d="M20 14 h60" stroke="${d}" stroke-width="5" stroke-linecap="round"/>${[30, 50, 70].map((x, i) => `<path d="M${x} 14 v${10 + i * 6}" stroke="${c}" stroke-width="3"/><circle cx="${x}" cy="${32 + i * 6}" r="8" fill="${c}"/>`).join('')}`,
    wave: `<path d="M6 52 q14-22 28 0 t28 0 t28 0 v26 h-84z" fill="${d}"/><path d="M6 40 q14-22 28 0 t28 0 t28 0" fill="none" stroke="${c}" stroke-width="7" stroke-linecap="round"/><circle cx="72" cy="20" r="7" fill="${c}"/>`,
    lance: `<path d="M18 80 L74 16 l8-6 -4 12 L30 84z" fill="${c}"/><path d="M14 62 q16-14 30-4 M10 76 q16-14 30-4" stroke="${d}" stroke-width="6" fill="none" stroke-linecap="round"/>`,
    serpent: `<path d="M16 74 q30-44 52-30 q18 12 4 26 q-12 12-30 2" fill="none" stroke="${c}" stroke-width="11" stroke-linecap="round"/><circle cx="74" cy="40" r="10" fill="${c}"/><circle cx="77" cy="37" r="3" fill="#12212e"/>`,
    leviathan: `<path d="M8 62 q26-34 58-26 q22 6 26 22 q-40 16-84 4z" fill="${d}"/><path d="M30 44 q8-20 26-24 q-4 16-14 26z" fill="${c}"/><circle cx="76" cy="54" r="4" fill="${c}"/>`,
    riptide: `<path d="M50 12 a30 30 0 1 1-21 51" fill="none" stroke="${c}" stroke-width="9" stroke-linecap="round"/><path d="M24 44 l4 20 16-12z" fill="${c}"/><circle cx="50" cy="50" r="8" fill="${d}"/>`,
    pup: `<circle cx="50" cy="52" r="24" fill="${c}"/><path d="M32 38 l-8-20 18 8zM68 38 l8-20-18 8z" fill="${d}"/><circle cx="41" cy="50" r="4" fill="#14240f"/><circle cx="59" cy="50" r="4" fill="#14240f"/><path d="M44 64 q6 5 12 0" stroke="#14240f" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    stag: `<path d="M34 40 q-16-22-6-34 M34 40 q-24-8-30-24 M66 40 q16-22 6-34 M66 40 q24-8 30-24" stroke="${c}" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M36 44 h28 l-6 34 h-16z" fill="${d}"/><circle cx="43" cy="56" r="3.5" fill="${c}"/><circle cx="57" cy="56" r="3.5" fill="${c}"/>`,
    warden: `<path d="M50 8 l14 30 h-9 l16 30 h-42 l16-30 h-9z" fill="${c}"/><rect x="45" y="68" width="10" height="14" fill="${d}"/>`,
    snare: `<path d="M14 78 q36-52 72 0" fill="none" stroke="${d}" stroke-width="7"/><path d="M28 58 l-4-16 14 8zM50 46 l0-18 12 14zM72 58 l4-16-14 8z" fill="${c}"/>`,
    moth: `<ellipse cx="32" cy="44" rx="22" ry="14" fill="${c}" transform="rotate(-24 32 44)"/><ellipse cx="68" cy="44" rx="22" ry="14" fill="${c}" transform="rotate(24 68 44)"/><ellipse cx="50" cy="52" rx="7" ry="22" fill="${d}"/><path d="M46 32 q-8-14-18-16 M54 32 q8-14 18-16" stroke="${c}" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    oracle: `<path d="M64 14 a34 34 0 1 0 22 46 a27 27 0 1 1-22-46z" fill="${c}"/><circle cx="40" cy="50" r="9" fill="${d}"/><circle cx="40" cy="50" r="4" fill="${c}"/>`,
    revenant: `<path d="M50 10 q24 4 24 30 v34 l-12-10-12 10-12-10-12 10 v-34 q0-26 24-30z" fill="${d}"/><circle cx="40" cy="38" r="5" fill="${c}"/><circle cx="60" cy="38" r="5" fill="${c}"/><path d="M40 58 q10 6 20 0" stroke="${c}" stroke-width="4" fill="none"/>`,
    second: `<path d="M34 24 q13 5 13 21 l5 11 h-36 l5-11 q0-16 13-21z" fill="${d}"/><path d="M68 16 q15 6 15 24 l6 13 h-42 l6-13 q0-18 15-24z" fill="${c}"/><circle cx="68" cy="62" r="6" fill="${d}"/>`,
    moonfall: `<path d="M58 8 a26 26 0 1 0 18 36 a20 20 0 1 1-18-36z" fill="${c}"/><path d="M26 52 l-8 22 M48 60 l-8 22 M72 56 l-8 22" stroke="${c}" stroke-width="5" stroke-linecap="round"/>`,
  };
  return `<svg viewBox="0 0 100 88" preserveAspectRatio="xMidYMid slice" class="art" aria-hidden="true">
    <defs><linearGradient id="g-${card.id}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#2b2a55"/><stop offset="1" stop-color="${d}"/>
    </linearGradient></defs>
    <rect width="100" height="88" fill="url(#g-${card.id})"/>
    <circle cx="16" cy="14" r="1.8" fill="#fff" opacity=".8"/><circle cx="84" cy="10" r="1.4" fill="#fff" opacity=".7"/>
    <circle cx="70" cy="24" r="1.2" fill="#fff" opacity=".6"/>
    ${shapes[card.art] || shapes.bell}</svg>`;
}

export function cardFace(card, { cost = null, playable = false, selected = false, small = false } = {}) {
  const s = SUITS[card.suit];
  const shownCost = cost === null ? card.cost : cost;
  const stats = card.kind === 'creature'
    ? `<span class="stat atk" title="Attack">ATK ${card.atk}</span><span class="stat hp" title="Health">♥ ${card.hp}</span>`
    : `<span class="stat spell">SPELL</span>`;
  return `<div class="card ${small ? 'small' : ''} ${playable ? 'playable' : ''} ${selected ? 'selected' : ''}"
      style="--suit:${s.color};--deep:${s.deep}">
    <div class="card-top">
      <span class="cost ${shownCost < card.cost ? 'discount' : ''}" title="Energy cost">${shownCost}</span>
      <span class="card-name">${esc(card.name)}</span>
      <span class="suit-glyph" title="${s.name}">${suitGlyph(card.suit)}</span>
    </div>
    ${motifArt(card)}
    <div class="card-kw">${card.kw.map((k) => `<em>${KEYWORD_LABEL[k]}</em>`).join('')}<span class="suit-name">${s.name}</span></div>
    <p class="card-text">${esc(card.text)}</p>
    <div class="card-stats">${stats}</div>
  </div>`;
}

function creatureOnBoard(state, who, lane, ui) {
  const side = state[who];
  const c = side.lanes[lane];
  if (!c) {
    const targetable = ui.targetLanes?.includes(`${who}-${lane}`);
    return `<div class="lane empty ${targetable ? 'targetable' : ''}" data-action="lane" data-who="${who}" data-lane="${lane}">
      <span class="lane-hint">${targetable ? 'play here' : ''}</span></div>`;
  }
  const s = SUITS[c.card.suit];
  const atk = attackOf(side, c);
  const resonant = resonanceSuits(side).has(c.card.suit);
  const fx = ui.fx?.[`${who}-${lane}`] || '';
  const targetable = ui.targetLanes?.includes(`${who}-${lane}`);
  return `<div class="lane filled ${targetable ? 'targetable' : ''}" data-action="lane" data-who="${who}" data-lane="${lane}">
    <div class="creature ${fx} ${c.justPlayed ? 'landing' : ''} ${!c.ready && who === 'player' ? 'resting' : ''}"
         style="--suit:${s.color};--deep:${s.deep}">
      ${c.wardUp ? '<div class="ward-bubble" title="Ward: negates the first damage">○</div>' : ''}
      <div class="creature-name"><span class="suit-glyph">${suitGlyph(c.card.suit, 15)}</span> ${esc(c.card.name)}</div>
      ${motifArt(c.card)}
      <div class="creature-kw">${c.card.kw.map((k) => `<em>${KEYWORD_LABEL[k]}</em>`).join('')}${resonant ? '<em class="res">Resonance +1</em>' : ''}${!c.ready ? '<em class="zzz">resting</em>' : ''}</div>
      <div class="card-stats">
        <span class="stat atk ${atk > c.card.atk ? 'buffed' : ''}">ATK ${atk}</span>
        <span class="stat hp ${c.hp < c.maxHp ? 'hurt' : ''}">♥ ${c.hp}</span>
      </div>
    </div></div>`;
}

function keeperBar(state, who, ui) {
  const side = state[who];
  const isPlayer = who === 'player';
  const pct = Math.max(0, (side.life / side.maxLife) * 100);
  const pips = Array.from({ length: 8 }, (_, i) =>
    `<span class="pip ${i < side.energy ? 'on' : i < side.maxEnergy ? 'spent' : ''}"></span>`).join('');
  const portrait = isPlayer
    ? `<svg viewBox="0 0 60 60" class="portrait"><circle cx="30" cy="30" r="28" fill="#243b63"/><path d="M30 12 q13 5 13 21 l5 11 h-36 l5-11 q0-16 13-21z" fill="#f2b63c"/><circle cx="30" cy="50" r="5" fill="#8a5a10"/></svg>`
    : `<svg viewBox="0 0 60 60" class="portrait"><circle cx="30" cy="30" r="28" fill="#331f4d"/><path d="M40 8 a24 24 0 1 0 13 32 a19 19 0 1 1-13-32z" fill="#c39bff"/><circle cx="25" cy="30" r="4" fill="#f2b63c"/></svg>`;
  return `<div class="keeper ${who} ${ui.fx?.[who + '-face'] || ''}">
    ${portrait}
    <div class="keeper-info">
      <div class="keeper-name">${isPlayer ? 'You, Keeper of Bells' : `The Warden of the Ninth Bell · Lv ${state.wardenLevel}`}</div>
      <div class="life-row"><span class="life">♥ ${side.life}<small>/${side.maxLife}</small></span>
        <span class="life-bar"><i style="width:${pct}%"></i></span>
        <span class="deck" title="Cards left in deck">Deck ${side.deck.length}</span></div>
      <div class="energy" title="Energy">${pips}<b>${side.energy}/${side.maxEnergy}</b></div>
    </div></div>`;
}

function handRow(state, ui) {
  const side = state.player;
  return `<div class="hand">${side.hand.map((id, i) => {
    const card = cardById(id);
    const cost = effectiveCost(side, card);
    const playable = ui.screen === 'play' && state.phase === 'player' && cost <= side.energy && !ui.busy;
    const angle = (i - (side.hand.length - 1) / 2) * 3.2;
    return `<div class="hand-slot ${ui.dealing ? 'dealing' : ''}" style="--angle:${angle}deg;animation-delay:${i * 70}ms"
      data-action="card" data-index="${i}" title="${esc(card.name)} — key ${i + 1}">
      ${cardFace(card, { cost, playable, selected: ui.selected === i })}
      <span class="key-hint">${i + 1}</span></div>`;
  }).join('')}</div>`;
}

function wardenHand(state) {
  return `<div class="warden-hand" title="The Warden's hand">${state.warden.hand.map((_, i) =>
    `<div class="card-back" style="--angle:${(i - (state.warden.hand.length - 1) / 2) * 4}deg">◆</div>`).join('')}</div>`;
}

export function render(state, ui) {
  const app = document.getElementById('app');
  if (ui.screen === 'title') { app.innerHTML = titleScreen(ui); return; }

  const intent = state.intent
    ? `<div class="intent" title="The Warden telegraphs its plan — counter it"><span>${suitGlyph(state.intent.icon, 19)}</span> ${esc(state.intent.text)}</div>` : '';
  const banner = ui.banner ? `<div class="banner">${esc(ui.banner)}</div>` : '';
  const log = `<div class="log">${state.log.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`;

  app.innerHTML = `
  <div class="table ${ui.shake ? 'shake' : ''}">
    <header class="top-row">
      ${keeperBar(state, 'warden', ui)}
      <div class="top-center">${intent}${banner}</div>
      <div class="top-right">
        ${wardenHand(state)}
        <div class="round">Round <b>${Math.max(1, state.round)}</b></div>
        <button class="icon-btn" data-action="help" title="How to play (H)">?</button>
        <button class="icon-btn" data-action="mute" title="Sound (M)">${ui.muted ? '♪̸' : '♪'}</button>
      </div>
    </header>
    <section class="lanes warden-lanes">${[0, 1, 2].map((l) => creatureOnBoard(state, 'warden', l, ui)).join('')}</section>
    <div class="table-line">${glyphRow(14)}<span>&nbsp; resonance: two of a suit sing +1 attack &nbsp;</span>${glyphRow(14)}</div>
    <section class="lanes player-lanes">${[0, 1, 2].map((l) => creatureOnBoard(state, 'player', l, ui)).join('')}</section>
    <footer class="bottom-row">
      ${keeperBar(state, 'player', ui)}
      ${handRow(state, ui)}
      <div class="controls">
        ${log}
        <button class="end-turn" data-action="end" ${ui.busy || state.phase !== 'player' ? 'disabled' : ''}>
          End Turn <small>Space — your creatures attack</small></button>
        <div class="hint">${esc(ui.hint || 'Click a card, then a glowing lane. Keys 1–7, Q W E lanes.')}</div>
      </div>
    </footer>
    <div id="floats"></div>
    ${ui.screen === 'mulligan' ? mulliganOverlay(state, ui) : ''}
    ${ui.screen === 'help' ? helpOverlay() : ''}
    ${ui.screen === 'over' ? overOverlay(state, ui) : ''}
  </div>`;
}

function titleScreen(ui) {
  const suits = Object.entries(SUITS).map(([key, s]) =>
    `<span class="title-suit" style="color:${s.color}">${suitGlyph(key, 20)} ${s.name}</span>`).join('');
  return `<div class="title-screen">
    <div class="title-bells">${glyphRow(30)}</div>
    <h1>Nine Bells<br><span>at Dusk</span></h1>
    <p class="tagline">A card duel for the last light. Out-ring the Warden of the Ninth Bell:
      build resonance, chain harmony, and read its intent before it strikes.</p>
    <div class="title-suits">${suits}</div>
    <div class="title-cards">${['colossus', 'serpent', 'stag', 'oracle'].map((id) =>
      cardFace(cardById(id), { small: true })).join('')}</div>
    <button class="big-btn" data-action="start">Ring the First Bell</button>
    <button class="ghost-btn" data-action="help">How to play</button>
    <p class="title-foot">Mouse + keyboard · 1–7 pick a card · Q W E choose a lane · Space ends the turn
      ${ui.best ? `· Best: Warden Lv ${ui.best} beaten` : ''}</p>
    ${ui.helpFromTitle ? helpOverlay() : ''}
  </div>`;
}

function mulliganOverlay(state, ui) {
  return `<div class="overlay"><div class="panel">
    <h2>Opening hand</h2>
    <p>Pick up to <b>2 cards</b> to shuffle back and redraw, then ring in.
       Cheap creatures and a Guard make a kind opening.</p>
    <div class="mulligan-row">${state.player.hand.map((id, i) =>
      `<div class="mulligan-slot ${ui.mulligan.includes(i) ? 'picked' : ''}" data-action="mulligan" data-index="${i}">
        ${cardFace(cardById(id), { small: true })}${ui.mulligan.includes(i) ? '<span class="swap">↻ redraw</span>' : ''}</div>`).join('')}
    </div>
    <button class="big-btn" data-action="mulligan-done">Ring In ${ui.mulligan.length ? `(redraw ${ui.mulligan.length})` : ''}</button>
  </div></div>`;
}

function helpOverlay() {
  return `<div class="overlay"><div class="panel help">
    <h2>How the duel works</h2>
    <ul>
      <li><b>Goal:</b> ring the Warden's life ♥ to zero before yours falls. Both keepers start near 24.</li>
      <li><b>Energy:</b> refills each round, growing 3 → 8. Cards cost the number in the corner.</li>
      <li><b>Play:</b> click a card (or keys 1–7), then a glowing lane (Q W E). Spells with a target pick an enemy lane.</li>
      <li><b>Combat:</b> End Turn (Space) and every ready creature attacks the creature opposite it,
          a <b>Guard</b> intercepts attacks aimed at its keeper, otherwise the keeper takes it.
          Defenders strike back. Creatures rest the turn they land unless <b>Swift</b>.</li>
      <li><b>Resonance:</b> two creatures of one suit ◆ ● ▲ and Moon on your side each gain +1 attack.</li>
      <li><b>Harmony:</b> the second card of a suit you play in a turn costs 1 less — chain suits.</li>
      <li><b>Keywords:</b> Ward negates first damage · Pierce spills excess to the keeper ·
          Mend heals on play · Echo draws on play.</li>
      <li><b>Intent:</b> the banner shows the Warden's honest plan. Block it, heal through it, or race it.</li>
    </ul>
    <button class="big-btn" data-action="close-help">Back to the table</button>
  </div></div>`;
}

function overOverlay(state, ui) {
  const won = state.winner === 'player';
  const stats = `<div class="stats">
    <div><b>${state.round}</b><span>rounds</span></div>
    <div><b>${state.player.damageDealt}</b><span>damage rung</span></div>
    <div><b>${state.player.cardsPlayed}</b><span>cards played</span></div>
    <div><b>${Math.max(0, state.player.life)} ♥</b><span>life left</span></div></div>`;
  return `<div class="overlay ${won ? 'won' : 'lost'}"><div class="panel end-panel">
    <div class="end-bells">${won ? glyphRow(22) + ' ' + glyphRow(22) : suitGlyph('moon', 30)}</div>
    <h2 class="end-title">${won ? 'The Ninth Bell Rings for You' : 'Silence Falls at Dusk'}</h2>
    <p>${won
      ? `The Warden bows out at Lv ${state.wardenLevel}. The town lights its lamps, and somewhere a tenth bell is being cast…`
      : 'The Warden keeps the last light tonight. Shuffle up — its intent banner never lies, so counter it earlier.'}</p>
    ${stats}
    ${won ? `<button class="big-btn" data-action="next">Face Warden Lv ${state.wardenLevel + 1} →</button>` : ''}
    <button class="${won ? 'ghost-btn' : 'big-btn'}" data-action="again">${won ? 'Rematch this Warden' : '↻ Ring Again'}</button>
    <button class="ghost-btn" data-action="title">Title screen</button>
  </div>${won ? '<div class="confetti">' + Array.from({ length: 42 }, (_, i) =>
    `<i style="left:${(i * 37) % 100}%;animation-delay:${(i % 14) * 0.13}s;background:${['#f2b63c', '#2fd4c4', '#7ee06a', '#c39bff'][i % 4]}"></i>`).join('') + '</div>' : ''}
  </div>`;
}

// Floating combat text over a lane or a keeper.
export function spawnFloat(text, cls, who, lane) {
  const layer = document.getElementById('floats');
  if (!layer) return;
  const el = document.createElement('div');
  el.className = `float ${cls}`;
  el.textContent = text;
  const x = lane >= 0 ? 34 + lane * 16 : (who === 'player' ? 12 : 12);
  const y = lane >= 0 ? (who === 'warden' ? 30 : 62) : (who === 'warden' ? 10 : 86);
  el.style.left = `${x + (Math.random() * 4 - 2)}%`;
  el.style.top = `${y}%`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1250);
}
