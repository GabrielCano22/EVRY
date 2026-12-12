import { useSyncExternalStore } from 'react';
import type { WorkoutClock } from './workout-clock';
import { StyleSheet, Text, View } from 'react-native';
import { theme } from '../ui/theme';
import { formatDuration } from './format-rest';

export function WorkoutElapsed({ clock }: { clock: WorkoutClock }) {
  return formatDuration(useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getSnapshot));
}

function LiveDuration({ clock }: { clock: WorkoutClock }) {
  const elapsed = useSyncExternalStore(clock.subscribe, clock.getSnapshot, clock.getSnapshot);
  return <Metric accent label="Duración" value={formatDuration(elapsed)} />;
}

export function WorkoutMetrics({ durationMs = 0, clock, volumeKg, completedSets, hideDuration = false }: {
  durationMs?: number;
  clock?: WorkoutClock;
  volumeKg: number;
  completedSets: number;
  hideDuration?: boolean;
}) {
  const volume = volumeKg.toLocaleString('es-CO', { maximumFractionDigits: 1 }) + ' kg';
  return (
    <View style={styles.strip}>
      {hideDuration ? null : clock ? <LiveDuration clock={clock} /> : <Metric accent label="Duración" value={formatDuration(durationMs)} />}
      <Metric label="Volumen" value={volume} />
      <Metric label="Series" value={String(completedSets)} />
    </View>
  );
}

function Metric({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.label}>{label}</Text>
      <Text numberOfLines={2} style={[styles.value, accent && styles.accent]}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  strip: {
    borderBottomColor: theme.colors.border,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: theme.spacing.md,
    paddingBottom: theme.spacing.md,
    paddingTop: theme.spacing.sm,
  },
  metric: { flex: 1, gap: 4, minWidth: 0 },
  label: { color: theme.colors.textMuted, fontSize: 12, fontWeight: '600' },
  value: { color: theme.colors.text, fontSize: 18, fontVariant: ['tabular-nums'], fontWeight: '700' },
  accent: { color: theme.colors.primary },
});
