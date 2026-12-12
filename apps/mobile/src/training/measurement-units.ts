export type WeightUnit = 'kg' | 'lb';
export type DistanceUnit = 'm' | 'km' | 'mi';

export const WEIGHT_UNIT_KEY = 'training-weight-unit-v1';
export const KG_PER_LB = 0.45359237;
export const metresPerUnit: Record<DistanceUnit, number> = { m: 1, km: 1000, mi: 1609.344 };
export const weightUnitName: Record<WeightUnit, string> = { kg: 'kilos', lb: 'libras' };
export const distanceUnitName: Record<DistanceUnit, string> = { m: 'metros', km: 'kilómetros', mi: 'millas' };

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kg / KG_PER_LB : kg;
}
export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'lb' ? value * KG_PER_LB : value;
}
export function roundedDisplay(value: number, places: number): number {
  return Number(value.toFixed(places));
}
export function distanceText(metres: number, unit: DistanceUnit = metres < 1000 ? 'm' : 'km'): string {
  const value = metres / metresPerUnit[unit];
  return value.toLocaleString('es-CO', { maximumFractionDigits: unit === 'm' ? 2 : 3 }) + ' ' + unit;
}
export function formatCardioDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = String(Math.floor((safe % 3600) / 60)).padStart(2, '0');
  const s = String(safe % 60).padStart(2, '0');
  return (h ? h + ':' : '') + m + ':' + s;
}
