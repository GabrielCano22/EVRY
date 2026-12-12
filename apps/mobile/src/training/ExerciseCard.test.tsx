import { fireEvent, render, screen } from '@testing-library/react-native';
import { ExerciseCard } from './ExerciseCard';
import type { LocalWorkoutSet } from './workout-domain';

it('keeps body weight separate from optional external load and uses the exercise unit for both', async () => {
  const set: LocalWorkoutSet = { clientId: 'one', revision: 0, exerciseId: 'pull', order: 0,
    weightKg: 10, reps: 8, durationS: null, rpe: null, isWarmup: false, techniqueStable: null, completedAt: null };
  const noop = () => undefined;
  const onBodyWeightChange = jest.fn();
  const onChangeSet = jest.fn();
  const onWeightUnitChange = jest.fn();
  await render(<ExerciseCard owner={{ serverUrl: 'https://example.test/api/v1', userId: 'u' }} editable compact weightUnit="lb"
    exercise={{ id: 'pull', name: 'Dominadas', muscleGroup: 'BACK', timed: false, bodyweight: true, bodyWeightKg: 80,
      thumbnailUrl: null, restSeconds: 120, shortRestSeconds: 60, target: null, targetSavedAt: null, previous: [], sets: [set] }}
    onBodyWeightChange={onBodyWeightChange} onWeightUnitChange={onWeightUnitChange} onChangeSet={onChangeSet}
    onAddSet={noop} onToggleSet={noop} onTypeSet={noop} onOptionsSet={noop} onOpenRest={noop} onOpenExercise={noop} />);
  expect(screen.getByLabelText('Peso corporal en libras')).toHaveProp('value', '176.37');
  expect(screen.getByLabelText('Lastre de la serie 1 en libras')).toHaveProp('value', '22.05');
  await fireEvent.changeText(screen.getByLabelText('Peso corporal en libras'), '180');
  expect(onBodyWeightChange.mock.calls[0]?.[0]).toBeCloseTo(81.6466266, 5);
  expect(onChangeSet).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Cambiar unidad de peso: LB' }));
  expect(onWeightUnitChange).toHaveBeenCalledWith('kg');
});
