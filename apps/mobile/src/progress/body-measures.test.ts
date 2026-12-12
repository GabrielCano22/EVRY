import * as SecureStore from 'expo-secure-store';
import { civilDate } from '@evry/domain';
import { listMeasures, parseMeasure, removeMeasure, saveMeasure } from './body-measures';

jest.mock('expo-secure-store', () => {
  const data = new Map<string, string>();
  return {
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'device-only',
    getItemAsync: jest.fn(async (key: string) => data.get(key) ?? null),
    setItemAsync: jest.fn(async (key: string, value: string) => { data.set(key, value); }),
    deleteItemAsync: jest.fn(async (key: string) => { data.delete(key); }),
  };
});
jest.mock('expo-crypto', () => ({
  CryptoDigestAlgorithm: { SHA256: 'sha256' },
  digestStringAsync: async (_: string, value: string) => jest.requireActual('node:crypto').createHash('sha256').update(value).digest('hex'),
}));

const a = { userId: 'a', serverUrl: 'https://evry.test' };
const day = civilDate('2026-12-11');

it('accepts a decimal comma and rejects invalid dates and numbers', () => {
  expect(parseMeasure('weight', '2026-12-11', '78,25', day)).toEqual({ date: day, value: 78.25 });
  expect(() => parseMeasure('weight', '2026-12-12', '78', day)).toThrow();
  expect(() => parseMeasure('waist', '2026-11-31', '80', day)).toThrow();
  for (const value of ['0', '-3', '2e2', 'NaN', '5000', '30,125']) {
    expect(() => parseMeasure('waist', day, value, day)).toThrow();
  }
});

it('keeps history on the device, partitions by owner, and safely edits or removes one date', async () => {
  const older = civilDate('2026-12-09');
  await Promise.all([saveMeasure(a, 'weight', day, 78.25), saveMeasure(a, 'weight', older, 77)]);
  expect(await listMeasures(a, 'weight', '2026-12')).toEqual([{ date: day, value: 78.25 }, { date: older, value: 77 }]);
  expect(await listMeasures({ ...a, userId: 'b' }, 'weight', '2026-12')).toEqual([]);
  expect(await listMeasures({ ...a, serverUrl: 'https://other.test' }, 'weight', '2026-12')).toEqual([]);
  expect(await listMeasures(a, 'waist', '2026-12')).toEqual([]);
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), expect.any(String), { keychainAccessible: 'device-only' });
  await saveMeasure(a, 'weight', day, 78);
  await removeMeasure(a, 'weight', older);
  expect(await listMeasures(a, 'weight', '2026-12')).toEqual([{ date: day, value: 78 }]);
});

it('does not overwrite a corrupt local bucket', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValueOnce('not-json');
  await expect(saveMeasure({ ...a, userId: 'broken' }, 'waist', day, 78)).rejects.toThrow();
});
