# qc-kit

QC Failed's shared code: anything more than one of our games or sites uses lives here, once,
instead of being copied between repos. Each project installs it by exact version, so a change here
reaches a project only when that project bumps the version in a PR.

| Piece                       | What it does                                                             | Since |
| --------------------------- | ------------------------------------------------------------------------ | ----- |
| [`e2e-shards`](#e2e-shards) | Splits Playwright tests across CI machines by each test's measured time  | 0.1.0 |
| [`hit-map`](#hit-map)       | Maps and tests where a tap, drag or aim counts as a hit, asking the game | 0.2.0 |
| [`back-guard`](#back-guard) | The phone's back button pauses the game instead of leaving it            | 0.3.0 |
| [`dig`](#dig)               | Digging a hole and pushing its dirt back in (rules), and its soil (view) | 0.3.0 |

`e2e-shards` also sizes CI since 0.3.0: [CI that sizes itself](#ci-that-sizes-itself).

New games start from [game-starter](https://github.com/BDubDesigns/game-starter), which already uses
it. The lessons behind each piece are in Notion's Testing playbook (QC Failed).

## Install

Until there's an npm scope, install straight from a release tag:

```bash
npm install --save-exact "@qcfailed/kit@github:BDubDesigns/qc-kit#v0.3.0"
```

`dist/` is committed so this works without a build step; CI checks it matches the source.

npm 12 refuses git dependencies unless the project opts in, so add an `.npmrc` beside its
`package.json` (game-starter has it):

```ini
allow-git=root
```

## e2e-shards

CI runs the browser tests on several machines at once, and the run takes as long as the slowest
one. Playwright splits tests by count, so slow tests that sit together land on one machine. This
splits them by time instead: slowest test first, each to the machine with the least work so far.
Every run records each test's time, and the times are averaged over runs (one run is noisy: the
same test takes 0.7-1.6x as long between GitHub runs). Needs Playwright 1.65+ (the reporter
`preprocess` hook).

**1. The reporter,** in `playwright.config.ts`. It does nothing without the two environment
variables below, so it's safe locally:

```ts
reporter: [['list'], ['@qcfailed/kit/e2e-shards/reporter']],
```

**2. CI** (GitHub Actions): find the timings once, read them on every shard, record after.

```yaml
jobs:
  timings:
    runs-on: ubuntu-latest
    permissions: { actions: read }
    outputs:
      artifact: ${{ steps.find.outputs.artifact }}
    steps:
      - id: find
        uses: BDubDesigns/qc-kit/actions/find-timings@v0.1.0

  e2e:
    needs: timings
    runs-on: ubuntu-latest
    permissions: { actions: read, contents: read }
    strategy:
      fail-fast: false
      matrix:
        shard: [1, 2, 3, 4]
    steps:
      # ...checkout, setup-node, npm ci, install the browser...
      - uses: BDubDesigns/qc-kit/actions/download-timings@v0.1.0
        with:
          artifact: ${{ needs.timings.outputs.artifact }}
      - run: npx playwright test --shard=${{ matrix.shard }}/${{ strategy.job-total }}
        env:
          PW_TIMINGS: e2e-timings/e2e-timings.json
          PW_TIMES_OUT: e2e-times/shard-${{ matrix.shard }}.json
      - uses: actions/upload-artifact@v7
        if: ${{ !cancelled() }}
        with:
          name: e2e-times-${{ matrix.shard }}
          path: e2e-times
          if-no-files-found: ignore
          retention-days: 1

  record-timings:
    needs: [timings, e2e]
    if: ${{ !cancelled() }}
    runs-on: ubuntu-latest
    permissions: { actions: read, contents: read }
    steps:
      # ...checkout, setup-node, npm ci...
      - uses: BDubDesigns/qc-kit/actions/download-timings@v0.1.0
        with:
          artifact: ${{ needs.timings.outputs.artifact }}
      - uses: actions/download-artifact@v7
        continue-on-error: true
        with:
          pattern: e2e-times-*
          path: e2e-times
          merge-multiple: true
      - run: |
          shopt -s nullglob
          times=(e2e-times/*.json)
          if [ ${#times[@]} -eq 0 ]; then echo "No shard measured anything"; exit 0; fi
          npx qc-merge-timings e2e-timings.json e2e-timings/e2e-timings.json "${times[@]}"
      - uses: actions/upload-artifact@v7
        with:
          name: e2e-timings
          path: e2e-timings.json
          if-no-files-found: ignore
          retention-days: 90
```

How it behaves:

- Only timings from `main` runs are read, and every shard reads the same file. Shards that saw
  different times would each plan a different split, running some tests twice and others never.
- No timings yet (a new repo, or 90 days without a main run): Playwright splits by count.
- A new test gets the median time until it has its own. A test that fails keeps its old time; a
  deleted one drops out. Each passing run moves a test's average 30% of the way to its new time.
- `describe.serial` groups (and files without `fullyParallel`) stay on one machine.
- Add it when a project's browser tests first outgrow one machine (about 5 minutes); before that,
  one machine with no matrix is simpler.

`@qcfailed/kit/e2e-shards` also exports the pure planning functions (`planShards`, `planMachines`,
`mergeTimings`, `parseTimings`, `typicalTime`) if a project needs them directly.

### CI that sizes itself

The split above still needs someone to choose how many machines, and to notice when the tests
outgrow them (on Unicorn Ranch, a day's new lessons took each machine from 3 to 10 minutes before
anyone saw). Since 0.3.0 the timings job also works out the count: the fewest machines whose
split keeps each one under a target (4 minutes by default), capped (8 by default). The e2e job's
matrix comes from that, so CI grows and shrinks with the tests.

A changing count needs one fixed check for branch protection: a gate job that passes only when
every machine did. Require `check` and `e2e-passed`, never the `e2e (N)` jobs, and protection
never has to change as the count does.

```yaml
jobs:
  timings:
    runs-on: ubuntu-latest
    permissions: { actions: read }
    outputs:
      artifact: ${{ steps.find.outputs.artifact }}
      matrix: ${{ steps.plan.outputs.matrix }}
    steps:
      - id: find
        uses: BDubDesigns/qc-kit/actions/find-timings@v0.3.0
      - id: plan
        uses: BDubDesigns/qc-kit/actions/plan-machines@v0.3.0
        with:
          artifact: ${{ steps.find.outputs.artifact }}
          target-minutes: 4 # each machine's tests, planned
          max: 8 # GitHub's free plan runs 20 jobs at once: two PRs side by side

  e2e:
    needs: timings
    runs-on: ubuntu-latest
    permissions: { actions: read, contents: read }
    strategy:
      fail-fast: false
      matrix:
        shard: ${{ fromJSON(needs.timings.outputs.matrix) }}
    steps:
      # ...exactly as above: checkout, browser, download-timings, playwright test --shard,
      # upload e2e-times...

  # The one required check: passes only if every machine did. `always()`, not `!cancelled()`:
  # a required check that's skipped counts as passed, so the gate must run and fail instead.
  e2e-passed:
    needs: e2e
    if: ${{ always() }}
    runs-on: ubuntu-latest
    steps:
      - run: test "${{ needs.e2e.result }}" = success

  record-timings:
    # ...as above, unchanged...
```

How it behaves:

- It plans from the tests main's timings know (it runs before Playwright lists them), each test on
  its own. A PR's new tests get counted from main's next run; serial groups can make a machine run
  a little over. The target sits under the 5-minute mark for that headroom.
- No timings yet (a new repo, or timings expired): `fallback` machines, the cap unless set.
- `overhead-seconds` adds time each machine spends inside your measure but outside the tests (if
  you time the whole `playwright test` step, its build of the game).
- It assumes one test at a time per machine (`workers: 1` on CI), as our games run.
- `qc-plan-machines` (the same planner, as a command) and `planMachines` are exported too; the
  action runs the kit's built copy with the runner's Node, so the timings job needs no `npm ci`.

## hit-map

Where does a finger count? A hose aimed into a trough, a brush on a coat, food held to a mouth, a
tap on a picture word: every game with a target has to get this right, and it's hard to see when
it's wrong. hit-map asks the game itself, through a test hook, at each point, so a test checks what
the rules decide, not what a stand-in thinks. It came from Unicorn Ranch, where a map of every
finger point turned "aiming into the trough doesn't fill it" into three exact bugs in minutes. The
lessons are in Notion's Testing playbook.

The game exposes a yes/no hook under `?test` (Unicorn Ranch's `landing()` says whether the hose's
water lands in the trough). Then, in a Playwright test:

```ts
import { checkHits, drawHitMap, hitMap } from '@qcfailed/kit/hit-map';

const options = {
  probe: (page: Page) => page.evaluate(() => window.landing().inTrough),
  // The hose aims 75 px above the finger, so the finger goes 75 px below each aim point.
  finger: (p: ScreenPoint) => ({ x: p.x, y: p.y + 75 }),
};

// A test: points chosen from the target's own shape, each a fresh press. Throws one error
// listing every point that was wrong ("should hit, but missed: the back wall (212, 301)").
await checkHits(
  page,
  {
    hit: [{ ...backWall, label: 'the back wall' }],
    miss: [{ ...frontOfWall, label: 'the front of its wall' }],
  },
  options,
);

// A map, for a PR or a bug hunt: sweep a region in one drag, then draw it (green hits, red misses).
const map = await hitMap(page, { x: 0, y: 150, width: 300, height: 300 }, 10, options);
await drawHitMap(page, map.points, 'test-results/aim-map.png', { hitsOnly: true });
```

- It waits the page's animation frames after each move (3 by default, `frames`), never a guessed
  timeout: a map read a frame early shows holes that aren't there.
- The finger is the mouse (the game should read pointer events, which covers mouse and touch).
- `checkHits` is for pass or fail; `hitMap` is for seeing (961 points take about a minute on a GPU,
  so keep sweeps out of CI unless they're small). `nextFrames` and `probeAt` are exported too.
- Check points from the target's shape (in the opening, on its wall, under it, at its edges), and
  see a regression check fail on the old code before trusting it.

## back-guard

On a phone, back (Android's gesture or button, iPhone Safari's edge swipe) leaves the page, and a
small child's thumb near the edge while dragging finds it by accident. `BackGuard` turns the first
back into a pause instead; a second back leaves as usual (the grown-ups' way out). It came from
Unicorn Ranch.

```ts
import { BackGuard } from '@qcfailed/kit/back-guard';

const backGuard = new BackGuard(() => game.pause());
// ...in the handler of the tap that plays on again:
backGuard.arm();
```

- Arming adds one history entry (same address) for back to take away. Chrome skips entries a page
  adds without a tap, so it arms itself on the first tap (`pointerup`, `click` or a key; a touch's
  `pointerdown` doesn't count), and the game arms it again from the tap that resumes. It never
  re-arms by itself: that's what lets a second back leave.
- `armed` says whether back would pause now. A reload while armed keeps its entry.
- Test it in the game's own e2e too, on a phone viewport (`page.goBack()` after a tap).

## dig

A hole dug with a shovel and its dirt pushed back in by hand, for any game that plants. From
Unicorn Ranch's planting (itself from Empty Your Warchest's farming), made for a five-year-old:
nothing to get wrong, and every stroke counts.

- `@qcfailed/kit/dig`: the rules, numbers only. `digMore` digs as far as the blade is dragged
  toward the player (down the screen) within reach; the dirt lies round the rim in `sectors`
  heaps (`fullHeaps`); `push` moves a heap in by a stroke inward over it (some from each beside
  it), and `isCovered` / `coveredShare` say when enough is back in. Plain immutable values; the
  game passes its `DigRules` and `CoverRules` from its data.
- `@qcfailed/kit/dig/soil` (a view; needs `three`): `SoilPatch` draws it as one bent grid, the
  bowl, the heaps moving in as they're pushed, the mound over a covered seed, crumbs and tilled
  ridges. Pass its looks, your material and your seeded random numbers; add `shade` to the
  material's `onBeforeCompile`; call `update({ dug, open, heaps, rise })` when the state changes.
  It bends only the grid round the hole, only when what it shows has changed, so it suits a budget
  phone. `heightAt` and `heapSpot` place a seed, a tool or a hand on it.

```ts
import { digMore, fullHeaps, push, isCovered } from '@qcfailed/kit/dig';
import { SoilPatch } from '@qcfailed/kit/dig/soil';

const soil = new SoilPatch(data.soil, material, rng.next);
material.onBeforeCompile = soil.shade;
scene.add(soil.mesh);
dug = digMore(dug, from, to, data.dig);
soil.update({ dug, open: 1, heaps, rise: 0 });
```

## Adding a piece

- It's here once a **second** project needs it: extract it from the first, don't guess ahead.
- One folder per piece under `src/`, an `exports` entry per entry point in `package.json`, unit
  tests in `tests/`, and a section and table row in this README.
- Rules apart from rendering: nothing here imports three.js or Phaser unless the piece is a view.
- `npm run build` and commit `dist/` with the change. Bump the version (semver: a breaking change
  bumps the minor until 1.0), tag it `vX.Y.Z`, and push the tag; projects then update their
  pinned tag in a PR of their own.
