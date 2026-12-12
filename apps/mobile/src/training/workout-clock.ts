export function createWorkoutClock(startMs: number, endMs: number | null, running: boolean) {
  const listeners = new Set<() => void>();
  let timer: ReturnType<typeof setInterval> | undefined;
  const elapsed = (now: number) => !Number.isFinite(startMs) ? 0 : Math.max(0, Math.floor(((endMs ?? now) - startMs) / 1000) * 1000);
  let snapshot = elapsed(Date.now());

  function tick() {
    const next = elapsed(Date.now());
    if (snapshot === next) return;
    snapshot = next;
    for (const notify of listeners) notify();
  }

  return {
    getSnapshot: () => snapshot,
    subscribe: (notify: () => void) => {
      listeners.add(notify);
      if (running && endMs === null && timer === undefined) {
        snapshot = elapsed(Date.now());
        timer = setInterval(tick, 1000);
      }
      return () => {
        listeners.delete(notify);
        if (listeners.size === 0 && timer !== undefined) {
          clearInterval(timer);
          timer = undefined;
        }
      };
    },
  };
}
export type WorkoutClock = ReturnType<typeof createWorkoutClock>;
