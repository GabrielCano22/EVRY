import { createContext, useContext, useState, type PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BottomSheet } from '../ui/bottom-sheet';
import { PrimaryButton, textStyles } from '../ui/components';
import { AppIcon } from '../ui/icon';
import { theme } from '../ui/theme';

export type NumericEditor = {
  label: string;
  initial: string;
  mode: 'clock' | 'integer' | 'decimal';
  preview?: (raw: string) => string;
  valid: (raw: string) => boolean;
  save: (raw: string) => void;
  closed: () => void;
};
type Draft = { target: NumericEditor; raw: string; replaceOnType: boolean };
const Keypad = createContext<((target: NumericEditor) => void) | null>(null);
const rows = [['1', '2', '3'], ['4', '5', '6'], ['7', '8', '9'], [',', '0', 'delete']] as const;

export function useSetKeypad() {
  return useContext(Keypad);
}

export function SetKeypadProvider({ children }: PropsWithChildren) {
  const [draft, setDraft] = useState<Draft | null>(null);
  function handleKey(key: string) {
    setDraft((current) => {
      if (!current) return current;
      const { target } = current;
      if (key === 'delete') return { ...current, raw: current.raw.slice(0, -1), replaceOnType: false };
      let raw = current.replaceOnType ? '' : current.raw;
      if (key === ',') {
        if (target.mode !== 'decimal' || /[,.]/.test(raw)) return current;
        raw += raw ? ',' : '0,';
      } else if (raw.length < (target.mode === 'clock' ? 6 : 8)) raw += key;
      return { ...current, raw, replaceOnType: false };
    });
  }
  function close(save: boolean) {
    if (!draft || (save && !draft.target.valid(draft.raw))) return;
    setDraft(null);
    if (save && draft.raw !== draft.target.initial) draft.target.save(draft.raw);
    draft.target.closed();
  }
  const valid = draft ? draft.target.valid(draft.raw) : false;
  return (
    <Keypad.Provider value={(target) => setDraft((current) => current?.target.label === target.label ? current : ({
      target, raw: target.initial, replaceOnType: true,
    }))}>
      {children}
      {draft ? <BottomSheet visible title={draft.target.label} onClose={() => close(false)}
        footer={<PrimaryButton onPress={() => close(true)} disabled={!valid}>Listo</PrimaryButton>}>
        <View style={styles.preview}>
          <Text accessibilityLiveRegion="polite" style={styles.value}>{draft.target.preview?.(draft.raw) ?? (draft.raw || '—')}</Text>
          <Pressable accessibilityLabel="Borrar todo" accessibilityRole="button"
            onPress={() => setDraft((current) => current ? { ...current, raw: '', replaceOnType: false } : current)}
            style={styles.clear}><Text style={textStyles.muted}>Borrar todo</Text></Pressable>
        </View>
        {!valid ? <Text accessibilityRole="alert" style={textStyles.error}>
          {draft.target.mode === 'clock' ? 'Revisa los minutos y segundos. El máximo es 24:00:00.' : 'Ese valor está fuera del rango permitido.'}
        </Text> : null}
        <View style={styles.pad}>
          {rows.map((row) => <View key={row[0]} style={styles.row}>
            {row.map((key) => {
              const disabled = key === ',' && draft.target.mode !== 'decimal';
              return <Pressable key={key} accessibilityLabel={key === 'delete' ? 'Borrar un dígito' : key === ',' ? 'Separador decimal' : 'Tecla ' + key}
                accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
                onPress={() => handleKey(key)} style={({ pressed }) => [styles.key, pressed && styles.pressed, disabled && styles.disabled]}>
                {key === 'delete' ? <AppIcon color={theme.colors.text} name="backspace" size={22} /> : <Text style={styles.keyText}>{key}</Text>}
              </Pressable>;
            })}
          </View>)}
        </View>
      </BottomSheet> : null}
    </Keypad.Provider>
  );
}

const styles = StyleSheet.create({
  preview: { alignItems: 'center', flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  value: { flex: 1, color: theme.colors.text, fontSize: 30, fontWeight: '700', fontVariant: ['tabular-nums'] },
  clear: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 },
  pad: { gap: 6 },
  row: { flexDirection: 'row', gap: 6 },
  key: { flex: 1, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 10, backgroundColor: theme.colors.surfaceHigh },
  keyText: { color: theme.colors.text, fontWeight: '700', fontSize: 21 },
  pressed: { backgroundColor: theme.colors.surfaceHighest },
  disabled: { opacity: 0.25 },
});
