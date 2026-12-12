import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { MobileSession } from '../api/client';
import { loadUiPreference, saveUiPreference } from '../db/database';
import { WEIGHT_UNIT_KEY, type DistanceUnit, type WeightUnit } from './measurement-units';

const KEY = WEIGHT_UNIT_KEY;
type Settings = { general: WeightUnit; weight: Record<string, WeightUnit>; distance: Record<string, DistanceUnit> };
const defaults: Settings = { general: 'kg', weight: {}, distance: {} };
function readEntries<T extends string>(value: unknown, valid: readonly T[]): Record<string, T> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, T] => valid.includes(entry[1])));
}
function parse(raw: string | null): Settings {
  try {
    if (!raw) return defaults;
    const row = JSON.parse(raw);
    return {
      general: row.general === 'lb' ? 'lb' : 'kg',
      weight: readEntries(row.weight, ['kg', 'lb']),
      distance: readEntries(row.distance, ['m', 'km', 'mi']),
    };
  } catch { return defaults; }
}
function get<T>(record: Record<string, T>, id: string, fallback: T): T {
  return Object.hasOwn(record, id) ? record[id]! : fallback;
}

export function useWorkoutUnits(session: MobileSession) {
  const client = useQueryClient();
  const key = ['workout-units', session.serverUrl, session.userId, session.version];
  const result = useQuery({
    queryKey: key,
    staleTime: Infinity,
    networkMode: 'always',
    queryFn: async () => parse(await loadUiPreference(session, KEY)),
  });
  const value = result.data ?? defaults;
  const update = (fn: (old: Settings) => Settings) => {
    const next = fn(client.getQueryData<Settings>(key) ?? value);
    client.setQueryData<Settings>(key, next);
    void Promise.resolve().then(() => saveUiPreference(session, KEY, JSON.stringify(next))).catch(() => {
      void client.invalidateQueries({ queryKey: key });
    });
  };
  return {
    general: value.general,
    setGeneral: (unit: WeightUnit) => update((old) => ({ ...old, general: unit })),
    weightFor: (id: string) => get(value.weight, id, value.general),
    setWeight: (id: string, unit: WeightUnit) => update((old) => ({ ...old, weight: { ...old.weight, [id]: unit } })),
    distanceFor: (id: string) => get(value.distance, id, 'km'),
    setDistance: (id: string, unit: DistanceUnit) => update((old) => ({ ...old, distance: { ...old.distance, [id]: unit } })),
  };
}
