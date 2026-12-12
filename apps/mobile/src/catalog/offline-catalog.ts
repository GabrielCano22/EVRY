import { assertCurrentMobileSession, type MobileSession } from '../api/client';
import { loadExercises, type Exercise, type ExerciseResult } from './catalog';
import { mediaUrl } from './media-url';

export const OFFLINE_CATALOG_STATUS = 'exercise-offline-pack-v1';
export type CatalogProgress = { phase: 'catalog' | 'media'; done: number; total: number };
export type OfflinePackResult = { exercises: number; files: number; missing: number; bytes: number };

export function catalogAssetUrl(value: string | null | undefined, base: string): string | null {
  const candidate = mediaUrl(value, base);
  if (!candidate) return null;
  try {
    const url = new URL(candidate);
    if (url.protocol !== 'https:' || url.origin !== new URL(base).origin || url.username || url.password ||
      !/^\/media\/exercises\/(?:images|videos)\/[\w.-]+\.(?:jpe?g|png|webp|gif)$/i.test(url.pathname)) return null;
    return url.href;
  } catch { return null; }
}

type PackDeps = {
  loadPage: (page: number, signal: AbortSignal) => Promise<ExerciseResult>;
  saveAsset: (url: string) => Promise<number>;
  assertOwner: () => void;
};

export async function collectOfflineCatalog(
  base: string, signal: AbortSignal, report: (progress: CatalogProgress) => void, deps: PackDeps,
): Promise<OfflinePackResult> {
  function check() {
    if (signal.aborted) throw Object.assign(new Error('Descarga pausada.'), { name: 'AbortError' });
    deps.assertOwner();
  }
  const rows = new Map<string, Exercise>();
  let expected: number | undefined;
  for (let page = 1; ; page += 1) {
    check();
    const result = await deps.loadPage(page, signal);
    check();
    expected ??= result.total;
    if (result.source !== 'server' || result.page !== page || result.total !== expected || expected > 6000)
      throw new Error('El catálogo cambió durante la descarga. Intenta de nuevo.');
    for (const row of result.items) rows.set(row.id, row);
    report({ phase: 'catalog', done: rows.size, total: expected });
    if (!result.hasMore) break;
    if (page >= 200 || !result.items.length) throw new Error('No se pudo completar la lista de ejercicios.');
  }
  if (rows.size !== expected) throw new Error('Faltan ejercicios en la descarga. Intenta de nuevo.');

  const urls = new Set<string>();
  const unsupported = new Set<string>();
  for (const row of rows.values()) {
    for (const value of [row.imageUrl ?? row.imagePath, row.gifUrl ?? row.gifPath]) {
      if (!value) continue;
      const url = catalogAssetUrl(value, base);
      if (url) urls.add(url);
      else unsupported.add(value);
    }
  }
  const assets = [...urls];
  let index = 0;
  let done = 0;
  let files = 0;
  let failures = 0;
  let bytes = 0;
  let consecutiveFailures = 0;
  let fatal: Error | null = null;
  report({ phase: 'media', done, total: assets.length });
  async function saveWithRetry(url: string) {
    for (let attempt = 0; ; attempt += 1) {
      check();
      if (fatal) throw fatal;
      try { return await deps.saveAsset(url); } catch (error) {
        const details = error instanceof Error ? error.message : String(error);
        if (attempt >= 2 || /status:\s*(?:401|403|404)|espacio|límite/i.test(details)) throw error;
        await new Promise<void>((resolve) => setTimeout(resolve, 300 * 3 ** attempt));
      }
    }
  }
  async function worker() {
    while (index < assets.length && !fatal) {
      try { check(); } catch (reason) { fatal = reason as Error; break; }
      const url = assets[index++]!;
      try {
        const size = await saveWithRetry(url);
        bytes += size;
        files += 1;
        consecutiveFailures = 0;
        if (bytes > 256 * 1024 * 1024) fatal = new Error('La descarga supera el límite del catálogo sin conexión.');
      } catch {
        failures += 1;
        if (++consecutiveFailures >= 9) fatal = new Error('La descarga se interrumpió. Revisa la conexión y el espacio libre; puedes reanudarla.');
      }
      done += 1;
      if (done % 16 === 0 || done === assets.length) report({ phase: 'media', done, total: assets.length });
    }
  }
  await Promise.all([worker(), worker()]);
  if (fatal) throw fatal;
  check();
  return { exercises: rows.size, files, missing: failures + unsupported.size, bytes };
}

export function downloadOfflineCatalog(
  session: MobileSession, signal: AbortSignal, report: (progress: CatalogProgress) => void,
  saveAsset: (url: string) => Promise<number>,
) {
  return collectOfflineCatalog(session.serverUrl, signal, report, {
    assertOwner: () => assertCurrentMobileSession(session),
    loadPage: (page, pageSignal) => loadExercises(session, { page, signal: pageSignal, requireServer: true }),
    saveAsset,
  });
}
