import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { civilDate, todayCivil } from '@evry/domain';
import { BodyMeasures } from './BodyMeasures';
import { listMeasures, removeMeasure, saveMeasure } from './body-measures';

jest.mock('./body-measures', () => ({
  ...jest.requireActual('./body-measures'),
  listMeasures: jest.fn(),
  saveMeasure: jest.fn(async () => undefined),
  removeMeasure: jest.fn(async () => undefined),
}));

const owner = { userId: 'measure-test', serverUrl: 'https://local.test' };
let client: QueryClient;
beforeEach(() => { client = new QueryClient(); onlineManager.setOnline(false); });
afterEach(() => { client.clear(); onlineManager.setOnline(true); });
const show = () => render(<QueryClientProvider client={client}><BodyMeasures owner={owner} /></QueryClientProvider>);

it('lets the user save, edit and delete a local measure with explicit units and no network', async () => {
  jest.mocked(listMeasures).mockResolvedValue([]);
  await show();
  await screen.findByText('No hay medidas de este tipo en este mes.');
  await fireEvent.press(screen.getByRole('button', { name: 'Agregar medida' }));
  await fireEvent.changeText(screen.getByLabelText('Valor en kg'), '78,25');
  jest.mocked(listMeasures).mockResolvedValue([{ date: todayCivil(), value: 78.25 }]);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar medida' }));
  await waitFor(() => expect(saveMeasure).toHaveBeenLastCalledWith(owner, 'weight', todayCivil(), 78.25));
  const value = await screen.findByText(/78[,.]25 kg/);
  expect(value).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /Editar medida/ }));
  await fireEvent.changeText(screen.getByLabelText('Valor en kg'), '77');
  jest.mocked(listMeasures).mockResolvedValue([{ date: todayCivil(), value: 77 }]);
  await fireEvent.press(screen.getByRole('button', { name: 'Guardar medida' }));
  expect(await screen.findByText('77 kg')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: /Eliminar medida/ }));
  jest.mocked(listMeasures).mockResolvedValue([]);
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar eliminación' }));
  await waitFor(() => expect(removeMeasure).toHaveBeenCalledWith(owner, 'weight', todayCivil()));
  expect(await screen.findByText('No hay medidas de este tipo en este mes.')).toBeTruthy();
});

it('shows the selected measurement and reads months on demand', async () => {
  jest.mocked(listMeasures).mockResolvedValue([{ date: civilDate('2026-12-01'), value: 85 }]);
  await show();
  await fireEvent.press(screen.getByRole('tab', { name: 'Cintura' }));
  expect(await screen.findByText('85 cm')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
  await waitFor(() => expect(listMeasures).toHaveBeenLastCalledWith(owner, 'waist', expect.stringMatching(/^\d{4}-\d{2}$/)));
});
