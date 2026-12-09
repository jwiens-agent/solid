import { describe, expect, it, vi } from 'vitest';
import { createFrameLoop } from './renderer';

function manualScheduler() {
  let next = 1;
  const queue = new Map<number, () => void>();
  return {
    schedule: (cb: () => void) => {
      const id = next++;
      queue.set(id, cb);
      return id;
    },
    cancel: (id: number) => {
      queue.delete(id);
    },
    pending: () => queue.size,
    flush: () => {
      const all = [...queue.values()];
      queue.clear();
      for (const cb of all) cb();
    },
  };
}

describe('render on demand (AC6)', () => {
  it('draws nothing until something asks, and nothing more once it has drawn', () => {
    const s = manualScheduler();
    const render = vi.fn();
    const loop = createFrameLoop(render, s.schedule, s.cancel);
    expect(s.pending()).toBe(0);
    s.flush();
    expect(render).not.toHaveBeenCalled();
    loop.invalidate();
    s.flush();
    expect(render).toHaveBeenCalledTimes(1);
    expect(s.pending()).toBe(0);
    s.flush();
    expect(render).toHaveBeenCalledTimes(1);
    expect(loop.frames()).toBe(1);
  });

  it('many invalidations before the frame give one frame', () => {
    const s = manualScheduler();
    const render = vi.fn();
    const loop = createFrameLoop(render, s.schedule, s.cancel);
    for (let i = 0; i < 50; i++) loop.invalidate();
    expect(s.pending()).toBe(1);
    s.flush();
    expect(render).toHaveBeenCalledTimes(1);
    loop.invalidate();
    s.flush();
    expect(loop.frames()).toBe(2);
  });

  it('an invalidation during a frame asks for the next one', () => {
    const s = manualScheduler();
    let calls = 0;
    const loop: ReturnType<typeof createFrameLoop> = createFrameLoop(
      () => {
        calls++;
        if (calls === 1) loop.invalidate();
      },
      s.schedule,
      s.cancel,
    );
    loop.invalidate();
    s.flush();
    expect(s.pending()).toBe(1);
    s.flush();
    expect(calls).toBe(2);
  });

  it('dispose cancels the pending frame and ignores later requests', () => {
    const s = manualScheduler();
    const render = vi.fn();
    const loop = createFrameLoop(render, s.schedule, s.cancel);
    loop.invalidate();
    loop.dispose();
    expect(s.pending()).toBe(0);
    loop.invalidate();
    expect(s.pending()).toBe(0);
    s.flush();
    expect(render).not.toHaveBeenCalled();
  });

  it('a frame that was already running when dispose came does not render', () => {
    const queue: Array<() => void> = [];
    const render = vi.fn();
    const loop = createFrameLoop(
      render,
      (cb) => queue.push(cb),
      () => {},
    );
    loop.invalidate();
    loop.dispose();
    queue.forEach((cb) => cb());
    expect(render).not.toHaveBeenCalled();
  });
});
