import { collectOfflineCatalog, type CatalogProgress } from './offline-catalog';
import type { Exercise, ExerciseResult } from './catalog';

jest.mock('../api/client', () => ({ assertCurrentMobileSession: jest.fn() }));
jest.mock('./catalog', () => ({ loadExercises: jest.fn() }));

const base = 'https://api.example.test/api/v1';
const row = (id: string, imagePath: string | null, gifPath: string | null) =>
  ({ id, name: id, imagePath, gifPath, imageUrl: null, gifUrl: null }) as Exercise;

function page(items: Exercise[], index: number, total: number, hasMore = false): ExerciseResult {
  return { items, page: index, total, hasMore, limit: 30, source: 'server', stale: false, notice: null, updatedAt: null };
}

it('fetches every real page, saves photo and GIF only once and rejects a foreign asset URL', async () => {
  const loadPage = jest.fn(async (index: number) => index === 1
    ? page([row('squat', 'images/squat.jpg', 'videos/squat.gif')], 1, 3, true)
    : page([row('squat-2', 'images/squat.jpg', null), row('external', 'https://external.example/other.jpg', null)], 2, 3));
  const saveAsset = jest.fn(async () => 42);
  const progress: CatalogProgress[] = [];
  const signal = new AbortController().signal;
  await expect(collectOfflineCatalog(base, signal, (value) => progress.push(value), {
    loadPage, saveAsset, assertOwner: () => {},
  })).resolves.toEqual({ exercises: 3, files: 2, missing: 1, bytes: 84 });
  expect(loadPage.mock.calls).toEqual([[1, signal], [2, signal]]);
  expect(saveAsset.mock.calls).toEqual([
    ['https://api.example.test/media/exercises/images/squat.jpg'],
    ['https://api.example.test/media/exercises/videos/squat.gif'],
  ]);
  expect(progress.at(-1)).toEqual({ phase: 'media', done: 2, total: 2 });
});

it('does not call an interrupted or incomplete download ready', async () => {
  const signal = new AbortController().signal;
  const saveAsset = jest.fn(async () => 1);
  await expect(collectOfflineCatalog(base, signal, () => {}, {
    loadPage: async () => page([row('a', null, null)], 1, 2),
    saveAsset, assertOwner: () => {},
  })).rejects.toThrow('Faltan ejercicios');
  expect(saveAsset).not.toHaveBeenCalled();
});

it('stops before any request if the download was paused', async () => {
  const controller = new AbortController();
  controller.abort();
  const loadPage = jest.fn();
  await expect(collectOfflineCatalog(base, controller.signal, () => {}, {
    loadPage, saveAsset: jest.fn(), assertOwner: () => {},
  })).rejects.toMatchObject({ name: 'AbortError' });
  expect(loadPage).not.toHaveBeenCalled();
});

it('retries a transient interrupted asset before declaring it missing', async () => {
  const saveAsset = jest.fn<Promise<number>, [string]>()
    .mockRejectedValueOnce(new Error('unexpected end of stream'))
    .mockResolvedValueOnce(42);
  await expect(collectOfflineCatalog(base, new AbortController().signal, () => {}, {
    loadPage: async () => page([row('a', 'images/squat.jpg', null)], 1, 1),
    saveAsset, assertOwner: () => {},
  })).resolves.toMatchObject({ exercises: 1, files: 1, missing: 0, bytes: 42 });
  expect(saveAsset).toHaveBeenCalledTimes(2);
});