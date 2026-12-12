import * as Crypto from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import type { DatabaseOwner } from '../db/database';
import { catalogAssetUrl } from './offline-catalog';

const MAX_ASSET_BYTES = 8 * 1024 * 1024;
const MIN_FREE_BYTES = 32 * 1024 * 1024;

function hash(value: string) {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, value);
}

async function destination(owner: DatabaseOwner, url: string) {
  const host = owner.serverUrl.replace(/\/+$/, '');
  const ownedUrl = catalogAssetUrl(url, host);
  if (!ownedUrl) return null;
  const [ownerHash, assetHash] = await Promise.all([hash(JSON.stringify([host, owner.userId])), hash(ownedUrl)]);
  const extension = new URL(ownedUrl).pathname.split('.').pop()?.toLowerCase();
  return new File(new Directory(Paths.document, 'evry-exercise-pack-v1', ownerHash), assetHash + '.' + extension);
}

function validSize(size: number) {
  return Number.isSafeInteger(size) && size > 0 && size <= MAX_ASSET_BYTES;
}

export async function offlineMediaUri(owner: DatabaseOwner, url: string): Promise<string | null> {
  try {
    const file = await destination(owner, url);
    return file?.exists && validSize(file.size) ? file.uri : null;
  } catch { return null; }
}

export async function saveOfflineMedia(owner: DatabaseOwner, url: string): Promise<number> {
  const file = await destination(owner, url);
  if (!file) throw new Error('El archivo no pertenece al catálogo de EVRY.');
  if (file.exists && validSize(file.size)) return file.size;
  if (Paths.availableDiskSpace < MIN_FREE_BYTES) throw new Error('No hay espacio suficiente para completar la descarga.');
  file.parentDirectory.create({ intermediates: true, idempotent: true });
  const temp = new File(file.parentDirectory, file.name + '.part');
  const tempUri = temp.uri;
  try {
    const downloaded = await File.downloadFileAsync(url, temp, { idempotent: true });
    const bytes = downloaded.size;
    if (!validSize(bytes)) throw new Error('El archivo descargado está vacío o supera el límite.');
    if (file.exists) file.delete();
    downloaded.move(file);
    return bytes;
  } finally {
    const partial = new File(tempUri);
    if (partial.exists) partial.delete();
  }
}
