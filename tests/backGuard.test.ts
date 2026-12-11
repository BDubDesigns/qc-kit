import { describe, expect, it } from 'vitest';
import { BackGuard } from '../src/back-guard/index.ts';

/**
 * A stand-in window: listeners by type, and a history of states that back pops (firing popstate,
 * as a browser does), enough to check what the guard does without a browser.
 */
class FakeWindow {
  readonly entries: unknown[];
  readonly listeners = new Map<string, Set<() => void>>();
  readonly history: Pick<History, 'pushState' | 'state'>;

  constructor(state: unknown = null) {
    this.entries = [state];
    const entries = this.entries;
    this.history = {
      pushState: (data: unknown) => {
        entries.push(data);
      },
      get state() {
        return entries[entries.length - 1];
      },
    };
  }

  addEventListener(type: string, listener: () => void): void {
    const set = this.listeners.get(type) ?? new Set();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  fire(type: string): void {
    for (const listener of [...(this.listeners.get(type) ?? [])]) listener();
  }

  /** The phone's back: the newest entry goes, and the page hears popstate if it stays. */
  back(): 'stayed' | 'left' {
    if (this.entries.length <= 1) return 'left';
    this.entries.pop();
    this.fire('popstate');
    return 'stayed';
  }
}

function guarded(state: unknown = null): { win: FakeWindow; guard: BackGuard; backs: number[] } {
  const win = new FakeWindow(state);
  const backs: number[] = [];
  const guard = new BackGuard(() => backs.push(1), win as unknown as Window);
  return { win, guard, backs };
}

describe('the back button as a pause (back-guard)', () => {
  it("isn't armed until the first tap (Chrome skips entries added without one)", () => {
    const { win, guard, backs } = guarded();
    expect(guard.armed).toBe(false);
    expect(win.entries).toHaveLength(1);
    expect(win.back()).toBe('left');
    expect(backs).toHaveLength(0);
  });

  it('arms on the first tap, once: a touch-down alone does not count', () => {
    const { win, guard } = guarded();
    win.fire('pointerdown');
    expect(guard.armed).toBe(false);
    win.fire('pointerup');
    expect(guard.armed).toBe(true);
    expect(win.entries).toHaveLength(2);
    win.fire('click');
    win.fire('keydown');
    expect(win.entries).toHaveLength(2);
  });

  it('stays on the page at the first back and pauses; a second back leaves', () => {
    const { win, guard, backs } = guarded();
    win.fire('click');
    expect(win.back()).toBe('stayed');
    expect(backs).toHaveLength(1);
    expect(guard.armed).toBe(false);
    // Never re-armed by itself, not even by a key pressed while paused.
    win.fire('keydown');
    expect(guard.armed).toBe(false);
    expect(win.back()).toBe('left');
    expect(backs).toHaveLength(1);
  });

  it('is armed again by the tap that plays on, and adds one entry however often it is armed', () => {
    const { win, guard, backs } = guarded();
    win.fire('pointerup');
    win.back();
    guard.arm();
    guard.arm();
    expect(win.entries).toHaveLength(2);
    expect(win.back()).toBe('stayed');
    expect(backs).toHaveLength(2);
  });

  it('knows its own entry after a reload while armed', () => {
    const { guard, win } = guarded({ backGuard: true });
    expect(guard.armed).toBe(true);
    win.fire('pointerup');
    expect(win.entries).toHaveLength(1);
  });
});
