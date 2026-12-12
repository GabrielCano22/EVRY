import type { LocalWorkout, LocalWorkoutSet } from './workout-domain';

export type SessionExerciseEdit =
  | { kind: 'reorder'; order: readonly string[]; expectedOrder: readonly string[] }
  | { kind: 'body-weight'; exerciseId: string; value: number | null }
  | { kind: 'remove'; exerciseId: string; discardCompleted?: boolean }
  | { kind: 'replace'; exerciseId: string; replacementId: string; newSetId: string; discardCompleted?: boolean };

export function sessionExerciseIds(workout: Pick<LocalWorkout, 'exerciseOrder' | 'sets'>, routineIds: readonly string[]): string[] {
  return [...new Set([...(workout.exerciseOrder ?? routineIds), ...workout.sets.map((set) => set.exerciseId)])];
}

export function editSessionExercises(workout: LocalWorkout, routineIds: readonly string[], edit: SessionExerciseEdit): LocalWorkout {
  if (workout.status !== 'ACTIVE') return workout;
  const order = sessionExerciseIds(workout, routineIds);
  if (edit.kind === 'reorder') {
    if (order.length !== edit.expectedOrder.length || order.some((id, i) => id !== edit.expectedOrder[i])) {
      throw new Error('Los ejercicios de la sesión cambiaron. Abre de nuevo Cambiar orden.');
    }
    const next = new Set(edit.order);
    if (edit.order.length !== order.length || next.size !== order.length || order.some((id) => !next.has(id))) {
      throw new Error('El orden nuevo debe incluir todos los ejercicios de la sesión.');
    }
    if (order.every((id, i) => id === edit.order[i])) return workout;
    return { ...workout, exerciseOrder: [...edit.order] };
  }
  const position = order.indexOf(edit.exerciseId);
  if (position < 0) return workout;
  if (edit.kind === 'body-weight') {
    if (edit.value !== null && (!Number.isFinite(edit.value) || edit.value < 0 || edit.value > 500)) return workout;
    const bodyWeights = { ...workout.exerciseBodyWeightsKg };
    if (!Object.hasOwn(bodyWeights, edit.exerciseId) && edit.value === null) return workout;
    if (bodyWeights[edit.exerciseId] === edit.value) return workout;
    delete bodyWeights[edit.exerciseId];
    return { ...workout, exerciseBodyWeightsKg: edit.value === null ? bodyWeights : { ...bodyWeights, [edit.exerciseId]: edit.value } };
  }

  const removed = workout.sets.filter((row) => row.exerciseId === edit.exerciseId);
  if (removed.some((row) => row.completedAt !== null) && !edit.discardCompleted) {
    throw new Error('Confirma antes de quitar series completadas.');
  }

  const sets = workout.sets.filter((row) => row.exerciseId !== edit.exerciseId);
  if (edit.kind === 'replace') {
    if (edit.replacementId === edit.exerciseId) return workout;
    if (order.includes(edit.replacementId)) throw new Error('Ese ejercicio ya está en la sesión.');
    order[position] = edit.replacementId;
    const fresh: LocalWorkoutSet = {
      clientId: edit.newSetId, revision: 0, exerciseId: edit.replacementId, order: 0,
      weightKg: null, reps: null, durationS: null, rpe: null, techniqueStable: null,
      isWarmup: false, setType: 'NORMAL', completedAt: null,
    };
    sets.push(fresh);
  } else {
    order.splice(position, 1);
  }

  const bodyWeights = workout.exerciseBodyWeightsKg;
  const remainingBodyWeights = bodyWeights && Object.fromEntries(Object.entries(bodyWeights).filter(([id]) => id !== edit.exerciseId));
  return {
    ...workout,
    ...(remainingBodyWeights ? { exerciseBodyWeightsKg: remainingBodyWeights } : {}),
    exerciseOrder: order,
    sets,
    // Pending rows may already be in flight; tombstone them as well.
    deletedSetClientIds: [...new Set([...workout.deletedSetClientIds, ...removed.map((row) => row.clientId)])],
  };
}
