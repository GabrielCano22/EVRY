import { cleanup, fireEvent, render, screen } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import ProgressScreen from '../../app/(tabs)/progress';

let mockCalendarParams: { section?: string; request?: string } = {};
jest.mock('expo-router', () => ({ useLocalSearchParams: () => mockCalendarParams }));

jest.mock('../auth/session-store', () => ({
  useSessionStore: (selector: (state: unknown) => unknown) => selector({
    session: { userId: 'offline-user', version: 1 }, user: { biologicalSex: 'MALE', trackCycle: false },
  }),
}));
jest.mock('../api/client', () => ({ withMobileAuth: jest.fn().mockRejectedValue(new Error('Sin conexión')) }));
jest.mock('./ActivityCalendar', () => ({ ActivityCalendar: () => { const { Text } = jest.requireActual('react-native'); return <Text>Calendario de actividad</Text>; } }));
jest.mock('./ExerciseProgressPanel', () => ({ ExerciseProgressPanel: () => { const { Text } = jest.requireActual('react-native'); return <Text>Estadisticas por ejercicio</Text>; } }));
jest.mock('./WeeklyMuscleMap', () => ({ WeeklyMuscleMap: () => {
  const { Text } = jest.requireActual('react-native');
  return <Text>Mapa semanal disponible</Text>;
} }));

it('keeps the weekly map available when overview metrics cannot be loaded', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  await render(<QueryClientProvider client={client}><ProgressScreen /></QueryClientProvider>);
  expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar el progreso.');
  expect(screen.getByText('Mapa semanal disponible')).toBeTruthy();
  await cleanup(); client.clear();
}, process.platform === 'win32' && !process.env.CI ? 60_000 : 10_000);

it('opens calendar and exercise statistics directly without mounting them on the overview', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  try {
    await render(<QueryClientProvider client={client}><ProgressScreen /></QueryClientProvider>);
    expect(screen.queryByText('Calendario de actividad')).toBeNull();
    expect(screen.queryByText('Estadisticas por ejercicio')).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: 'Calendario' }));
    expect(screen.getByText('Calendario de actividad')).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: /Estad.sticas/ }));
    expect(screen.queryByText('Calendario de actividad')).toBeNull();
    expect(screen.getByText('Estadisticas por ejercicio')).toBeTruthy();
  } finally { await cleanup(); client.clear(); }
}, process.platform === 'win32' && !process.env.CI ? 60_000 : 10_000);

it('opens a private measurements section without requiring a network connection', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  try {
    await render(<QueryClientProvider client={client}><ProgressScreen /></QueryClientProvider>);
    await fireEvent.press(screen.getByRole('tab', { name: 'Medidas' }));
    expect(screen.getByText(/solo en este dispositivo/i)).toBeTruthy();
    expect(screen.queryByText('No pudimos cargar el progreso.')).toBeNull();
  } finally { await cleanup(); client.clear(); }
}, process.platform === 'win32' && !process.env.CI ? 60_000 : 10_000);

it('opens the Calendar section for repeated requests from Profile', async () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  const page = () => <QueryClientProvider client={client}><ProgressScreen /></QueryClientProvider>;
  mockCalendarParams = { section: 'calendar', request: 'first' };
  try {
    const view = await render(page());
    expect(screen.getByRole('tab', { name: 'Calendario' })).toHaveProp('accessibilityState', { selected: true });
    await fireEvent.press(screen.getByRole('tab', { name: /Estad.sticas/ }));
    expect(screen.queryByText('Calendario de actividad')).toBeNull();
    mockCalendarParams = { section: 'calendar', request: 'second' };
    await view.rerender(page());
    expect(screen.getByText('Calendario de actividad')).toBeTruthy();
  } finally { mockCalendarParams = {}; await cleanup(); client.clear(); }
}, process.platform === 'win32' && !process.env.CI ? 60_000 : 10_000);
