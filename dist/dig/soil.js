import * as THREE from 'three';
export class SoilPatch {
    mesh;
    #looks;
    #geometry;
    #side;
    /** Each corner's place, distance and angle from the middle, its crumb and its lumpiness. */
    #x;
    #z;
    #r;
    #angle;
    #crumb;
    #lump;
    /** Each heap's own size (about 1), so the dirt round the hole isn't one even ring. */
    #heapSize = new Float32Array(32);
    /** How much of a ridge's top each corner is on (0 to 1). */
    #ridge;
    /** Each corner's height now (y), for its normals. */
    #heights;
    /** The corners the work can reach (the rest never change), and the rows they're in. */
    #work;
    #firstRow;
    #lastRow;
    /** The shape last drawn (its heaps copied), to skip redrawing an unchanged one. */
    #drawn = { dug: -1, open: -1, rise: -1, heaps: new Float32Array(0) };
    #shape = { dug: 0, open: 1, rise: 0, heaps: new Float32Array(0) };
    #dry = new THREE.Color();
    #ridgeTop = new THREE.Color();
    #dug = new THREE.Color();
    #colour = new THREE.Color();
    /** The shading's numbers now (see `shade`). */
    #uniforms;
    /** What #bend found: the height there, how freshly dug, and how worked (ridges smoothed). */
    #height = 0;
    #fresh = 0;
    #worked = 0;
    constructor(looks, material, random) {
        this.#looks = looks;
        const { segments, size } = looks;
        const [width, depth] = size;
        this.#side = segments + 1;
        const geometry = new THREE.PlaneGeometry(width, depth, segments, segments);
        geometry.rotateX(-Math.PI / 2);
        const position = geometry.getAttribute('position');
        const count = position.count;
        geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
        geometry.setAttribute('soilShade', new THREE.BufferAttribute(new Float32Array(count).fill(1), 1));
        this.#geometry = geometry;
        this.#x = new Float32Array(count);
        this.#z = new Float32Array(count);
        this.#r = new Float32Array(count);
        this.#angle = new Float32Array(count);
        this.#crumb = new Float32Array(count);
        this.#lump = new Float32Array(count);
        this.#ridge = new Float32Array(count);
        this.#heights = new Float32Array(count);
        const { ridges, tilth } = looks;
        const row = depth / Math.max(1, ridges.count);
        // Lumps: clods of a few centimetres (waves at seeded phases, and a little grit), not a spike at
        // every corner.
        const phase = [random(), random(), random(), random()].map((p) => p * Math.PI * 2);
        const [p0 = 0, p1 = 0, p2 = 0, p3 = 0] = phase;
        for (let i = 0; i < this.#heapSize.length; i++)
            this.#heapSize[i] = 0.75 + random() * 0.5;
        for (let i = 0; i < count; i++) {
            const x = position.getX(i);
            const z = position.getZ(i);
            this.#x[i] = x;
            this.#z[i] = z;
            this.#r[i] = Math.hypot(x, z);
            this.#angle[i] = Math.atan2(z, x);
            const wave = Math.sin(x * 31 + p0) * Math.sin(z * 27 + p1) * 0.24;
            const ripple = Math.sin(x * 47 + z * 19 + p2) * Math.sin(z * 41 - x * 13 + p3) * 0.16;
            this.#lump[i] = 0.5 + wave + ripple + (random() - 0.5) * 0.1;
            // Crumbs, and a few bigger clods; none at the very edge, so it meets the bed's edge flat.
            const edge = Math.abs(x) >= width / 2 - 1e-6 || Math.abs(z) >= depth / 2 - 1e-6;
            const clod = Math.max(Math.sin(x * 23 + random() * 0.6) * Math.sin(z * 19), 0) * 2;
            this.#crumb[i] = edge ? 0 : ((random() * 2 - 1) * 0.5 + clod) * tilth;
            // The ridges: one down the middle of each row, rounded, stopping short of the sides.
            const u = (z + depth / 2) / row - 0.5;
            const off = u - Math.round(u);
            const across = 1 - smooth(width * 0.38, width * 0.44, Math.abs(x));
            this.#ridge[i] = edge ? 0 : Math.cos(off * Math.PI) ** 2 * across;
        }
        // The corners the hole, its heaps and the mound can reach (a little past, for their normals).
        const reach = this.#reach() + (2 * width) / segments;
        const work = [];
        let first = this.#side;
        let last = -1;
        for (let i = 0; i < count; i++) {
            if ((this.#r[i] ?? 0) > reach)
                continue;
            work.push(i);
            const r = Math.floor(i / this.#side);
            first = Math.min(first, r);
            last = Math.max(last, r);
        }
        this.#work = Uint32Array.from(work);
        this.#firstRow = first;
        this.#lastRow = Math.max(first, last);
        this.#dry.setHex(looks.colours.dry);
        this.#ridgeTop.setHex(looks.colours.ridge);
        this.#dug.setHex(looks.colours.dug);
        this.#uniforms = {
            soilHole: { value: 0 },
            soilFresh: { value: 0 },
            soilRise: { value: 0 },
            soilDug: { value: this.#dug.clone() },
        };
        // Never bigger than the bed, nor deeper than the hole or higher than a heap on the mound.
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, looks.top, 0), Math.hypot(width / 2, depth / 2, looks.hole.depth + looks.heaps.height + looks.mound.height));
        if ('vertexColors' in material)
            material.vertexColors = true;
        this.mesh = new THREE.Mesh(geometry, material);
        // Drawn flat at first, everywhere.
        this.#draw(this.#shape, true);
    }
    /** How far from the middle the hole, its heaps (all the way out) and the mound reach. */
    #reach() {
        const { hole, heaps, mound } = this.#looks;
        return Math.max(hole.radius * (1 + heaps.width * 3.2), mound.radius * 1.2);
    }
    /** The hole's radius now (m). */
    get holeRadius() {
        const { hole } = this.#looks;
        const dug = this.#shape.dug;
        return dug <= 0 ? 0 : hole.radius * (hole.from + (1 - hole.from) * dug);
    }
    /** Where heap `index`'s middle is now (m from the hole's middle), into `target`. */
    heapSpot(index, target) {
        const heaps = this.#shape.heaps;
        const sectors = Math.max(1, heaps.length);
        const hole = this.holeRadius;
        const width = Math.max(hole * this.#looks.heaps.width, 0.04);
        const pushed = 1 - (heaps[index] ?? 1);
        const at = hole + width * 0.9 + (hole * 0.25 - (hole + width * 0.9)) * pushed;
        const angle = (index / sectors) * Math.PI * 2;
        target.x = Math.cos(angle) * at;
        target.z = Math.sin(angle) * at;
        return target;
    }
    /** The soil's top at (x, z) from the middle, above the ground under the bed (m). */
    heightAt(x, z) {
        this.#bend(Math.hypot(x, z), Math.atan2(z, x), 0.5, 0);
        return this.#looks.top + this.#height;
    }
    /** Bends and tints the soil to `shape`, if it's changed since it was last drawn. */
    update(shape) {
        const s = this.#shape;
        s.dug = shape.dug;
        s.open = shape.open;
        s.rise = shape.rise;
        if (s.heaps.length !== shape.heaps.length)
            s.heaps = new Float32Array(shape.heaps.length);
        for (let i = 0; i < s.heaps.length; i++)
            s.heaps[i] = shape.heaps[i] ?? 0;
        this.#draw(s, false);
    }
    #draw(shape, all) {
        const drawn = this.#drawn;
        if (!all && same(drawn, shape))
            return;
        drawn.dug = shape.dug;
        drawn.open = shape.open;
        drawn.rise = shape.rise;
        if (drawn.heaps.length !== shape.heaps.length)
            drawn.heaps = new Float32Array(shape.heaps);
        else
            drawn.heaps.set(shape.heaps);
        const geometry = this.#geometry;
        const position = geometry.getAttribute('position');
        const colour = geometry.getAttribute('color');
        const normal = geometry.getAttribute('normal');
        const shade = geometry.getAttribute('soilShade');
        const count = all ? position.count : this.#work.length;
        const { top, dark, hole } = this.#looks;
        for (let k = 0; k < count; k++) {
            const i = all ? k : (this.#work[k] ?? 0);
            this.#bend(this.#r[i] ?? 0, this.#angle[i] ?? 0, this.#lump[i] ?? 0.5, this.#ridge[i] ?? 0);
            const y = top + this.#height + (this.#crumb[i] ?? 0);
            this.#heights[i] = y;
            position.setY(i, y);
            // The bed's dry top, lighter on the ridges, rich brown on the heaps; darker down in the
            // hole (kept apart, as the fresh dirt in it is drawn per pixel over this colour).
            const c = this.#colour
                .copy(this.#dry)
                .lerp(this.#ridgeTop, (this.#ridge[i] ?? 0) * (1 - this.#worked));
            c.lerp(this.#dug, this.#fresh);
            colour.setXYZ(i, c.r, c.g, c.b);
            const deep = this.#height < 0 ? Math.min(-this.#height / hole.depth, 1) : 0;
            shade.setX(i, 1 - dark * deep);
        }
        for (let k = 0; k < count; k++)
            this.#normal(all ? k : (this.#work[k] ?? 0), normal);
        const side = this.#side;
        const from = all ? 0 : this.#firstRow * side;
        const span = all ? position.count : (this.#lastRow - this.#firstRow + 1) * side;
        for (const attribute of [position, colour, normal, shade]) {
            attribute.clearUpdateRanges();
            attribute.addUpdateRange(from * attribute.itemSize, span * attribute.itemSize);
            attribute.needsUpdate = true;
        }
        // What's worked out per pixel: the fresh dirt round the hole and on the mound, its edge.
        const u = this.#uniforms;
        u.soilHole.value = this.holeRadius;
        u.soilFresh.value = Math.min(1, shape.dug * 4 + shape.rise);
        u.soilRise.value = shape.rise;
    }
    /**
     * The soil's own shading, to add to its material's shader (once, before it's first drawn): the
     * fresh dirt in and round the hole and all over the mound, and the mound's darker edge, are
     * worked out for each pixel from where it is, not at the grid's corners and blended between
     * them (on a grid of a few centimetres, round edges came out stepped and blurry: Brandon's
     * phone, Dec 9). Its own uniforms, so each plot's soil can share the one program.
     */
    shade = (shader) => {
        Object.assign(shader.uniforms, this.#uniforms);
        const f = (n) => n.toFixed(4);
        const { mound } = this.#looks;
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>
attribute float soilShade;
varying float vSoilShade;
varying vec2 vSoilAt;`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>
vSoilShade = soilShade;
vSoilAt = position.xz;`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>
uniform float soilHole;
uniform float soilFresh;
uniform float soilRise;
uniform vec3 soilDug;
varying float vSoilShade;
varying vec2 vSoilAt;`)
            .replace('#include <color_fragment>', `#include <color_fragment>
{
  float r = length(vSoilAt);
  float fresh = soilHole > 0.0 ? 1.0 - smoothstep(soilHole * 0.95, soilHole * 1.25, r) : 0.0;
  float m = r / ${f(mound.radius)};
  // Covered, only the mound's own fresh dirt, its edge crisp (the hole's softer ring goes).
  fresh = max(fresh * soilFresh * (1.0 - soilRise), (1.0 - smoothstep(0.82, 1.0, m)) * soilRise);
  float off = (m - 1.0) / 0.08;
  float rim = exp(-off * off) * soilRise;
  diffuseColor.rgb = mix(diffuseColor.rgb, soilDug * diffuse, fresh);
  diffuseColor.rgb *= vSoilShade * (1.0 - 0.2 * rim);
}`);
    };
    /** A corner's normal, from its neighbours' heights (the grid's own slope there). */
    #normal(i, normal) {
        const side = this.#side;
        const row = Math.floor(i / side);
        const col = i - row * side;
        const left = row * side + Math.max(0, col - 1);
        const right = row * side + Math.min(side - 1, col + 1);
        const back = Math.max(0, row - 1) * side + col;
        const front = Math.min(side - 1, row + 1) * side + col;
        const dx = (this.#x[right] ?? 0) - (this.#x[left] ?? 0);
        const dz = (this.#z[front] ?? 0) - (this.#z[back] ?? 0);
        const sx = dx > 0 ? ((this.#heights[right] ?? 0) - (this.#heights[left] ?? 0)) / dx : 0;
        const sz = dz > 0 ? ((this.#heights[front] ?? 0) - (this.#heights[back] ?? 0)) / dz : 0;
        const length = Math.hypot(sx, 1, sz);
        normal.setXYZ(i, -sx / length, 1 / length, -sz / length);
    }
    /**
     * The height the shape gives at a corner (`r` out and `angle` round from the middle, `lump` its
     * lumpiness, `ridge` how much of a ridge's top it's on), above the bed's top: into #height, with
     * how freshly dug it is (#fresh) and how worked (#worked: the ridges smoothed).
     */
    #bend(r, angle, lump, ridge) {
        const looks = this.#looks;
        const shape = this.#shape;
        let height = 0;
        let fresh = 0;
        const lumpy = 1 + looks.lumps * (lump - 0.5);
        // The ridges smooth out round the work as it's dug, and stay smooth.
        const out = looks.hole.radius * (1 + looks.heaps.width * 2.2);
        const worked = Math.min(1, shape.dug * 3) * (1 - smooth(out * 0.8, out * 1.15, r));
        height += looks.ridges.height * ridge * (1 - worked);
        const hole = this.holeRadius;
        if (hole > 0) {
            // The bowl: as deep as it's dug, and as open as it is.
            const depth = looks.hole.depth * shape.dug * shape.open;
            if (r < hole) {
                const t = r / hole;
                height -= depth * (1 - t * t) ** 0.8 * (0.9 + 0.2 * lump);
            }
            // (Fresh dirt in it and round its rim: worked out per pixel, see `shade`.)
            // The heaps round the rim, moving in as they're pushed (only the nearest three reach here).
            const heaps = shape.heaps;
            const sectors = heaps.length;
            if (sectors > 0) {
                const width = Math.max(hole * looks.heaps.width, 0.04);
                const step = (Math.PI * 2) / sectors;
                const spread = step * 0.62;
                const amp = looks.heaps.height * shape.dug;
                const nearest = Math.round(angle / step);
                for (let n = nearest - 1; n <= nearest + 1; n++) {
                    const index = ((n % sectors) + sectors) % sectors;
                    const left = heaps[index] ?? 0;
                    if (left <= 0.001)
                        continue;
                    const at = hole + width * 0.9 + (hole * 0.25 - (hole + width * 0.9)) * (1 - left);
                    const across = (r - at) / width;
                    if (across * across > 9)
                        continue;
                    const turn = wrap(angle - index * step) / spread;
                    const size = this.#heapSize[index % this.#heapSize.length] ?? 1;
                    const rise = amp * size * Math.sqrt(left) * Math.exp(-turn * turn - across * across);
                    // Dug dirt is clods, not a smooth hump.
                    height += rise * lumpy;
                    fresh = Math.max(fresh, Math.min(Math.max((rise - 0.006) / 0.025, 0), 1));
                }
            }
        }
        const { mound } = looks;
        if (shape.rise > 0) {
            if (r < mound.radius) {
                const t = r / mound.radius;
                height += mound.height * shape.rise * (1 - t * t) ** 2 * (0.95 + 0.1 * lump);
                // (Freshly turned all over, darker at its edge: per pixel, see `shade`.)
            }
            // Its edge: a soft furrow, so it shows what's been covered (as Warchest's).
            const off = (r - mound.radius) / (mound.radius * 0.14);
            height -= Math.exp(-off * off) * shape.rise * mound.height * 0.12;
        }
        this.#height = height;
        this.#fresh = fresh * Math.min(1, shape.dug * 4 + shape.rise);
        this.#worked = worked;
    }
    dispose() {
        this.#geometry.dispose();
    }
}
/** Whether two numbers draw the same (to a thousandth: a millimetre of a heap, or less). */
function near(a, b) {
    return Math.abs(a - b) < 1e-3;
}
/** Whether a shape draws the same as the one last drawn. */
function same(drawn, shape) {
    if (!near(drawn.dug, shape.dug) || !near(drawn.open, shape.open))
        return false;
    if (!near(drawn.rise, shape.rise) || drawn.heaps.length !== shape.heaps.length)
        return false;
    for (let i = 0; i < shape.heaps.length; i++) {
        if (!near(drawn.heaps[i] ?? 0, shape.heaps[i] ?? 0))
            return false;
    }
    return true;
}
/** 0 below `from`, 1 above `to`, easing between (or the other way, if `to` is less). */
function smooth(from, to, value) {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
}
/** An angle wrapped into −π to π (by arithmetic: it's done for thousands of corners a frame). */
function wrap(angle) {
    return angle - TURN * Math.round(angle / TURN);
}
/** A whole turn (radians). */
const TURN = Math.PI * 2;
