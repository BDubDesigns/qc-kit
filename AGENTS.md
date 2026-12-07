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
