// Copyright 2026 John Capobianco. SPDX-License-Identifier: Apache-2.0

/** The part of a window that a moving object needs. */
export type Clock = Pick<Window, 'requestAnimationFrame' | 'cancelAnimationFrame'> & { performance: Pick<Performance, 'now'> };

/** Walking, gestures and cues share one native frame. Every due step runs first,
 * then the scene draws once if anything asked for it. At rest nothing is queued.
 * A hidden page holds its queue until the browser resumes frames. */
export function frameClock(win: Clock, render: () => void) {
  const steps = new Map<number, FrameRequestCallback>();
  let serial = 0;
  let native = 0;
  let dirty = false;
  let closed = false;
  let running = false;
  function schedule() {
    if (!native && !running && !closed && (dirty || steps.size)) native = win.requestAnimationFrame(tick);
  }
  function draw() {
    if (!dirty || closed) return;
    dirty = false;
    render();
  }
  function tick(now: number) {
    native = 0;
    running = true;
    try {
      // Steps requested or cancelled by an earlier step keep native semantics.
      for (const id of [...steps.keys()]) {
        const step = steps.get(id);
        steps.delete(id);
        step?.(now);
      }
      draw();
    } finally {
      running = false;
      schedule();
    }
  }
  return {
    performance: win.performance,
    requestAnimationFrame(step: FrameRequestCallback) {
      if (closed) return 0;
      steps.set(++serial, step);
      schedule();
      return serial;
    },
    cancelAnimationFrame(id: number) {
      steps.delete(id);
      if (native && !steps.size && !dirty) {
        win.cancelAnimationFrame(native);
        native = 0;
      }
    },
    /** Ask for one draw at the end of the current or next frame. */
    redraw() {
      dirty = true;
      schedule();
    },
    /** Draw a first or restored still now, without waiting for a frame. */
    flush() {
      draw();
      if (native && !steps.size) {
        win.cancelAnimationFrame(native);
        native = 0;
      }
    },
    dispose() {
      closed = true;
      dirty = false;
      steps.clear();
      win.cancelAnimationFrame(native);
      native = 0;
    },
  };
}
