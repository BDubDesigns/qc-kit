# qc-kit

QC Failed's shared code: anything more than one of our games or sites uses lives here, once,
instead of being copied between repos. Each project installs it by exact version, so a change here
reaches a project only when that project bumps the version in a PR.

| Piece                       | What it does                                                             | Since |
| --------------------------- | ------------------------------------------------------------------------ | ----- |
| [`e2e-shards`](#e2e-shards) | Splits Playwright tests across CI machines by each test's measured time  | 0.1.0 |
| [`hit-map`](#hit-map)       | Maps and tests where a tap, drag or aim counts as a hit, asking the game | 0.2.0 |

New games start from [game-starter](https://github.com/BDubDesigns/game-starter), which already uses
it. The lessons behind each piece are in Notion's Testing playbook (QC Failed).

## Install

Until there's an npm scope, install straight from a release tag:

```bash
npm install --save-exact "@qcfailed/kit@github:BDubDesigns/qc-kit#v0.1.0"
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

`@qcfailed/kit/e2e-shards` also exports the pure planning functions (`planShards`, `mergeTimings`,
`parseTimings`, `typicalTime`) if a project needs them directly.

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

## Adding a piece

- It's here once a **second** project needs it: extract it from the first, don't guess ahead.
- One folder per piece under `src/`, an `exports` entry per entry point in `package.json`, unit
  tests in `tests/`, and a section and table row in this README.
- Rules apart from rendering: nothing here imports three.js or Phaser unless the piece is a view.
- `npm run build` and commit `dist/` with the change. Bump the version (semver: a breaking change
  bumps the minor until 1.0), tag it `vX.Y.Z`, and push the tag; projects then update their
  pinned tag in a PR of their own.
