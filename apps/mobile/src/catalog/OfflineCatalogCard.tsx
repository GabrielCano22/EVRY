import { useEffect, useRef, useState } from 'react';
import { Text } from 'react-native';
import { useKeepAwake } from 'expo-keep-awake';
import type { MobileSession } from '../api/client';
import { loadUiPreference, saveUiPreference } from '../db/database';
import { Card, PrimaryButton, textStyles } from '../ui/components';
import { downloadOfflineCatalog, OFFLINE_CATALOG_STATUS, type CatalogProgress, type OfflinePackResult } from './offline-catalog';
import { saveOfflineMedia } from './offline-media';

function KeepDownloadAwake() {
  useKeepAwake('evry-offline-catalog');
  return null;
}

const activeOwners = new Set<string>();

export function OfflineCatalogCard({ session, embedded = false }: { session: MobileSession; embedded?: boolean }) {
  const [progress, setProgress] = useState<CatalogProgress | null>(null);
  const [result, setResult] = useState<OfflinePackResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  useEffect(() => {
    let current = true;
    void loadUiPreference(session, OFFLINE_CATALOG_STATUS).then((raw) => {
      if (!current || !raw || active.current) return;
      const saved = JSON.parse(raw) as OfflinePackResult;
      if ([saved?.exercises, saved?.files, saved?.missing, saved?.bytes].every(Number.isFinite)) setResult(saved);
    }).catch(() => undefined);
    return () => { current = false; active.current?.abort(); };
  }, [session]);

  async function start() {
    if (active.current) return;
    const owner = JSON.stringify([session.serverUrl, session.userId]);
    if (activeOwners.has(owner)) { setMessage('Ya hay una descarga en curso.'); return; }
    activeOwners.add(owner);
    const controller = new AbortController();
    active.current = controller;
    setProgress({ phase: 'catalog', done: 0, total: 0 });
    setMessage(null);
    try {
      const next = await downloadOfflineCatalog(session, controller.signal, setProgress, (url) => saveOfflineMedia(session, url));
      await saveUiPreference(session, OFFLINE_CATALOG_STATUS, JSON.stringify(next));
      setResult(next);
    } catch (error) {
      if (controller.signal.aborted) setMessage('Descarga pausada. Lo descargado se conserva.');
      else setMessage(error instanceof Error ? error.message : 'No se pudo completar la descarga.');
    } finally {
      activeOwners.delete(owner);
      if (active.current === controller) active.current = null;
      setProgress(null);
    }
  }

  return (
    <Card>
      {!embedded ? <Text style={textStyles.heading}>Catálogo sin conexión</Text> : null}
      <Text style={textStyles.muted}>Descarga los ejercicios y sus fotos y GIF disponibles. El catálogo actual ocupa alrededor de 131 MiB. Usa Wi-Fi o la conexión local y deja EVRY abierto mientras termina.</Text>
      {result && !progress ? <Text style={textStyles.body}>
        {result.exercises} ejercicios · {result.files} archivos guardados{result.missing ? ' · ' + result.missing + ' archivos no disponibles' : ' · listo sin conexión'}
      </Text> : null}
      {progress ? <KeepDownloadAwake /> : null}
      {progress ? <Text accessibilityLiveRegion="polite" style={textStyles.body}>
        {progress.phase === 'catalog' ? 'Ejercicios' : 'Fotos y GIF'}: {progress.done}{progress.total ? ' de ' + progress.total : ''}
      </Text> : null}
      {message ? <Text accessibilityRole="alert" style={textStyles.muted}>{message}</Text> : null}
      {progress ? <PrimaryButton variant="secondary" onPress={() => active.current?.abort()}>Pausar descarga</PrimaryButton>
        : <PrimaryButton variant="secondary" onPress={() => void start()}>{result && !result.missing ? 'Actualizar catálogo' : message || result?.missing ? 'Reanudar descarga' : 'Descargar catálogo'}</PrimaryButton>}
    </Card>
  );
}
