# Sepak Kilat — 3v3 Arcade Soccer

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/hilmadenada/sepak-kilat/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/hilmadenada/sepak-kilat/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

**Bounty:** [Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600) — $100 USDC, 50 paid places, 1st $20. No entry fee.

A floodlit night derby: CORAL vs AZUR, 3v3 on a walled top-down pitch, 90-second matches, golden goal on a draw. Chase the loose ball, dribble with a soft touch, shoot (aim bends with the held direction) or pass — or, without the ball, slide in with a tackle and switch to the teammate nearest the ball. Goals bring hit-stop, a stadium flash, confetti in the scorer's colour, a jumping crowd, a big italic GOOOL! banner and a three-note horn, all synthesized live with Web Audio.

## Three ways to play, on the title screen at once

- **Quick Match** — 1P vs AI, 3v3, 90 seconds + golden goal. Role-based AI (~94% of your speed) chases, supports and defends.
- **2-Player Versus** — two humans on one shared keyboard: P1 WASD + Space + K, P2 arrows + Enter + L.
- **Penalty Shootout** — a genuinely different loop: AIM / POWER / DIVE, outscore the keeper in 5 kicks, sudden death on a tie.

The title screen is alive: an attract-mode AI-vs-AI match plays behind the cards and scores goals.

## Controls

| Input | Action |
| --- | --- |
| WASD / Arrows (P1) | Move selected player |
| Space (P1) | Shoot (with ball) / Tackle (without) |
| K or X (P1) | Pass (with ball) / Switch player (without) |
| Arrows / Enter / L (P2) | Move / Shoot-Tackle / Pass-Switch |
| 1 / 2 / 3 or click a card | Pick a mode |
| P / Esc | Pause · M mute · Enter rematch |

Touch: drag the left side for a joystick, two big right-hand buttons that relabel with possession. On phones the pitch rotates 90°.

## Play

```sh
node serve.ts   # then open http://localhost:8080
```

## Tests

```sh
node tests/smoke.mjs      # world rules, no browser
node tests/shots.mjs      # captures the 4 screenshots at 1280x720, quality 90
node tests/playtest.mjs   # full match + shootout by real keyboard input
```

## Layout

- `game/index.html` — the page
- `game/src/config.js` — every tuning number and colour
- `game/src/random.js` — seeded RNG (deterministic screenshots)
- `game/src/world.js` — match physics, role AI, shootout, attract mode
- `game/src/render.js` — canvas drawing (state-driven, deterministic)
- `game/src/input.js` — keyboard + touch
- `game/src/audio.js` — procedural Web Audio
- `game/src/shots.js` — the four screenshot scenes
- `game/src/main.js` — boot + fixed-step loop
- `main.ts` — hands game/ + screenshots/ in with a dossier
- `design/design.md` — the design doc
