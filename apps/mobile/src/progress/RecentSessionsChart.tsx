import { useState } from 'react';
import type { components } from '@evry/api-client';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Card, textStyles } from '../ui/components';
import { theme } from '../ui/theme';

type Session = components['schemas']['RecentWorkoutSummary'];
type Metric = 'volume' | 'duration' | 'sets';
const sessionDate = new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'short', year: 'numeric' });

const metrics: { key: Metric; label: string }[] = [
  { key: 'volume', label: 'Volumen' },
  { key: 'duration', label: 'Duración' },
  { key: 'sets', label: 'Series' },
];

function measure(session: Session, metric: Metric) {
  if (metric === 'duration') return (Date.parse(session.endedAt) - Date.parse(session.startedAt)) / 60_000;
  return metric === 'volume' ? session.volumeKg : session.setCount;
}

export function RecentSessionsChart({ sessions }: { sessions: readonly Session[] }) {
  const [metric, setMetric] = useState<Metric>('volume');
  const data = [...sessions]
    .filter((session) => Number.isFinite(Date.parse(session.endedAt)))
    .sort((a, b) => Date.parse(b.endedAt) - Date.parse(a.endedAt))
    .slice(0, 7)
    .map((session) => ({ session, value: measure(session, metric) }))
    .filter(({ value }) => Number.isFinite(value) && value >= 0);
  const maximum = Math.max(1, ...data.map(({ value }) => value));
  const format = (value: number) => {
    const formatted = value.toLocaleString('es-CO', { maximumFractionDigits: metric === 'sets' ? 0 : 1 });
    return `${formatted} ${metric === 'volume' ? 'kg' : metric === 'duration' ? 'min' : value === 1 ? 'serie' : 'series'}`;
  };

  return <Card style={styles.card}>
    <Text accessibilityRole="header" style={textStyles.heading}>Entrenamientos recientes</Text>
    {sessions.length === 0 ? <Text style={textStyles.muted}>No hay sesiones registradas en este periodo.</Text> : <>
      <View accessibilityLabel="Métrica del gráfico" accessibilityRole="tablist" style={styles.tabs}>
        {metrics.map((item) => <Pressable
          key={item.key}
          accessibilityRole="tab"
          accessibilityState={{ selected: metric === item.key }}
          onPress={() => setMetric(item.key)}
          style={[styles.tab, metric === item.key && styles.active]}
        >
          <Text style={metric === item.key ? styles.activeLabel : styles.label}>{item.label}</Text>
        </Pressable>)}
      </View>
      {data.length === 0 ? <Text style={textStyles.muted}>No hay datos para esta métrica.</Text> : data.map(({ session, value }) =>
        <View key={session.id} accessible accessibilityLabel={`${session.name}, ${sessionDate.format(new Date(session.endedAt))}: ${format(value)}`} style={styles.row}>
          <View style={styles.rowLabels}>
            <View style={styles.rowIdentity}>
              <Text style={styles.label}>{session.name}</Text>
              <Text style={styles.date}>{sessionDate.format(new Date(session.endedAt))}</Text>
            </View>
            <Text style={styles.value}>{format(value)}</Text>
          </View>
          <View style={styles.track}><View style={[styles.fill, { width: `${value / maximum * 100}%` }]} /></View>
        </View>)}
    </>}
  </Card>;
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tab: { backgroundColor: theme.colors.surfaceHigh, borderRadius: theme.radii.full, justifyContent: 'center', minHeight: 40, paddingHorizontal: 12 },
  active: { backgroundColor: theme.colors.primary },
  activeLabel: { color: theme.colors.onPrimary, fontSize: 13, fontWeight: '700' },
  row: { gap: 4 },
  rowLabels: { alignItems: 'baseline', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', columnGap: 10 },
  rowIdentity: { flexShrink: 1, gap: 1 },
  date: { color: theme.colors.textMuted, fontSize: 12 },
  label: { color: theme.colors.textMuted, fontSize: 13, fontWeight: '700' },
  value: { color: theme.colors.text, fontSize: 13, fontVariant: ['tabular-nums'], fontWeight: '700' },
  track: { backgroundColor: theme.colors.surfaceHigh, borderRadius: 4, height: 6, overflow: 'hidden' },
  fill: { backgroundColor: theme.colors.primary, height: '100%' },
});
