import { fireEvent, render, screen } from '@testing-library/react-native';
import { RecentSessionsChart } from './RecentSessionsChart';

it('shows recent recorded sessions and switches between their real metrics', async () => {
  await render(<RecentSessionsChart sessions={[
    { id: 'two', name: 'Piernas', volumeKg: 180, setCount: 3, startedAt: '2026-12-10T10:00:00Z', endedAt: '2026-12-10T10:40:00Z' },
    { id: 'one', name: 'Torso', volumeKg: 90, setCount: 2, startedAt: '2026-12-09T10:00:00Z', endedAt: '2026-12-09T10:30:00Z' },
  ]} />);
  expect(screen.getByLabelText(/^Piernas, 10 .*2026: 180 kg$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: /Duraci.n/ }));
  expect(screen.getByLabelText(/^Torso, 9 .*2026: 30 min$/)).toBeTruthy();
  await fireEvent.press(screen.getByRole('tab', { name: 'Series' }));
  expect(screen.getByLabelText(/^Piernas, 10 .*2026: 3 series$/)).toBeTruthy();
});

it('offers a useful empty state rather than inventing data', async () => {
  await render(<RecentSessionsChart sessions={[]} />);
  expect(screen.getByText('No hay sesiones registradas en este periodo.')).toBeTruthy();
});
