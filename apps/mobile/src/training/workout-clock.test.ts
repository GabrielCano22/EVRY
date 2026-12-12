import { createWorkoutClock } from './workout-clock';

it('shares one timer between duration labels and stops it when the last one leaves', () => {
  jest.useFakeTimers();
  try {
    jest.setSystemTime(100_000);
    const clock = createWorkoutClock(99_000, null, true);
    const one = jest.fn();
    const two = jest.fn();
    const stopOne = clock.subscribe(one);
    const stopTwo = clock.subscribe(two);
    expect(jest.getTimerCount()).toBe(1);
    expect(clock.getSnapshot()).toBe(1000);
    jest.advanceTimersByTime(2000);
    expect(clock.getSnapshot()).toBe(3000);
    expect(one).toHaveBeenCalledTimes(2);
    expect(two).toHaveBeenCalledTimes(2);
    stopOne();
    stopTwo();
    expect(jest.getTimerCount()).toBe(0);
    jest.advanceTimersByTime(3000);
    const stopAgain = clock.subscribe(one);
    expect(clock.getSnapshot()).toBe(6000);
    stopAgain();
  } finally { jest.useRealTimers(); }
});

it('keeps a finished workout fixed without scheduling a timer', () => {
  jest.useFakeTimers();
  try {
    const clock = createWorkoutClock(1000, 6000, false);
    const stop = clock.subscribe(jest.fn());
    expect(jest.getTimerCount()).toBe(0);
    expect(clock.getSnapshot()).toBe(5000);
    stop();
  } finally { jest.useRealTimers(); }
});
