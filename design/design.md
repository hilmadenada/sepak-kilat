# Design — Sepak Kilat (3v3 Arcade Soccer)

Design doc for make.fun **"Make the best soccer game"**
(`best-soccer-game-20261207-1600`). $100 USDC, 50 places paid
(1st $20, 2nd $11, 3rd $7, 4th $5, 5th $3, 6–14 $2, 15–50 $1).
No entry fee. Opens 7 Dec 2026 23:00 WIB, closes 8 Dec 2026 23:00 WIB.
0 participants at discovery.

**Status: EXPLORATORY (no make.fun soccer history — see §1).**
Build starts in a FRESH session at 23:00 WIB 7 Dec 2026; this doc is prep
only. No entry code is written here and no GitHub repo is created before
opening — transcripts from before opening are rejected by the kit
(`thinking_in_window`), same lesson as the point-and-click bounty.

## 1. Winner-algorithm-first verdict

**No prior soccer bounty exists on make.fun.** A web search for past
make.fun soccer-game bounties and winning entries returned no soccer
bounty at all (only unrelated $2 one-liner bounties). There is no past
round, leaderboard, or winning entry to copy. Per
`~/workspace/makefun/tools/winner-algorithm-first.md` step 5, this is
stated explicitly: the winning approach below is synthesized from the
best-known HTML5 arcade soccer games, not from make.fun history, and
the entry is marked exploratory — never presented as competitive
without evidence.

**The winning approach (synthesized, with sources):**

The best browser soccer games all converge on the same shape — a
**3v3 arcade goal loop on a walled pitch, 90-second matches, context
actions, role-based AI, and heavy goal juice** — and the make.fun
lessons from our own entries add one more requirement: **a second
visible way to play in frame 1**.

1. **3v3, walled pitch, top-down** — "Pitch — 3v3 Arcade Soccer"
   (anagnorisis.cloud): 90-second match, two teams, walls keep the ball
   alive so play is continuous and pinball-like; no throw-ins, no
   stoppages. This is the format every tutorial and every successful
   browser soccer game uses (sorceress.games browser-goal-loop guide:
   "one top-down pitch, two goals on the left and right edges, keyboard
   movement, a ball that slows with friction, kick on Space, a 90-second
   match timer").
2. **Context actions, not a button per skill** — Pitch: with the ball the
   buttons are Shoot and Pass; without it they become Tackle (a
   committed sliding lunge with a cooldown) and Switch. Passing hands
   control to the receiver; a teammate winning a tackle hands control
   to them. Shots bend with the held direction, so near-post / far-post
   is the player's choice. Super Liquid Soccer (Punyrobot) adds the same
   pattern at 7-a-side: pass, shoot, chip, through-pass, switch player.
3. **Role-based AI, slightly weaker than the player** — Pitch: both
   squads run the same role system, re-assigned continuously — nearest
   player chases (with ball-flight prediction and tackle attempts), one
   supports ahead of the ball looking for a lane, one defends the
   corridor between ball and goal. Carriers dribble around pressure,
   shoot inside range when the lane is open, offload under pressure.
   The CPU runs at ~94% of the player's top speed with slightly worse
   shot accuracy: beatable, never passive. Slime Soccer uses the same
   core (AI runs toward the ball's predicted position) at fixed 1/120 s
   steps so physics is frame-rate independent.
4. **Goal juice is the product** — Pitch: goals trigger a hit-stop,
   stadium flash, confetti in the scorer's colour, and a kickoff for
   the conceding side; crowd pixels jump, ball trails, grass chips off
   tackles, screen shake, a big italic GOAL! banner. All audio is
   procedural Web Audio (kick thumps, whistles, crowd-noise swells, a
   three-note goal horn) with a persistent mute toggle. Soccer Legends
   2026 (MadPuffers) adds the same lesson at the top end: a charged
   Supershot meter, slide tackles, and jump volleys — spectacle the
   judge can see in a still frame.
5. **A second visible way to play in frame 1 (our own make.fun
   lesson)** — Space's 1st-place chance sat flat at ~41% for 26 rounds
   of new content; the only thing that ever moved 1st was a genuine
   second mode (Word Game's Anagram Rush, r66: 1st +1). Content alone
   does not move 1st. So the title screen must show **two modes at
   once**: Quick Match (1P vs AI) and **2-Player Versus on one shared
   keyboard** (Soccer Legends' signature feature: P1 left cluster,
   P2 right cluster, 1v1/2v2). The 2-player mode is the second way to
   play, visible before a single kick.
   CORRECTION (7 Dec 2026, new system): 2-Player Versus is the SAME game
   with two humans — borderline under the second-loop test. The genuine
   second loop is PENALTY SHOOTOUT (§2, §7): different verbs (AIM / POWER /
   DIVE), different objective (outscore in 5 kicks). Three mode cards in
   frame 1.
6. **Calibration anchor** — the AI judge has run far more optimistic
   than real blind judging: Space r32 was judged 22–26% 1st and really
   ranked 5,238 of 8,971. Honest pre-build estimate for this entry:
   1st ~5–10%, top-10 ~25–35%, top-50 ~85–95% (same band as the
   point-and-click entry). Never report a 1st band above ~5% without
   naming blind evidence for it.

## 2. The game

**Title: SEPAK KILAT** — 3v3 arcade soccer. A complete, original
browser soccer game in static files, keyboard + touch, no libraries,
no network requests. Canvas rendering, procedural Web Audio.

**Fantasy.** A floodlit night derby: two teams, CORAL (you) vs AZUR
(CPU), on a mown striped pitch under stadium lights. Ninety seconds,
golden goal, no mercy.

**Core loop (the 4 steps the player repeats).**
1. Chase the loose ball (controlled player marked with a gold ring
   and chevron; Switch hands control to the teammate nearest the ball).
2. Dribble with a soft magnetic touch; read the two context actions.
3. Shoot (aim bends with held direction) or Pass (control passes to
   the receiver) — or, without the ball, Tackle (sliding lunge,
   cooldown) to win it back.
4. Score, celebrate, kick off again; beat the 90-second clock.

**Match rules.**
- 90-second countdown clock; urgency ticks in the last 5 seconds.
- Goal: hit-stop ~0.4 s, stadium flash, confetti in the scorer's
  colour, GOAL! banner, crowd jumps, goal horn; then kickoff for the
  conceding side; timer resumes.
- Dribbling the ball over the line counts — walk-ins welcome.
- Draw at 0:00 → **golden goal**: next goal wins, however long it
  takes. No draws, no penalty lottery.
- Full time: result panel (win / lose / golden-goal win), final
  score, goalscorers, Play Again (Enter). Fastest win and best
  goal difference kept in the browser.

**Modes (both on the title screen).**
- **QUICK MATCH** — 1P vs AI, 3v3, 90 seconds + golden goal.
- **2-PLAYER VERSUS** — two humans on one shared keyboard, 3v3;
  P1 (WASD + Space shoot/tackle + K pass/switch) vs P2 (arrows +
  Enter shoot/tackle + L pass/switch). Same rules, same clock.
- **PENALTY SHOOTOUT** — a genuinely different loop (second-loop test):
  alternate kicks, 5 rounds each; kicker aims with direction + power,
  keeper dives. Verbs AIM / POWER / DIVE; objective outscore in 5 kicks,
  sudden death on a tie. Third card in frame 1.
- Out of scope (deliberately not built): league/tournament brackets,
  career mode, offside, fouls, goalkeeper as a separate role, online
  play, licensed teams. The AI goalkeeper is the deepest defender in
  the role system, not a special player.

**Controls.**

| Input | Action |
| --- | --- |
| WASD / Arrows (P1) | Move selected player |
| Space (P1) | Shoot (with ball) / Tackle (without) |
| K or X (P1) | Pass (with ball) / Switch player (without) |
| Arrows / Enter / L (P2, 2-player mode) | Move / Shoot-Tackle / Pass-Switch |
| P / Esc | Pause |
| M | Mute / unmute |
| Enter | Rematch on the full-time screen |

Touch: drag anywhere on the left side for a dynamic joystick; two
large right-hand buttons — red for shoot/tackle, cream for
pass/switch — relabelling themselves with possession. On phones the
pitch rotates 90° so portrait play uses the full screen.

**AI (same role system for both squads, re-assigned continuously).**
- Nearest player **chases** (ball-flight prediction + tackle
  attempts when close).
- One player **supports** ahead of the ball, looking for a passing
  lane.
- One player **defends** the corridor between ball and goal.
- Carriers dribble around pressure, shoot inside range when the lane
  is open, offload under pressure.
- CPU runs at ~94% of the player's top speed, slightly worse shot
  accuracy. Beatable, never passive.

**Feel.** Ball friction (rolls until kicked again); kick impulse in
the player's last movement direction; ball trails; screen shake on
goals and hard tackles; grass chips off tackles; crowd pixels shimmer
and jump on goals; three-note goal horn, kick thumps, whistle,
crowd-noise swells — all synthesized Web Audio, M to mute. No waiting:
the timer only runs while playing; pausing stops it.

**Look.** Deep-green mown stripes, cream chalk lines, stadium light
pools, dark stands full of shimmering crowd pixels; CORAL vs AZUR kits
with oversized numbers; the ball casts a soft shadow. Title screen:
floodlit pitch, both mode buttons, control hints, Play.

## 3. The 4 screenshot frames

Staged by `game/src/shots.js` through the game's real calls
(`?shot=<name>&seed=1`), 1280×720 JPEG, each under the 256 KiB cap —
same pattern as the point-and-click entry (`shots.json` with 4
entries). Every frame is a state a real playthrough reaches.

| File | What it shows |
| --- | --- |
| `screenshots/1-start.jpg` (cover) | GAMEPLAY frame, never a title screen: a GOAL! moment mid-celebration — big italic banner, confetti in the scorer's colour, crowd jumping, score 1–0, ball in the net, HUD + timer visible. The judge's first sight must be the game being played. |
| `screenshots/2-play.jpg` | Title screen as a LIVING frame: floodlit pitch with attract-mode play behind it (autoplay that SCORES — never a 0–0 dead frame), three mode cards visible (QUICK MATCH / 2-PLAYER VERSUS / PENALTY SHOOTOUT), control hints, stadium crowd |
| `screenshots/3-goal.jpg` | GOAL! celebration: big italic banner, confetti in the scorer's colour, crowd jumping, score 2–0, screen flash |
| `screenshots/4-complete.jpg` | Full-time screen: final score 3–1, "MENANG!" panel, goalscorers, Play Again button |

## 4. Build order (riskiest first)

1. Pitch + ball physics (fixed timestep, friction, wall rebounds,
   goal detection) + player movement.
2. Context actions: shoot / pass / tackle / switch + dribble touch.
3. AI role system (chase / support / defend) + kickoff resets.
4. Match flow: 90 s clock, urgency ticks, golden goal, full-time
   panel, rematch.
5. Goal juice: hit-stop, flash, confetti, banner, shake, crowd,
   procedural audio + mute.
6. Title screen with both modes + 2-player shared-keyboard mode +
   touch controls (joystick + context buttons, portrait rotation).
7. `shots.js` staging + 4 screenshots + dossier + logic tests +
   Playwright playtest (title → kickoff → goal → full time →
   rematch, both modes).
8. Bundle + kit check + GitHub repo + submit prep (parent handles
   the submit; builder does not submit).

## 5. Tech constraints (make.fun kit pattern, from the sibling entries)

- Static files only, no libraries, no network requests; canvas
  rendering; procedural Web Audio.
- Entry structure mirrors the point-and-click entry: `main.ts`,
  `game/` (src), `serve.ts`, `shots.json`, `vendor/`,
  `screenshots/`, `tests/`, `README.md`, `LICENSE` (MIT).
- Dossier ≤ 163,840 bytes (the kit's budget; Space r95 sat at
  161,415 — keep headroom, trim comments if needed).
- Deterministic: `seed=1` staging must reproduce byte-identical
  screenshots; entry screenshots come from the browser script's
  quality-90 OUT renders, not from `shots.js` directly.
- Tests: logic tests (physics, goal detection, clock, golden goal,
  AI roles) + Playwright playtest of the full loop in both modes.
- Kit: download from `https://make.fun/c/best-soccer-game-20261207-1600/kit`
  in the build session (after opening). Bundle with the official kit
  `makefun compress` / `node cli/makefun.mjs bundle` — never a
  hand-rolled pack (the pack.py output failed `thinking_reproduces`).
- GitHub repo is created AFTER opening, with About set at creation
  (website = bounty URL, topics include `makefun`) and the 3 make.fun
  badges in the README — the repo_about check refused the Word Game's
  first POST for exactly this.
- Do NOT start the build before 23:00 WIB 7 Dec 2026; do NOT reuse
  the point-and-click transcripts.

## 6. Acceptance criteria (for the build session)

- [ ] Boots with no console/page/request errors; all four `?shot=`
  scenes stage and paint.
- [ ] Full match playable in Quick Match: kickoff → goal → kickoff
  → golden goal → full time → rematch, with real keyboard input.
- [ ] 2-Player Versus playable on one shared keyboard, same rules.
- [ ] AI is beatable but never passive (CPU ~94% player speed,
  worse shot accuracy); a playtest wins at least one match.
- [ ] Goal juice visible in frame 3 (banner + confetti + crowd).
- [ ] Dossier ≤ 163,840 bytes; 4 screenshots 1280×720, each
  < 256 KiB; logic + Playwright tests green.
- [ ] No regression: timer only runs while playing; pause stops it;
  mute persists.
- [ ] NEW SYSTEM: cover (1-start.jpg) is a gameplay GOAL frame, never a
  title screen; title screen is a living frame with attract-mode play
  that SCORES.
- [ ] NEW SYSTEM: three mode cards visible in frame 1 (QUICK MATCH /
  2-PLAYER VERSUS / PENALTY SHOOTOUT); Shootout is a genuinely different
  loop (AIM / POWER / DIVE, 5 kicks).
- [ ] NEW SYSTEM: judge-view harness run on the entry (contact sheet +
  outline + density.json) before any assessment; assessment is from the
  sheet + outline only.
- [ ] NEW SYSTEM: dossier text well under the cap (target ≤ 150,000 /
  163,840 — never repeat Space's 161,044 trap).
- [ ] NEW SYSTEM: every feature passes the on-path rule (visible in the
  60-second cold-play path) and the measured-output gate (moves a
  measured number).

## 7. New-system rules (from the 7 Dec 2026 loss analyses — MANDATORY)

These rules come from the losses (Space r1 5,238/8,971; Nonogram
12,385/15,226; Word Game 4,230/11,993; Undervisited 6,919/11,069) and
from the 7 Dec 2026 signing/submit failures. They override any
conflicting line above.

1. **Build only what the judge sees.** The blind judge never plays the
   game: it sees one contact sheet of four screenshots (cover 768×288,
   three cells ~250×93 px) plus a few dozen lines of source outline,
   then compares two entries. Anything not visible in those four frames
   or the outline does not exist for the judge. Cover is a gameplay
   frame, never a title screen.
2. **Judge-view first.** Before any assessment, run
   `~/workspace/makefun/tools/judge-view/judge-view.py <entry-dir>` and
   design from the contact sheet + outline + density.json. Assessment is
   from the sheet + outline only. A frame that is >48% dark/empty is a
   dead frame — fix it.
3. **Attract mode must score.** The title screen's attract-mode autoplay
   must produce GOALS. A 0–0 frame is a dead frame.
4. **Second-loop test.** A second mode counts only if its verbs and
   objective differ. Penalty Shootout (AIM / POWER / DIVE, outscore in
   5 kicks) passes; 2-Player Versus (same game, two humans) does not,
   on its own.
5. **On-path rule.** Content outside the 60-second cold-play path is
   forbidden. A feature the cold player never reaches in 60 seconds is
   not built.
6. **Measured-output gate.** Every change must move a measured number —
   cold-play goals, attract-mode goals, judge-view density,
   scripted-drive score, or time-to-first-goal. A round that moves
   nothing is capped 'judge-only' and does not count as progress. Two
   flat rounds of the same class force the next round into a different
   class.
7. **Dossier headroom.** Target dossier text ≤ 150,000 / 163,840. Never
   repeat Space's 161,044/163,840 trap (2,796 bytes of headroom).
8. **1st-place band capped at ~5%** without blind evidence. Quote the
   calibration anchor (Space r1 judged 22–26% 1st, blind-ranked
   5,238/8,971) with every assessment.
9. **Push ≠ submit.** Blind rounds judge the commit named in the
   SUBMISSION, not the repo's current main (Space R1–R3: identical
   score 472,944 for submission 01a244b9 = r32, while r70–r104 pushed
   to main were never judged). Pushing to GitHub changes nothing for
   judging. Only a NEW submission (fresh message + fresh signature +
   POST) moves the judged entry. The builder never submits; the parent
   POSTs the new submission with the new commit.
10. **Verify every identifier programmatically.** A commit SHA, bundle
    hash, submission ID, or claim code is never copied from prose —
    verify it with a command (git rev-parse / clone for SHAs, sha256sum
    for bundles, live GET for submissions) before it enters a message,
    link, or POST. A failing check is a STOP, never an 'artifact'.
11. **Winner-algorithm-first.** No prior soccer bounty exists, so this
    entry is exploratory — but the winning approach in §1 (3v3 goal
    loop, context actions, role AI, goal juice, second loop) is the
    hypothesis, and the first build must prove it with a 60-second cold
    play on a minimal slice before the full build.
