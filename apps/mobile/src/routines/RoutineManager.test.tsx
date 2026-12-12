import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { RoutineManager } from './RoutineManager';
import { createRoutine, deleteRoutine, updateRoutine, type Routine } from './routines';
import type { Exercise } from '../catalog/catalog';

// Image/GIF previews resolve real assets in this environment; the default 5 s
// per-test budget is not enough on a loaded CI machine.
jest.setTimeout(15_000);

jest.mock('expo-haptics', () => ({ notificationAsync: jest.fn(), NotificationFeedbackType: { Success: 'success' } }));
jest.mock('./routines', () => ({ createRoutine: jest.fn(), updateRoutine: jest.fn(), deleteRoutine: jest.fn() }));
jest.mock('../catalog/thumbnail-files', () => ({ mobileThumbnailCache: { resolve: async (_owner: unknown, url: string) => url } }));

const session = { userId: 'user-1', serverUrl: 'https://api.example.com/api/v1', version: 1 };
const exercise = (id: string, name: string): Exercise => ({
  id, sourceId: null, name, muscleGroup: 'QUADS', equipment: 'BARBELL', category: null, imagePath: null, gifPath: null,
  target: null, bodyPart: null, secondaryMuscles: [], equipmentLabel: null, isCustom: false, ownerId: null,
  isCompound: true, tags: [], description: null, mediaId: null, attribution: null, imageUrl: null, gifUrl: null,
});
const exercises = [exercise('exercise-1', 'Sentadilla'), exercise('exercise-2', 'Peso muerto')];
const routine: Routine = {
  id: 'routine-1', userId: 'user-1', name: 'Piernas', dayOfWeek: 2, notes: 'Fuerza',
  createdAt: '2026-09-09T10:00:00.000Z', updatedAt: '2026-09-09T10:00:00.000Z',
  exercises: [{
    id: 'routine-exercise-1', routineId: 'routine-1', exerciseId: 'exercise-1', order: 0, targetSets: 3,
    targetReps: 8, targetWeightKg: 60, seriesPlan: null, notes: 'Control',
    exercise: { ...exercises[0], instructions: null, instructionSteps: null, createdAt: '2026-09-09T10:00:00.000Z' },
  }],
};

let queryClient: QueryClient;
type CatalogState = { catalogLoading?: boolean; catalogError?: Error | null; catalogNotice?: string | null; catalogSource?: 'server' | 'cache' | null; catalogSuccess?: boolean };
type ManagerOptions = { routines?: Routine[]; routinesStale?: boolean; exercises?: Exercise[]; onSearchChange?: (value: string) => void } & CatalogState;
const manager = (options: ManagerOptions = {}) => {
  const { routines = [routine], routinesStale = false, exercises: catalogExercises = exercises, catalogLoading = false, catalogError = null, catalogNotice = null, catalogSource = 'server', catalogSuccess = true, onSearchChange = jest.fn() } = options;
  return <RoutineManager
    session={session} routines={routines} routinesStale={routinesStale} exercises={catalogExercises} onStartRoutine={jest.fn()}
    catalogSearch="" catalogPage={1} catalogHasMore={true} catalogLoading={catalogLoading} onSearchChange={onSearchChange} onChangePage={jest.fn()}
    catalogError={catalogError} catalogNotice={catalogNotice} catalogSource={catalogSource} catalogSuccess={catalogSuccess} onRetryCatalog={jest.fn()}
  />;
};
const show = async (options: ManagerOptions = {}) => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(['routines'], options.routines ?? [routine]);
  const onSearchChange = jest.fn();
  const view = await render(<QueryClientProvider client={queryClient}>{manager({ ...options, onSearchChange })}</QueryClientProvider>);
  return { ...view, onSearchChange };
};

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(createRoutine).mockResolvedValue(routine);
  jest.mocked(updateRoutine).mockResolvedValue(routine);
  jest.mocked(deleteRoutine).mockResolvedValue(undefined);
});
afterEach(() => { queryClient?.clear(); });

it('creates a routine, invalidates the routine query, resets the editor, and confirms success', async () => {
  await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(screen.getByLabelText('Nombre de rutina'), ' Tren inferior ');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Sentadilla' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  await waitFor(() => expect(screen.getByText('Rutina creada correctamente.')).toBeTruthy());
  expect(screen.queryByLabelText('Nombre de rutina')).toBeNull();
  expect(queryClient.getQueryState(['routines'])?.isInvalidated).toBe(true);
  expect(Haptics.notificationAsync).toHaveBeenCalledWith('success');
});

it('sends every editable routine field within its valid bounds', async () => {
  await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(screen.getByLabelText('Nombre de rutina'), 'Piernas');
  await fireEvent.changeText(screen.getByLabelText('Día de la semana'), '3');
  await fireEvent.changeText(screen.getByLabelText('Notas de rutina'), 'Trabajo pesado');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Sentadilla' }));
  await fireEvent.changeText(screen.getByLabelText('Series de Sentadilla'), '2');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones de Sentadilla'), '6');
  await fireEvent.changeText(screen.getByLabelText('Peso kg de Sentadilla'), '75');
  await fireEvent.changeText(screen.getByLabelText('Notas de Sentadilla'), 'Pausa abajo');
  await fireEvent.press(screen.getByRole('button', { name: 'Configurar plan por serie de Sentadilla' }));
  await fireEvent.changeText(screen.getByLabelText('Repeticiones plan 1 de Sentadilla'), '6');
  await fireEvent.changeText(screen.getByLabelText('Peso plan 1 de Sentadilla'), '75');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));

  await waitFor(() => expect(createRoutine).toHaveBeenCalledWith(session, {
    name: 'Piernas', dayOfWeek: 3, notes: 'Trabajo pesado', exercises: [{
      exerciseId: 'exercise-1', order: 0, targetSets: 2, targetReps: 6, targetWeightKg: 75,
      notes: 'Pausa abajo', seriesPlan: [{ reps: 6, weightKg: 75 }, { reps: undefined, weightKg: undefined }],
    }],
  }));
});

it('edits an existing routine', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Editar Piernas' }));
  await fireEvent.changeText(screen.getByLabelText('Nombre de rutina'), 'Piernas pesadas');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(updateRoutine).toHaveBeenCalledWith(session, 'routine-1', expect.objectContaining({ name: 'Piernas pesadas' })));
  expect(screen.getByText('Rutina actualizada correctamente.')).toBeTruthy();
});

it.each(['', '   '])('clears saved routine notes with an explicit empty PATCH value for %j', async (notes) => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Editar Piernas' }));
  await fireEvent.changeText(screen.getByLabelText('Notas de rutina'), notes);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(updateRoutine).toHaveBeenCalledWith(session, 'routine-1', expect.objectContaining({ notes: '' })));
});

it('omits blank optional notes when creating a routine', async () => {
  await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(screen.getByLabelText('Nombre de rutina'), 'Piernas');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await waitFor(() => expect(createRoutine).toHaveBeenCalledWith(session, { name: 'Piernas', exercises: [] }));
});

async function editWithPlan() {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Editar Piernas' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Configurar plan por serie de Sentadilla' }));
  await fireEvent.changeText(screen.getByLabelText('Repeticiones plan 1 de Sentadilla'), '8');
  await fireEvent.changeText(screen.getByLabelText('Peso plan 1 de Sentadilla'), '60');
  await fireEvent.changeText(screen.getByLabelText('Repeticiones plan 3 de Sentadilla'), '6');
}

it.each(['1e100', '1e309', 'Infinity', '', 'abc', '0', '21', '2.5'])('preserves plan rows while set count %j is invalid and refuses to save', async (count) => {
  await editWithPlan();
  await fireEvent.changeText(screen.getByLabelText('Series de Sentadilla'), count);
  expect(screen.getByLabelText('Repeticiones plan 1 de Sentadilla')).toHaveProp('value', '8');
  expect(screen.getByLabelText('Peso plan 1 de Sentadilla')).toHaveProp('value', '60');
  expect(screen.getByLabelText('Repeticiones plan 3 de Sentadilla')).toHaveProp('value', '6');
  expect(screen.queryByLabelText('Repeticiones plan 4 de Sentadilla')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }));
  expect(updateRoutine).not.toHaveBeenCalled();
  expect(screen.getByRole('alert')).toHaveTextContent(/entre 1 y 20/);
});

it.each(['1e309', '', '21', '2.5'])('does not create a plan from invalid set count %j', async (count) => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Editar Piernas' }));
  await fireEvent.changeText(screen.getByLabelText('Series de Sentadilla'), count);
  await fireEvent.press(screen.getByRole('button', { name: 'Configurar plan por serie de Sentadilla' }));
  expect(screen.queryByLabelText('Repeticiones plan 1 de Sentadilla')).toBeNull();
  expect(screen.getByRole('button', { name: 'Configurar plan por serie de Sentadilla' })).toBeTruthy();
});

it('resizes a plan only after a valid count is restored, preserving rows and matching the payload length', async () => {
  await editWithPlan();
  await fireEvent.changeText(screen.getByLabelText('Series de Sentadilla'), '');
  await fireEvent.changeText(screen.getByLabelText('Series de Sentadilla'), '20');
  expect(screen.getByLabelText('Repeticiones plan 1 de Sentadilla')).toHaveProp('value', '8');
  expect(screen.getByLabelText('Repeticiones plan 3 de Sentadilla')).toHaveProp('value', '6');
  expect(screen.getByLabelText('Repeticiones plan 20 de Sentadilla')).toHaveProp('value', '');
  expect(screen.queryByLabelText('Repeticiones plan 21 de Sentadilla')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Series de Sentadilla'), '1');
  expect(screen.queryByLabelText('Repeticiones plan 2 de Sentadilla')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }));
  await waitFor(() => expect(updateRoutine).toHaveBeenCalledWith(session, 'routine-1', expect.objectContaining({
    exercises: [expect.objectContaining({ targetSets: 1, seriesPlan: [{ reps: 8, weightKg: 60 }] })],
  })));
});

describe.each(['target', 'per-set'])('%s repetitions', (field) => {
  const label = field === 'target' ? 'Repeticiones de Sentadilla' : 'Repeticiones plan 1 de Sentadilla';

  it.each(['0', '101', '1000', '1.5', '99,5'])('blocks backend-invalid value %j without losing the draft', async (value) => {
    await editWithPlan();
    await fireEvent.changeText(screen.getByLabelText(label), value);
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(updateRoutine).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/enteros entre 1 y 100/);
    expect(screen.getByLabelText(label)).toHaveProp('value', value);
  });

  it.each(['1', '100', ''])('sends valid boundary or optional value %j', async (value) => {
    await editWithPlan();
    await fireEvent.changeText(screen.getByLabelText(label), value);
    await fireEvent.press(screen.getByRole('button', { name: 'Guardar cambios' }));
    const expected = value === '' ? undefined : Number(value);
    await waitFor(() => expect(updateRoutine).toHaveBeenCalled());
    const saved = jest.mocked(updateRoutine).mock.calls[0][2].exercises![0];
    if (field === 'target') expect(saved.targetReps).toBe(expected);
    else expect(saved.seriesPlan![0].reps).toBe(expected);
  });
});

it('previews catalog details, image and attribution and loads GIF only after play, resetting on selection', async () => {
  const detailed = { ...exercises[0], equipmentLabel: 'Barra', target: 'Cuádriceps', description: 'Flexiona las rodillas manteniendo la espalda recta.',
    attribution: '© Gym visual', imageUrl: 'https://cdn.example/squat.jpg', gifUrl: 'https://cdn.example/squat.gif' };
  const second = { ...exercises[1], imagePath: 'images/deadlift.jpg', gifPath: 'videos/deadlift.gif' };
  await show({ routines: [], exercises: [detailed, second] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  expect(screen.queryByLabelText('Demostración de Sentadilla')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Ver Sentadilla' }));
  expect(screen.getByText('Equipo: Barra')).toBeTruthy();
  expect(screen.getByText('Músculo: Cuádriceps')).toBeTruthy();
  expect(screen.getByText(detailed.description)).toBeTruthy();
  expect(screen.getByText('© Gym visual')).toBeTruthy();
  await waitFor(() => expect(screen.getByLabelText('Demostración de Sentadilla')).toHaveProp('source', [{ uri: detailed.imageUrl }]));
  expect(screen.getByLabelText('Demostración de Sentadilla')).toHaveProp('cachePolicy', 'none');
  expect(screen.queryByText('1. Sentadilla')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Reproducir GIF' }));
  expect(screen.getByLabelText('Demostración de Sentadilla')).toHaveProp('source', [{ uri: detailed.gifUrl }]);
  expect(screen.getByLabelText('Demostración de Sentadilla')).toHaveProp('cachePolicy', 'none');
  await fireEvent.press(screen.getByRole('button', { name: 'Detener demostración' }));
  await waitFor(() => expect(screen.getByLabelText('Demostración de Sentadilla')).toHaveProp('source', [{ uri: detailed.imageUrl }]));
  await fireEvent.press(screen.getByRole('button', { name: 'Reproducir GIF' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Ver Peso muerto' }));
  await waitFor(() => expect(screen.getByLabelText('Demostración de Peso muerto')).toHaveProp('source', [{ uri: 'https://api.example.com/media/exercises/images/deadlift.jpg' }]));
  expect(screen.getByText('Equipo: BARBELL')).toBeTruthy();
  expect(screen.getByText('Músculo: Cuádriceps')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Reproducir GIF' })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Sentadilla' }));
  expect(screen.getByLabelText('Vista previa de Peso muerto')).toBeTruthy();
  expect(screen.getByText('1. Sentadilla')).toBeTruthy();
});

it('opens one preview directly under its exercise and lets the user hide it', async () => {
  await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Ver Sentadilla' }));
  expect(within(screen.getByTestId('routine-catalog-exercise-1')).getByLabelText('Vista previa de Sentadilla')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Ver Peso muerto' }));
  expect(screen.queryByLabelText('Vista previa de Sentadilla')).toBeNull();
  expect(within(screen.getByTestId('routine-catalog-exercise-2')).getByLabelText('Vista previa de Peso muerto')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Ocultar Peso muerto' }));
  expect(screen.queryByLabelText('Vista previa de Peso muerto')).toBeNull();
  expect(screen.queryByText('1. Peso muerto')).toBeNull();
});

it('prevents an exercise from being added twice', async () => {
  await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Sentadilla' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Sentadilla' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Sentadilla ya está en la rutina.');
  expect(screen.getByText('1. Sentadilla')).toBeTruthy();
  expect(screen.queryByText('2. Sentadilla')).toBeNull();
});

it('preserves the draft order when an exercise moves up', async () => {
  await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Sentadilla' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Peso muerto' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Subir Peso muerto' }));
  expect(screen.getByText('1. Peso muerto')).toBeTruthy();
  expect(screen.getByText('2. Sentadilla')).toBeTruthy();
});

it('requires confirmation and supports cancellation before deleting', async () => {
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar Piernas' }));
  expect(screen.getByText('¿Eliminar la rutina Piernas?')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelar eliminación' }));
  expect(deleteRoutine).not.toHaveBeenCalled();
  expect(screen.getByText('Piernas')).toBeTruthy();
});

it('keeps an editor draft and failed deletion visible for recovery', async () => {
  jest.mocked(createRoutine).mockRejectedValueOnce(new Error('No se pudo conectar'));
  await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(screen.getByLabelText('Nombre de rutina'), 'Borrador local');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo conectar'));
  expect(screen.getByLabelText('Nombre de rutina')).toHaveProp('value', 'Borrador local');

  jest.mocked(deleteRoutine).mockRejectedValueOnce(new Error('No se pudo eliminar'));
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelar edición' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar Piernas' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar eliminación' }));
  await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('No se pudo eliminar'));
  expect(screen.getByText('Piernas')).toBeTruthy();
});

it('disables routine mutations against stale cached data with a connectivity notice', async () => {
  await show({ routinesStale: true });
  expect(screen.getByText('Conéctate para administrar rutinas. La copia local puede estar desactualizada.')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Crear rutina' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Editar Piernas' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Eliminar Piernas' })).toBeDisabled();
});

it('keeps exercise preview and addition as separate controls', async () => {
  await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Ver Sentadilla' }));
  expect(screen.getByLabelText('Vista previa de Sentadilla')).toBeTruthy();
  expect(screen.queryByText('1. Sentadilla')).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar Sentadilla' }));
  expect(screen.getByText('1. Sentadilla')).toBeTruthy();
});

it('uses the existing searchable and paginated exercise catalog for routine drafts', async () => {
  const { onSearchChange } = await show({ routines: [] });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(screen.getByLabelText('Buscar ejercicio para rutina'), 'peso');
  expect(onSearchChange).toHaveBeenCalledWith('peso');
  expect(screen.getByRole('button', { name: 'Página siguiente del catálogo' })).toBeTruthy();
});

it('shows distinct loading, recoverable error, stale notice, and successful empty catalog states', async () => {
  const view = await show({ routines: [], catalogLoading: true, catalogSuccess: false });
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  expect(screen.getByText('Cargando catálogo…')).toBeTruthy();

  await view.rerender(<QueryClientProvider client={queryClient}>{manager({ routines: [], catalogError: new Error('No hay conexión'), catalogSuccess: false })}</QueryClientProvider>);
  expect(screen.getByRole('alert')).toHaveTextContent('No hay conexión');
  expect(screen.getByRole('button', { name: 'Reintentar catálogo' })).toBeTruthy();

  await view.rerender(<QueryClientProvider client={queryClient}>{manager({ routines: [], exercises: [], catalogNotice: 'Mostrando copia local.', catalogSource: 'cache', catalogSuccess: true })}</QueryClientProvider>);
  expect(screen.getByText('Mostrando copia local.')).toBeTruthy();
  expect(screen.getByText('No hay coincidencias en la copia local.')).toBeTruthy();
});

it('keeps a completed mutation successful when cache refresh or haptics fail', async () => {
  await show({ routines: [] });
  jest.spyOn(queryClient, 'invalidateQueries').mockRejectedValueOnce(new Error('Cache no disponible'));
  jest.mocked(Haptics.notificationAsync).mockRejectedValueOnce(new Error('Haptics no disponible'));
  await fireEvent.press(screen.getByRole('button', { name: 'Crear rutina' }));
  await fireEvent.changeText(screen.getByLabelText('Nombre de rutina'), 'Rutina remota');
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar rutina' }));
  await waitFor(() => expect(screen.getByText('Rutina creada correctamente.')).toBeTruthy());
  expect(screen.queryByLabelText('Nombre de rutina')).toBeNull();
  expect(screen.queryByRole('alert')).toBeNull();
});

it('locks a successfully deleted routine while a failed cache refresh leaves its card visible', async () => {
  await show();
  jest.spyOn(queryClient, 'invalidateQueries').mockRejectedValueOnce(new Error('Cache no disponible'));
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar Piernas' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar eliminación' }));
  await waitFor(() => expect(screen.getByText('Rutina eliminada correctamente.')).toBeTruthy());
  expect(screen.getByText('Piernas')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Eliminar Piernas' })).toBeDisabled();
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar Piernas' }));
  expect(deleteRoutine).toHaveBeenCalledTimes(1);
});

it('disables an already open editor and delete confirmation when routines become stale', async () => {
  const view = await show();
  await fireEvent.press(screen.getByRole('button', { name: 'Editar Piernas' }));
  await view.rerender(<QueryClientProvider client={queryClient}>{manager({ routinesStale: true })}</QueryClientProvider>);
  expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Agregar Sentadilla' })).toBeDisabled();
  expect(screen.getByLabelText('Nombre de rutina')).toHaveProp('editable', false);

  await view.rerender(<QueryClientProvider client={queryClient}>{manager()}</QueryClientProvider>);
  await fireEvent.press(screen.getByRole('button', { name: 'Cancelar edición' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Eliminar Piernas' }));
  await view.rerender(<QueryClientProvider client={queryClient}>{manager({ routinesStale: true })}</QueryClientProvider>);
  expect(screen.getByText('¿Eliminar la rutina Piernas?')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Confirmar eliminación' })).toBeDisabled();
});

it("places today's scheduled routine first without hiding other routines", async () => {
  const today = (new Date().getDay() + 6) % 7;
  const other = { ...routine, id: 'other-routine', name: 'Otra rutina', dayOfWeek: (today + 1) % 7 };
  const scheduled = { ...routine, id: 'today-routine', name: 'Rutina programada', dayOfWeek: today };
  await show({ routines: [other, scheduled] });
  expect(screen.getByText('Para hoy')).toBeTruthy();
  const startButtons = screen.getAllByRole('button', { name: /^Iniciar / });
  expect(startButtons.map((button) => button.props.accessibilityLabel)).toEqual([
    'Iniciar Rutina programada', 'Iniciar Otra rutina',
  ]);
});
