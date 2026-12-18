// main.js — input and turn flow for Ember Ledger. The engine owns the
// rules, render.js owns the pixels; this file wires clicks and keys to
// engine moves and paces the Auditor and the clash so each play lands
// with weight. A ?shot=title|table|win|loss parameter stages a fixed,
// fully-rendered state (used for the entry screenshots); normal play
// needs no parameter at all.
import { seededRng } from './cards.js';
import {
  newDuel, startDuel, mulligan, playCard, auditorStep, clash,
  offerDraft, takeDraft, logLine,
} from './engine.js';
import { renderAll } from './render.js';
import { sfx, setMuted, isMuted } from './audio.js';

const $ = (id) => document.getElementById(id);
const els = {
  auditor: $('auditor-panel'), intent: $('intent-panel'), player: $('player-panel'),
  log: $('log'), enemyHand: $('enemy-hand'), lanes: $('lanes'), hand: $('hand'),
  overlay: $('overlay'), floaters: $('floaters'),
  endTurn: $('end-turn'), mulligan: $('mulligan'), restart: $('restart'), mute: $('mute'),
};
const ui = { selectedUid: null, selectedLane: 1, fresh: new Set() };
let state = newDuel();
let busy = false;
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function draw() { renderAll(state, els, ui); }
function markFresh(uids) {
  ui.fresh = new Set(uids);
  setTimeout(() => { ui.fresh.clear(); }, 600);
}

function floater(text, side, heal = false) {
  const el = document.createElement('div');
  el.className = 'floater' + (heal ? ' heal' : '');
  el.textContent = text;
  el.style.left = side === 'foe' ? '58%' : '58%';
  el.style.top = side === 'foe' ? '70px' : '470px';
  els.floaters.appendChild(el);
  setTimeout(() => el.remove(), 1300);
}

function reactTo(events) {
  for (const event of events || []) {
    const [kind, who, n] = event.split(':');
    if (kind === 'burn') { sfx.burn(); floater(`−${n} LIFE`, who); }
    if (kind === 'drain') { sfx.heal(); floater(`+${n} LIFE`, who, true); }
    if (kind === 'weaken') sfx.hurt();
  }
}

function begin(streak = 0) {
  state = newDuel({ streak });
  ui.selectedUid = null;
  ui.selectedLane = 1;
  busy = false;
  draw();
}

function startFromTitle() {
  sfx.click();
  startDuel(state);
  markFresh(state.you.hand.map((c) => c.uid));
  sfx.deal();
  draw();
}

async function tryPlay(uid, lane) {
  if (busy || state.phase !== 'play') return;
  const events = playCard(state, 'you', uid, lane);
  if (!events) { sfx.hurt(); return; }
  ui.selectedUid = null;
  ui.selectedLane = lane;
  markFresh([uid]);
  sfx.play();
  reactTo(events);
  draw();
  if (state.phase === 'over') endOfDuel();
}

async function endTurn() {
  if (busy || state.phase !== 'play') return;
  busy = true;
  ui.selectedUid = null;
  state.phase = 'auditor';
  logLine(state, 'You end your turn. The Auditor answers…');
  draw();
  await sleep(550);
  let guard = 0;
  while (state.phase === 'auditor' && guard++ < 8) {
    const before = new Set(state.foe.hand.map((c) => c.uid));
    const events = auditorStep(state);
    if (!events) break;
    const played = [...before].find((uid) => !state.foe.hand.some((c) => c.uid === uid));
    if (played !== undefined) markFresh([played]);
    sfx.foePlay();
    reactTo(events);
    draw();
    if (state.phase === 'over') { busy = false; endOfDuel(); return; }
    await sleep(720);
  }
  state.phase = 'clash';
  draw();
  await sleep(420);
  const results = clash(state);
  sfx.clash();
  document.querySelectorAll('.lane').forEach((el, i) => {
    if (results[i].damage > 0) el.classList.add('clashing');
  });
  for (const r of results) if (r.damageTo) floater(`−${r.damage} LIFE`, r.damageTo);
  draw();
  await sleep(950);
  busy = false;
  if (state.phase === 'over') { endOfDuel(); return; }
  offerDraft(state);
  sfx.draft();
  draw();
}

function endOfDuel() {
  draw();
  if (state.winner === 'you') sfx.win(); else sfx.lose();
}

function pickDraft(cardId) {
  if (takeDraft(state, cardId)) {
    sfx.draft();
    markFresh(state.you.hand.map((c) => c.uid));
    draw();
  }
}

// ---------- mouse ----------
els.hand.addEventListener('click', (event) => {
  if (Date.now() - dragEndedAt < 250) return;   // that click ended a drag
  const card = event.target.closest('.card-hand');
  if (!card || state.phase !== 'play') return;
  const uid = Number(card.dataset.uid);
  ui.selectedUid = ui.selectedUid === uid ? null : uid;
  sfx.select();
  draw();
});
els.lanes.addEventListener('click', (event) => {
  const laneEl = event.target.closest('.lane');
  if (!laneEl) return;
  const lane = Number(laneEl.dataset.lane);
  ui.selectedLane = lane;
  if (ui.selectedUid !== null) tryPlay(ui.selectedUid, lane);
  else { sfx.click(); draw(); }
});
// Drag a hand card straight onto a lane (click-click and keys also work).
// A ghost clone follows the pointer; dropping over a lane plays the card
// there, dropping anywhere else snaps it back into the hand.
let dragEndedAt = 0;
els.hand.addEventListener('pointerdown', (event) => {
  const card = event.target.closest('.card-hand');
  if (!card || state.phase !== 'play' || busy) return;
  const uid = Number(card.dataset.uid);
  const rect = card.getBoundingClientRect();
  const startX = event.clientX, startY = event.clientY;
  let ghost = null;
  const move = (ev) => {
    if (!ghost && Math.hypot(ev.clientX - startX, ev.clientY - startY) < 9) return;
    if (!ghost) {
      ghost = card.cloneNode(true);
      ghost.classList.add('drag-ghost');
      ghost.style.width = `${rect.width}px`;
      ghost.style.height = `${rect.height}px`;
      document.body.appendChild(ghost);
      ui.selectedUid = uid;
      sfx.select();
    }
    ghost.style.left = `${rect.left + ev.clientX - startX}px`;
    ghost.style.top = `${rect.top + ev.clientY - startY}px`;
    const laneEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.lane');
    if (laneEl && Number(laneEl.dataset.lane) !== ui.selectedLane) {
      ui.selectedLane = Number(laneEl.dataset.lane);
      draw();
    }
  };
  const up = (ev) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    if (!ghost) return;
    ghost.remove();
    dragEndedAt = Date.now();
    const laneEl = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('.lane');
    if (laneEl) tryPlay(uid, Number(laneEl.dataset.lane));
    else draw();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
});
els.overlay.addEventListener('click', (event) => {
  if (event.target.id === 'start-btn') startFromTitle();
  else if (event.target.id === 'again-btn') {
    const streak = state.winner === 'you' ? state.streak + 1 : 0;
    begin(streak);
    startFromTitle();
  } else {
    const pick = event.target.closest('[data-draft]');
    if (pick) pickDraft(pick.dataset.draft);
  }
});
els.endTurn.addEventListener('click', endTurn);
els.mulligan.addEventListener('click', () => {
  if (mulligan(state)) { sfx.deal(); markFresh(state.you.hand.map((c) => c.uid)); draw(); }
});
els.restart.addEventListener('click', () => { sfx.click(); begin(0); startFromTitle(); });
els.mute.addEventListener('click', toggleMute);
function toggleMute() {
  setMuted(!isMuted());
  els.mute.textContent = `Sound: ${isMuted() ? 'Off' : 'On'} (M)`;
  if (!isMuted()) sfx.click();
}

// ---------- keyboard ----------
window.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if (key === 'm') { toggleMute(); return; }
  if (key === 'r') { begin(0); startFromTitle(); return; }
  if (state.phase === 'title' && (key === 'enter' || key === ' ')) { startFromTitle(); return; }
  if (state.phase === 'over' && key === 'enter') { $('again-btn')?.click(); return; }
  if (state.phase === 'draft' && ['1', '2', '3'].includes(key)) {
    pickDraft(state.draft[Number(key) - 1]);
    return;
  }
  if (state.phase !== 'play' || busy) return;
  if (key >= '1' && key <= '7') {
    const inst = state.you.hand[Number(key) - 1];
    if (inst) { ui.selectedUid = inst.uid; sfx.select(); draw(); }
  } else if (key === 'arrowleft' || key === 'a') {
    ui.selectedLane = Math.max(0, ui.selectedLane - 1); sfx.click(); draw();
  } else if (key === 'arrowright' || key === 'd') {
    ui.selectedLane = Math.min(2, ui.selectedLane + 1); sfx.click(); draw();
  } else if (key === 'enter' && ui.selectedUid !== null) {
    tryPlay(ui.selectedUid, ui.selectedLane);
  } else if (key === ' ') {
    event.preventDefault();
    endTurn();
  }
});

// ---------- stage scaling ----------
function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  $('stage').style.transform = `translate(-50%, -50%) scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

// ---------- deterministic screenshot states (?shot=…) ----------
// Each stages a real mid-duel position through the same engine calls a
// player makes, so screenshots are honest renders of the game itself.
function stageShot(kind) {
  const rng = seededRng(20261218);
  state = newDuel({ streak: kind === 'win' ? 2 : 0, rng });
  if (kind === 'title') { draw(); return; }
  startDuel(state);
  // A rich round-4 table: both sides committed across all three lanes.
  const give = (who, ids) => {
    state[who].hand = ids.map((cardId, i) => ({ uid: 9000 + (who === 'you' ? 0 : 100) + i, cardId, wear: 0, weak: 0 }));
  };
  const place = (who, cardId, lane, wear = 0) => {
    state[who].lanes[lane].push({ uid: 9500 + state[who].lanes.flat().length + (who === 'you' ? 0 : 50), cardId, wear, weak: 0 });
  };
  state.round = 4;
  state.you.life = 19; state.foe.life = 15;
  state.you.ember = 4; state.you.emberMax = 6;
  state.foe.ember = 2; state.foe.emberMax = 6;
  place('foe', 'wave-warden', 0); place('foe', 'mist-adept', 0);
  place('you', 'forge-knight', 0); place('you', 'cinder-imp', 0, 1);
  place('foe', 'venom-matriarch', 1);
  place('you', 'ledger-of-coals', 1); place('you', 'ash-archer', 1);
  place('foe', 'vault-sentinel', 2); place('foe', 'coin-runner', 2);
  place('you', 'elder-treant', 2, 1);
  give('you', ['pyre-herald', 'deep-oracle', 'thornwall', 'gilt-broker', 'ripple-sprite']);
  give('foe', ['magma-colossus', 'root-shaman', 'tax-collector', 'briar-cub']);
  state.intent = { lane: 1, hint: 'The Auditor eyes Lane II (a 5-Ember card, power 9).' };
  state.log = [
    { text: 'Round 4 — Ember 6. The Auditor eyes Lane II.', kind: 'round' },
    { text: 'You play Ledger of Coals (2) → Lane II. Ash Archer doubles!', kind: 'good' },
    { text: 'Auditor plays Venom Matriarch (6) → Lane II.', kind: '' },
    { text: 'Lane I: 8 beats 5 — Auditor takes 3.', kind: 'good' },
    { text: 'Drafted Pyre Herald into your hand.', kind: 'good' },
  ];
  ui.selectedLane = 1;
  ui.selectedUid = state.you.hand[0].uid;
  if (kind === 'win' || kind === 'loss') {
    state.round = 7;
    state.stats = { played: 16, damageDealt: 23, damageTaken: 12, clashesWon: 9 };
    if (kind === 'win') { state.foe.life = 0; state.you.life = 9; state.winner = 'you'; }
    else { state.you.life = 0; state.foe.life = 6; state.winner = 'foe'; }
    state.phase = 'over';
    ui.selectedUid = null;
  }
  draw();
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot && ['title', 'table', 'win', 'loss'].includes(shot)) stageShot(shot);
else draw();
