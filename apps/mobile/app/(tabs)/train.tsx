import * as Haptics from 'expo-haptics';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, useState, useContext } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import {
  SET_TYPE_LABELS, isSecondarySetType, restSecondsForExercise, restSecondsForSetType,
  setTypeOf, type SetType,
} from '@evry/domain';
import { API_BASE_URL, isCurrentMobileSession } from '@/src/api/client';
import { useSessionStore } from '@/src/auth/session-store';
import { loadExercises, loadRoutines, type Exercise } from '@/src/catalog/catalog';
import { mediaUrl } from '@/src/catalog/media-url';
import { OfflineCatalogCard } from '@/src/catalog/OfflineCatalogCard';
import { muscleGroupLabel } from '@/src/catalog/muscle-labels';
import { RoutineManager } from '@/src/routines/RoutineManager';
import { useTrainingStore } from '@/src/training/training-store';
import { useRestPreferencesStore } from '@/src/training/rest-preferences-store';
import { useExerciseInsights } from '@/src/training/use-exercise-insights';
import { ExerciseCard, type ExerciseCardModel } from '@/src/training/ExerciseCard';
import { ExerciseOrderSheet } from '@/src/training/ExerciseOrderSheet';
import { ExercisePicker } from '@/src/training/ExercisePicker';
import { SetKeypadProvider } from '@/src/training/SetKeypad';
import { useWorkoutUnits } from '@/src/training/use-workout-units';
import { WorkoutElapsed, WorkoutMetrics } from '@/src/training/WorkoutMetrics';
import { createWorkoutClock } from '@/src/training/workout-clock';
import { RestTimer, type RestStartRequest } from '@/src/training/RestTimer';
import { SessionSummarySheet, buildSessionSummary, type SessionSummary } from '@/src/training/SessionSummarySheet';
import { SetTypeSheet } from '@/src/training/SetTypeSheet';
import { SetOptionsSheet } from '@/src/training/SetOptionsSheet';
import { RestSecondsSheet } from '@/src/training/RestSecondsSheet';
import { sessionExerciseIds } from '@/src/training/session-exercises';
import { summarizeRecordedMuscles } from '@/src/training/muscle-summary';
import { BodyMuscleMap, WorkoutMusclePreview, type MuscleModel } from '@/src/progress/body-muscle-map';
import { cachedExerciseSummaries } from '@/src/db/database';
import { BottomSheet } from '@/src/ui/bottom-sheet';
import { AppIcon } from '@/src/ui/icon';
import {
  Card, PrimaryButton, Screen, ScreenHeader, SectionHeader, SyncStatus, textStyles,
} from '@/src/ui/components';
import { theme } from '@/src/ui/theme';
import { hasValidSetResult, isCompletedSet, type LocalWorkoutSet } from '@/src/training/workout-domain';

type ExerciseInfo = {
  id: string;
  name: string;
  muscleGroup: Exercise['muscleGroup'] | null;
  category: string | null;
  equipment?: string;
  imageUrl: string | null;
  imagePath: string | null;
  targetWeightKg?: number | null;
  targetReps?: number | null;
};

export default function TrainScreen() {
  const insets = useContext(SafeAreaInsetsContext);
  const session = useSessionStore((state) => state.session)!;
  const units = useWorkoutUnits(session);
  const sex = useSessionStore((state) => state.user?.biologicalSex);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const workout = useTrainingStore((state) => state.activeWorkout);
  const syncState = useTrainingStore((state) => state.syncState);
  const localSaveState = useTrainingStore((state) => state.localSaveState);
  const error = useTrainingStore((state) => state.error);
  const startWorkout = useTrainingStore((state) => state.startWorkout);
  const addSet = useTrainingStore((state) => state.addSet);
  const updateSet = useTrainingStore((state) => state.updateSet);
  const setSetCompleted = useTrainingStore((state) => state.setSetCompleted);
  const changeSetType = useTrainingStore((state) => state.changeSetType);
  const deleteSet = useTrainingStore((state) => state.deleteSet);
  const editExercises = useTrainingStore((state) => state.editExercises);
  const renameWorkout = useTrainingStore((state) => state.renameWorkout);
  const cancelWorkout = useTrainingStore((state) => state.cancelWorkout);
  const finishWorkout = useTrainingStore((state) => state.finishWorkout);

  const [routineEditorOpen, setRoutineEditorOpen] = useState(false);
  const needsRoutineCatalog = !workout && routineEditorOpen;
  const exercisesQuery = useQuery({
    enabled: needsRoutineCatalog,
    subscribed: needsRoutineCatalog,
    networkMode: 'always',
    gcTime: 0,
    queryKey: ['exercises', session.userId, session.version, search.trim(), page],
    queryFn: ({ signal }) => loadExercises(session, { search, page, signal }),
  });
  const exercises = useMemo(() => exercisesQuery.data?.items ?? [], [exercisesQuery.data]);
  const routinesQuery = useQuery({
    queryKey: ['routines', session.userId, session.version],
    queryFn: ({ signal }) => loadRoutines(session, signal),
  });

  const restPreferences = useRestPreferencesStore((state) => state.preferences);
  const loadRestPreferences = useRestPreferencesStore((state) => state.load);
  const setRestForExercise = useRestPreferencesStore((state) => state.setExercise);
  const resetRestForExercise = useRestPreferencesStore((state) => state.resetExercise);
  const adjustRestForExercise = useRestPreferencesStore((state) => state.adjustExercise);
  const restSaving = useRestPreferencesStore((state) => state.saving);
  const restError = useRestPreferencesStore((state) => state.error);
  useEffect(() => { void loadRestPreferences(session); }, [session, loadRestPreferences]);

  const [pickedExercises, setPickedExercises] = useState<Record<string, Exercise>>({});
  const [pickerVisible, setPickerVisible] = useState(false);
  const [replacementId, setReplacementId] = useState<string | null>(null);
  const [typeSet, setTypeSet] = useState<LocalWorkoutSet | null>(null);
  const [optionsSet, setOptionsSet] = useState<{ set: LocalWorkoutSet; ordinal: string } | null>(null);
  const [restExerciseId, setRestExerciseId] = useState<string | null>(null);
  const [exerciseOptionsId, setExerciseOptionsId] = useState<string | null>(null);
  const [offlineCatalogOpen, setOfflineCatalogOpen] = useState(false);
  const [orderDraft, setOrderDraft] = useState<{ workoutId: string; initialOrder: string[] } | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [restRequest, setRestRequest] = useState<RestStartRequest | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [mapWorkoutId, setMapWorkoutId] = useState<string | null>(null);
  const [anatomyModel, setAnatomyModel] = useState<MuscleModel>();
  const restSequence = useRef(0);
  const startMs = workout ? Date.parse(workout.startedAt) : 0;
  const endMs = workout?.endedAt ? Date.parse(workout.endedAt) : null;
  const isClockRunning = workout?.status === 'ACTIVE';
  const workoutClock = useMemo(
    () => createWorkoutClock(startMs, endMs, isClockRunning),
    [startMs, endMs, isClockRunning],
  );

  const routine = routinesQuery.data?.items.find((item) => item.id === workout?.routineId);
  const setExerciseIds = [...new Set(workout?.sets.map((set) => set.exerciseId) ?? [])];
  const routineExerciseIds = routine?.exercises.map((item) => item.exerciseId) ?? [];
  const exerciseIds = workout ? sessionExerciseIds(workout, routineExerciseIds) : [];
  const summariesQuery = useQuery({
    enabled: Boolean(workout) && setExerciseIds.length > 0,
    queryKey: ['workout-exercises', session.userId, session.version, setExerciseIds],
    queryFn: () => cachedExerciseSummaries(session, setExerciseIds),
  });
  const insights = useExerciseInsights(session, workout ? exerciseIds : []);
  const exerciseKey = exerciseIds.join('|');
  const info = useMemo(() => {
    const map = new Map<string, ExerciseInfo>();
    for (const summary of summariesQuery.data ?? []) {
      map.set(summary.id, {
        id: summary.id,
        name: summary.name,
        muscleGroup: summary.muscleGroup as Exercise['muscleGroup'] | null,
        category: summary.category,
        equipment: summary.equipment,
        imageUrl: summary.imageUrl,
        imagePath: summary.imagePath,
      });
    }
    for (const item of routine?.exercises ?? []) {
      map.set(item.exerciseId, {
        ...(map.get(item.exerciseId) ?? {}),
        id: item.exerciseId,
        name: item.exercise.name,
        muscleGroup: item.exercise.muscleGroup,
        category: item.exercise.category,
        equipment: item.exercise.equipment,
        imageUrl: null,
        imagePath: item.exercise.imagePath,
        targetWeightKg: item.targetWeightKg,
        targetReps: item.targetReps,
      });
    }
    for (const exercise of exercises) {
      map.set(exercise.id, {
        id: exercise.id,
        name: exercise.name,
        muscleGroup: exercise.muscleGroup,
        category: exercise.category,
        equipment: exercise.equipment,
        imageUrl: exercise.imageUrl,
        imagePath: exercise.imagePath,
      });
    }
    for (const exercise of Object.values(pickedExercises)) {
      map.set(exercise.id, {
        id: exercise.id,
        name: exercise.name,
        muscleGroup: exercise.muscleGroup,
        category: exercise.category,
        equipment: exercise.equipment,
        imageUrl: exercise.imageUrl,
        imagePath: exercise.imagePath,
      });
    }
    for (const id of exerciseKey ? exerciseKey.split('|') : []) {
      if (!map.has(id)) map.set(id, { id, name: 'Ejercicio sin catálogo', muscleGroup: null, category: null, imageUrl: null, imagePath: null });
    }
    return map;
  }, [summariesQuery.data, routine, exercises, pickedExercises, exerciseKey]);

  if (!workout) {
    function changePage(nextPage: number) { setPage(nextPage); }
    function changeSearch(value: string) { setSearch(value); setPage(1); }
    return (
      <>
      <Screen>
        <ScreenHeader
          eyebrow="ENTRENAMIENTO"
          subtitle="Sesiones libres y rutinas que funcionan sin conexión."
          title="Entrenar"
        />
        <SyncStatus state={syncState} localSaveState={localSaveState} />
        {error ? <Text accessibilityRole="alert" style={textStyles.error}>{error}</Text> : null}
        <Text style={textStyles.muted}>No hay una sesión activa.</Text>
        <PrimaryButton
          variant="secondary"
          icon={<AppIcon color={theme.colors.primary} name="add" size={20} />}
          onPress={() => { setSummary(null); void startWorkout(); }}
        >
          Iniciar sesión libre
        </PrimaryButton>
        {routinesQuery.isLoading ? <Text style={textStyles.muted}>Cargando rutinas…</Text> : null}
        {routinesQuery.isError ? <Text accessibilityRole="alert" style={textStyles.error}>{routinesQuery.error.message}</Text> : null}
        {routinesQuery.data?.notice ? <Text style={textStyles.muted}>{routinesQuery.data.notice}</Text> : null}
        {routinesQuery.isError || routinesQuery.data?.stale ? (
          <PrimaryButton disabled={routinesQuery.isFetching} onPress={() => void routinesQuery.refetch()} variant="secondary">Reintentar rutinas</PrimaryButton>
        ) : null}
        {routinesQuery.isSuccess && routinesQuery.data.items.length === 0 ? (
          <Text style={textStyles.muted}>{routinesQuery.data.source === 'cache' ? 'No hay rutinas en la copia local.' : 'No tienes rutinas guardadas.'}</Text>
        ) : null}
        {routinesQuery.isSuccess ? <RoutineManager
          catalogError={exercisesQuery.isError ? exercisesQuery.error : null}
          catalogHasMore={Boolean(exercisesQuery.data?.hasMore)}
          catalogLoading={exercisesQuery.isFetching}
          catalogNotice={exercisesQuery.data?.notice ?? null}
          catalogPage={page}
          catalogSearch={search}
          catalogSource={exercisesQuery.data?.source ?? null}
          catalogSuccess={exercisesQuery.isSuccess}
          exercises={exercises}
          onCatalogEditorChange={setRoutineEditorOpen}
          onChangePage={changePage}
          onRetryCatalog={() => void exercisesQuery.refetch()}
          onSearchChange={changeSearch}
          onStartRoutine={(value) => { setSummary(null); void startWorkout(value.name, value.id); }}
          routines={routinesQuery.data.items}
          routinesStale={routinesQuery.data.stale}
          session={session}
        /> : null}
      </Screen>
      <SessionSummarySheet onClose={() => setSummary(null)} summary={summary} />
      </>
    );
  }

  const active = workout.status === 'ACTIVE';
  const isCardio = (exerciseId: string) => {
    const data = info.get(exerciseId);
    return data?.category?.toUpperCase() === 'CARDIO' || data?.muscleGroup === 'CARDIO';
  };
  const usefulCompletedSets = workout.sets.filter((set) => isCompletedSet(set, isCardio(set.exerciseId) ? true : undefined));
  const completedSets = usefulCompletedSets.filter((set) => setTypeOf(set) !== 'WARMUP');
  const volumeKg = completedSets.reduce((total, set) => total + (set.weightKg ?? 0) * (set.reps ?? 0), 0);
  const pendingSets = workout.sets.filter((set) => set.completedAt === null
    && hasValidSetResult(set, isCardio(set.exerciseId) ? true : undefined)).length;
  const muscleSummary = summarizeRecordedMuscles(
    usefulCompletedSets,
    [...info.values()].filter((item): item is ExerciseInfo & { muscleGroup: Exercise['muscleGroup'] } => item.muscleGroup !== null)
      .map((item) => ({ id: item.id, muscleGroup: item.muscleGroup })),
  );
  const version = (set: LocalWorkoutSet) => {
    const sets = workout.sets.filter((item) => item.exerciseId === set.exerciseId).sort((a, b) => a.order - b.order);
    let working = 0;
    for (const item of sets) {
      if (setTypeOf(item) !== 'WARMUP') working += 1;
      if (item.clientId === set.clientId) return setTypeOf(item) === 'WARMUP' ? 'W' : String(working);
    }
    return '1';
  };

  function baseRest(exerciseId: string): number {
    return restSecondsForExercise(restPreferences, exerciseId);
  }

  async function toggleSet(set: LocalWorkoutSet) {
    const completing = set.completedAt === null;
    const timed = isCardio(set.exerciseId);
    if (completing && !hasValidSetResult(set, timed)) return;
    if (completing) void Haptics.selectionAsync().catch(() => undefined);
    if (timed) await setSetCompleted(set.clientId, completing, true);
    else await setSetCompleted(set.clientId, completing);
    if (!completing) return;
    const type = setTypeOf(set);
    const seconds = restSecondsForSetType(baseRest(set.exerciseId), type);
    restSequence.current += 1;
    setRestRequest({
      key: `${set.clientId}:${restSequence.current}`,
      seconds,
      label: isSecondarySetType(type) ? `${SET_TYPE_LABELS[type]} · descanso corto` : null,
      exerciseId: set.exerciseId,
      exerciseName: info.get(set.exerciseId)?.name ?? null,
    });
  }

  async function addExerciseSet(exerciseId: string) {
    const targets = info.get(exerciseId);
    await addSet(exerciseId, {
      weightKg: isCardio(exerciseId) ? null : targets?.targetWeightKg ?? undefined,
      reps: isCardio(exerciseId) ? null : targets?.targetReps ?? undefined,
    });
    void Haptics.selectionAsync().catch(() => undefined);
  }

  const canEditExercises = active && localSaveState !== 'saving' && (!workout.routineId || !routinesQuery.isPending);

  function closePicker() {
    setPickerVisible(false);
    setReplacementId(null);
  }

  async function addFromPicker(exercise: Exercise) {
    const target = replacementId;
    if (!target) {
      setPickedExercises((current) => ({ ...current, [exercise.id]: exercise }));
      closePicker();
      await addSet(exercise.id);
      void Haptics.selectionAsync().catch(() => undefined);
      return;
    }
    if (target === exercise.id) { closePicker(); return; }
    if (exerciseIds.includes(exercise.id)) {
      closePicker();
      Alert.alert('Ya está en la sesión', 'Escoge un ejercicio que todavía no esté en esta sesión.');
      return;
    }
    closePicker();
    const rows = workout!.sets.filter((row) => row.exerciseId === target);
    const replace = async (discardCompleted = false) => {
      try {
        setPickedExercises((current) => ({ ...current, [exercise.id]: exercise }));
        await editExercises(workout!.clientId, routineExerciseIds, {
          kind: 'replace', exerciseId: target, replacementId: exercise.id, discardCompleted,
        });
      } catch (reason) {
        Alert.alert('No se pudo cambiar', reason instanceof Error ? reason.message : undefined);
      }
    };
    if (rows.some((row) => row.completedAt !== null || row.weightKg !== null || row.reps !== null || row.durationS !== null)) {
      Alert.alert('¿Cambiar ejercicio?', 'Se quitarán las series del ejercicio anterior. El nuevo empezará sin datos.', [
        { text: 'Conservar', style: 'cancel' },
        { text: 'Cambiar', style: 'destructive', onPress: () => void replace(true) },
      ]);
    } else {
      await replace();
    }
  }

  function confirmRemoveExercise(exerciseId: string) {
    setExerciseOptionsId(null);
    Alert.alert('Eliminar ejercicio', 'Se quitará el ejercicio y sus series de esta sesión, no de tu rutina guardada.', [
      { text: 'Conservar', style: 'cancel' },
      { text: 'Eliminar', style: 'destructive', onPress: () => void editExercises(workout!.clientId, routineExerciseIds, {
        kind: 'remove', exerciseId, discardCompleted: true,
      }).catch((reason) => Alert.alert('No se pudo eliminar', reason instanceof Error ? reason.message : undefined)) },
    ]);
  }

  async function saveExerciseOrder(order: string[]) {
    if (!orderDraft || workout?.clientId !== orderDraft.workoutId || !canEditExercises) return;
    try {
      await editExercises(orderDraft.workoutId, routineExerciseIds, { kind: 'reorder', expectedOrder: orderDraft.initialOrder, order });
      setOrderDraft(null);
    } catch (reason) {
      setOrderDraft(null);
      Alert.alert('No se pudo cambiar el orden', reason instanceof Error ? reason.message : undefined);
    }
  }

  function confirmFinish() {
    if (!active) return;
    if (completedSets.length === 0) {
      Alert.alert('Marca una serie', 'Necesitas al menos una serie completada con repeticiones o duración para terminar la sesión.');
      return;
    }
    const finish = async () => {
      const captured = buildSessionSummary(workout!, info, insights, Date.now());
      try {
        await finishWorkout();
        if (isCurrentMobileSession(session)) {
          void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        }
        setSummary(captured);
      } catch {
        // The training store keeps the session and publishes the storage error.
      }
    };
    if (pendingSets > 0) {
      Alert.alert(
        'Terminar sesión',
        `Hay ${pendingSets} ${pendingSets === 1 ? 'serie sin completar' : 'series sin completar'}. ¿Terminar de todos modos?`,
        [{ text: 'Seguir entrenando', style: 'cancel' }, { text: 'Terminar', style: 'destructive', onPress: () => void finish() }],
      );
      return;
    }
    void finish();
  }

  function confirmCancel() {
    Alert.alert(
      'Cancelar sesión',
      'La sesión se conservará como cancelada y se sincronizará cuando haya conexión.',
      [
        { text: 'Seguir entrenando', style: 'cancel' },
        {
          text: 'Cancelar sesión',
          style: 'destructive',
          onPress: () => {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
            void cancelWorkout().catch(() => undefined);
          },
        },
      ],
    );
  }

  return (
    <SetKeypadProvider>
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: (insets?.top ?? 0) + theme.spacing.sm }]}>
        <Pressable
          accessibilityLabel="Cambiar nombre de la sesión"
          accessibilityRole="button"
          disabled={!active}
          onPress={() => { setNameDraft(workout.name); setRenaming(true); }}
          style={styles.headerIdentity}
        >
          <Text style={styles.headerEyebrow}>{active ? 'Sesión activa' : 'Sesión finalizada'}</Text>
          <View style={styles.headerTitleRow}>
            <Text numberOfLines={2} style={styles.headerTitle}>{workout.name}</Text>
            <AppIcon color={theme.colors.textDim} name="edit" size={15} />
          </View>
          <Text style={styles.headerMeta}><WorkoutElapsed clock={workoutClock} />{workout.status === 'COMPLETED' ? ' · finalizando…' : ''}</Text>
        </Pressable>
        <Pressable
          accessibilityLabel="Terminar"
          accessibilityRole="button"
          accessibilityState={{ disabled: !active }}
          disabled={!active}
          onPress={confirmFinish}
          style={[styles.finish, !active && styles.disabled]}
        >
          <Text style={styles.finishText}>{workout.status === 'COMPLETED' ? 'Finalizando…' : 'Terminar'}</Text>
        </Pressable>
        {active ? <WorkoutMusclePreview distribution={muscleSummary.groups} sex={sex} chosenModel={anatomyModel} onPress={() => setMapWorkoutId(workout.clientId)} /> : null}
      </View>

      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
        <View style={styles.sessionOverview}>
          <WorkoutMetrics hideDuration={active} clock={workoutClock} volumeKg={volumeKg} completedSets={completedSets.length} />
          {active ? <SyncStatus compact localSaveState={localSaveState} state={syncState} /> : null}
          {muscleSummary.groups.length > 0 || muscleSummary.unclassifiedSets > 0 ? <View style={styles.muscleHeader}>
            <View style={styles.muscleCopy}>
              <Text style={styles.muscleTitle}>Trabajo muscular</Text>
              <Text numberOfLines={2} style={textStyles.muted}>
                {[
                  ...muscleSummary.groups.slice(0, 2).map((item) => `${muscleGroupLabel(item.muscleGroup)} ${item.workingSets}`),
                  ...(muscleSummary.groups.length > 2 ? [`+${muscleSummary.groups.length - 2} grupos`] : []),
                  ...(muscleSummary.unclassifiedSets > 0 ? [`${muscleSummary.unclassifiedSets} sin clasificar`] : []),
                ].join(' · ')}
              </Text>
            </View>
            {active ? <Pressable accessibilityLabel="Ver mapa muscular de la sesión" accessibilityRole="button" onPress={() => setMapWorkoutId(workout.clientId)} style={styles.mapToggle}>
              <Text style={styles.link}>Ver mapa</Text>
              <AppIcon color={theme.colors.primary} name="open_in_full" size={16} />
            </Pressable> : null}
          </View> : null}
        </View>

        <View style={styles.exerciseSection}>
          <Text accessibilityRole="header" style={textStyles.heading}>Ejercicios</Text>
          <Text style={textStyles.muted}>{exerciseIds.length} {exerciseIds.length === 1 ? 'ejercicio' : 'ejercicios'}</Text>
        </View>

        {exerciseIds.map((exerciseId) => {
          const data = info.get(exerciseId)!;
          const sets = workout.sets.filter((set) => set.exerciseId === exerciseId).sort((a, b) => a.order - b.order);
          const rest = baseRest(exerciseId);
          const insight = insights[exerciseId];
          const model: ExerciseCardModel = {
            id: exerciseId,
            name: data.name,
            muscleGroup: data.muscleGroup ?? null,
            timed: isCardio(exerciseId),
            bodyweight: data.equipment === 'BODYWEIGHT',
            bodyWeightKg: workout.exerciseBodyWeightsKg?.[exerciseId] ?? null,
            thumbnailUrl: mediaUrl(data.imageUrl ?? data.imagePath, API_BASE_URL),
            restSeconds: rest,
            shortRestSeconds: restSecondsForSetType(rest, 'WARMUP'),
            target: insight?.target ?? (data.targetWeightKg !== null || data.targetReps !== null ? {
              weightKg: data.targetWeightKg ?? null, reps: data.targetReps ?? null, action: 'HOLD',
            } : null),
            targetSavedAt: insight?.targetSavedAt ?? null,
            previous: insight?.previous ?? [],
            sets,
          };
          return <ExerciseCard
            compact
            editable={active}
            exercise={model}
            key={exerciseId}
            onAddSet={() => void addExerciseSet(exerciseId)}
            onChangeSet={(set, changes) => {
              if (isCardio(exerciseId)) void updateSet(set.clientId, changes, true);
              else void updateSet(set.clientId, changes);
            }}
            onOpenExercise={() => setExerciseOptionsId(exerciseId)}
            onOpenRest={() => setRestExerciseId(exerciseId)}
            onOptionsSet={(set) => setOptionsSet({ set, ordinal: version(set) })}
            onToggleSet={(set) => void toggleSet(set)}
            onTypeSet={(set) => setTypeSet(set)}
            owner={session}
            weightUnit={units.weightFor(exerciseId)}
            distanceUnit={units.distanceFor(exerciseId)}
            onWeightUnitChange={(unit) => units.setWeight(exerciseId, unit)}
            onDistanceUnitChange={(unit) => units.setDistance(exerciseId, unit)}
            onBodyWeightChange={(value) => void editExercises(workout.clientId, routineExerciseIds, { kind: 'body-weight', exerciseId, value })}
          />;
        })}

        {active ? <Pressable accessibilityLabel="Agregar ejercicio" accessibilityRole="button" onPress={() => { setReplacementId(null); setPickerVisible(true); }} style={styles.addExercise}>
          <View style={styles.addExerciseIcon}>
            <AppIcon color={theme.colors.primary} name="add" size={20} />
          </View>
          <Text style={styles.addExerciseText}>Agregar ejercicio</Text>
        </Pressable> : null}

        {error ? <Text accessibilityRole="alert" style={textStyles.error}>{error}</Text> : null}

        {active ? <Pressable accessibilityLabel="Cancelar sesión" accessibilityRole="button" onPress={confirmCancel} style={styles.cancel}>
          <AppIcon color={theme.colors.error} name="delete" size={18} />
          <Text style={textStyles.error}>Cancelar sesión</Text>
        </Pressable> : null}
        <View style={{ height: 96 }} />
      </ScrollView>

      {active && mapWorkoutId === workout.clientId ? <BottomSheet visible title="Anatomía en vivo" onClose={() => setMapWorkoutId(null)}>
        {muscleSummary.groups.length > 0 ? <View style={styles.muscleCopy}>
          <Text style={styles.muscleTitle}>Series de trabajo por músculo</Text>
          {muscleSummary.groups.map((item) => (
            <Text key={item.muscleGroup} style={textStyles.muted}>{muscleGroupLabel(item.muscleGroup)}: {item.workingSets} {item.workingSets === 1 ? 'serie' : 'series'}</Text>
          ))}
        </View> : null}
        {muscleSummary.unclassifiedSets > 0 ? <Text style={textStyles.muted}>Hay series sin clasificar porque su ejercicio no está disponible en el catálogo local.</Text> : null}
        <BodyMuscleMap distribution={muscleSummary.groups} sex={sex} mode="live" chosenModel={anatomyModel} onChooseModel={setAnatomyModel} />
      </BottomSheet> : null}

      {active ? <RestTimer
        key={JSON.stringify([session.serverUrl, session.userId, session.version, workout.clientId])}
        onAdjustExercise={(exerciseId, delta) => { void adjustRestForExercise(exerciseId, delta).catch(() => undefined); }}
        session={session}
        startRequest={restRequest}
        workoutId={workout.clientId}
      /> : null}

      <SetTypeSheet
        current={typeSet ? setTypeOf(typeSet) : 'NORMAL'}
        onClose={() => setTypeSet(null)}
        onSelect={(type: SetType) => {
          const target = typeSet;
          setTypeSet(null);
          if (target) void changeSetType(target.clientId, type).catch(() => undefined);
        }}
        visible={typeSet !== null}
      />

      <SetOptionsSheet
        onClose={() => setOptionsSet(null)}
        onDelete={() => {
          const target = optionsSet;
          setOptionsSet(null);
          if (target) void deleteSet(target.set.clientId).catch(() => undefined);
        }}
        onUpdate={(changes) => {
          const target = optionsSet;
          if (!target) return;
          setOptionsSet({ ...target, set: { ...target.set, ...changes } });
          void updateSet(target.set.clientId, changes).catch(() => undefined);
        }}
        ordinal={optionsSet?.ordinal ?? '1'}
        set={optionsSet?.set ?? null}
        visible={optionsSet !== null}
      />

      <RestSecondsSheet
        // Remount per exercise so the selector starts from that exercise's own
        // value instead of whatever the previous sheet left in its local draft.
        key={restExerciseId ?? 'closed'}
        defaultSeconds={restPreferences.defaultRestSeconds}
        error={restError}
        hasOverride={Boolean(restExerciseId && restPreferences.restSecondsByExerciseId[restExerciseId] !== undefined)}
        onClose={() => setRestExerciseId(null)}
        onSave={(seconds) => {
          const id = restExerciseId;
          setRestExerciseId(null);
          if (!id) return;
          void (seconds === null ? resetRestForExercise(id) : setRestForExercise(id, seconds)).catch(() => undefined);
        }}
        saving={restSaving}
        seconds={restExerciseId ? baseRest(restExerciseId) : restPreferences.defaultRestSeconds}
        title={restExerciseId ? `Descanso · ${info.get(restExerciseId)?.name ?? 'ejercicio'}` : 'Descanso'}
        visible={restExerciseId !== null}
      />

      {active && orderDraft?.workoutId === workout.clientId ? <ExerciseOrderSheet
        initialOrder={orderDraft.initialOrder}
        labelFor={(id) => info.get(id)?.name ?? 'Ejercicio'}
        saving={!canEditExercises}
        onClose={() => setOrderDraft(null)}
        onSave={(order) => void saveExerciseOrder(order)}
      /> : null}
      {active && exerciseOptionsId ? <BottomSheet onClose={() => setExerciseOptionsId(null)} title={info.get(exerciseOptionsId)?.name ?? 'Ejercicio'} visible>
        <PrimaryButton disabled={!canEditExercises} onPress={() => { setExerciseOptionsId(null); void addExerciseSet(exerciseOptionsId); }}>
          Agregar serie
        </PrimaryButton>
        <PrimaryButton disabled={!canEditExercises} variant="secondary" onPress={() => {
          setExerciseOptionsId(null);
          setReplacementId(exerciseOptionsId);
          setPickerVisible(true);
        }}>Cambiar ejercicio</PrimaryButton>
        <PrimaryButton disabled={!canEditExercises || exerciseIds.length < 2} variant="secondary" onPress={() => {
          setExerciseOptionsId(null);
          setOrderDraft({ workoutId: workout.clientId, initialOrder: exerciseIds });
        }}>Cambiar orden</PrimaryButton>
        <PrimaryButton disabled={!canEditExercises} variant="danger" onPress={() => confirmRemoveExercise(exerciseOptionsId)}>Eliminar de la sesión</PrimaryButton>
      </BottomSheet> : null}

      <ExercisePicker
        onClose={closePicker}
        onOpenOfflineCatalog={() => { closePicker(); setOfflineCatalogOpen(true); }}
        onPick={(exercise) => void addFromPicker(exercise)}
        purpose={replacementId ? 'replace' : undefined}
        session={session}
        visible={active && pickerVisible}
      />
      {active && offlineCatalogOpen ? <BottomSheet visible title="Catálogo sin conexión" onClose={() => setOfflineCatalogOpen(false)}>
        <OfflineCatalogCard embedded session={session} />
      </BottomSheet> : null}

      <BottomSheet
        footer={<PrimaryButton disabled={!active || nameDraft.trim().length === 0} onPress={() => {
          const value = nameDraft;
          setRenaming(false);
          void renameWorkout(value).catch(() => undefined);
        }}>Guardar nombre</PrimaryButton>}
        onClose={() => setRenaming(false)}
        title="Nombre de la sesión"
        visible={renaming}
      >
        <TextInput
          accessibilityLabel="Nombre de la sesión"
          maxLength={120}
          onChangeText={setNameDraft}
          placeholder="Nombre de la sesión"
          placeholderTextColor={theme.colors.textMuted}
          style={styles.nameInput}
          value={nameDraft}
        />
      </BottomSheet>

      <SessionSummarySheet onClose={() => setSummary(null)} summary={summary} />
    </View>
    </SetKeypadProvider>
  );
}

const styles = StyleSheet.create({
  screen: { backgroundColor: theme.colors.background, flex: 1 },
  header: {
    alignItems: 'center',
    borderBottomColor: theme.colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: theme.spacing.sm,
    paddingBottom: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
  },
  headerIdentity: { flex: 1, justifyContent: 'center', minHeight: 48 },
  headerEyebrow: { color: theme.colors.textMuted, fontSize: 11, fontWeight: '600' },
  headerTitleRow: { alignItems: 'center', flexDirection: 'row', gap: 6 },
  headerTitle: { color: theme.colors.text, flexShrink: 1, fontSize: 18, fontWeight: '700' },
  headerMeta: { color: theme.colors.textMuted, fontSize: 12, fontVariant: ['tabular-nums'] },
  finish: {
    alignItems: 'center',
    backgroundColor: theme.colors.primary,
    borderRadius: theme.radii.full,
    flexDirection: 'row',
    gap: 5,
    justifyContent: 'center',
    minHeight: 48,
    minWidth: 74,
    paddingHorizontal: 12,
  },
  finishText: { color: theme.colors.onPrimary, fontSize: 14, fontWeight: '800' },
  content: { gap: theme.spacing.md, padding: theme.spacing.md },
  sessionOverview: { gap: 6 },
  exerciseSection: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'space-between' },
  muscleCopy: { flex: 1, gap: 2 },
  muscleTitle: { color: theme.colors.text, fontSize: 14, fontWeight: '600' },
  muscleHeader: { alignItems: 'center', flexDirection: 'row', gap: 8, justifyContent: 'space-between' },
  mapToggle: { alignItems: 'center', flexDirection: 'row', gap: 2, justifyContent: 'center', minHeight: 44 },
  link: { color: theme.colors.primary, fontSize: 13, fontWeight: '700' },
  addExercise: {
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.xl,
    borderStyle: 'dashed',
    borderWidth: 1,
    flexDirection: 'row',
    gap: theme.spacing.sm,
    justifyContent: 'center',
    minHeight: 56,
  },
  addExerciseIcon: {
    alignItems: 'center',
    backgroundColor: theme.colors.primarySoft,
    borderRadius: theme.radii.full,
    height: 30,
    justifyContent: 'center',
    width: 30,
  },
  addExerciseText: { color: theme.colors.primary, fontSize: 15, fontWeight: '700' },
  cancel: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    minHeight: 48,
  },
  disabled: { opacity: 0.45 },
  nameInput: {
    backgroundColor: theme.colors.surfaceHigh,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    color: theme.colors.text,
    fontSize: 16,
    minHeight: 52,
    paddingHorizontal: 14,
  },
});
