import { countHits, describePoint, gridPoints, mismatches, } from "./grid.js";
export { countHits, describePoint, gridPoints, mismatches, };
/**
 * Waits `count` of the page's animation frames, so the game has drawn (and decided) what the
 * last input did. A timeout is a guess: too short reads stale state on a slow machine.
 */
export async function nextFrames(page, count = 1) {
    await page.evaluate((n) => new Promise((done) => {
        let left = n;
        const tick = () => {
            left -= 1;
            if (left <= 0)
                done();
            else
                requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
    }), count);
}
/**
 * Presses a finger (the mouse) at a point, nudges it so the game sees a move there, waits a few
 * frames and asks the game, then lifts it. Each point is a fresh press, as a player's would be.
 */
export async function probeAt(page, point, options) {
    const at = options.finger ? options.finger(point) : point;
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x + 1, at.y);
    await page.mouse.move(at.x, at.y);
    await nextFrames(page, options.frames ?? 3);
    const hit = await options.probe(page);
    await page.mouse.up();
    return hit;
}
/**
 * Sweeps the finger over a region, a step at a time in one long drag (quicker than a press per
 * point), and asks the game at each point. For a picture of what counts (drawHitMap) or a coverage
 * number; for a test's pass or fail, checkHits with chosen points is clearer.
 */
export async function hitMap(page, region, step, options) {
    const grid = gridPoints(region, step);
    const fingerOf = options.finger ?? ((p) => p);
    const points = [];
    const first = grid[0];
    if (!first)
        return { points, hits: 0 };
    const start = fingerOf(first);
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    try {
        for (const point of grid) {
            const at = fingerOf(point);
            await page.mouse.move(at.x, at.y);
            await nextFrames(page, options.frames ?? 3);
            points.push({ ...point, hit: await options.probe(page) });
        }
    }
    finally {
        await page.mouse.up();
    }
    return { points, hits: countHits(points) };
}
/**
 * Screenshots the page with a sweep's points drawn over it: green where it hit, red where it
 * didn't (only the hits, with `hitsOnly`, which reads better over a busy scene). The dots are
 * drawn in the page on a canvas laid over it, then taken away, so nothing else is needed.
 */
export async function drawHitMap(page, points, path, options = {}) {
    const id = 'qc-kit-hit-map';
    await page.evaluate(({ id, points, hitsOnly, radius }) => {
        const canvas = document.createElement('canvas');
        canvas.id = id;
        const ratio = window.devicePixelRatio || 1;
        canvas.width = window.innerWidth * ratio;
        canvas.height = window.innerHeight * ratio;
        Object.assign(canvas.style, {
            position: 'fixed',
            inset: '0',
            width: '100vw',
            height: '100vh',
            pointerEvents: 'none',
            zIndex: '2147483647',
        });
        const draw = canvas.getContext('2d');
        if (draw) {
            draw.scale(ratio, ratio);
            for (const p of points) {
                if (hitsOnly && !p.hit)
                    continue;
                draw.fillStyle = p.hit ? '#13a538' : '#e8283a';
                draw.beginPath();
                draw.arc(p.x, p.y, radius, 0, Math.PI * 2);
                draw.fill();
            }
        }
        document.body.append(canvas);
    }, { id, points: [...points], hitsOnly: options.hitsOnly ?? false, radius: options.radius ?? 3 });
    try {
        await page.screenshot({ path });
    }
    finally {
        await page.evaluate((id) => document.getElementById(id)?.remove(), id);
    }
}
/**
 * Presses at each point and checks the game counts the `hit` ones and not the `miss` ones. Throws
 * one error listing every point it got wrong, so a failing test shows the whole picture at once.
 */
export async function checkHits(page, points, options) {
    const got = { hit: [], miss: [] };
    for (const p of points.hit)
        got.hit.push(await probeAt(page, p, options));
    for (const p of points.miss)
        got.miss.push(await probeAt(page, p, options));
    const wrong = mismatches(points, got);
    const lines = [
        ...wrong.missed.map((p) => `  should hit, but missed: ${describePoint(p)}`),
        ...wrong.hitWrongly.map((p) => `  should miss, but hit: ${describePoint(p)}`),
    ];
    if (lines.length > 0)
        throw new Error(`hit-map: ${lines.length.toString()} wrong\n${lines.join('\n')}`);
}
