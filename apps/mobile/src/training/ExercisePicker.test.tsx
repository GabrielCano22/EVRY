import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ExercisePicker } from './ExercisePicker';
import { loadExercises, type Exercise } from '../catalog/catalog';

jest.mock('../catalog/catalog', () => ({ loadExercises: jest.fn() }));
jest.mock('../catalog/thumbnail-files', () => ({ mobileThumbnailCache: { resolve: async (_owner: unknown, url: string) => url } }));

const session = { userId: 'user-1', serverUrl: 'https://api.example.com/api/v1', version: 1 };
const exercise = (id: string, name: string, overrides: Partial<Exercise> = {}): Exercise => ({
  id, sourceId: null, name, muscleGroup: 'CHEST', equipment: 'BARBELL', category: null, imagePath: null, gifPath: null,
  target: null, bodyPart: null, secondaryMuscles: [], equipmentLabel: null, isCustom: false, ownerId: null,
  isCompound: true, tags: [], description: null, mediaId: null, attribution: null, imageUrl: null, gifUrl: null,
  ...overrides,
});
const page = (items: Exercise[]) => ({ items, page: 1, limit: 30, total: items.length, hasMore: false, source: 'server' as const, stale: false, notice: null, updatedAt: '2026-11-12T10:00:00.000Z' });

let queryClient: QueryClient;
const show = async (onPick = jest.fn()) => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await render(<QueryClientProvider client={queryClient}>
    <ExercisePicker onClose={jest.fn()} onPick={onPick} session={session} visible />
  </QueryClientProvider>);
  return { onPick };
};

beforeAll(async () => {
  // Initialize the real native test renderer separately from EVRY's assertions.
  const native = await render(
    <Modal visible><ScrollView><View><Text>Native renderer</Text>
      <TextInput /><Pressable><Text>Native press target</Text></Pressable>
    </View></ScrollView></Modal>,
  );
  await native.unmount();
}, 60000);
beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(loadExercises).mockResolvedValue(page([
    exercise('exercise-1', 'Press banca'),
    exercise('exercise-2', 'Remo con barra', { muscleGroup: 'BACK' }),
  ]));
});
afterEach(async () => {
  await act(async () => { queryClient?.clear(); });
});

it('adds an exercise and closes the search state', async () => {
  const { onPick } = await show();
  await fireEvent.press(await screen.findByRole('button', { name: 'Agregar Press banca' }));
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'exercise-1' }));
  expect(loadExercises).toHaveBeenLastCalledWith(session, expect.objectContaining({ search: '', page: 1 }));
});

it('filters by muscle group and equipment through the catalog request', async () => {
  await show();
  await screen.findByText('Press banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Mostrar filtros' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Filtrar por Pecho' }));
  await waitFor(() => expect(loadExercises).toHaveBeenLastCalledWith(
    session,
    expect.objectContaining({ muscleGroup: 'CHEST', page: 1 }),
  ));
  await fireEvent.press(screen.getByRole('button', { name: 'Filtrar por Mancuernas' }));
  await waitFor(() => expect(loadExercises).toHaveBeenLastCalledWith(
    session,
    expect.objectContaining({ muscleGroup: 'CHEST', equipment: 'DUMBBELL', page: 1 }),
  ));
  expect(screen.getByText('Pecho · Mancuernas')).toBeTruthy();
});

it('clears both filters at once', async () => {
  await show();
  await screen.findByText('Press banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Mostrar filtros' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Filtrar por Pecho' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Filtrar por Mancuernas' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Quitar filtros del catálogo' }));
  await waitFor(() => expect(loadExercises).toHaveBeenLastCalledWith(session, expect.objectContaining({ search: '', page: 1 })));
  const last = jest.mocked(loadExercises).mock.calls.at(-1)![1];
  expect(last).not.toHaveProperty('muscleGroup');
  expect(last).not.toHaveProperty('equipment');
});

it('shows the shared preview without adding the exercise', async () => {
  const { onPick } = await show();
  await screen.findByText('Press banca');
  await fireEvent.press(screen.getByRole('button', { name: 'Ver Press banca' }));
  expect(await screen.findByLabelText('Vista previa de Press banca')).toBeTruthy();
  expect(onPick).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Cerrar vista previa' }));
  expect(screen.queryByLabelText('Vista previa de Press banca')).toBeNull();
});

it('places the selected preview immediately after its row in a full page', async () => {
  jest.mocked(loadExercises).mockResolvedValue(page(
    Array.from({ length: 30 }, (_, index) => exercise(`exercise-${index + 1}`, `Ejercicio ${index + 1}`)),
  ));
  const { onPick } = await show();
  await fireEvent.press(await screen.findByRole('button', { name: 'Ver Ejercicio 1' }));
  const firstRow = screen.getByRole('button', { name: 'Ver Ejercicio 1' }).parent;
  const list = firstRow!.parent!;
  expect(list.props.accessibilityRole).toBe('list');
  expect(list.children.indexOf(screen.getByLabelText('Vista previa de Ejercicio 1')))
    .toBe(list.children.indexOf(firstRow!) + 1);
  expect(list.children.indexOf(screen.getByLabelText('Vista previa de Ejercicio 1')))
    .toBeLessThan(list.children.indexOf(screen.getByRole('button', { name: 'Ver Ejercicio 2' }).parent!));

  expect(screen.queryByText('Ejercicio 15')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Siguientes resultados' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Siguientes resultados' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Ver Ejercicio 15' }));
  expect(screen.queryByLabelText('Vista previa de Ejercicio 1')).toBeNull();
  expect(list.children.indexOf(screen.getByLabelText('Vista previa de Ejercicio 15')))
    .toBe(list.children.indexOf(screen.getByRole('button', { name: 'Ver Ejercicio 15' }).parent!) + 1);
  expect(onPick).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Ejercicio 15' }));
  expect(onPick).toHaveBeenCalledWith(expect.objectContaining({ id: 'exercise-15' }));
  expect(screen.queryByLabelText('Vista previa de Ejercicio 15')).toBeNull();
});

it('shows the offline filter error instead of unfiltered cached data', async () => {
  jest.mocked(loadExercises).mockRejectedValue(new Error('Los filtros del catálogo necesitan conexión. Quita los filtros o reintenta.'));
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Mostrar filtros' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Filtrar por Pecho' }));
  expect(await screen.findByText('Los filtros del catálogo necesitan conexión. Quita los filtros o reintenta.')).toBeTruthy();
});

it('mounts only six cached results at once and traverses all 30 without extra requests', async () => {
  jest.mocked(loadExercises).mockResolvedValue({
    ...page(Array.from({ length: 30 }, (_, index) => exercise('e-' + index, 'Resultado ' + (index + 1)))),
    source: 'cache',
  });
  await show();
  await screen.findByText('Resultado 1');
  expect(screen.queryByText('Resultado 7')).toBeNull();
  expect(screen.getAllByRole('button', { name: /^Agregar Resultado / })).toHaveLength(6);
  await fireEvent.press(screen.getByRole('button', { name: 'Siguientes resultados' }));
  expect(screen.queryByText('Resultado 1')).toBeNull();
  expect(screen.getByText('Resultado 7')).toBeTruthy();
  for (let index = 0; index < 3; index += 1) {
    await fireEvent.press(screen.getByRole('button', { name: 'Siguientes resultados' }));
  }
  expect(screen.getByText('Resultado 30')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Siguientes resultados' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Resultados anteriores' }));
  expect(screen.getByText('Resultado 19')).toBeTruthy();
  expect(loadExercises).toHaveBeenCalledTimes(1);
});

it('returns to the last slice of the previous server page and resets a new search', async () => {
  const results = (from: number, count: number) => Array.from(
    { length: count }, (_, index) => exercise('e-' + (from + index), 'Resultado ' + (from + index)),
  );
  jest.mocked(loadExercises).mockImplementation(async (_session, options = {}) =>
    options.search ? page([exercise('filtered', 'Filtrado')]) : {
      ...page(results(options.page === 2 ? 31 : 1, options.page === 2 ? 3 : 30)),
      total: 33, page: options.page ?? 1, hasMore: options.page !== 2,
    });
  await show();
  await screen.findByText('Resultado 1');
  for (let index = 0; index < 5; index += 1) {
    await fireEvent.press(screen.getByRole('button', { name: 'Siguientes resultados' }));
  }
  expect(await screen.findByText('Resultado 31')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Resultados anteriores' }));
  expect(await screen.findByText('Resultado 30')).toBeTruthy();
  expect(screen.queryByText('Resultado 20')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Buscar ejercicio'), 'filtrado');
  expect(await screen.findByText('Filtrado')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Resultados anteriores' })).toBeDisabled();
  expect(loadExercises).toHaveBeenLastCalledWith(session, expect.objectContaining({ page: 1, search: 'filtrado' }));
});

it('releases the query subscriber and preview when closed, preserving search on reopening', async () => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
  const onPick = jest.fn();
  const onClose = jest.fn();
  const picker = (visible: boolean) => <QueryClientProvider client={queryClient}>
    <ExercisePicker visible={visible} session={session} onPick={onPick} onClose={onClose} />
  </QueryClientProvider>;
  const view = await render(picker(true));
  await screen.findByText('Press banca');
  await fireEvent.changeText(screen.getByLabelText('Buscar ejercicio'), 'press');
  await fireEvent.press(await screen.findByRole('button', { name: 'Ver Press banca' }));
  expect(await screen.findByLabelText('Vista previa de Press banca')).toBeTruthy();
  const activeQuery = queryClient.getQueryCache().find({
    queryKey: ['exercise-picker', session.userId, session.version, 'press', 1, null, null],
    exact: true,
  });
  expect(activeQuery?.getObserversCount()).toBe(1);
  await view.rerender(picker(false));
  expect(activeQuery?.getObserversCount()).toBe(0);
  expect(screen.queryByLabelText('Buscar ejercicio')).toBeNull();
  await view.rerender(picker(true));
  expect(screen.getByLabelText('Buscar ejercicio').props.value).toBe('press');
  expect(await screen.findByText('Press banca')).toBeTruthy();
  expect(screen.queryByLabelText('Vista previa de Press banca')).toBeNull();
  expect(loadExercises).toHaveBeenCalledTimes(2);
});

it('retires transient catalog pages after the close grace period', async () => {
  jest.useFakeTimers();
  try {
    queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } });
    const onPick = jest.fn();
    const onClose = jest.fn();
    const picker = (visible: boolean) => <QueryClientProvider client={queryClient}>
      <ExercisePicker visible={visible} session={session} onPick={onPick} onClose={onClose} />
    </QueryClientProvider>;
    const view = await render(picker(true));
    await screen.findByText('Press banca');
    await view.rerender(picker(false));
    expect(queryClient.getQueryCache().findAll({ queryKey: ['exercise-picker'] })).toHaveLength(1);
    await act(async () => { jest.advanceTimersByTime(15_001); });
    expect(queryClient.getQueryCache().findAll({ queryKey: ['exercise-picker'] })).toHaveLength(0);
  } finally { jest.useRealTimers(); }
});

it('keeps the first render small and mounts filter choices only when asked', async () => {
  jest.mocked(loadExercises).mockResolvedValue(page(
    Array.from({ length: 30 }, (_, i) => exercise('compact-' + i, 'Compacto ' + (i + 1))),
  ));
  await show();
  await screen.findByText('Compacto 1');
  expect(screen.getAllByRole('button', { name: /^Agregar Compacto / })).toHaveLength(6);
  expect(screen.queryByRole('button', { name: 'Filtrar por Pecho' })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Mostrar filtros' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Filtrar por Pecho' }));
  await waitFor(() => expect(loadExercises).toHaveBeenLastCalledWith(session, expect.objectContaining({ muscleGroup: 'CHEST' })));
  await fireEvent.press(screen.getByRole('button', { name: 'Ocultar filtros' }));
  expect(screen.queryByRole('button', { name: 'Filtrar por Pecho' })).toBeNull();
  expect(screen.getByRole('button', { name: 'Quitar filtros del catálogo' })).toBeTruthy();
});
