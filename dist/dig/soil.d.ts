import * as THREE from 'three';
/**
 * A plot's soil as one bent grid (only looks: the rules' numbers drawn), with nothing from any game:
 * a game passes its numbers, colours, material and seeded randomness in. It draws what `./hole.ts`
 * keeps: how dug the hole is, its heaps round the rim and the mound over a covered seed.
 *
 * From Unicorn Ranch's planting (Dec 2026), itself ported from Empty Your Warchest's farming
 * station (its three/soil.ts, whose dig Brandon likes): a grid whose heights are bent into the dug
 * hole, the heaps of dug dirt round its rim and the planted mound, with fine crumbs everywhere;
 * rich brown where freshly dug and darker down in the hole. Warchest's moisture shader is left out
 * (tint the material to water a plot all at once). Added in Unicorn Ranch: tilled ridges, smoothing
 * out round the work. Made for a budget phone: only the grid round the hole is ever bent (the rest
 * never changes), only when what's drawn changes, in place, with its normals from its neighbours'
 * heights; nothing is made per frame.
 *
 * To use it: make the patch with the game's material, add `shade` to that material's
 * `onBeforeCompile` (before it's first drawn), put `mesh` in the scene, and call `update` with the
 * rules' state when it changes (easing it there is the game's choice). Its own shader uniforms, so
 * every plot's soil can share one program.
 */
/** What the soil looks like, in metres (colours as 0xRRGGBB, sRGB). */
export interface SoilLooks {
    /** The plot's bed, across (x) and from back to front (z), its middle at the origin. */
    size: readonly [number, number];
    /** Grid squares along each side. */
    segments: number;
    /** The bed's top above the ground under it. */
    top: number;
    /** Crumbs everywhere, this high. */
    tilth: number;
    /** How lumpy dug dirt is: 0 smooth, 1 very. */
    lumps: number;
    /** Tilled ridges, `count` from back to front, `height` high, smoothing out round the work. */
    ridges: {
        count: number;
        height: number;
    };
    /** Down in the hole, darker by up to this share at its deepest. */
    dark: number;
    /** The hole dug all the way (`radius`, `depth`); at its first stroke it's `from` of its radius. */
    hole: {
        radius: number;
        depth: number;
        from: number;
    };
    /** The dug dirt round the rim, up to `height` high, each heap `width` of the hole's radius across. */
    heaps: {
        height: number;
        width: number;
    };
    /** The mound over a covered seed. */
    mound: {
        radius: number;
        height: number;
    };
    /** The bed's top, the ridges' tops and fresh dirt. */
    colours: {
        dry: number;
        ridge: number;
        dug: number;
    };
}
/**
 * What the soil shows now: the hole dug `dug` (0 to 1: how big it is, and how much dirt is round
 * it), open `open` of its depth (1 just dug, 0 filled back in), its dirt round the rim in `heaps`
 * (each 1 full to 0 pushed in, the first at +x, round toward +z), and the mound risen `rise` (0 to
 * 1).
 */
export interface SoilShape {
    dug: number;
    open: number;
    heaps: ArrayLike<number>;
    rise: number;
}
/** A heap's middle round the hole, in metres from its middle. */
export interface HeapSpot {
    x: number;
    z: number;
}
export declare class SoilPatch {
    #private;
    readonly mesh: THREE.Mesh;
    constructor(looks: SoilLooks, material: THREE.Material, random: () => number);
    /** The hole's radius now (m). */
    get holeRadius(): number;
    /** Where heap `index`'s middle is now (m from the hole's middle), into `target`. */
    heapSpot(index: number, target: HeapSpot): HeapSpot;
    /** The soil's top at (x, z) from the middle, above the ground under the bed (m). */
    heightAt(x: number, z: number): number;
    /** Bends and tints the soil to `shape`, if it's changed since it was last drawn. */
    update(shape: SoilShape): void;
    /**
     * The soil's own shading, to add to its material's shader (once, before it's first drawn): the
     * fresh dirt in and round the hole and all over the mound, and the mound's darker edge, are
     * worked out for each pixel from where it is, not at the grid's corners and blended between
     * them (on a grid of a few centimetres, round edges came out stepped and blurry: Brandon's
     * phone, Dec 9). Its own uniforms, so each plot's soil can share the one program.
     */
    readonly shade: (shader: THREE.WebGLProgramParametersWithUniforms) => void;
    dispose(): void;
}
