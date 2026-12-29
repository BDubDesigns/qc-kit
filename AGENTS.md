# AGENTS.md

QC Failed's shared code, used by its games and sites (README.md lists each piece and how to use it).

- **Only code that a second project needs comes here.** Extract it from the project that has it,
  switch that project to the package in the same piece of work, and don't add pieces speculatively.
- **Nothing breaks a project silently.** Projects pin an exact tag; a change here reaches them only
  when they bump it. Bump the version and tag every release (`vX.Y.Z`); note breaking changes in
  the release notes.
- `dist/` is committed (projects install from git tags): run `npm run build` and commit it with
  every source change. CI fails if it's stale.
- TypeScript strict, exact dependency versions, Prettier's style, unit tests for every piece's
  logic. Run `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test` and
  `npm run build` before pushing.
- Branch and PR for changes; Brandon decides merges unless a project's own rules say otherwise.
- The lessons behind each piece live in Notion (QC Failed → Testing playbook and Shared code &
  templates); keep them current.
- **Lessons outlive games** (Brandon's rule). A game may be short-lived; what it teaches must not
  be. When a bug, playtest or mistake teaches something that would make another project better,
  save it somewhere that outlives the repo, in the same session: the lesson in Notion's Testing
  playbook (or the right QC Failed page), reusable code here, workflow rules in game-starter's
  AGENTS.md. No project is a waste if its lessons are kept.

## Adding logs to a game

Every game logs its playtests and can send a log home from a phone (README: `logs`, `perf`,
`debug-menu`). game-starter has all of this already; for a game without it:

1. **Install** the kit at the newest tag (README: Install), then add `src/data/logs.ts`: the
   upload rules (`maxBytes` 2 MB, `keepDays` 90, `codeLength` 4, `branchChars` 40), `keepEvents`,
   the menu's `gesture` and the frame `recorder` rules, as zod-validated data. Check the gesture
   with `gestureProblems` in the data checks.
2. **Start the logger** at the top of `main.ts` with `startLogger` (a `dbName` of its own, the
   build from `buildLabel(branch, commit)`; Cloudflare Pages sets `CF_PAGES_BRANCH` and
   `CF_PAGES_COMMIT_SHA` at build time, so pass them through Vite's `define`). Mount
   `mountDebugMenu` and feed a `FrameRecorder` every frame.
3. **Choose events**: what you'd want after a playtest you didn't watch. Each action started and
   finished, rewards, level-ups, saves loaded, thrown away or failed, things that go wrong (a walk
   that stalls, a sound that won't play) with where, and the frame rate per screen. Name them
   `area.what`. Replace `console.*` lines with events. Never log photos, typed text, anything
   outside the game, or more about a child than the game's data already holds. Unit-test the
   events' shape where the rules make them.
4. **Add the endpoint**: `functions/api/logs.ts`, three lines (README). It's write-only; never
   add a way to read logs through the site.
5. **Bind the KV namespace**: in Cloudflare, create a KV namespace (`<game>-logs`) and bind it as
   `LOGS` on the Pages project, for **preview and production** both (Settings → Bindings), then
   redeploy. Only the owner or the lead session does this; builders never touch Cloudflare.
6. **Prove the round trip** once from a branch preview: open the menu with the gesture, Send, and
   read the log back by its code (`npx qc-read-log <code>`; README: Reading a log back). The token
   lives in the environment, never in a repo, chat or note.
7. **Test without uploading**: every e2e test that sends mocks `**/api/logs` with `page.route`
   (README: Testing it), the success and the error path, upright and sideways.

## Adding live tuning to a game

game-starter has this already; for a game without it (README: `tuning`):

1. **List the dials** in `src/data/tuning.ts`, a line for each number worth feeling out, and check them
   with `tuningProblems` in the data checks. Only numbers the game reads live, every frame.
2. **Mount it** in `main.ts` with `mountTuning`, and put the switch where the game keeps its settings, or
   in the debug menu. It stays off until somebody switches it on.
3. **Add the endpoint**: `functions/api/tuning.ts`, three lines.
4. **Stop there until the owner says yes to a database** for that game. The sliders work without one.
   Then README: "Setting it up for a game". Prefer binding the database that's already there.
5. **On a call,** change one or two dials at a time, say what you changed, and put the numbers they like
   in the game's data files afterwards.
