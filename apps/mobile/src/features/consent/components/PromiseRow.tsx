import { StyleSheet, View } from 'react-native';

import { IconTile, type IconName } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, type } from '@/theme/tokens';

type PromiseRowProps = { icon: IconName; title: string; detail: string };

export function PromiseRow({ icon, title, detail }: PromiseRowProps) {
  return (
    <View accessible style={styles.row}>
      <IconTile icon={icon} size={40} iconSize={20} radius={12} />
      <View style={styles.text}>
        <Text style={[typeFor(type.promise, title), styles.title]}>{title}</Text>
        <Text style={[typeFor(type.promiseDetail, detail), styles.detail]}>{detail}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  text: { flex: 1 },
  title: { color: colors.ink },
  detail: { color: colors.muted },
});
