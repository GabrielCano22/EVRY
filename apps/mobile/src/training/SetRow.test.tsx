import { fireEvent, render, screen } from '@testing-library/react-native';
import { SetRow, SetTableHeader } from './SetRow';
import type { LocalWorkoutSet } from './workout-domain';

const set: LocalWorkoutSet = {
  clientId: 'draft-set', exerciseId: 'press', order: 0, setType: 'NORMAL', isWarmup: false,
  weightKg: 42.5, reps: 8, durationS: null, rpe: null, techniqueStable: null, completedAt: null, revision: 0,
};

const controls = () => ({
  onToggle: jest.fn(), onChange: jest.fn(), onTypePress: jest.fn(), onOptions: jest.fn(),
});

it('keeps the last result visible on a narrow screen without marking the current set', async () => {
  const handlers = controls();
  await render(<SetRow {...handlers} set={set} ordinal="1" timed={false} compact editable
    previous={{ weightKg: 40, reps: 10 }} />);
  expect(screen.getByText('Anterior: 40 kg × 10')).toBeTruthy();
  expect(screen.getByLabelText('Peso de la serie 1 en kilos').props.value).toBe('42.5');
  expect(screen.getByRole('checkbox', { name: 'Serie 1: pendiente' }).props.accessibilityState.checked).toBe(false);
  expect(handlers.onToggle).not.toHaveBeenCalled();
});

it('shows the last duration on timed sets, not the weight or repetitions', async () => {
  await render(<SetRow {...controls()} set={{ ...set, durationS: 90 }} ordinal="1" timed compact editable
    previous={{ weightKg: null, reps: null, durationS: 65 }} />);
  expect(screen.getByText('Anterior: 01:05')).toBeTruthy();
  expect(screen.getByLabelText('Duración de la serie 1').props.value).toBe('01:30');
});

it('copies the compact target without completing the set or overwriting the history', async () => {
  const handlers = controls();
  await render(<SetRow {...handlers} set={set} ordinal="1" timed={false} compact editable
    previous={{ weightKg: 40, reps: 10 }} target={{ weightKg: 45, reps: 9, action: 'HOLD' }} />);
  const sign = String.fromCharCode(215);
  expect(screen.getByText(`Anterior: 40 kg ${sign} 10`)).toBeTruthy();
  const targetButton = screen.getByRole('button', { name: `Objetivo 45 ${sign} 9; tocar para copiar` });
  await fireEvent.press(targetButton);
  expect(handlers.onChange).toHaveBeenCalledWith({ weightKg: 45, reps: 9 });
  expect(handlers.onToggle).not.toHaveBeenCalled();
});

it('enters cardio with numeric digits, adding hours automatically and keeping saved seconds', async () => {
  const handlers = controls();
  await render(<><SetTableHeader timed compact /><SetRow {...handlers} set={set} ordinal="1" timed compact editable /></>);
  const field = () => screen.getByLabelText('Duración de la serie 1');
  expect(field()).toHaveProp('placeholder', '00:00');
  expect(screen.getByText('DURACIÓN')).toBeTruthy();
  expect(screen.queryByText('DURACIÓN (S)')).toBeNull();
  await fireEvent(field(), 'focus');
  await fireEvent.changeText(field(), '1234');
  expect(field()).toHaveProp('value', '12:34');
  expect(handlers.onChange).toHaveBeenLastCalledWith({ durationS: 754 });
  await fireEvent.changeText(field(), '12:345');
  expect(field()).toHaveProp('value', '1:23:45');
  expect(handlers.onChange).toHaveBeenLastCalledWith({ durationS: 5025 });
  await fireEvent.changeText(field(), '1:05:30');
  expect(handlers.onChange).toHaveBeenLastCalledWith({ durationS: 3930 });
  await fireEvent.changeText(field(), '');
  expect(handlers.onChange).toHaveBeenLastCalledWith({ durationS: null });
});

it('does not save an invalid clock value or let it complete the set', async () => {
  const handlers = controls();
  const view = await render(<SetRow {...handlers} set={set} ordinal="1" timed compact editable />);
  const field = () => screen.getByLabelText('Duración de la serie 1');
  await fireEvent(field(), 'focus');
  await fireEvent.changeText(field(), '1:60');
  expect(handlers.onChange).not.toHaveBeenCalled();
  expect(screen.getByRole('checkbox', { name: 'Serie 1: pendiente' })).toBeDisabled();
  await fireEvent.changeText(field(), '24:00:01');
  expect(handlers.onChange).not.toHaveBeenCalled();
  await fireEvent.changeText(field(), '24:00:00');
  expect(handlers.onChange).toHaveBeenLastCalledWith({ durationS: 86400 });
  await view.rerender(<SetRow {...handlers} set={{ ...set, durationS: 86400 }} ordinal="1" timed compact editable />);
  expect(screen.getByRole('checkbox', { name: 'Serie 1: pendiente' })).toBeEnabled();
});
it('converts the displayed weight without overwriting canonical kilograms', async () => {
  const saved = { ...set, weightKg: 50 };
  const handlers = controls();
  const row = (weightUnit: 'kg' | 'lb') => <SetRow {...handlers} set={saved} ordinal="1" timed={false} compact editable weightUnit={weightUnit} />;
  const view = await render(row('kg'));
  expect(screen.getByLabelText('Peso de la serie 1 en kilos')).toHaveProp('value','50');
  await view.rerender(row('lb'));
  const pounds = screen.getByLabelText('Peso de la serie 1 en libras');
  expect(pounds).toHaveProp('value','110.23');
  expect(handlers.onChange).not.toHaveBeenCalled();
  await fireEvent.changeText(pounds,'100');
  expect(handlers.onChange.mock.calls.at(-1)?.[0].weightKg).toBeCloseTo(45.359237, 5);
  await view.rerender(row('kg'));
  expect(screen.getByLabelText('Peso de la serie 1 en kilos')).toHaveProp('value','50');
});

it('registers cardio distance in metres independently of the displayed unit', async () => {
  const handlers = controls();
  const saved = { ...set, durationS: 90, distanceM: 1609.344 };
  const view = await render(<SetRow {...handlers} set={saved} ordinal="1" timed compact editable distanceUnit="mi" />);
  const field = screen.getByLabelText('Distancia de la serie 1 en millas');
  expect(field).toHaveProp('value','1');
  expect(handlers.onChange).not.toHaveBeenCalled();
  await fireEvent.changeText(field,'2');
  expect(handlers.onChange.mock.calls.at(-1)?.[0].distanceM).toBeCloseTo(3218.688, 5);
  await view.rerender(<SetRow {...handlers} set={saved} ordinal="1" timed compact editable distanceUnit="km" />);
  expect(screen.getByLabelText('Distancia de la serie 1 en kilómetros')).toHaveProp('value','1.609');
});

it.each([null, 0])('disables completion for cardio with invalid duration %s, even if distance is recorded', async (durationS) => {
  const handlers = controls();
  const makeRow = (seconds: number | null) => <SetRow {...handlers} set={{ ...set, durationS: seconds, distanceM: 400 }}
    ordinal="1" timed compact editable />;
  const view = await render(makeRow(durationS));
  const completion = () => screen.getByRole('checkbox', { name: 'Serie 1: pendiente' });
  expect(completion()).toBeDisabled();
  await fireEvent.press(completion());
  expect(handlers.onToggle).not.toHaveBeenCalled();
  await view.rerender(makeRow(1));
  expect(completion()).toBeEnabled();
  await fireEvent.press(completion());
  expect(handlers.onToggle).toHaveBeenCalledTimes(1);
});
