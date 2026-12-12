import {
  setTypeOf, type SetType,
} from '@evry/domain';

export type LocalWorkoutStatus = 'ACTIVE' | 'COMPLETED' | 'CANCELLED' | 'DRAFT';

export interface LocalWorkoutSet {
  clientId: string;
  revision: number;
  exerciseId: string;
  order: number;
  weightKg: number | null;
  reps: number | null;
  durationS: number | null;
  /** Device-local cardio metric, stored in metres regardless of display unit. */
  distanceM?: number | null;
  rpe: number | null;
  isWarmup: boolean;
  /** Optional so workouts stored before set types existed stay byte-identical. */
  setType?: SetType;
  techniqueStable: boolean | null;
  /** Null until the user ticked the set. Legacy rows are already completed. */
  completedAt: string | null;
}

export function setTypeOfLocal(set: LocalWorkoutSet): SetType {
  return setTypeOf(set);
}


export interface LocalWorkout {
  clientId: string;
  revision: number;
  name: string;
  startedAt: string;
  endedAt?: string;
  cancelledAt?: string;
  status: LocalWorkoutStatus;
  notes: string | null;
  routineId?: string | null;
  /** Device-local layout of this session, independent of saved routine order. */
  exerciseOrder?: string[];
  /** Body mass entered for a bodyweight exercise; never treated as external load. */
  exerciseBodyWeightsKg?: Record<string, number>;
  sets: LocalWorkoutSet[];
  deletedSetClientIds: string[];
}

export function hasValidSetResult(set: LocalWorkoutSet, timed?: boolean): boolean {
  const duration = set.durationS;
  const reps = set.reps;
  const validDuration = duration !== null && Number.isInteger(duration) && duration > 0 && duration <= 86400;
  const validReps = reps !== null && Number.isInteger(reps) && reps > 0;
  return timed === true ? validDuration : timed === false ? validReps : validDuration || validReps;
}

export function isCompletedSet(set: LocalWorkoutSet, timed?: boolean): boolean {
  return set.completedAt !== null && hasValidSetResult(set, timed);
}

export function hasUsefulSet(workout: LocalWorkout): boolean {
  // A set only counts once the lifter ticks it, matching the server rule that
  // rejects finishing a session without a completed useful set.
  return workout.sets.some((set) => isCompletedSet(set));
}

export function finishLocalWorkout(workout: LocalWorkout, now: Date = new Date()): LocalWorkout {
  if (workout.status !== 'ACTIVE') throw new Error('La sesión ya no admite cambios.');
  if (!hasUsefulSet(workout)) throw new Error('Registra al menos una serie útil antes de finalizar.');
  return {
    ...workout,
    status: 'COMPLETED',
    endedAt: now.toISOString(),
    cancelledAt: undefined,
    sets: workout.sets.map((set) => ({ ...set })),
    deletedSetClientIds: [...workout.deletedSetClientIds],
  };
}

export function cancelLocalWorkout(workout: LocalWorkout, now: Date = new Date()): LocalWorkout {
  if (workout.status !== 'ACTIVE') throw new Error('La sesión ya no admite cambios.');
  return {
    ...workout,
    status: 'CANCELLED',
    endedAt: undefined,
    cancelledAt: now.toISOString(),
    sets: workout.sets.map((set) => ({ ...set })),
    deletedSetClientIds: [...workout.deletedSetClientIds],
  };
}
