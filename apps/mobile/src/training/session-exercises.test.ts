import { editSessionExercises, sessionExerciseIds } from './session-exercises';
import type { LocalWorkout, LocalWorkoutSet } from './workout-domain';

const row = (clientId: string, exerciseId: string, completedAt: string | null = null): LocalWorkoutSet => ({
  clientId, exerciseId, order: 0, revision: 0, weightKg: 25, reps: 8, durationS: null, rpe: null,
  isWarmup: false, techniqueStable: null, completedAt,
});

const training: LocalWorkout = {
  clientId: 'workout', revision: 0, name: 'Rutina', status: 'ACTIVE', notes: null, startedAt: '2026-12-12T02:00:00.000Z',
  routineId: 'routine', sets: [row('set-a', 'a'), row('set-c', 'c', '2026-12-12T02:06:00.000Z')], deletedSetClientIds: [],
};
const routineIds = ['a', 'b'];

it('keeps an exercise deleted even if it had no series and is listed in the original routine', () => {
  const edited = editSessionExercises(training, routineIds, { kind: 'remove', exerciseId: 'b' });
  expect(sessionExerciseIds(edited, routineIds)).toEqual(['a', 'c']);
  expect(edited.sets).toEqual(training.sets);
});

it('removes edited rows together and retains their deletion markers', () => {
  const edited = editSessionExercises(training, routineIds, { kind: 'remove', exerciseId: 'a' });
  expect(sessionExerciseIds(edited, routineIds)).toEqual(['b', 'c']);
  expect(edited.sets).toEqual([training.sets[1]]);
  expect(edited.deletedSetClientIds).toEqual(['set-a']);
});

it('moves an entire exercise, preserving set IDs, values and set order after a local reload', () => {
  const edited = editSessionExercises(training, routineIds, { kind: 'reorder', expectedOrder: ['a', 'b', 'c'], order: ['a', 'c', 'b'] });
  expect(sessionExerciseIds(JSON.parse(JSON.stringify(edited)), routineIds)).toEqual(['a', 'c', 'b']);
  expect(edited.sets).toBe(training.sets);
});

it('rejects a stale order, duplicates and missing exercises', () => {
  expect(() => editSessionExercises(training, routineIds, { kind: 'reorder', expectedOrder: ['b', 'a', 'c'], order: ['a', 'c', 'b'] })).toThrow();
  expect(() => editSessionExercises(training, routineIds, { kind: 'reorder', expectedOrder: ['a', 'b', 'c'], order: ['a', 'a', 'c'] })).toThrow();
  expect(() => editSessionExercises(training, routineIds, { kind: 'reorder', expectedOrder: ['a', 'b', 'c'], order: ['a', 'c'] })).toThrow();
});

it('places the replacement in the same slot and never attributes completed sets to the new exercise', () => {
  expect(() => editSessionExercises(training, routineIds, { kind: 'replace', exerciseId: 'c', replacementId: 'd', newSetId: 'set-new' })).toThrow();
  const edited = editSessionExercises(training, routineIds, { kind: 'replace', exerciseId: 'c', replacementId: 'd', newSetId: 'set-new', discardCompleted: true });
  expect(sessionExerciseIds(edited, routineIds)).toEqual(['a', 'b', 'd']);
  expect(edited.sets).toEqual([training.sets[0], expect.objectContaining({ clientId: 'set-new', exerciseId: 'd', completedAt: null, reps: null, weightKg: null })]);
  expect(edited.deletedSetClientIds).toEqual(['set-c']);
  expect(() => editSessionExercises(training, routineIds, { kind: 'replace', exerciseId: 'c', replacementId: 'a', newSetId: 'set-new', discardCompleted: true })).toThrow();
});

it('stores body mass separately without changing the external loads or session order', () => {
  const updated = editSessionExercises(training, routineIds, { kind: 'body-weight', exerciseId: 'a', value: 82 });
  expect(updated.exerciseBodyWeightsKg).toEqual({ a: 82 });
  expect(updated.sets).toBe(training.sets);
  expect(sessionExerciseIds(updated, routineIds)).toEqual(['a', 'b', 'c']);
  const replaced = editSessionExercises(updated, routineIds, { kind: 'replace', exerciseId: 'a', replacementId: 'd', newSetId: 'set-d' });
  expect(replaced.exerciseBodyWeightsKg).toEqual({});
});