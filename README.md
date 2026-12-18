# Ember Ledger — a three-lane card duel

[![make.fun bounty](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/Mumet69/best-card-game-20261218-0000/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/Mumet69/best-card-game-20261218-0000/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000)

An original card game built for the [make.fun "Make the best card game" bounty](https://make.fun/bounty/best-card-game-20261218-0000).

## The game

You duel **The Auditor** across three lanes. Each round you gain Ember, read the
Auditor's telegraphed intent — which lane it will strike, and with how much
power — then commit your own cards: wall the threatened lane, or race the
others. When both sides are done, every lane clashes: the stronger total spills
its margin into the loser's Life (capped per lane), the losing cards burn, and
the winners wear down.

- **24 unique cards** in four suits, told apart by colour and shape:
  Ember ▲ burns, Tide ● draws and weakens, Thorn ◆ drains, Gilt ■ surges.
- **Combos**: same-suit pairs gain synergy power; a Ledger card doubles the
  rest of its lane; Guards fortify a lane.
- **Draft** one of three cards between rounds, mulligan your opening hand, and
  chase a win streak — each victory raises the Auditor's level and Life.
- Mouse (click or drag) and keyboard (1–7 pick a card, ←/→ choose a lane,
  Enter play, Space end turn, R restart, M mute). Synthesised WebAudio sound,
  no assets, no network requests.

## Play

Serve the `game/` folder with any static HTTP server and open `index.html`
in a desktop browser:

```sh
npx serve game   # or: python3 -m http.server -d game
```

## Layout

- `game/index.html`, `game/css/style.css` — page and table styling
- `game/src/cards.js` — the card pool and suit definitions
- `game/src/engine.js` — duel rules, clash resolution, the Auditor's AI
- `game/src/render.js` — DOM rendering of the table, hands and screens
- `game/src/main.js` — input, turn flow, draft and streak handling
- `game/src/audio.js` — WebAudio sound synthesis
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — title, mid-duel table, victory and defeat, rendered by the
  game itself

## License

MIT — see [LICENSE](LICENSE).
