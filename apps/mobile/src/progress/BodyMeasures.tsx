import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { civilDate, formatCivilDate, todayCivil } from '@evry/domain';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { DatabaseOwner } from '../db/database';
import { Card, PrimaryButton, textStyles } from '../ui/components';
import { theme } from '../ui/theme';
import { listMeasures, measureKinds, parseMeasure, removeMeasure, saveMeasure, type BodyMeasure, type MeasureKind } from './body-measures';

const kinds = Object.keys(measureKinds) as MeasureKind[];
const dateLabel = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
const amount = (value: number) => value.toLocaleString('es-CO', { maximumFractionDigits: 2 });
function adjacentMonth(month: string, delta: number) {
  const index = Number(month.slice(0, 4)) * 12 + Number(month.slice(5, 7)) - 1 + delta;
  return `${Math.floor(index / 12)}-${String(index % 12 + 1).padStart(2, '0')}`;
}

export function BodyMeasures({ owner }: { owner: DatabaseOwner }) {
  return Platform.OS === 'web'
    ? <Text style={textStyles.muted}>Las medidas se guardan solo en este dispositivo desde la app móvil.</Text>
    : <DeviceMeasures owner={owner} />;
}

function DeviceMeasures({ owner }: { owner: DatabaseOwner }) {
  const today = todayCivil();
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [kind, setKind] = useState<MeasureKind>('weight');
  const [form, setForm] = useState<{ date: string; value: string; edit: boolean } | null>(null);
  const [confirm, setConfirm] = useState<BodyMeasure | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const query = useQuery({
    queryKey: ['device-measures', owner.serverUrl, owner.userId, kind, month],
    queryFn: () => listMeasures(owner, kind, month),
    gcTime: 0, retry: false, staleTime: 0, networkMode: 'always',
  });
  const rows = query.data ?? [];
  const unit = measureKinds[kind].unit;
  const clearActions = () => { setForm(null); setConfirm(null); setError(null); setNotice(null); };
  const navigateMonth = (delta: number) => { clearActions(); setMonth((value) => adjacentMonth(value, delta)); };

  async function persist() {
    if (!form || busy) return;
    setNotice(null);
    setError(null);
    let entry: BodyMeasure;
    try { entry = parseMeasure(kind, form.date, form.value, today); }
    catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Revisa la fecha y el valor.');
      return;
    }
    setBusy(true);
    try {
      await saveMeasure(owner, kind, entry.date, entry.value);
      setForm(null);
      setMonth(entry.date.slice(0, 7));
      setNotice('Medida guardada en este dispositivo.');
      if (entry.date.slice(0, 7) === month) await query.refetch();
    } catch { setError('No se pudo guardar la medida. Intenta de nuevo.'); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (!confirm || busy) return;
    setNotice(null);
    setError(null);
    setBusy(true);
    try {
      await removeMeasure(owner, kind, confirm.date);
      setConfirm(null);
      setNotice('Medida eliminada.');
      await query.refetch();
    } catch { setError('No se pudo eliminar la medida. Intenta de nuevo.'); }
    finally { setBusy(false); }
  }

  const history = rows.slice(0, 12).reverse();
  const max = Math.max(1, ...history.map((item) => item.value));
  return <View style={styles.stack}>
    <Text accessibilityRole="header" style={textStyles.heading}>Medidas corporales</Text>
    <Text style={textStyles.muted}>Tus medidas se guardan solo en este dispositivo y no se sincronizan.</Text>
    <View accessibilityLabel="Tipo de medida" accessibilityRole="tablist" style={styles.actions}>
      {kinds.map((key) => <Pressable
        accessibilityRole="tab"
        accessibilityState={{ selected: kind === key, disabled: busy }}
        disabled={busy}
        key={key}
        onPress={() => { clearActions(); setKind(key); }}
        style={[styles.chip, kind === key && styles.chipActive]}
      ><Text style={kind === key ? styles.activeLabel : textStyles.body}>{measureKinds[key].label}</Text></Pressable>)}
    </View>
    {!form ? <PrimaryButton disabled={busy} onPress={() => { clearActions(); setForm({ date: today, value: '', edit: false }); }}>Agregar medida</PrimaryButton> : null}
    {form ? <Card style={styles.stack}>
      <Text accessibilityRole="header" style={textStyles.heading}>{form.edit ? 'Editar medida' : 'Nueva medida'}</Text>
      <Text style={textStyles.muted}>Fecha (AAAA-MM-DD)</Text>
      <TextInput accessibilityLabel="Fecha de la medida" editable={!busy && !form.edit} maxLength={10}
        onChangeText={(date) => setForm({ ...form, date })} style={styles.input} value={form.date} />
      <Text style={textStyles.muted}>Valor ({unit})</Text>
      <TextInput accessibilityLabel={`Valor en ${unit}`} editable={!busy} inputMode="decimal" maxLength={8}
        onChangeText={(value) => setForm({ ...form, value })} style={styles.input} value={form.value} />
      {!form.edit ? <Text style={textStyles.muted}>Si ya hay un valor para ese día, se actualiza.</Text> : null}
      <View style={styles.actions}>
        <PrimaryButton disabled={busy} onPress={() => void persist()}>Guardar medida</PrimaryButton>
        <PrimaryButton disabled={busy} onPress={clearActions} variant="secondary">Cancelar</PrimaryButton>
      </View>
    </Card> : null}
    {notice ? <Text accessibilityLiveRegion="polite" style={textStyles.muted}>{notice}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={textStyles.error}>{error}</Text> : null}
    <Card style={styles.stack}>
      <Text accessibilityRole="header" style={textStyles.heading}>Historial</Text>
      <Text style={textStyles.body}>{formatCivilDate(civilDate(`${month}-01`), { month: 'long', year: 'numeric' })}</Text>
      <View style={styles.actions}>
        <PrimaryButton compact disabled={busy || month <= '1900-01'} onPress={() => navigateMonth(-1)} variant="secondary">Mes anterior</PrimaryButton>
        <PrimaryButton compact disabled={busy || month >= currentMonth} onPress={() => navigateMonth(1)} variant="secondary">Mes siguiente</PrimaryButton>
      </View>
      {query.isPending ? <Text style={textStyles.muted}>Leyendo medidas locales…</Text> : null}
      {query.isError ? <View style={styles.stack}>
        <Text accessibilityRole="alert" style={textStyles.error}>No pudimos leer las medidas locales.</Text>
        <PrimaryButton onPress={() => void query.refetch()} variant="secondary">Reintentar lectura</PrimaryButton>
      </View> : null}
      {query.isSuccess && !rows.length ? <Text style={textStyles.muted}>No hay medidas de este tipo en este mes.</Text> : null}
      {history.length > 1 ? <View accessibilityRole="image" accessibilityLabel={`Gráfica de ${measureKinds[kind].label.toLowerCase()}: de ${amount(history[0].value)} a ${amount(history.at(-1)!.value)} ${unit}.`} style={styles.chart}>
        {history.map((item) => <View key={item.date} style={styles.chartColumn}><View style={[styles.bar, { height: `${100 * item.value / max}%` }]} /></View>)}
      </View> : null}
      {rows.map((item) => <View key={item.date} style={styles.entry}>
        <View style={styles.entryValues}>
          <Text style={textStyles.muted}>{dateLabel(item.date)}</Text>
          <Text style={textStyles.body}>{amount(item.value)} {unit}</Text>
        </View>
        <View style={styles.actions}>
          <PrimaryButton compact disabled={busy} accessibilityLabel={`Editar medida del ${dateLabel(item.date)}`}
            onPress={() => { clearActions(); setForm({ date: item.date, value: String(item.value), edit: true }); }} variant="ghost">Editar</PrimaryButton>
          <PrimaryButton compact disabled={busy} accessibilityLabel={`Eliminar medida del ${dateLabel(item.date)}`}
            onPress={() => { clearActions(); setConfirm(item); }} variant="ghost">Eliminar</PrimaryButton>
        </View>
        {confirm?.date === item.date ? <View style={styles.stack}>
          <Text style={textStyles.body}>¿Eliminar esta medida de este dispositivo?</Text>
          <View style={styles.actions}>
            <PrimaryButton compact disabled={busy} onPress={() => void remove()} variant="danger">Confirmar eliminación</PrimaryButton>
            <PrimaryButton compact disabled={busy} onPress={clearActions} variant="secondary">Conservar</PrimaryButton>
          </View>
        </View> : null}
      </View>)}
    </Card>
  </View>;
}

const styles = StyleSheet.create({
  stack: { gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { borderRadius: theme.radii.full, backgroundColor: theme.colors.surfaceHigh, minHeight: 44, paddingHorizontal: 12, justifyContent: 'center' },
  chipActive: { backgroundColor: theme.colors.primary },
  activeLabel: { color: theme.colors.onPrimary, fontWeight: '800' },
  input: { color: theme.colors.text, backgroundColor: theme.colors.surfaceHigh, borderRadius: theme.radii.md, paddingHorizontal: 12, minHeight: 48 },
  entry: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: theme.colors.border, gap: 6, paddingTop: 10 },
  entryValues: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 8 },
  chart: { flexDirection: 'row', height: 64, gap: 4, alignItems: 'flex-end' },
  chartColumn: { flex: 1, height: '100%', justifyContent: 'flex-end' },
  bar: { borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: theme.colors.primary },
});
