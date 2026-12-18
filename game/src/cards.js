// cards.js — the Ember Ledger catalogue: four suits told apart by colour
// AND shape, six original cards per suit. Pure data plus tiny helpers;
// the engine (engine.js) owns every rule that uses these numbers.

export const SUITS = {
  ember: { name: 'Ember', shape: 'triangle', color: '#ff7a3c', deep: '#7a2408', glyph: '▲' },
  tide:  { name: 'Tide',  shape: 'circle',   color: '#39b6ff', deep: '#0a3d63', glyph: '●' },
  thorn: { name: 'Thorn', shape: 'diamond',  color: '#57d977', deep: '#14532a', glyph: '◆' },
  gilt:  { name: 'Gilt',  shape: 'square',   color: '#ffc93c', deep: '#6b4a05', glyph: '■' },
};

// effect kinds the engine understands:
//   burn n   — deal n damage to the opposing duelist at once
//   drain n  — heal your duelist for n
//   draw n   — draw n cards
//   surge n  — gain n Ember this round
//   weaken n — enemy cards across this lane lose n power (min 0)
//   guard    — this lane's defence total gains +3 in the clash
//   ledger   — doubles the power of the other friendly cards in its lane
export const CARDS = [
  // Ember ▲ — direct damage, honest muscle
  { id: 'cinder-imp',      suit: 'ember', name: 'Cinder Imp',      cost: 1, power: 2,  effect: ['burn', 1],   text: 'Burn 1' },
  { id: 'ash-archer',      suit: 'ember', name: 'Ash Archer',      cost: 2, power: 3,  effect: ['burn', 1],   text: 'Burn 1' },
  { id: 'forge-knight',    suit: 'ember', name: 'Forge Knight',    cost: 3, power: 5,  effect: ['guard'],     text: 'Guard +3' },
  { id: 'pyre-herald',     suit: 'ember', name: 'Pyre Herald',     cost: 4, power: 6,  effect: ['burn', 2],   text: 'Burn 2' },
  { id: 'magma-colossus',  suit: 'ember', name: 'Magma Colossus',  cost: 5, power: 9,  effect: null,          text: '—' },
  { id: 'ledger-of-coals', suit: 'ember', name: 'Ledger of Coals', cost: 2, power: 2,  effect: ['ledger'],    text: 'Ledger ×2 lane' },
  // Tide ● — card flow and weakening
  { id: 'ripple-sprite',   suit: 'tide',  name: 'Ripple Sprite',   cost: 1, power: 2,  effect: ['draw', 1],   text: 'Draw 1' },
  { id: 'mist-adept',      suit: 'tide',  name: 'Mist Adept',      cost: 2, power: 3,  effect: ['weaken', 1], text: 'Weaken 1' },
  { id: 'wave-warden',     suit: 'tide',  name: 'Wave Warden',     cost: 3, power: 5,  effect: ['guard'],     text: 'Guard +3' },
  { id: 'deep-oracle',     suit: 'tide',  name: 'Deep Oracle',     cost: 3, power: 3,  effect: ['draw', 2],   text: 'Draw 2' },
  { id: 'leviathan-wake',  suit: 'tide',  name: 'Leviathan Wake',  cost: 5, power: 8,  effect: ['drain', 2],  text: 'Drain 2' },
  { id: 'ledger-of-tides', suit: 'tide',  name: 'Ledger of Tides', cost: 2, power: 2,  effect: ['ledger'],    text: 'Ledger ×2 lane' },
  // Thorn ◆ — healing walls
  { id: 'briar-cub',       suit: 'thorn', name: 'Briar Cub',       cost: 1, power: 3,  effect: null,          text: '—' },
  { id: 'root-shaman',     suit: 'thorn', name: 'Root Shaman',     cost: 2, power: 3,  effect: ['drain', 2],  text: 'Drain 2' },
  { id: 'thornwall',       suit: 'thorn', name: 'Thornwall',       cost: 2, power: 4,  effect: ['guard'],     text: 'Guard +3' },
  { id: 'venom-matriarch', suit: 'thorn', name: 'Venom Matriarch', cost: 4, power: 6,  effect: ['weaken', 2], text: 'Weaken 2' },
  { id: 'elder-treant',    suit: 'thorn', name: 'Elder Treant',    cost: 5, power: 8,  effect: ['drain', 3],  text: 'Drain 3' },
  { id: 'ledger-of-roots', suit: 'thorn', name: 'Ledger of Roots', cost: 2, power: 2,  effect: ['ledger'],    text: 'Ledger ×2 lane' },
  // Gilt ■ — Ember economy
  { id: 'coin-runner',     suit: 'gilt',  name: 'Coin Runner',     cost: 1, power: 2,  effect: ['surge', 1],  text: 'Surge +1 Ember' },
  { id: 'gilt-broker',     suit: 'gilt',  name: 'Gilt Broker',     cost: 2, power: 3,  effect: ['surge', 1],  text: 'Surge +1 Ember' },
  { id: 'vault-sentinel',  suit: 'gilt',  name: 'Vault Sentinel',  cost: 3, power: 6,  effect: ['guard'],     text: 'Guard +3' },
  { id: 'tax-collector',   suit: 'gilt',  name: 'Tax Collector',   cost: 3, power: 4,  effect: ['burn', 1],   text: 'Burn 1 · Drain 1', also: ['drain', 1] },
  { id: 'golden-titan',    suit: 'gilt',  name: 'Golden Titan',    cost: 5, power: 10, effect: null,          text: '—' },
  { id: 'grand-ledger',    suit: 'gilt',  name: 'Grand Ledger',    cost: 3, power: 3,  effect: ['ledger'],    text: 'Ledger ×2 · Draw 1', also: ['draw', 1] },
];

export const cardById = (id) => CARDS.find((c) => c.id === id);

// A fresh shuffled 24-card deck (one copy of every catalogue card).
// `rng` is injectable so screenshot states and tests stay deterministic.
export function shuffledDeck(rng = Math.random) {
  const deck = CARDS.map((c) => c.id);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Small seeded PRNG (mulberry32) for deterministic demo states.
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
