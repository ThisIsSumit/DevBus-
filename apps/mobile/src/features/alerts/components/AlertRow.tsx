import { StyleSheet, View } from 'react-native';

import { Switch } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

import { shortClock } from '../repeating';

type AlertRowProps = {
  /** "17:45". The row shows "5:45", as in the design; screen readers say it in full. */
  clock: string;
  days: string;
  title: string;
  detail: string;
  enabled: boolean;
  onChange: (enabled: boolean) => void;
};

export function AlertRow({ clock, days, title, detail, enabled, onChange }: AlertRowProps) {
  return (
    <View style={styles.row}>
      <View style={styles.when}>
        <Text style={styles.clock}>{shortClock(clock)}</Text>
        <Text style={[typeFor(type.time, days), styles.days]}>{days}</Text>
      </View>
      <View style={styles.text}>
        <Text style={[typeFor(type.item, title), styles.title]}>{title}</Text>
        <Text style={[typeFor(type.meta, detail), styles.detail]}>{detail}</Text>
      </View>
      <Switch
        value={enabled}
        onValueChange={onChange}
        accessibilityLabel={`${title}. ${clock}, ${days}. ${detail}`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: 76,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingLeft: 13,
    paddingRight: 14,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
  },
  when: { minWidth: 46, maxWidth: 84, alignItems: 'center', marginRight: 11 },
  clock: { ...type.alertTime, color: colors.ink },
  days: { marginTop: 4.4, marginBottom: 1, color: colors.muted, textAlign: 'center' },
  text: { flex: 1, marginRight: 10, paddingTop: 3 },
  title: { marginBottom: -0.7, color: colors.ink },
  detail: { color: colors.muted },
});
