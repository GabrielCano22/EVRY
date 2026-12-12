import { useEffect, useRef, useState, type RefObject } from 'react';
import { StyleSheet, Text, View, type GestureResponderEvent, type ScrollView } from 'react-native';
import { BottomSheet } from '@/src/ui/bottom-sheet';
import { PrimaryButton } from '@/src/ui/components';
import { AppIcon } from '@/src/ui/icon';
import { theme } from '@/src/ui/theme';

const ROW = 60;
const HOLD_MS = 300;
const EDGE = 52;
const actions = [
  { name: 'decrement', label: 'Adelantar una posición' },
  { name: 'increment', label: 'Atrasar una posición' },
];

type Drag = {
  index: number;
  startY: number;
  pageY: number;
  startOffset: number;
  startInViewport: number;
  active: boolean;
  move: number;
  indexTo: number;
};

function reorder(ids: string[], from: number, to: number) {
  if (from === to || to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  next.splice(to, 0, next.splice(from, 1)[0]!);
  return next;
}

export function ExerciseOrderSheet({ initialOrder, labelFor, saving, onClose, onSave }: {
  initialOrder: string[];
  labelFor: (id: string) => string;
  saving: boolean;
  onClose: () => void;
  onSave: (order: string[]) => void;
}) {
  const [order, setOrder] = useState(initialOrder);
  const [holding, setHolding] = useState(false);
  const [preview, setPreview] = useState<Pick<Drag, 'index' | 'indexTo' | 'move'>>();
  const scroll = useRef<NonNullable<Extract<Parameters<typeof ScrollView>[0]['ref'], RefObject<unknown>>['current']>>(null);
  const offset = useRef(0);
  const viewport = useRef(0);
  const drag = useRef<Drag | null>(null);
  const hold = useRef<ReturnType<typeof setTimeout> | null>(null);
  const auto = useRef<ReturnType<typeof setInterval> | null>(null);

  function stopTimers() {
    if (hold.current !== null) clearTimeout(hold.current);
    if (auto.current !== null) clearInterval(auto.current);
    hold.current = null;
    auto.current = null;
  }
  useEffect(() => stopTimers, []);

  function updatePreview(g: Drag) {
    const delta = g.pageY - g.startY + offset.current - g.startOffset;
    g.move = Math.max(-g.index * ROW, Math.min((order.length - 1 - g.index) * ROW, delta));
    g.indexTo = g.index + Math.round(g.move / ROW);
    setPreview({ index: g.index, indexTo: g.indexTo, move: g.move });
  }

  function begin(index: number, event: GestureResponderEvent) {
    if (saving) return;
    const { pageY, locationY } = event.nativeEvent;
    const g: Drag = {
      index, startY: pageY, pageY, startOffset: offset.current,
      startInViewport: index * ROW + locationY - offset.current,
      active: false, move: 0, indexTo: index,
    };
    stopTimers();
    drag.current = g;
    setHolding(true);
    hold.current = setTimeout(() => {
      if (drag.current !== g) return;
      g.active = true;
      updatePreview(g);
      auto.current = setInterval(() => {
        const height = viewport.current;
        if (!height) return;
        const y = g.startInViewport + g.pageY - g.startY;
        const speed = y < EDGE ? -Math.min(14, (EDGE - y) / 4)
          : y > height - EDGE ? Math.min(14, (y - height + EDGE) / 4) : 0;
        if (!speed) return;
        const next = Math.max(0, Math.min(Math.max(0, order.length * ROW - height), offset.current + speed));
        if (next === offset.current) return;
        offset.current = next;
        scroll.current?.scrollTo({ y: next, animated: false });
        updatePreview(g);
      }, 25);
    }, HOLD_MS);
  }

  function move(event: GestureResponderEvent) {
    const g = drag.current;
    if (!g) return;
    g.pageY = event.nativeEvent.pageY;
    if (g.active) updatePreview(g);
    else if (Math.abs(g.pageY - g.startY) > 10) end(false);
  }

  function end(commit: boolean) {
    const g = drag.current;
    stopTimers();
    drag.current = null;
    if (g?.active && commit) setOrder((current) => reorder(current, g.index, g.indexTo));
    setHolding(false);
    setPreview(undefined);
  }

  return (
    <BottomSheet
      visible
      title="Cambiar orden"
      subtitle="Mantén pulsado el agarrador y arrastra el ejercicio a donde lo quieras."
      onClose={onClose}
      contentScrollRef={scroll}
      scrollOptions={{
        scrollEnabled: !holding,
        scrollEventThrottle: 16,
        onScroll: (event) => {
          if (!drag.current?.active) offset.current = event.nativeEvent.contentOffset.y;
        },
        onLayout: (event) => { viewport.current = event.nativeEvent.layout.height; },
      }}
      footer={<PrimaryButton disabled={saving || holding || order.every((id, i) => id === initialOrder[i])} onPress={() => onSave(order)}>Guardar orden</PrimaryButton>}
    >
      <View>
        {order.map((id, index) => {
          const picked = preview?.index === index;
          const displacement = !preview ? 0 : picked ? preview.move
            : index > preview.index && index <= preview.indexTo ? -ROW
            : index < preview.index && index >= preview.indexTo ? ROW : 0;
          return (
            <View key={id} style={[styles.slot, { zIndex: picked ? 2 : 0, transform: [{ translateY: displacement }] }]}>
              <View style={[styles.row, picked && styles.picked]}>
                <Text numberOfLines={2} style={styles.label}>{labelFor(id)}</Text>
                <View
                  accessible
                  accessibilityActions={actions}
                  accessibilityLabel={`Reordenar ${labelFor(id)}`}
                  accessibilityRole="adjustable"
                  accessibilityValue={{ text: `${index + 1} de ${order.length}` }}
                  onAccessibilityAction={({ nativeEvent }) => {
                    if (holding || saving) return;
                    const delta = nativeEvent.actionName === 'decrement' ? -1 : nativeEvent.actionName === 'increment' ? 1 : 0;
                    if (delta) setOrder((current) => reorder(current, index, index + delta));
                  }}
                  onStartShouldSetResponder={() => !saving}
                  onResponderGrant={(event) => begin(index, event)}
                  onResponderMove={move}
                  onResponderRelease={() => end(true)}
                  onResponderTerminate={() => end(false)}
                  onResponderTerminationRequest={() => false}
                  style={styles.handle}
                  testID={`order-handle-${id}`}
                >
                  <AppIcon name="drag_handle" size={24} color={theme.colors.textMuted} />
                </View>
              </View>
            </View>
          );
        })}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  slot: { height: ROW, paddingBottom: 6 },
  row: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingLeft: 14,
    backgroundColor: theme.colors.surfaceHigh, borderRadius: theme.radii.lg,
    borderWidth: 1, borderColor: theme.colors.border },
  picked: { borderColor: theme.colors.text, elevation: 5 },
  label: { flex: 1, color: theme.colors.text, fontWeight: '600' },
  handle: { alignSelf: 'stretch', width: 54, alignItems: 'center', justifyContent: 'center' },
});
