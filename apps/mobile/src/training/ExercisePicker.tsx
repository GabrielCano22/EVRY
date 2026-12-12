import { Fragment, useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import type { MobileSession } from '../api/client';
import { loadExercises, type Exercise } from '../catalog/catalog';
import { OFFLINE_CATALOG_STATUS } from '../catalog/offline-catalog';
import { loadUiPreference } from '../db/database';
import { DeferredExercisePreview } from '../catalog/DeferredExercisePreview';
import { EQUIPMENT_OPTIONS, equipmentLabel } from '../catalog/equipment-labels';
import { MUSCLE_GROUP_OPTIONS, muscleGroupLabel } from '../catalog/muscle-labels';
import { BottomSheet } from '../ui/bottom-sheet';
import { AppIcon } from '../ui/icon';
import { PrimaryButton, textStyles } from '../ui/components';
import { theme } from '../ui/theme';

const DISPLAY_SLICE_SIZE = 6;
const LAST_SLICE = Number.MAX_SAFE_INTEGER;

type PickerLocation = {
  search: string;
  page: number;
  slice: number;
  muscleGroup: Exercise['muscleGroup'] | null;
  equipment: Exercise['equipment'] | null;
};

type PickerActions = {
  purpose?: 'replace';
  session: MobileSession;
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
  onOpenOfflineCatalog?: () => void;
};

const INITIAL_LOCATION: PickerLocation = { search: '', page: 1, slice: 0, muscleGroup: null, equipment: null };
const CLOSED_CACHE_GRACE_MS = 15_000;

/** Keep search and position, but release the result observer and native content on close. */
export function ExercisePicker({ visible, ...actions }: PickerActions & { visible: boolean }) {
  const [location, setLocation] = useState(INITIAL_LOCATION);
  return visible ? <OpenExercisePicker {...actions} location={location} setLocation={setLocation} /> : null;
}

function OpenExercisePicker({ session, onPick, onClose, onOpenOfflineCatalog, purpose, location, setLocation }: PickerActions & {
  location: PickerLocation;
  setLocation: Dispatch<SetStateAction<PickerLocation>>;
}) {
  const { search, page, slice, muscleGroup, equipment } = location;
  const contentScrollRef = useRef<{ scrollTo: (options: { y: number; animated: boolean }) => void }>(null);
  const [preview, setPreview] = useState<Exercise | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [packMissing, setPackMissing] = useState(false);
  const canOpenOfflineCatalog = Boolean(onOpenOfflineCatalog);
  useEffect(() => {
    if (!canOpenOfflineCatalog) return;
    let current = true;
    void Promise.resolve().then(() => loadUiPreference(session, OFFLINE_CATALOG_STATUS)).then((raw) => {
      if (!current) return;
      const packed = raw ? JSON.parse(raw) as { exercises?: number; missing?: number } : null;
      setPackMissing(!packed?.exercises || packed.missing !== 0);
    }).catch(() => { if (current) setPackMissing(true); });
    return () => { current = false; };
  }, [canOpenOfflineCatalog, session]);
  const patchLocation = (patch: Partial<PickerLocation>) => setLocation((current) => ({ ...current, ...patch }));
  const query = useQuery({
    queryKey: [
      'exercise-picker', session.userId, session.version, search.trim(), page,
      muscleGroup, equipment,
    ],
    gcTime: CLOSED_CACHE_GRACE_MS,
    networkMode: 'always',
    queryFn: ({ signal }) => loadExercises(session, {
      search,
      page,
      signal,
      ...(muscleGroup ? { muscleGroup } : {}),
      ...(equipment ? { equipment } : {}),
    }),
  });
  const resetPosition = (patch: Partial<PickerLocation>) => { patchLocation({ ...patch, page: 1, slice: 0 }); setPreview(null); };
  const changeSearch = (search: string) => resetPosition({ search });
  const changeMuscle = (value: Exercise['muscleGroup'] | null) => resetPosition({ muscleGroup: muscleGroup === value ? null : value });
  const changeEquipment = (value: Exercise['equipment'] | null) => resetPosition({ equipment: equipment === value ? null : value });
  const hasFilters = muscleGroup !== null || equipment !== null;
  // The API and offline cache still share their 30-result page. Cut only the
  // number of simultaneous native rows; local paging performs no new request.
  const data = query.isSuccess ? query.data : undefined;
  const lastSlice = Math.max(0, Math.ceil((data?.items.length ?? 0) / DISPLAY_SLICE_SIZE) - 1);
  const currentSlice = Math.min(slice, lastSlice);
  const firstIndex = currentSlice * DISPLAY_SLICE_SIZE;
  const rows = data?.items.slice(firstIndex, firstIndex + DISPLAY_SLICE_SIZE) ?? [];
  const offset = (page - 1) * (data?.limit ?? 0);
  const moreLocal = currentSlice < lastSlice;
  const canNext = moreLocal || (!query.isFetching && page < 10000 && !!data?.hasMore);
  const canPrevious = currentSlice > 0 || (!query.isFetching && page > 1);

  function next() {
    if (!canNext) return;
    contentScrollRef.current?.scrollTo({ y: 0, animated: false });
    setPreview(null);
    if (moreLocal) patchLocation({ slice: currentSlice + 1 });
    else patchLocation({ page: page + 1, slice: 0 });
  }

  function previous() {
    if (!canPrevious) return;
    contentScrollRef.current?.scrollTo({ y: 0, animated: false });
    setPreview(null);
    if (currentSlice > 0) patchLocation({ slice: currentSlice - 1 });
    else patchLocation({ page: page - 1, slice: LAST_SLICE });
  }

  return (
    <BottomSheet
      contentScrollRef={(instance) => { contentScrollRef.current = instance; }}
      footer={<View style={styles.navigation}>
        {data && rows.length > 0 ? <Text accessibilityLiveRegion="polite" style={textStyles.muted}>
          {offset + firstIndex + 1}–{offset + firstIndex + rows.length} de {data.total} resultados
        </Text> : null}
        <View style={styles.navigationButtons}>
          <PrimaryButton compact accessibilityLabel="Resultados anteriores" disabled={!canPrevious} onPress={previous} variant="secondary">
            Anterior
          </PrimaryButton>
          <PrimaryButton compact accessibilityLabel="Siguientes resultados" disabled={!canNext} onPress={next} variant="secondary">
            Siguiente
          </PrimaryButton>
        </View>
      </View>}
      onClose={onClose}
      subtitle={purpose === 'replace' ? 'Escoge el ejercicio que ocupará su lugar.' : 'Busca en el catálogo y añade el ejercicio a la sesión.'}
      title={purpose === 'replace' ? 'Cambiar ejercicio' : 'Agregar ejercicio'}
      visible
    >
      <View style={styles.searchRow}>
        <AppIcon color={theme.colors.textDim} name="search" size={19} />
        <TextInput
          accessibilityLabel="Buscar ejercicio"
          autoCapitalize="none"
          maxLength={80}
          onChangeText={changeSearch}
          placeholder="Buscar por nombre, equipo o músculo"
          placeholderTextColor={theme.colors.textDim}
          style={styles.input}
          value={search}
        />
      </View>

      <Pressable
        accessibilityLabel={filtersOpen ? 'Ocultar filtros' : 'Mostrar filtros'}
        accessibilityRole="button"
        accessibilityState={{ expanded: filtersOpen }}
        onPress={() => setFiltersOpen((value) => !value)}
        style={styles.filtersButton}
      >
        <Text style={styles.filtersButtonText}>{filtersOpen ? 'Ocultar filtros' : 'Filtros'}</Text>
        <Text accessible={false} importantForAccessibility="no" style={styles.filtersButtonText}>{filtersOpen ? '−' : '+'}</Text>
      </Pressable>

      {filtersOpen ? <>
      <View style={styles.filterBlock}>
        <Text style={styles.filterLabel}>Músculo</Text>
        <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false}>
          {MUSCLE_GROUP_OPTIONS.map((group) => {
            const selected = muscleGroup === group;
            return <Pressable
              accessibilityLabel={`Filtrar por ${muscleGroupLabel(group)}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={group}
              onPress={() => changeMuscle(group)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={selected ? styles.chipTextSelected : styles.chipText}>{muscleGroupLabel(group)}</Text>
            </Pressable>;
          })}
        </ScrollView>
      </View>

      <View style={styles.filterBlock}>
        <Text style={styles.filterLabel}>Equipo</Text>
        <ScrollView horizontal contentContainerStyle={styles.chips} showsHorizontalScrollIndicator={false}>
          {EQUIPMENT_OPTIONS.map((option) => {
            const selected = equipment === option;
            return <Pressable
              accessibilityLabel={`Filtrar por ${equipmentLabel(option)}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={option}
              onPress={() => changeEquipment(option)}
              style={[styles.chip, selected && styles.chipSelected]}
            >
              <Text style={selected ? styles.chipTextSelected : styles.chipText}>{equipmentLabel(option)}</Text>
            </Pressable>;
          })}
        </ScrollView>
      </View>

      </> : null}

      {hasFilters ? <View style={styles.filterSummary}>
        <Text style={textStyles.muted}>
          {[muscleGroup ? muscleGroupLabel(muscleGroup) : null, equipment ? equipmentLabel(equipment) : null].filter(Boolean).join(' · ')}
        </Text>
        <Pressable accessibilityLabel="Quitar filtros del catálogo" accessibilityRole="button" onPress={() => {
          resetPosition({ muscleGroup: null, equipment: null });
        }} style={styles.clearFilters}>
          <Text style={styles.clearFiltersText}>Quitar filtros</Text>
        </Pressable>
      </View> : null}

      {query.isFetching ? <Text style={textStyles.muted}>Buscando…</Text> : null}
      {query.isError ? <View style={styles.message}>
        <Text accessibilityRole="alert" style={textStyles.error}>{query.error.message}</Text>
        <PrimaryButton onPress={() => void query.refetch()} variant="secondary">Reintentar búsqueda</PrimaryButton>
      </View> : null}
      {query.data?.notice ? <Text style={textStyles.muted}>{query.data.notice}</Text> : null}
      {packMissing && onOpenOfflineCatalog ? <Pressable accessibilityRole="button" onPress={onOpenOfflineCatalog} style={styles.offlineLink}>
        <Text style={styles.offlineLinkText}>Catálogo sin conexión</Text>
      </Pressable> : null}
      {query.isSuccess && query.data.items.length === 0 ? <Text style={textStyles.muted}>
        {query.data.source === 'cache' ? 'No hay coincidencias en la copia local.' : 'No hay ejercicios que coincidan.'}
      </Text> : null}
      {query.isSuccess ? <View accessibilityRole="list" style={styles.list}>
        {rows.map((exercise) => (
          <Fragment key={exercise.id}>
          <View style={styles.row}>
            <Pressable
              accessibilityLabel={(purpose === 'replace' ? 'Elegir ' : 'Agregar ') + exercise.name}
              accessibilityRole="button"
              onPress={() => {
                onPick(exercise);
                resetPosition({ search: '' });
              }}
              style={({ pressed }) => [styles.rowMain, pressed && styles.pressed]}
            >
              <View style={styles.copy}>
                <Text style={styles.name}>{exercise.name}</Text>
                <Text style={textStyles.muted}>{muscleGroupLabel(exercise.muscleGroup)} · {equipmentLabel(exercise.equipment)}</Text>
              </View>
              <Text style={styles.plus}>{purpose === 'replace' ? '✓' : '+'}</Text>
            </Pressable>
            <Pressable
              accessibilityLabel={`Ver ${exercise.name}`}
              accessibilityRole="button"
              onPress={() => setPreview((current) => (current?.id === exercise.id ? null : exercise))}
              style={styles.previewButton}
            >
              <Text style={styles.previewText}>Ver</Text>
            </Pressable>
          </View>
          {preview?.id === exercise.id ? <DeferredExercisePreview
            exercise={preview}
            onClose={() => setPreview(null)}
            session={session}
          /> : null}
          </Fragment>
        ))}
      </View> : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  offlineLink: { alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' },
  offlineLinkText: { color: theme.colors.primary, fontSize: 13, fontWeight: '600' },
  searchRow: {
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceHigh,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.lg,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: theme.spacing.sm,
    paddingHorizontal: 14,
  },
  input: { color: theme.colors.text, flex: 1, fontSize: 15, minHeight: 48, paddingVertical: 10 },
  filtersButton: {
    alignItems: 'center',
    borderBottomColor: theme.colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    justifyContent: 'space-between',
    minHeight: 44,
    paddingHorizontal: 8,
  },
  filtersButtonText: { color: theme.colors.primary, fontSize: 14, fontWeight: '700' },
  filterBlock: { gap: 6 },
  filterLabel: {
    color: theme.colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  chips: { gap: 6, paddingVertical: 2 },
  chip: {
    alignItems: 'center',
    backgroundColor: theme.colors.surfaceHigh,
    borderColor: theme.colors.border,
    borderRadius: theme.radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    minHeight: 34,
    paddingHorizontal: 12,
  },
  chipSelected: { backgroundColor: theme.colors.primary, borderColor: theme.colors.primary },
  chipText: { color: theme.colors.textMuted, fontSize: 12, fontWeight: '700' },
  chipTextSelected: { color: theme.colors.onPrimary, fontSize: 12, fontWeight: '800' },
  filterSummary: { alignItems: 'center', flexDirection: 'row', gap: theme.spacing.sm, justifyContent: 'space-between' },
  clearFilters: { minHeight: 34, justifyContent: 'center', paddingHorizontal: 6 },
  clearFiltersText: { color: theme.colors.primary, fontSize: 12, fontWeight: '700' },
  navigation: { alignItems: 'center', gap: 6 },
  navigationButtons: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8 },
  list: { gap: 2 },
  row: {
    alignItems: 'center',
    borderBottomColor: theme.colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 2,
    paddingRight: 6,
  },
  rowMain: {
    alignItems: 'center',
    flex: 1,
    flexDirection: 'row',
    gap: theme.spacing.gutter,
    minHeight: 60,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  pressed: { opacity: 0.82 },
  copy: { flex: 1, gap: 2 },
  name: { color: theme.colors.text, fontSize: 15, fontWeight: '600' },
  plus: { color: theme.colors.primary, fontSize: 22, fontWeight: '700', minWidth: 20, textAlign: 'center' },
  previewButton: { alignItems: 'center', minHeight: 44, justifyContent: 'center', minWidth: 44, paddingHorizontal: 4 },
  previewText: { color: theme.colors.textMuted, fontSize: 13, fontWeight: '700' },
  message: { gap: 8 },
});
