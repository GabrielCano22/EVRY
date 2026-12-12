import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { civilDate, todayCivil, type CivilDate } from '@evry/domain';
import type { DatabaseOwner } from '../db/database';

export const measureKinds = {
  weight: { label: 'Peso corporal', unit: 'kg', maximum: 1000 },
  waist: { label: 'Cintura', unit: 'cm', maximum: 1000 },
  hip: { label: 'Cadera', unit: 'cm', maximum: 1000 },
} as const;
export type MeasureKind = keyof typeof measureKinds;
export type BodyMeasure = { date: CivilDate; value: number };

type Bucket = Record<string, number>;
const writes = new Map<string, Promise<void>>();
const deviceOnly = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

export function parseMeasure(kind: MeasureKind, inputDate: string, inputValue: string, today = todayCivil()): BodyMeasure {
  let date: CivilDate;
  try { date = civilDate(inputDate.trim()); }
  catch { throw new Error('Escribe una fecha válida en formato AAAA-MM-DD.'); }
  if (date > today || date < '1900-01-01') throw new Error('Elige una fecha entre 1900 y hoy.');
  const normalized = inputValue.trim().replace(',', '.');
  const value = Number(normalized);
  if (!/^\d+(?:\.\d{1,2})?$/.test(normalized) || !validValue(kind, value)) {
    throw new Error(`Escribe un valor mayor que cero en ${measureKinds[kind].unit}, con hasta dos decimales.`);
  }
  return { date, value };
}

function validValue(kind: MeasureKind, value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 && value <= measureKinds[kind].maximum;
}

async function bucketKey(owner: DatabaseOwner, kind: MeasureKind, month: string) {
  if (!owner?.userId?.trim() || !owner.serverUrl?.trim()) throw new Error('Se requiere una cuenta para abrir tus medidas locales.');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('El mes no es válido.');
  const account = JSON.stringify([owner.serverUrl.replace(/\/+$/, ''), owner.userId]);
  const key = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, account);
  return `evry.body.v1.${key}.${kind}.${month}`;
}

async function readBucket(key: string, kind: MeasureKind, month: string): Promise<Bucket> {
  const raw = await SecureStore.getItemAsync(key, deviceOnly);
  if (raw === null) return {};
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || !data || Array.isArray(data)) throw new Error();
    for (const [date, value] of Object.entries(data)) {
      if (civilDate(date).slice(0, 7) !== month || !validValue(kind, value)) throw new Error();
    }
    return data as Bucket;
  } catch { throw new Error('No pudimos leer las medidas locales. No se modificaron los registros.'); }
}

export async function listMeasures(owner: DatabaseOwner, kind: MeasureKind, month: string): Promise<BodyMeasure[]> {
  const key = await bucketKey(owner, kind, month);
  await writes.get(key);
  const records = await readBucket(key, kind, month);
  return Object.entries(records)
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, value]) => ({ date: civilDate(date), value }));
}

async function changeMeasure(owner: DatabaseOwner, kind: MeasureKind, date: CivilDate, value?: number) {
  const month = civilDate(date).slice(0, 7);
  if (value !== undefined && !validValue(kind, value)) throw new Error('La medida no es válida.');
  const key = await bucketKey(owner, kind, month);
  const write = (writes.get(key) ?? Promise.resolve()).then(async () => {
    const data = await readBucket(key, kind, month);
    if (value === undefined) delete data[date];
    else data[date] = value;
    if (Object.keys(data).length === 0) await SecureStore.deleteItemAsync(key, deviceOnly);
    else await SecureStore.setItemAsync(key, JSON.stringify(data), deviceOnly);
  });
  const tail = write.catch(() => undefined);
  writes.set(key, tail);
  try { await write; }
  finally { if (writes.get(key) === tail) writes.delete(key); }
}

export const saveMeasure = (owner: DatabaseOwner, kind: MeasureKind, date: CivilDate, value: number) =>
  changeMeasure(owner, kind, date, value);
export const removeMeasure = (owner: DatabaseOwner, kind: MeasureKind, date: CivilDate) =>
  changeMeasure(owner, kind, date);
