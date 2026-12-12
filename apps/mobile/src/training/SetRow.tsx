import { useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SET_TYPE_CHIPS, SET_TYPE_LABELS, setTypeOf } from '@evry/domain';
import { hasValidSetResult, isCompletedSet, type LocalWorkoutSet } from './workout-domain';
import { distanceUnitName, formatCardioDuration, fromKg, metresPerUnit, roundedDisplay, toKg, weightUnitName, type DistanceUnit, type WeightUnit } from './measurement-units';
import { useSetKeypad } from './SetKeypad';
import { setTypeColor } from './SetTypeSheet';
import { AppIcon } from '../ui/icon';
import { theme } from '../ui/theme';

export interface SetTarget {
  weightKg: number | null;
  reps: number | null;
  action: 'HOLD' | 'PROGRESS' | 'DELOAD';
}

export function SetRow({ set, ordinal, previous, target, timed, editable, compact = false, weightUnit = 'kg', distanceUnit = 'km', bodyweight = false, onToggle, onChange, onTypePress, onOptions }: {
  set: LocalWorkoutSet;
  ordinal: string;
  previous?: { weightKg: number | null; reps: number | null; durationS?: number | null };
  target?: SetTarget | null;
  timed: boolean;
  editable: boolean;
  compact?: boolean;
  weightUnit?: WeightUnit;
  distanceUnit?: DistanceUnit;
  bodyweight?: boolean;
  onToggle: () => void;
  onChange: (changes: Partial<LocalWorkoutSet>) => void;
  onTypePress: () => void;
  onOptions: () => void;
}) {
  const type = setTypeOf(set);
  const completed = isCompletedSet(set, timed);
  const hasResult = hasValidSetResult(set, timed);
  const [durationInvalid, setDurationInvalid] = useState(false);
  const canToggle = editable && (completed || (hasResult && !durationInvalid));
  const formattedWeight = (kg: number) => roundedDisplay(fromKg(kg, weightUnit), 2);
  const targetLabel = target && (target.weightKg !== null || target.reps !== null)
    ? `${target.weightKg === null ? '—' : formattedWeight(target.weightKg)} × ${target.reps ?? '—'}`
    : null;
  const previousDuration = previous?.durationS;
  const previousLabel = timed
    ? previousDuration == null
      ? null
      : formatCardioDuration(previousDuration)
    : previous && (previous.weightKg !== null || previous.reps !== null)
      ? `${previous.weightKg == null ? '—' : `${formattedWeight(previous.weightKg).toLocaleString('es-CO', { maximumFractionDigits: 2 })} ${weightUnit}`} × ${previous.reps ?? '—'}`
      : null;
  const applyTarget = () => {
    if (!target) return;
    onChange({
      ...(target.weightKg !== null ? { weightKg: target.weightKg } : {}),
      ...(target.reps !== null ? { reps: target.reps } : {}),
    });
  };
  const targetControl = (
    <Pressable
      accessibilityLabel={targetLabel ? `Objetivo ${targetLabel}; tocar para copiar` : 'Sin objetivo disponible'}
      accessibilityRole="button"
      accessibilityState={{ disabled: !editable || !targetLabel }}
      disabled={!editable || !targetLabel}
      onPress={applyTarget}
      style={compact ? styles.targetInset : styles.flex}
    >
      <Text
        numberOfLines={compact ? undefined : 1}
        style={[
          styles.target,
          target?.action === 'DELOAD' && { color: theme.colors.warning },
          target?.action === 'PROGRESS' && { color: theme.colors.success },
        ]}
      >
        {compact ? 'Objetivo: ' : ''}{target?.action === 'PROGRESS' && targetLabel ? '↑ ' : ''}{targetLabel ?? '-'}
      </Text>
    </Pressable>
  );
  return (
    <View style={[styles.rowGroup, completed && styles.rowCompleted]}>
      <View style={styles.row}>
        <Pressable
          accessibilityLabel={`Tipo de serie: ${SET_TYPE_LABELS[type]}`}
          accessibilityRole="button"
          disabled={!editable}
          onPress={onTypePress}
          style={[styles.type, { borderColor: setTypeColor(type), backgroundColor: `${setTypeColor(type)}1F` }]}
        >
          <Text style={[styles.typeText, { color: setTypeColor(type) }]}>{SET_TYPE_CHIPS[type] || '•'}</Text>
        </Pressable>
        <Text accessibilityLabel={`Serie ${ordinal}`} style={styles.ordinal}>{ordinal}</Text>
        {timed ? (
          <CardioDurationInput
            accessibilityLabel={`Duración de la serie ${ordinal}`}
            editable={editable}
            onChange={(durationS) => onChange({ durationS })}
            onInvalidChange={setDurationInvalid}
            value={set.durationS}
          />
        ) : (
          <>
            {compact ? null : <Text numberOfLines={1} style={[styles.previous, styles.flex]}>{previousLabel ?? '—'}</Text>}
            {compact ? null : targetControl}
            <SetNumberInput
              key={weightUnit}
              accessibilityLabel={`${bodyweight ? 'Lastre' : 'Peso'} de la serie ${ordinal} en ${weightUnitName[weightUnit]}`}
              editable={editable}
              maximum={fromKg(2000, weightUnit)}
              onChange={(weight) => onChange({ weightKg: weight === null ? null : toKg(weight, weightUnit) })}
              style={compact ? styles.fluidInput : styles.input}
              value={set.weightKg === null ? null : formattedWeight(set.weightKg)}
            />
            <SetNumberInput
              accessibilityLabel={`Repeticiones de la serie ${ordinal}`}
              editable={editable}
              integer
              maximum={1000}
              onChange={(reps) => onChange({ reps })}
              style={compact ? styles.fluidInput : styles.repsInput}
              value={set.reps}
            />
          </>
        )}
        <Pressable
          accessibilityLabel={`Serie ${ordinal}: ${completed ? 'completada' : 'pendiente'}`}
          accessibilityRole="checkbox"
          accessibilityHint={editable && !hasResult ? (timed ? 'Ingresa una duración mayor que cero.' : 'Ingresa al menos una repetición.') : undefined}
          accessibilityState={{ checked: completed, disabled: !canToggle }}
          disabled={!canToggle}
          onPress={onToggle}
          style={[styles.check, completed && styles.checkCompleted]}
        >
          {completed
            ? <AppIcon color={theme.colors.background} name="check" size={18} />
            : <View style={styles.checkEmpty} />}
        </Pressable>
        <Pressable
          accessibilityLabel={`Opciones de la serie ${ordinal}`}
          accessibilityRole="button"
          onPress={onOptions}
          style={styles.options}
        >
          <AppIcon color={theme.colors.textDim} name="more_vert" size={18} />
        </Pressable>
      </View>
      {timed ? <View style={styles.distanceRow}>
        <Text style={styles.previousInset}>Distancia · {distanceUnit}</Text>
        <SetNumberInput
          key={distanceUnit}
          accessibilityLabel={`Distancia de la serie ${ordinal} en ${distanceUnitName[distanceUnit]}`}
          editable={editable}
          maximum={10_000_000 / metresPerUnit[distanceUnit]}
          onChange={(distance) => onChange({ distanceM: distance === null ? null : distance * metresPerUnit[distanceUnit] })}
          style={styles.distanceInput}
          value={set.distanceM == null ? null : roundedDisplay(set.distanceM / metresPerUnit[distanceUnit], distanceUnit === 'm' ? 2 : 3)}
        />
      </View> : null}
      {timed && durationInvalid ? <Text accessibilityRole="alert" style={styles.durationError}>
        Usa minutos y segundos de 00 a 59, hasta 24:00:00.
      </Text> : null}
      {((compact || timed) && previousLabel) || (compact && !timed && targetLabel) ? (
        <View style={styles.details}>
          {(compact || timed) && previousLabel ? <Text style={styles.previousInset}>Anterior: {previousLabel}</Text> : null}
          {compact && !timed && targetLabel ? targetControl : null}
        </View>
      ) : null}
    </View>
  );
}

export function SetTableHeader({ timed, compact = false, weightUnit = 'kg', bodyweight = false, onWeightUnitPress }: {
  timed: boolean; compact?: boolean; weightUnit?: WeightUnit; bodyweight?: boolean; onWeightUnitPress?: () => void;
}) {
  const label = bodyweight ? `LASTRE ${weightUnit.toUpperCase()}` : weightUnit.toUpperCase();
  return (
    <View style={styles.header}>
      <Text style={[styles.headerText, styles.typeHeader]}>TIPO</Text>
      <Text accessibilityLabel="Número de serie" style={[styles.headerText, styles.ordinal]}>{compact ? '#' : 'SERIE'}</Text>
      {timed ? <Text style={[styles.headerText, styles.flex]}>DURACIÓN</Text> : (
        <>
          {compact ? null : <Text style={[styles.headerText, styles.flex]}>ANTERIOR</Text>}
          {compact ? null : <Text style={[styles.headerText, styles.flex]}>OBJETIVO</Text>}
          {onWeightUnitPress ? <Pressable accessibilityRole="button" accessibilityLabel={`Cambiar unidad de peso: ${weightUnit.toUpperCase()}`}
            onPress={onWeightUnitPress} hitSlop={6} style={compact ? styles.fluidInput : styles.input}>
            <Text style={[styles.headerText, styles.unitButton]}>{label}</Text>
          </Pressable> : <Text style={[styles.headerText, compact ? styles.fluidInput : styles.input]}>{label}</Text>}
          <Text style={[styles.headerText, compact ? styles.fluidInput : styles.repsInput]}>REPS</Text>
        </>
      )}
      <Text accessibilityLabel="Serie completada" style={[styles.headerText, styles.checkHeader]}>✓</Text>
      <Text style={[styles.headerText, styles.options]}> </Text>
    </View>
  );
}

function CardioDurationInput({ value, editable, accessibilityLabel, onChange, onInvalidChange }: {
  value: number | null;
  editable: boolean;
  accessibilityLabel: string;
  onChange: (value: number | null) => void;
  onInvalidChange: (invalid: boolean) => void;
}) {
  const keypad = useSetKeypad();
  const [draft, setDraft] = useState<{ text: string; invalid: boolean } | null>(null);
  const [focused, setFocused] = useState(false);
  const displayed = draft?.text ?? (value === null ? '' : formatCardioDuration(value));

  function read(text: string) {
    if (!/^[0-9:\s]*$/.test(text)) return null;
    const input = text.replace(/\D/g, '');
    if (!input) return { text: '', invalid: false, value: null };
    const digits = input.replace(/^0+(?=\d)/, '').padStart(4, '0');
    if (digits.length > 6) return null;
    const hours = digits.slice(0, -4);
    const minutes = digits.slice(-4, -2);
    const seconds = digits.slice(-2);
    const total = Number(hours) * 3600 + Number(minutes) * 60 + Number(seconds);
    const invalid = Number(minutes) >= 60 || Number(seconds) >= 60 || total > 86400;
    return { text: [hours, minutes, seconds].filter(Boolean).join(':'), invalid, value: total };
  }
  function change(raw: string) {
    const next = read(raw);
    if (!next) return;
    setDraft(next);
    onInvalidChange(next.invalid);
    if (!next.invalid) onChange(next.value);
  }
  function open() {
    if (!keypad || !editable) return;
    keypad({
      label: accessibilityLabel, mode: 'clock', initial: displayed.replace(/\D/g, '').replace(/^0+(?=\d)/, ''),
      preview: (raw) => read(raw)?.text || '00:00',
      valid: (raw) => read(raw)?.invalid === false,
      save: (raw) => { const result = read(raw); if (result && !result.invalid) { setDraft(null); onInvalidChange(false); onChange(result.value); } },
      closed: () => setFocused(false),
    });
  }

  return <TextInput
    accessibilityLabel={accessibilityLabel}
    accessibilityHint="Ingresa minutos y segundos. Puedes agregar horas. La duración debe ser mayor que cero para completar."
    editable={editable}
    inputMode="numeric"
    keyboardType="number-pad"
    maxLength={8}
    onChangeText={change}
    showSoftInputOnFocus={!keypad}
    onPressIn={keypad ? open : undefined}
    onFocus={() => { if (keypad) open(); else setFocused(true); }}
    onBlur={() => {
      setFocused(false);
      if (!draft?.invalid) setDraft(null);
    }}
    placeholder="00:00"
    placeholderTextColor={theme.colors.textDim}
    selectTextOnFocus
    selection={focused && draft !== null ? { start: displayed.length, end: displayed.length } : undefined}
    style={[styles.numberInput, styles.wideInput, !editable && styles.inputDisabled, draft?.invalid && styles.durationInvalid]}
    value={displayed}
  />;
}

export function SetNumberInput({ value, editable, onChange, accessibilityLabel, style, integer = false, maximum }: {
  value: number | null;
  editable: boolean;
  onChange: (value: number | null) => void;
  accessibilityLabel: string;
  style: object;
  integer?: boolean;
  maximum: number;
}) {
  const keypad = useSetKeypad();
  const [draft, setDraft] = useState(value === null ? '' : String(value));
  const [previous, setPrevious] = useState(value);
  if (previous !== value) {
    setPrevious(value);
    setDraft(value === null ? '' : String(value));
  }
  function read(text: string): number | null | undefined {
    const normalized = text.trim().replace(',', '.');
    if (normalized === '') return null;
    const parsed = Number(normalized);
    if (!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(normalized) || !Number.isFinite(parsed)
      || parsed < 0 || parsed > maximum || (integer && !Number.isInteger(parsed))) return undefined;
    return parsed;
  }
  const change = (text: string) => {
    setDraft(text);
    const parsed = read(text);
    if (parsed !== undefined) onChange(parsed);
  };
  function open() {
    if (!keypad || !editable) return;
    keypad({
      label: accessibilityLabel, initial: draft, mode: integer ? 'integer' : 'decimal',
      valid: (raw) => read(raw) !== undefined, save: change, closed: () => {},
    });
  }
  return (
    <TextInput
      accessibilityLabel={accessibilityLabel}
      editable={editable}
      inputMode={integer ? 'numeric' : 'decimal'}
      keyboardType={integer ? 'number-pad' : 'decimal-pad'}
      showSoftInputOnFocus={!keypad}
      onPressIn={keypad ? open : undefined}
      onFocus={keypad ? open : undefined}
      maxLength={8}
      onChangeText={change}
      placeholder="—"
      placeholderTextColor={theme.colors.textDim}
      selectTextOnFocus
      style={[styles.numberInput, style, !editable && styles.inputDisabled]}
      value={draft}
    />
  );
}

const styles = StyleSheet.create({
  header: { alignItems: 'center', flexDirection: 'row', gap: 4, paddingHorizontal: 2 },
  headerText: { color: theme.colors.textDim, fontSize: 9, fontWeight: '800', letterSpacing: 0.4 },
  typeHeader: { width: 34 },
  checkHeader: { textAlign: 'center', width: 48 },
  row: {
    alignItems: 'center',
    borderRadius: theme.radii.md,
    flexDirection: 'row',
    gap: 4,
    minHeight: 50,
    paddingHorizontal: 2,
  },
  rowGroup: { borderRadius: theme.radii.md },
  details: { alignItems: 'center', columnGap: 12, flexDirection: 'row', flexWrap: 'wrap', paddingBottom: 4, paddingLeft: 4 },
  previousInset: { color: theme.colors.textMuted, flexShrink: 1, fontSize: 12, fontVariant: ['tabular-nums'] },
  targetInset: { alignSelf: 'flex-start', flexShrink: 1, justifyContent: 'center', minHeight: 36 },
  fluidInput: { flex: 1, minWidth: 38, textAlign: 'center' },
  rowCompleted: { backgroundColor: 'rgba(48,209,88,0.08)' },
  type: { alignItems: 'center', borderRadius: 8, borderWidth: 1, height: 32, justifyContent: 'center', width: 34 },
  typeText: { fontSize: 12, fontWeight: '800' },
  ordinal: { color: theme.colors.textMuted, fontVariant: ['tabular-nums'], fontSize: 12, fontWeight: '700', textAlign: 'center', width: 30 },
  flex: { flex: 1, minWidth: 32 },
  previous: { color: theme.colors.textDim, fontSize: 12, fontVariant: ['tabular-nums'] },
  target: { color: theme.colors.text, fontSize: 12, fontVariant: ['tabular-nums'] },
  numberInput: {
    backgroundColor: theme.colors.surfaceHigh,
    borderColor: 'transparent',
    borderRadius: 8,
    borderWidth: 1,
    color: theme.colors.text,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    height: 38,
    paddingHorizontal: 4,
    paddingVertical: 0,
    textAlign: 'center',
  },
  input: { width: 58 },
  repsInput: { width: 48 },
  wideInput: { flex: 1 },
  unitButton: { color: theme.colors.primary, textAlign: 'center', textDecorationLine: 'underline' },
  distanceRow: { alignItems: 'center', flexDirection: 'row', gap: 8, paddingHorizontal: 4, paddingBottom: 4 },
  distanceInput: { flex: 1, height: 32 },
  durationInvalid: { borderColor: theme.colors.warning },
  durationError: { color: theme.colors.warning, fontSize: 12, marginLeft: 4 },
  inputDisabled: { opacity: 0.6 },
  check: { alignItems: 'center', height: 48, justifyContent: 'center', width: 48 },
  checkCompleted: { backgroundColor: theme.colors.success, borderRadius: 99 },
  checkEmpty: { borderColor: theme.colors.textDim, borderRadius: 99, borderWidth: 1.5, height: 18, width: 18 },
  options: { alignItems: 'center', height: 48, justifyContent: 'center', width: 48 },
});
