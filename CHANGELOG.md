# Changelog

## Unreleased

### Changed
- Rest-end alarm louder and longer (user feedback after real workouts, 02/12/2026: too quiet and too short). Was two soft tones, about 0.4 s at 25% volume. Now three rounds of a rising two-note beep (E6 then A6), about 2.1 s, near full scale, with a second harmonic so the phone speaker renders it louder. The same samples feed Web Audio and the backup `<audio>` element. E2E counters now count one sound per alarm.

### Fixed
- Ajustes › Dias de treino had no effect (iPhone, 03/12/2026: days changed to Seg, Ter, Qui, Sex, Início still showed Wednesday and the Thursday workout). Início has always used each workout's weekday (Treinos › workout › Dia da semana); the Ajustes list was a separate, unused setting. Ajustes now shows the days taken from the workouts, read-only, with a "Mudar em Treinos" link, so there is one source. The week count on Início no longer falls back to that old setting. No schema, program (ficha) or backup change; `settings.trainingDays` stays stored but unused. New `e2e/days.cjs`.
- Rest timer and footer covering the logged sets (iPhone, real workout, 30/11/2026). Going back to a finished exercise to check kg and RIR, the timer and the footer floated mid-screen over the sets list (header gone, black band below), and only went back to normal when the rest ended. The live workout is now a screen-high column: header, a scrollable middle with the logger and the sets, then the rest timer and the footer in their own space, so nothing covers the sets and the window itself never scrolls. If iOS leaves the page shifted (for example after the keyboard closes), it is put back. The "A seguir: <exercise>" button wraps long names instead of cutting them. `e2e/layout.cjs` now checks, on four iPhone sizes, that all logged sets are visible above the timer with the exercise done and that each can be tapped to edit.
- Tab bar floating mid-screen on the installed iPhone app (iOS 18.7, 01/12/2026), with the page still rendering below it, on Treinos and the program editor. iOS can leave the viewport shrunk or shifted (typically after the keyboard closes), and `position: fixed; bottom: 0` follows that wrong edge. New `src/lib/viewport.ts` measures the real screen height (in the installed app, the screen itself) and publishes it as `--app-h`; the tab bar and the live-workout banner are anchored from the top with it, and the window scroll is nudged so iOS drops the shifted viewport. It re-measures on keyboard close, resize, rotation and return from the background, and does nothing while a field is being typed in. New `e2e/tabbar.cjs` simulates the shrunk viewport (fails on the old code: bar at 684 px on an 874 px screen).
- Rest-end alarm silent until "X" was tapped (iPhone, real workouts, 30/11/2026). At the end of the rest the tones were queued on an audio context that was not running (closed on return from the background and recreated outside a tap, or stopped by iOS during the rest), so they only played when the next tap resumed it. Now the tones play with Web Audio only if it is running (or resumes within 300 ms); otherwise a backup `<audio>` element plays the same two tones. Every tap unlocks that element (muted play, then pause). No context is created outside a tap, and nothing is left queued to play late. 5 new unit tests (`tests/feedback.test.ts`).
- Sound after returning from the background. On the iPhone (iOS 18.7) the audio context could report "running" after the app came back while playing nothing (2 of 3 device-check runs on 27/11/2026). The app now closes the audio context on every return and the next tap creates a fresh one. The device check records the state found before the reset.

### Added
- Kelso at FIRE (no chest-supported machine there): new library row "Encolhimento na máquina de remada (Kelso)" (exercise seed version 3) as the FIRE alternative of Kelso shrug, with its own load history. Added once to an already loaded FRFB V2.x (gym alternatives version 2).
- Gyms in Ajustes › Academias: add, rename, deactivate or reactivate (history kept; one stays active). Only active gyms are offered when starting a workout. DECISION_LOG D-019.
- Load step per gym: each exercise can have its own weight step at each gym (Treinos › workout › exercise › "Degrau de peso em cada academia"), for machines whose stacks differ between gyms. The + and − buttons and the suggested increase use the step of the workout's gym. Shown on the exercise page.
- FRFB V2.4 (user-approved volume step, DECISION_LOG T-005): Frame A lateral raise 3 → 4 sets; Frame B adds single-arm pulldown 2 × 5–9. Applied once, in place, to a loaded FRFB V2.x so the user's own edits are kept.
- Two gyms (FIRE and SKY FIT). Starting a workout asks which gym you are at and shows what changes there. Each planned exercise can have an alternative per gym (Treinos › workout › exercise › "Se faltar o aparelho"); it replaces the planned exercise with the same prescription, marked "Substitui …". FRFB V2.3 ships two: at FIRE the cable lateral raise replaces the single-arm machine lateral raise; at SKY FIT the cable crossover replaces the incline machine fly. A pendulum squat already in the user's workouts (swapped in for the hack squat) gets the hack squat at SKY FIT. Load references (pre-fill, suggestion, records) come only from the same gym, even for the same exercise; sessions from before gyms are used only until a gym has its own. The gym appears on the live workout, summary, history and exercise history. DECISION_LOG D-018. 8 unit tests (`tests/gyms.test.ts`) and `e2e/gyms.cjs`.
- FRFB V2.3 program (Mon/Tue/Thu/Fri, 5–9 reps, machines), built with the user (DECISION_LOG T-004) and loadable under Ajustes › Programa › "Carregar ficha FRFB V2.3". FRFB V1 stays available; history is not changed.
- Library rows (exercise seed version 2): single-arm machine lateral raise (unilateral), incline machine press, incline machine fly, Kelso shrug, Kenan flaps, Toosa curl.
- Rest between sides on unilateral exercises: a "Lado 1 feito: descansar" button above "Concluir série" starts the prescribed rest (dock label "Entre lados"); the main button becomes "Lado 2 feito: concluir série N", logs the set once (reps per side, as before) and starts the normal rest. Tapping "Lado 1 feito" again undoes it. Stored as optional `SessionExercise.side1DoneAt` and `RestTimerState.betweenSides`; no program (ficha) or history change. 6 unit tests and `e2e/unilateral.cjs`.
- Backup reminder on Início when finished workouts are not in any backup and the last one is 7+ days old (or there was never one), with an "Exportar backup agora" shortcut.
- Ajustes › Dados shows the last backup date and how many workouts came after it.
- The last backup time is stored in `meta.lastBackupAt`; restoring a file sets it to the file's export time. No schema or backup format change.
- Tests: 6 new unit tests and a sixth e2e suite (`e2e/backup.cjs`).
- "Volume por músculo" screen (link on Início, below the week stats): weekly direct and indirect working sets per muscle, performed this week (or a previous week) versus the active program ("ficha").
- Priority muscles (from Ajustes) are listed first and always shown; a notice names the priorities whose program has fewer than 10 direct sets per week.
- Direct sets are compared with the reference ≥10 sets/week [STR-02], diminishing returns above ~20 [STR-04]. Indirect sets are shown whole and kept out of the comparison until fractional counting is researched.
- Pure domain module `domain/volume.ts` and 6 unit tests.

### Fixed
- Double progression on assisted exercises: the suggestion now reduces the machine assistance by one equipment step (never below 0) instead of adding assistance labeled as an increase. The reference is the most assisted set. At zero assistance the app holds and suggests the bodyweight version.

### Not changed
- FRFB program, history and backup format.

## 0.3.0-alpha.2 · 27/11/2026 · Device check

### Added
- "Verificação do aparelho" screen (Ajustes › Sobre › Verificar este aparelho) to validate alpha.1 on a real iPhone. Four guided checks:
  - **Sound:** a tone right after a tap, then one 5 s later outside a tap (as at the end of a rest); the user answers whether each was heard.
  - **Screen on:** holds a screen wake lock for 1, 2 or 5 min; fails if the screen goes off (page hidden) or the system releases the lock; a touch makes the result inconclusive.
  - **Persistent storage:** `persisted()` before and after `persist()`, a write/read probe, usage and quota, and the first time data was seen on this device.
  - **Return from background:** a 30 s countdown; measures time away, the countdown on return (from timestamps), whether iOS reloaded the page, the audio state on return, and whether sound works after the next tap.
- Results are saved per run (last 20) in the `meta` table, so they travel in the backup. Each run can be copied as text or exported as JSON (`frame-device-check`).
- Tests: 10 unit tests (`tests/deviceCheck.test.ts`) and a fifth e2e suite (`e2e/device.cjs`).

### Not changed
- Database schema, backup format, workout, timer and progression.

## 0.3.0-alpha.1 · 26/11/2026 · Data Foundation, etapa 1

### Added
- RIR origin per working set (`rirSource`: tapped by the user or pre-fill kept). The pre-filled RIR is shown outlined ("Sugerido: toque para confirmar") until tapped; logging still takes one tap.
- Load classification per exercise: load type (external, bodyweight + added, assisted, none), how the load is logged (total, per dumbbell, per side), unilateral, measure. Resolved from user edits, then the built-in library table, then the equipment, with no migration.
- Classification snapshot in every session exercise, so history keeps its meaning if the classification changes later.
- Captions in the set logger and set editor follow the classification ("Carga por halter (kg)", "Assistência (kg)", "Reps por lado"); no weight field for no-load exercises.
- Exercise form and detail show and edit the classification.
- Program files accept and validate the optional classification fields.
- Tests: 14 new unit tests and a fourth e2e suite (`e2e/data.cjs`) covering capture, captions and pre-v0.3 data.

### Not changed
- FRFB program, progression rules, history and backup format (fields are optional; old backups restore as before).

## 0.2.3 · 26/11/2026 · Reliability & Polish

### Fixed
- "Reiniciar" on the rest timer removes only manual +15/+30 s extensions and keeps the elapsed time (2:00 → 20 s → +30 s → Reiniciar = 1:40, no longer 2:00).
- "Reiniciar" while the workout is paused no longer detaches the timer from the workout pause, so resuming the workout resumes the timer again.

## 0.2.2 · 25/11/2026

### Fixed
- Rest-end alert now fires on any screen. Before, it only fired on the workout screen, and returning dropped it silently.
- Screen wake lock is kept for the whole workout instead of being released when leaving the workout screen.
- Resuming a paused workout no longer resumes a rest timer the user had paused.
- Logging a set while the workout is paused resumes the workout.
- Recorded rest between sets excludes time the workout was paused.
- "Reiniciar" returns to the prescribed rest instead of keeping +15/+30 s extensions.
- Audio is revived from the iOS "interrupted" state on the next tap.
- Changing exercise opens the next one at the top.
- Automatic scroll moves the screen only when the timer or footer would cover the button, measured from the real layout. Before, it used a fixed 150 px margin.

### Changed
- Live workout order: name, prescription, compact suggestion with last performance, set logger (set pills in its header, button "Concluir série N"), note (two lines, tap to open), logged sets, actions.
- The top-bar clock re-renders only itself, no longer the whole workout screen every second.
- Workout summary adds records of the day (recorded values only), the duration estimate and skipped exercises.
- `npm run e2e` runs three suites (smoke, timer, layout).

## 0.2.1 · 24/11/2026

### Fixed
- Exercise picker: the muscle filter chips collapsed inside the bottom sheet (flex shrink).
- Rest timer: the "rest done" label was cut by the buttons; it now reads "Concluído".

## 0.2.0 · 24/11/2026

### Added
- FRFB V1 program transcribed from the user's ficha, loaded on first run. Interpretation notes are in DECISION_LOG T-003.
- Program files (`frame-program` JSON): import, export, and reload of FRFB V1 under Settings → Programa.
- GitHub Pages deployment workflow (lint, tests and build before publishing).
- Program tests (5) and e2e checks for the seeded program and the program export.

## 0.1.0 · 24/11/2026

First working version (phases 0–4, parts of 5 and 6).

### Added
- Project foundation: React 19, TypeScript strict, Vite 8, Dexie/IndexedDB, PWA (manifest, icons, offline cache, update prompt).
- Design system: dark tokens, sage-green accent, viewfinder brand mark, mobile-first components (bottom sheets, large steppers, segmented controls, switches, toasts).
- pt-BR localization with a typed dictionary and pt-BR number, date and time formatting.
- FRFB skeleton with four empty workouts (Mon–Thu); workout editor with duration estimate.
- Live workout: pre-filled set logger, warm-ups, RIR, technique flag, set edit and delete, skip, substitute, add exercise, notes, pause and resume, finish and discard, summary.
- Timestamp-based rest timer with pause, restart, +15/+30 s, dismiss, overrun display, sound, vibration, wake lock and actual-rest tracking.
- Double-progression load suggestions with explanations.
- Exercise library (84 exercises), search, filters, custom exercises, history and recorded PRs.
- Workout history and session detail.
- Settings, JSON backup/restore and storage persistence status.
- Unit tests (31) and an iPhone-viewport e2e smoke test.
- Documentation set.
