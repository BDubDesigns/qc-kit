import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SoilPatch, type SoilLooks, type SoilShape } from '../src/dig/soil.ts';

// Numbers of its own: a game passes its data in.
const looks: SoilLooks = {
  size: [1.2, 1.2],
  segments: 60,
  top: 0.05,
  tilth: 0.004,
  lumps: 0.5,
  ridges: { count: 4, height: 0.02 },
  dark: 0.4,
  hole: { radius: 0.15, depth: 0.12, from: 0.4 },
  heaps: { height: 0.06, width: 0.6 },
  mound: { radius: 0.14, height: 0.04 },
  colours: { dry: 0x8a6a4a, ridge: 0x9a7a5a, dug: 0x5a3a20 },
};

/** A seeded stand-in for the game's random numbers, so a patch is the same every run. */
function seeded(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
}

function patch(): SoilPatch {
  return new SoilPatch(looks, new THREE.MeshBasicMaterial(), seeded());
}

const full = (): number[] => Array.from({ length: 8 }, () => 1);
const dug = (over: Partial<SoilShape> = {}): SoilShape => ({
  dug: 1,
  open: 1,
  heaps: full(),
  rise: 0,
  ...over,
});

describe('a plot of soil (dig/soil)', () => {
  it('starts flat at its top, with no hole, and colours its corners', () => {
    const soil = patch();
    expect(soil.holeRadius).toBe(0);
    expect(soil.heightAt(0, 0)).toBeCloseTo(looks.top);
    expect(soil.heightAt(0.3, -0.2)).toBeCloseTo(looks.top);
    expect((soil.mesh.material as THREE.MeshBasicMaterial).vertexColors).toBe(true);
  });

  it('opens the hole at a share of its size on the first stroke, all of it once dug', () => {
    const soil = patch();
    soil.update(dug({ dug: 0.001 }));
    expect(soil.holeRadius).toBeCloseTo(looks.hole.radius * looks.hole.from, 3);
    soil.update(dug());
    expect(soil.holeRadius).toBeCloseTo(looks.hole.radius);
    expect(soil.heightAt(0, 0)).toBeLessThan(looks.top - looks.hole.depth * 0.8);
  });

  it('heaps the dug dirt round the rim, and moves a heap in as it is pushed', () => {
    const soil = patch();
    soil.update(dug());
    const spot = soil.heapSpot(2, { x: 0, z: 0 });
    const out = Math.hypot(spot.x, spot.z);
    expect(out).toBeGreaterThan(soil.holeRadius);
    // Heap 2 of 8 sits a quarter turn round, at +z.
    expect(Math.abs(spot.x)).toBeLessThan(1e-9);
    expect(soil.heightAt(spot.x, spot.z)).toBeGreaterThan(looks.top + looks.heaps.height * 0.5);
    const heaps = full();
    heaps[2] = 0;
    soil.update(dug({ heaps }));
    expect(soil.heightAt(spot.x, spot.z)).toBeLessThan(looks.top + 0.01);
    const pushed = soil.heapSpot(2, { x: 0, z: 0 });
    expect(Math.hypot(pushed.x, pushed.z)).toBeLessThan(out);
  });

  it('fills the hole as it closes, and raises the mound over a covered seed', () => {
    const soil = patch();
    soil.update(dug({ open: 0, heaps: Array.from({ length: 8 }, () => 0) }));
    expect(soil.heightAt(0, 0)).toBeCloseTo(looks.top);
    soil.update(dug({ open: 0, heaps: Array.from({ length: 8 }, () => 0), rise: 1 }));
    expect(soil.heightAt(0, 0)).toBeGreaterThan(looks.top + looks.mound.height * 0.9);
  });

  it('bends only round the work, and only when what it shows has changed', () => {
    const soil = patch();
    const position = soil.mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const corner = 0; // The bed's back-left corner, far from the hole.
    const y = position.getY(corner);
    soil.update(dug());
    expect(position.getY(corner)).toBe(y);
    const version = position.version;
    soil.update(dug());
    expect(position.version).toBe(version);
    soil.update(dug({ dug: 0.5 }));
    expect(position.version).toBeGreaterThan(version);
  });

  it('adds its own shading to a material, with uniforms that follow the hole', () => {
    const soil = patch();
    const shader = {
      uniforms: {} as Record<string, { value: unknown }>,
      vertexShader: '#include <common>\n#include <begin_vertex>',
      fragmentShader: '#include <common>\n#include <color_fragment>',
    };
    soil.shade(shader as unknown as THREE.WebGLProgramParametersWithUniforms);
    expect(shader.vertexShader).toContain('vSoilAt = position.xz;');
    expect(shader.fragmentShader).toContain('uniform float soilHole;');
    soil.update(dug());
    expect(shader.uniforms.soilHole?.value).toBeCloseTo(looks.hole.radius);
  });
});
