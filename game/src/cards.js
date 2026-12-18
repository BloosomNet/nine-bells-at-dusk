// cards.js — the card pool of Nine Bells at Dusk: four suits told apart by
// colour AND shape, every card original. A card is data; rules.js plays it.

export const SUITS = {
  bell:  { name: 'Bell',  color: '#f2b63c', deep: '#8a5a10', note: 659.25 },
  tide:  { name: 'Tide',  color: '#2fd4c4', deep: '#0d6e66', note: 523.25 },
  thorn: { name: 'Thorn', color: '#7ee06a', deep: '#2f7a24', note: 587.33 },
  moon:  { name: 'Moon',  color: '#c39bff', deep: '#5b3a9e', note: 783.99 },
};

// kind: 'creature' fights in a lane; 'spell' resolves at once.
// keywords: swift attacks the turn it lands · guard intercepts attacks aimed
// at its keeper · ward negates the first damage · pierce spills excess to
// the keeper · mend heals on play · echo draws on play.
export const CARD_POOL = [
  { id: 'acolyte',   name: 'Bell Acolyte',    suit: 'bell',  kind: 'creature', cost: 1, atk: 1, hp: 3, kw: ['mend'],  mend: 2, art: 'bell',   text: 'Mend 2. The smallest bell still answers.' },
  { id: 'sprite',    name: 'Tide Sprite',     suit: 'tide',  kind: 'creature', cost: 1, atk: 2, hp: 1, kw: ['swift'], art: 'wave',   text: 'Swift. Gone before the foam settles.' },
  { id: 'pup',       name: 'Thorn Pup',       suit: 'thorn', kind: 'creature', cost: 1, atk: 1, hp: 3, kw: ['guard'], art: 'pup',    text: 'Guard. Small teeth, absolute loyalty.' },
  { id: 'moth',      name: 'Moon Moth',       suit: 'moon',  kind: 'creature', cost: 2, atk: 3, hp: 2, kw: [],        art: 'moth',   text: 'It circles the ninth bell, listening.' },
  { id: 'cantor',    name: 'Bell Cantor',     suit: 'bell',  kind: 'creature', cost: 2, atk: 2, hp: 3, kw: ['echo'],  art: 'cantor', text: 'Echo: draw a card. Her verse finds yours.' },
  { id: 'lancer',    name: 'Tide Lancer',     suit: 'tide',  kind: 'creature', cost: 2, atk: 3, hp: 2, kw: ['pierce'], art: 'lance', text: 'Pierce. The current does not stop at shields.' },
  { id: 'stag',      name: 'Thorn Stag',      suit: 'thorn', kind: 'creature', cost: 3, atk: 3, hp: 5, kw: ['guard'], art: 'stag',   text: 'Guard. Antlers like a gate closing.' },
  { id: 'oracle',    name: 'Moon Oracle',     suit: 'moon',  kind: 'creature', cost: 3, atk: 2, hp: 4, kw: ['echo', 'ward'], art: 'oracle', text: 'Echo, Ward. She has already seen your move.' },
  { id: 'knight',    name: 'Bell Knight',     suit: 'bell',  kind: 'creature', cost: 3, atk: 4, hp: 3, kw: ['ward'],  art: 'knight', text: 'Ward. Bronze oath, bronze skin.' },
  { id: 'serpent',   name: 'Tide Serpent',    suit: 'tide',  kind: 'creature', cost: 4, atk: 5, hp: 4, kw: ['pierce'], art: 'serpent', text: 'Pierce. Nine coils, one decision.' },
  { id: 'warden',    name: 'Thorn Warden',    suit: 'thorn', kind: 'creature', cost: 4, atk: 3, hp: 7, kw: ['guard', 'mend'], mend: 3, art: 'warden', text: 'Guard, Mend 3. The hedge that heals.' },
  { id: 'revenant',  name: 'Moon Revenant',   suit: 'moon',  kind: 'creature', cost: 4, atk: 6, hp: 3, kw: ['swift'], art: 'revenant', text: 'Swift. It rang once, long ago. It remembers.' },
  { id: 'colossus',  name: 'Bell Colossus',   suit: 'bell',  kind: 'creature', cost: 5, atk: 6, hp: 7, kw: ['ward'],  art: 'colossus', text: 'Ward. When it tolls, the town holds its breath.' },
  { id: 'leviathan', name: 'Dusk Leviathan',  suit: 'tide',  kind: 'creature', cost: 5, atk: 7, hp: 5, kw: ['pierce'], art: 'leviathan', text: 'Pierce. The harbour bell rings itself now.' },
  { id: 'chime',     name: 'Chime of Dawn',   suit: 'bell',  kind: 'spell', cost: 2, kw: [], art: 'chime',  text: 'Heal your keeper for 5.', spell: { heal: 5 } },
  { id: 'riptide',   name: 'Riptide',         suit: 'tide',  kind: 'spell', cost: 2, kw: [], art: 'riptide', text: 'Deal 3 to a creature. Pick its lane.', spell: { damage: 3, target: 'creature' } },
  { id: 'snare',     name: 'Thorn Snare',     suit: 'thorn', kind: 'spell', cost: 1, kw: [], art: 'snare',  text: 'Deal 2 to a creature. Pick its lane.', spell: { damage: 2, target: 'creature' } },
  { id: 'secondbell', name: 'Second Bell',    suit: 'moon',  kind: 'spell', cost: 3, kw: [], art: 'second', text: 'Gain 2 energy and draw a card.', spell: { energy: 2, draw: 1 } },
  { id: 'moonfall',  name: 'Moonfall',        suit: 'moon',  kind: 'spell', cost: 4, kw: [], art: 'moonfall', text: 'Deal 3 to every enemy creature.', spell: { damageAll: 3 } },
];

export const KEYWORD_LABEL = {
  swift: 'Swift', guard: 'Guard', ward: 'Ward', pierce: 'Pierce', mend: 'Mend', echo: 'Echo',
};

// A 30-card deck: two of every creature, spells sprinkled once or twice.
export function buildDeck(rng) {
  const deck = [];
  for (const c of CARD_POOL) {
    const copies = c.kind === 'creature' ? 2 : (c.id === 'moonfall' || c.id === 'secondbell' ? 1 : 2);
    for (let i = 0; i < copies; i++) deck.push(c.id);
  }
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

export const cardById = (id) => CARD_POOL.find((c) => c.id === id);

// Seeded rng so a ?seed= link (and our screenshots) replay the same duel.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
