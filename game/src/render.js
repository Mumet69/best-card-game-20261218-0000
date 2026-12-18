// render.js — draws the whole table from engine state. Cards are DOM
// with procedural SVG art per suit (triangles, circles, diamonds,
// squares — shape and colour together, never text alone), so every
// value stays legible even when a screenshot shrinks to a thumbnail.
import { SUITS, cardById } from './cards.js';
import { LANE_NAMES, basePower, laneTotal, synergySuits } from './engine.js';

const esc = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Deterministic pseudo-random from a card id, for stable card art.
function hashOf(text) {
  let h = 2166136261;
  for (const ch of text) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; return ((h >>> 0) % 1000) / 1000; };
}

// Procedural illustration: a big suit sigil over a field of small suit
// shapes, denser and larger for stronger cards.
export function cardArt(card) {
  const suit = SUITS[card.suit];
  const rand = hashOf(card.id);
  const shape = (x, y, r, fill, opacity) => {
    if (suit.shape === 'triangle') return `<path d="M${x} ${y - r} L${x + r} ${y + r} L${x - r} ${y + r} Z" fill="${fill}" opacity="${opacity}"/>`;
    if (suit.shape === 'circle') return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" opacity="${opacity}"/>`;
    if (suit.shape === 'diamond') return `<path d="M${x} ${y - r} L${x + r * 0.72} ${y} L${x} ${y + r} L${x - r * 0.72} ${y} Z" fill="${fill}" opacity="${opacity}"/>`;
    return `<rect x="${x - r * 0.8}" y="${y - r * 0.8}" width="${r * 1.6}" height="${r * 1.6}" rx="2" fill="${fill}" opacity="${opacity}"/>`;
  };
  let field = '';
  const count = 7 + card.power;
  for (let i = 0; i < count; i++) {
    field += shape(8 + rand() * 84, 8 + rand() * 54, 2.5 + rand() * 5, suit.color, (0.16 + rand() * 0.3).toFixed(2));
  }
  const big = shape(50, 36, 17 + Math.min(9, card.power), suit.color, 0.95);
  const halo = `<circle cx="50" cy="36" r="27" fill="none" stroke="${suit.color}" stroke-width="1.6" opacity="0.55"/>`
    + `<circle cx="50" cy="36" r="22" fill="${suit.deep}" opacity="0.55"/>`;
  return `<svg viewBox="0 0 100 72" preserveAspectRatio="none" aria-hidden="true">`
    + `<rect width="100" height="72" fill="${suit.deep}"/>${field}${halo}${big}</svg>`;
}

// One face-up card. `size` is 'hand' (large) or 'lane' (compact).
export function cardHtml(inst, { size = 'hand', selected = false, affordable = true, fresh = false, index = null } = {}) {
  const card = cardById(inst.cardId);
  const suit = SUITS[card.suit];
  const power = basePower(inst);
  const worn = power !== card.power;
  const classes = ['card', `suit-${card.suit}`, `card-${size}`,
    selected ? 'selected' : '', affordable ? '' : 'unaffordable', fresh ? 'fresh' : ''].join(' ');
  return `<article class="${classes}" data-uid="${inst.uid}" style="--suit:${suit.color};--deep:${suit.deep}"
      title="${esc(card.name)} — cost ${card.cost}, power ${power}, ${esc(card.text)}">
    <header><span class="cost" title="Ember cost"><span>${card.cost}</span></span>
      <span class="suit-glyph" title="${suit.name}">${suit.glyph}</span></header>
    <div class="art">${cardArt(card)}</div>
    <h3>${esc(card.name)}</h3>
    <p class="effect">${esc(card.text)}</p>
    <footer><span class="suit-name">${suit.glyph} ${suit.name}</span>
      <span class="power${worn ? ' worn' : ''}" title="Power">${power}</span></footer>
    ${index !== null ? `<span class="key-hint">${index + 1}</span>` : ''}
  </article>`;
}

export function cardBackHtml(small = false) {
  return `<div class="card-back${small ? ' small' : ''}" aria-hidden="true"><span>▲●◆■</span></div>`;
}

function emberPips(side) {
  let pips = '';
  for (let i = 0; i < side.emberMax; i++)
    pips += `<span class="pip${i < side.ember ? ' lit' : ''}"></span>`;
  return `<span class="pips" title="Ember ${side.ember}/${side.emberMax}">${pips}</span>`;
}

function lifeBar(side) {
  const pct = Math.max(0, Math.min(100, (side.life / side.maxLife) * 100));
  return `<div class="life-bar"><div style="width:${pct}%"></div></div>`;
}

export function renderPanels(state, els) {
  els.auditor.innerHTML = `
    <div class="duelist foe">
      <div class="avatar foe-avatar">A</div>
      <div class="duelist-main">
        <div class="duelist-name">THE AUDITOR <span class="level">Lv ${state.level}</span></div>
        ${lifeBar(state.foe)}
        <div class="duelist-nums"><span class="life-num foe-life">${state.foe.life}</span> LIFE
          <span class="ember-num">${state.foe.ember}/${state.foe.emberMax} EMBER</span></div>
        ${emberPips(state.foe)}
      </div>
    </div>`;
  els.intent.innerHTML = state.intent && state.phase !== 'over'
    ? `<div class="intent-title">AUDITOR INTENT</div>
       <div class="intent-lane">Strikes ${LANE_NAMES[state.intent.lane]}</div>
       <p>${esc(state.intent.hint)}</p>`
    : `<div class="intent-title">AUDITOR INTENT</div><p>—</p>`;
  els.player.innerHTML = `
    <div class="duelist you">
      <div class="avatar you-avatar">Y</div>
      <div class="duelist-main">
        <div class="duelist-name">YOU <span class="level">Streak ${state.streak}</span></div>
        ${lifeBar(state.you)}
        <div class="duelist-nums"><span class="life-num you-life">${state.you.life}</span> LIFE
          <span class="ember-num">${state.you.ember}/${state.you.emberMax} EMBER</span></div>
        ${emberPips(state.you)}
      </div>
    </div>
    <div class="round-line">ROUND <b>${Math.max(1, state.round)}</b> · Deck ${state.you.deck.length} · Ashes ${state.you.discard}</div>`;
  els.log.innerHTML = state.log
    .map((entry) => `<li class="${entry.kind}">${esc(entry.text)}</li>`).join('');
}

export function renderTable(state, els, ui) {
  els.enemyHand.innerHTML =
    `<span class="hand-label">Auditor hand · ${state.foe.hand.length}</span>`
    + state.foe.hand.map(() => cardBackHtml(true)).join('');

  els.lanes.innerHTML = [0, 1, 2].map((lane) => {
    const mine = laneTotal(state, 'you', lane);
    const theirs = laneTotal(state, 'foe', lane);
    const verdict = mine > theirs ? 'winning' : mine < theirs ? 'losing' : 'tied';
    const synYou = synergySuits(state, 'you', lane);
    const synFoe = synergySuits(state, 'foe', lane);
    const badge = (suits) => suits.length
      ? `<span class="synergy">${suits.map((s) => SUITS[s].glyph).join('')} synergy +2</span>` : '';
    const intentHere = state.intent && state.intent.lane === lane && state.phase === 'play';
    return `<section class="lane ${verdict}${ui.selectedLane === lane ? ' chosen' : ''}${intentHere ? ' intent-lane' : ''}"
        data-lane="${lane}" aria-label="${LANE_NAMES[lane]}">
      <div class="lane-cards foe-cards">${state.foe.lanes[lane]
        .map((inst) => cardHtml(inst, { size: 'lane', fresh: ui.fresh.has(inst.uid) })).join('')
        || '<div class="empty-slot">empty</div>'}</div>
      <div class="clash-line">
        <span class="lane-name">${LANE_NAMES[lane]}${intentHere ? ' ⚠' : ''}</span>
        <span class="total foe-total">${theirs}</span><span class="vs">VS</span>
        <span class="total you-total">${mine}</span>
        ${badge(synFoe)}${badge(synYou)}
      </div>
      <div class="lane-cards you-cards" data-lane="${lane}">${state.you.lanes[lane]
        .map((inst) => cardHtml(inst, { size: 'lane', fresh: ui.fresh.has(inst.uid) })).join('')
        || '<div class="empty-slot">click to play here</div>'}</div>
    </section>`;
  }).join('');

  els.hand.innerHTML = `<span class="hand-label you-label">Your hand · ${state.you.hand.length}</span>`
    + state.you.hand.map((inst, i) => cardHtml(inst, {
        size: 'hand', index: i,
        selected: ui.selectedUid === inst.uid,
        affordable: cardById(inst.cardId).cost <= state.you.ember,
        fresh: ui.fresh.has(inst.uid),
      })).join('');
}

const HOW_TO = `
  <div class="how-to">
    <div><b>1 · PLAY</b><span>Spend Ember, drop cards into 3 lanes. Click a card, then a lane (or keys 1–7, ←→, Enter).</span></div>
    <div><b>2 · READ</b><span>The Auditor telegraphs its strike lane. Wall it — or race another lane.</span></div>
    <div><b>3 · CLASH</b><span>Stronger lane spills the difference into Life (max 5). Losers burn, winners wear down.</span></div>
    <div><b>COMBOS</b><span>▲ Ember burn · ● Tide draw/weaken · ◆ Thorn drain · ■ Gilt surge. Same-suit pairs +2. A Ledger card doubles its lane.</span></div>
  </div>`;

export function renderOverlay(state, els, ui) {
  const fan = ['magma-colossus', 'ledger-of-tides', 'elder-treant', 'golden-titan', 'pyre-herald']
    .map((id, i) => `<div class="fan-card" style="--tilt:${(i - 2) * 9}deg;--lift:${Math.abs(i - 2) * 10}px">`
      + cardHtml({ uid: -i - 1, cardId: id, wear: 0, weak: 0 }, { size: 'hand' }) + '</div>').join('');

  if (state.phase === 'title') {
    els.overlay.innerHTML = `<div class="sheet title-sheet">
      <p class="kicker">A THREE-LANE CARD DUEL</p>
      <h2 class="game-title">EMBER LEDGER</h2>
      <p class="tagline">Out-play <b>The Auditor</b>: read its intent, combo your suits,
        and spill every lane into its Life before it closes the book on yours.</p>
      <div class="fan">${fan}</div>
      ${HOW_TO}
      <button id="start-btn" type="button">▶ &nbsp;START THE AUDIT</button>
      <p class="fine">Mouse + keyboard · sound on (M) · win to raise the Auditor's level and chase a streak</p>
    </div>`;
  } else if (state.phase === 'draft') {
    els.overlay.innerHTML = `<div class="sheet draft-sheet">
      <p class="kicker">ROUND ${state.round} SETTLED — DRAFT</p>
      <h2 class="sheet-title">Take one card into your hand</h2>
      <div class="draft-row">${state.draft.map((id) =>
        `<button class="draft-pick" type="button" data-draft="${id}">`
        + cardHtml({ uid: -99, cardId: id, wear: 0, weak: 0 }, { size: 'hand' }) + '</button>').join('')}
      </div>
      <p class="fine">Life — You ${state.you.life} · Auditor ${state.foe.life}. The next round's Ember grows.</p>
    </div>`;
  } else if (state.phase === 'over') {
    const won = state.winner === 'you';
    els.overlay.innerHTML = `<div class="sheet end-sheet ${won ? 'victory' : 'defeat'}">
      <p class="kicker">${won ? 'THE BOOKS BALANCE' : 'THE BOOK CLOSES'}</p>
      <h2 class="sheet-title big">${won ? 'VICTORY' : 'DEFEAT'}</h2>
      <p class="tagline">${won
        ? `The Auditor's Life hit ${state.foe.life}. Level ${state.level + 1} will audit harder — hotter Ember, deeper Life.`
        : `Your Life hit ${state.you.life} in round ${state.round}. Wall the telegraphed lane, draft toward one suit, and race again.`}</p>
      <div class="stats">
        <div><b>${state.round}</b><span>Rounds</span></div>
        <div><b>${state.stats.played}</b><span>Cards played</span></div>
        <div><b>${state.stats.damageDealt}</b><span>Damage dealt</span></div>
        <div><b>${state.stats.clashesWon}</b><span>Lanes won</span></div>
        <div><b>${won ? state.streak + 1 : 0}</b><span>Win streak</span></div>
      </div>
      <button id="again-btn" type="button">↻ &nbsp;${won ? 'NEXT AUDIT (LV ' + (state.level + 1) + ')' : 'PLAY AGAIN'}</button>
    </div>`;
  } else {
    els.overlay.innerHTML = '';
  }
  els.overlay.classList.toggle('visible', els.overlay.innerHTML !== '');
}

export function renderAll(state, els, ui) {
  renderPanels(state, els);
  renderTable(state, els, ui);
  renderOverlay(state, els, ui);
  els.endTurn.disabled = state.phase !== 'play';
  els.endTurn.textContent = state.phase === 'auditor' ? 'Auditor plays…'
    : state.phase === 'clash' ? 'Clashing…' : 'End Turn ▶';
  els.mulligan.disabled = !(state.phase === 'play' && state.round === 1 && !state.mulliganUsed);
}
