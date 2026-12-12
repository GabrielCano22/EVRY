import { Pressable, StyleSheet, Text, View } from 'react-native';
import type { DatabaseOwner } from '../db/database';
import { muscleGroupLabel } from '../catalog/muscle-labels';
import { hasValidSetResult, setTypeOfLocal, type LocalWorkoutSet } from './workout-domain';
import { distanceUnitName, fromKg, roundedDisplay, toKg, weightUnitName, type DistanceUnit, type WeightUnit } from './measurement-units';
import { SetNumberInput, SetRow, SetTableHeader } from './SetRow';
import { formatRest } from './format-rest';
import { savedAtLabel, type ExerciseTarget, type PreviousSet } from './use-exercise-insights';
import { AppIcon } from '../ui/icon';
import { textStyles } from '../ui/components';
import { theme } from '../ui/theme';

function ExerciseThumbnail({ owner, url, label }: { owner: DatabaseOwner; url: string; label: string }) {
  // Read the native media/cache modules only for exercises with an image.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { CachedThumbnail } = require('../catalog/CachedThumbnail') as typeof import('../catalog/CachedThumbnail');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { mobileThumbnailCache } = require('../catalog/thumbnail-files') as typeof import('../catalog/thumbnail-files');
  return <CachedThumbnail cache={mobileThumbnailCache} owner={owner} url={url} label={label} style={styles.thumbnail} />;
}

export interface ExerciseCardModel {
  id: string;
  name: string;
  muscleGroup: string | null;
  timed: boolean;
  bodyweight?: boolean;
  bodyWeightKg?: number | null;
  thumbnailUrl: string | null;
  restSeconds: number;
  shortRestSeconds: number;
  target: ExerciseTarget | null;
  targetSavedAt: string | null;
  previous: PreviousSet[];
  sets: LocalWorkoutSet[];
}

export function ExerciseCard({ exercise, owner, editable, compact, onAddSet, onToggleSet, onChangeSet, onTypeSet, onOptionsSet, onOpenRest, onOpenExercise, weightUnit = 'kg', distanceUnit = 'km', onWeightUnitChange, onDistanceUnitChange, onBodyWeightChange }: {
  exercise: ExerciseCardModel;
  owner: DatabaseOwner;
  editable: boolean;
  compact: boolean;
  onAddSet: () => void;
  onToggleSet: (set: LocalWorkoutSet) => void;
  onChangeSet: (set: LocalWorkoutSet, changes: Partial<LocalWorkoutSet>) => void;
  onTypeSet: (set: LocalWorkoutSet) => void;
  onOptionsSet: (set: LocalWorkoutSet) => void;
  onOpenRest: () => void;
  onOpenExercise: () => void;
  weightUnit?: WeightUnit;
  distanceUnit?: DistanceUnit;
  onWeightUnitChange?: (unit: WeightUnit) => void;
  onDistanceUnitChange?: (unit: DistanceUnit) => void;
  onBodyWeightChange?: (weightKg: number | null) => void;
}) {
  // Working ordinals ignore warm-ups without mutating a counter during render.
  const rows = exercise.sets.map((set, index) => {
    const warmup = setTypeOfLocal(set) === 'WARMUP';
    const workingOrdinal = exercise.sets
      .slice(0, index + 1)
      .filter((item) => setTypeOfLocal(item) !== 'WARMUP').length;
    return { set, ordinal: warmup ? 'W' : String(workingOrdinal), index: workingOrdinal - 1 };
  });
  const savedLabel = savedAtLabel(exercise.targetSavedAt);
  return (
    <View style={styles.card}>
      <View style={styles.header}>
        {exercise.thumbnailUrl ? <ExerciseThumbnail
          label={`Miniatura de ${exercise.name}`}
          owner={owner}
          url={exercise.thumbnailUrl}
        /> : <View style={styles.thumbnailFallback}>
          <AppIcon color={theme.colors.primary} name="fitness_center" size={20} />
        </View>}
        <View style={styles.identity}>
          <Text numberOfLines={2} style={styles.name}>{exercise.name}</Text>
          <Text style={styles.muscle}>
            {exercise.muscleGroup ? muscleGroupLabel(exercise.muscleGroup as Parameters<typeof muscleGroupLabel>[0]) : 'Sin grupo'}
            {exercise.timed ? ' · por tiempo' : ''}
          </Text>
        </View>
        <Pressable
          accessibilityLabel={`Descanso de ${exercise.name}: ${formatRest(exercise.restSeconds)}, corto ${formatRest(exercise.shortRestSeconds)}`}
          accessibilityRole="button"
          onPress={onOpenRest}
          style={styles.restChip}
        >
          <AppIcon color={theme.colors.textMuted} name="timer" size={14} />
          <Text style={styles.restText}>{formatRest(exercise.restSeconds)}</Text>
        </Pressable>
        <Pressable accessibilityLabel={`Opciones de ${exercise.name}`} accessibilityRole="button" onPress={onOpenExercise} style={styles.more}>
          <AppIcon color={theme.colors.textMuted} name="more_horiz" size={21} />
        </Pressable>
      </View>

      {exercise.bodyweight && !exercise.timed && onBodyWeightChange ? <View style={styles.measureRow}>
        <View style={styles.identity}>
          <Text style={styles.muscle}>Peso corporal ({weightUnit})</Text>
          <Text style={styles.muscle}>Solo en este dispositivo. Anota el lastre en cada serie.</Text>
        </View>
        <SetNumberInput key={weightUnit} accessibilityLabel={`Peso corporal en ${weightUnitName[weightUnit]}`} editable={editable}
          maximum={fromKg(500, weightUnit)} onChange={(value) => onBodyWeightChange(value === null ? null : toKg(value, weightUnit))}
          style={styles.bodyInput} value={exercise.bodyWeightKg == null ? null : roundedDisplay(fromKg(exercise.bodyWeightKg, weightUnit), 2)} />
      </View> : null}
      {exercise.timed && editable && onDistanceUnitChange ? <View style={styles.measureRow}>
        <Text style={[styles.muscle, styles.identity]}>Distancia opcional · solo en este dispositivo</Text>
        {(['m', 'km', 'mi'] as const).map((unit) => <Pressable key={unit} accessibilityRole="button"
          accessibilityLabel={`Distancia en ${distanceUnitName[unit]}`} accessibilityState={{ selected: unit === distanceUnit }}
          onPress={() => onDistanceUnitChange(unit)} style={[styles.unitChip, unit === distanceUnit && styles.unitSelected]}>
          <Text style={[styles.muscle, unit === distanceUnit && styles.selectedText]}>{unit}</Text>
        </Pressable>)}
      </View> : null}
      {rows.length === 0 ? <Text style={textStyles.muted}>Aún no hay series. Añade la primera cuando estés listo.</Text> : <>
        <SetTableHeader compact={compact} timed={exercise.timed} bodyweight={exercise.bodyweight} weightUnit={weightUnit}
          onWeightUnitPress={editable && onWeightUnitChange ? () => onWeightUnitChange(weightUnit === 'kg' ? 'lb' : 'kg') : undefined} />
        <View style={styles.rows}>
          {rows.map(({ set, ordinal, index }) => (
            <SetRow
              compact={compact}
              bodyweight={exercise.bodyweight}
              weightUnit={weightUnit}
              distanceUnit={distanceUnit}
              editable={editable}
              key={set.clientId}
              onChange={(changes) => onChangeSet(set, changes)}
              onOptions={() => onOptionsSet(set)}
              onToggle={() => onToggleSet(set)}
              onTypePress={() => onTypeSet(set)}
              ordinal={ordinal}
              previous={exercise.previous[index]}
              set={set}
              target={exercise.timed ? null : exercise.target}
              timed={exercise.timed}
            />
          ))}
        </View>
      </>}

      {editable && exercise.timed && rows.some(({ set }) => !hasValidSetResult(set, true)) ? (
        <Text style={styles.hint}>Ingresa una duración mayor que 00:00 para completar.</Text>
      ) : null}
      {!exercise.timed && exercise.target && savedLabel ? (
        <Text style={styles.hint}>Objetivo de la última consulta · {savedLabel}. Toca el objetivo para copiarlo.</Text>
      ) : null}

      {editable ? <Pressable accessibilityLabel="Agregar serie" accessibilityRole="button" onPress={onAddSet} style={styles.add}>
        <AppIcon color={theme.colors.primary} name="add" size={18} />
        <Text style={styles.addText}>Agregar serie</Text>
      </Pressable> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.xl,
    borderWidth: StyleSheet.hairlineWidth,
    gap: theme.spacing.sm,
    padding: theme.spacing.md,
  },
  header: { alignItems: 'center', flexDirection: 'row', gap: theme.spacing.sm },
  thumbnail: { backgroundColor: theme.colors.surfaceHigh, borderRadius: 10, height: 44, width: 44 },
  thumbnailFallback: {
    alignItems: 'center',
    backgroundColor: theme.colors.primarySoft,
    borderRadius: 10,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  identity: { flex: 1, gap: 1 },
  name: { color: theme.colors.text, fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  muscle: { color: theme.colors.textMuted, fontSize: 12 },
  restChip: {
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceHigh,
    borderRadius: theme.radii.full,
    flexDirection: 'row',
    gap: 3,
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: 9,
  },
  restText: { color: theme.colors.textMuted, fontSize: 11, fontVariant: ['tabular-nums'], fontWeight: '700' },
  more: { alignItems: 'center', height: 40, justifyContent: 'center', width: 30 },
  rows: { gap: 2 },
  measureRow: { alignItems: 'center', flexDirection: 'row', gap: 5 },
  bodyInput: { width: 70 },
  unitChip: { paddingHorizontal: 8, minHeight: 36, minWidth: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: theme.colors.surfaceHigh },
  unitSelected: { backgroundColor: theme.colors.primarySoft },
  selectedText: { color: theme.colors.primary, fontWeight: '700' },
  hint: { color: theme.colors.textDim, fontSize: 11, lineHeight: 16 },
  add: {
    alignItems: 'center',
    borderColor: theme.colors.border,
    borderRadius: theme.radii.md,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 4,
    justifyContent: 'center',
    minHeight: 44,
  },
  addText: { color: theme.colors.primary, fontSize: 14, fontWeight: '700' },
});
