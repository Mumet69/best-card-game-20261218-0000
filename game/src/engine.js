// engine.js — every rule of Ember Ledger, with no DOM in sight.
// main.js drives it, render.js draws it, so the duel can be reasoned
// about (and unit-checked) as plain data.
//
// A round: Ember refills and grows, both duelists draw, the Auditor's
// intent is telegraphed, you play cards into three lanes, the Auditor
// answers, then each lane clashes — the stronger lane total spills its
// difference into the opposing duelist's Life, the losing lane burns,
// and the winners stay on the table worn down by 1 power.
import { cardById, shuffledDeck } from './cards.js';

export const LANE_NAMES = ['Lane I', 'Lane II', 'Lane III'];
export const LANE_CAP = 3;      // cards per side per lane
export const HAND_CAP = 7;
export const START_LIFE = 30;
export const LANE_DAMAGE_CAP = 5;  // a lane spills at most this much Life

let uidCounter = 1;
const instance = (cardId) => ({ uid: uidCounter++, cardId, wear: 0, weak: 0 });
export const basePower = (inst) => Math.max(0, cardById(inst.cardId).power - inst.wear - inst.weak);

export function newDuel({ streak = 0, rng = Math.random } = {}) {
  const level = streak + 1;
  const side = (life) => ({
    life, maxLife: life, ember: 0, emberMax: 0,
    deck: shuffledDeck(rng), hand: [], lanes: [[], [], []], discard: 0,
  });
  const state = {
    phase: 'title',           // title | play | auditor | clash | draft | over
    round: 0, streak, level,
    you: side(START_LIFE),
    foe: side(START_LIFE + 2 * streak),   // the Auditor hardens per streak
    intent: null,             // { lane, hint } — readable Auditor plan
    draft: null,              // [cardId, cardId, cardId] while drafting
    mulliganUsed: false,
    log: [],
    stats: { played: 0, damageDealt: 0, damageTaken: 0, clashesWon: 0 },
    winner: null,
    rng,
  };
  return state;
}

export function logLine(state, text, kind = '') {
  state.log.unshift({ text, kind });
  state.log = state.log.slice(0, 9);
}

function drawCards(state, who, n) {
  const s = state[who];
  for (let i = 0; i < n && s.hand.length < HAND_CAP; i++) {
    if (s.deck.length === 0) {           // reshuffle the ashes, take 1 fatigue
      s.deck = shuffledDeck(state.rng);
      s.life -= 1;
      logLine(state, `${who === 'you' ? 'You reshuffle' : 'The Auditor reshuffles'} the ashes (−1 Life).`, 'warn');
    }
    s.hand.push(instance(s.deck.pop()));
  }
}

export function startDuel(state) {
  drawCards(state, 'you', 5);
  drawCards(state, 'foe', 5);
  logLine(state, `The audit opens. First to empty the other's Life wins.`);
  beginRound(state);
}

export function mulligan(state) {
  if (state.mulliganUsed || state.round !== 1 || state.phase !== 'play') return false;
  state.mulliganUsed = true;
  state.you.deck.push(...state.you.hand.map((c) => c.cardId));
  state.you.hand = [];
  state.you.deck = shuffledDeck(state.rng);
  drawCards(state, 'you', 5);
  logLine(state, 'You mulligan into a fresh hand.');
  return true;
}

export function beginRound(state) {
  state.round += 1;
  state.phase = 'play';
  for (const who of ['you', 'foe']) {
    const s = state[who];
    s.emberMax = Math.min(3 + state.round - 1, 8) + (who === 'foe' && state.level >= 3 ? 1 : 0);
    s.ember = s.emberMax;
  }
  if (state.round > 1) { drawCards(state, 'you', 2); drawCards(state, 'foe', 2); }
  state.intent = planIntent(state);
  logLine(state, `Round ${state.round} — Ember ${state.you.emberMax}. ${state.intent.hint}`, 'round');
}

// The Auditor telegraphs its strongest affordable play: which lane it
// means to strike, so you can wall that lane or race a different one.
export function planIntent(state) {
  const foe = state.foe;
  const affordable = foe.hand
    .map((c) => cardById(c.cardId))
    .filter((c) => c.cost <= foe.ember)
    .sort((a, b) => b.power - a.power);
  let lane = 0, bestScore = -Infinity;
  for (let l = 0; l < 3; l++) {
    const score = laneTotal(state, 'foe', l) - laneTotal(state, 'you', l)
      + (affordable[0] ? affordable[0].power : 0);
    if (score > bestScore) { bestScore = score; lane = l; }
  }
  const hint = affordable.length
    ? `The Auditor eyes ${LANE_NAMES[lane]} (a ${affordable[0].cost}-Ember card, power ${affordable[0].power}).`
    : 'The Auditor holds its cards this round.';
  return { lane, hint };
}

// Effective clash total of one side of one lane:
//   base power, doubled for non-Ledger cards beside a Ledger card,
//   +2 synergy when two cards in the lane share a suit,
//   +3 per Guard card (defence counts in the same total).
export function laneTotal(state, who, lane) {
  const cards = state[who].lanes[lane];
  const hasLedger = cards.some((c) => cardById(c.cardId).effect?.[0] === 'ledger');
  let total = 0;
  const suits = {};
  for (const inst of cards) {
    const card = cardById(inst.cardId);
    suits[card.suit] = (suits[card.suit] || 0) + 1;
    let p = basePower(inst);
    if (hasLedger && card.effect?.[0] !== 'ledger') p *= 2;
    total += p;
    if (card.effect?.[0] === 'guard') total += 3;
  }
  for (const n of Object.values(suits)) if (n >= 2) total += 2;
  return total;
}

export function synergySuits(state, who, lane) {
  const suits = {};
  for (const inst of state[who].lanes[lane]) {
    const s = cardById(inst.cardId).suit;
    suits[s] = (suits[s] || 0) + 1;
  }
  return Object.keys(suits).filter((s) => suits[s] >= 2);
}

export function canPlay(state, who, inst, lane) {
  const s = state[who];
  return s.ember >= cardById(inst.cardId).cost && s.lanes[lane].length < LANE_CAP;
}

// Play one card from hand into a lane and resolve its effect at once.
// Returns a list of event strings for animation/sound, or null if illegal.
export function playCard(state, who, uid, lane) {
  const s = state[who];
  const other = who === 'you' ? 'foe' : 'you';
  const idx = s.hand.findIndex((c) => c.uid === uid);
  if (idx < 0) return null;
  const inst = s.hand[idx];
  const card = cardById(inst.cardId);
  if (!canPlay(state, who, inst, lane)) return null;
  s.hand.splice(idx, 1);
  s.ember -= card.cost;
  s.lanes[lane].push(inst);
  if (who === 'you') state.stats.played += 1;
  const events = [`play:${who}:${lane}`];
  const apply = (effect) => {
    if (!effect) return;
    const [kind, n] = effect;
    if (kind === 'burn') {
      state[other].life -= n;
      if (who === 'you') state.stats.damageDealt += n; else state.stats.damageTaken += n;
      events.push(`burn:${other}:${n}`);
    } else if (kind === 'drain') {
      s.life = Math.min(s.maxLife, s.life + n);
      events.push(`drain:${who}:${n}`);
    } else if (kind === 'draw') drawCards(state, who, n);
    else if (kind === 'surge') s.ember += n;
    else if (kind === 'weaken') {
      for (const foeCard of state[other].lanes[lane]) foeCard.weak += n;
      events.push(`weaken:${other}:${lane}`);
    }
  };
  apply(card.effect);
  apply(card.also);
  logLine(state, `${who === 'you' ? 'You play' : 'Auditor plays'} ${card.name} (${card.power}) → ${LANE_NAMES[lane]}.`);
  checkOver(state);
  return events;
}

// The Auditor's whole turn, one card at a time so main.js can animate
// each play. Greedy and readable: strongest affordable card first,
// into the lane where it flips the clash or spills the most damage,
// honouring its telegraphed intent lane when scores are close.
export function auditorStep(state) {
  const foe = state.foe;
  const options = foe.hand
    .filter((inst) => cardById(inst.cardId).cost <= foe.ember)
    .sort((a, b) => cardById(b.cardId).power / cardById(b.cardId).cost
                  - cardById(a.cardId).power / cardById(a.cardId).cost);
  if (options.length === 0) return null;
  const inst = options[0];
  const card = cardById(inst.cardId);
  let bestLane = -1, bestScore = -Infinity;
  for (let l = 0; l < 3; l++) {
    if (foe.lanes[l].length >= LANE_CAP) continue;
    const before = laneTotal(state, 'foe', l) - laneTotal(state, 'you', l);
    foe.lanes[l].push(inst);
    const after = laneTotal(state, 'foe', l) - laneTotal(state, 'you', l);
    foe.lanes[l].pop();
    let score = (after - before) * 2 + Math.max(0, after) * 3;
    if (before <= 0 && after > 0) score += 6;               // flipping a lane
    if (state.intent && l === state.intent.lane) score += 2; // as telegraphed
    if (card.effect?.[0] === 'weaken' && state.you.lanes[l].length) score += 3;
    if (score > bestScore) { bestScore = score; bestLane = l; }
  }
  if (bestLane < 0) return null;
  return playCard(state, 'foe', inst.uid, bestLane);
}

// Resolve all three lanes. Returns per-lane results for animation.
export function clash(state) {
  const results = [];
  for (let lane = 0; lane < 3; lane++) {
    const mine = laneTotal(state, 'you', lane);
    const theirs = laneTotal(state, 'foe', lane);
    const diff = mine - theirs;
    const result = { lane, mine, theirs, damageTo: null, damage: 0 };
    if (diff > 0) {
      const dealt = Math.min(diff, LANE_DAMAGE_CAP);
      state.foe.life -= dealt;
      state.stats.damageDealt += dealt;
      state.stats.clashesWon += 1;
      result.damageTo = 'foe'; result.damage = dealt;
      burnLane(state, 'foe', lane); wearLane(state, 'you', lane);
      logLine(state, `${LANE_NAMES[lane]}: ${mine} beats ${theirs} — Auditor takes ${dealt}.`, 'good');
    } else if (diff < 0) {
      const taken = Math.min(-diff, LANE_DAMAGE_CAP);
      state.you.life -= taken;
      state.stats.damageTaken += taken;
      result.damageTo = 'you'; result.damage = taken;
      burnLane(state, 'you', lane); wearLane(state, 'foe', lane);
      logLine(state, `${LANE_NAMES[lane]}: ${theirs} beats ${mine} — you take ${taken}.`, 'bad');
    } else if (mine > 0) {
      burnLane(state, 'you', lane); burnLane(state, 'foe', lane);
      logLine(state, `${LANE_NAMES[lane]}: ${mine} meets ${theirs} — both sides burn.`, 'warn');
    }
    results.push(result);
  }
  for (const who of ['you', 'foe'])
    for (const laneCards of state[who].lanes)
      for (const c of laneCards) c.weak = 0;
  checkOver(state);
  return results;
}

function burnLane(state, who, lane) {
  state[who].discard += state[who].lanes[lane].length;
  state[who].lanes[lane] = [];
}
function wearLane(state, who, lane) {
  state[who].lanes[lane] = state[who].lanes[lane].filter((c) => {
    c.wear += 1;
    if (basePower(c) <= 0) { state[who].discard += 1; return false; }
    return true;
  });
}

export function checkOver(state) {
  if (state.phase === 'over') return true;
  if (state.foe.life <= 0 || state.you.life <= 0) {
    state.phase = 'over';
    state.winner = state.foe.life <= 0 && state.you.life > 0 ? 'you'
      : state.you.life <= 0 && state.foe.life > 0 ? 'foe'
      : state.you.life >= state.foe.life ? 'you' : 'foe';
    logLine(state, state.winner === 'you' ? 'The ledger balances in your favour.' : 'The Auditor closes the book on you.',
      state.winner === 'you' ? 'good' : 'bad');
    return true;
  }
  return false;
}

// Between rounds you draft 1 of 3 bonus cards into your hand — the
// decision that bends a losing deck toward a suit or an answer.
export function offerDraft(state) {
  const pool = shuffledDeck(state.rng);
  state.draft = pool.slice(0, 3);
  state.phase = 'draft';
  return state.draft;
}
export function takeDraft(state, cardId) {
  if (state.phase !== 'draft' || !state.draft.includes(cardId)) return false;
  if (state.you.hand.length < HAND_CAP) state.you.hand.push(instance(cardId));
  logLine(state, `Drafted ${cardById(cardId).name} into your hand.`, 'good');
  state.draft = null;
  beginRound(state);
  return true;
}
