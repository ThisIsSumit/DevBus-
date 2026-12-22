import { StyleSheet, View } from 'react-native';

import { Bone, BoneCard, Skeleton } from '@/components/ui/Skeleton';
import { radii, space } from '@/theme/tokens';

const CARDS = 4;

/** The routes list while it loads: route cards with a name, a line of stops and the next bus. */
export function RouteBones() {
  return (
    <Skeleton style={styles.list}>
      {Array.from({ length: CARDS }, (_, index) => (
        <BoneCard key={index} style={styles.card}>
          <View style={styles.top}>
            <Bone width="58%" height={17} />
            <Bone width={64} height={24} radius={radii.label} />
          </View>
          <Bone height={6} />
          <Bone width="48%" height={12} style={styles.next} />
        </BoneCard>
      ))}
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  list: { gap: 12, paddingHorizontal: space[4] },
  card: {
    minHeight: 104,
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 13,
    borderRadius: radii.banner,
  },
  top: {
    minHeight: 25,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  next: { marginTop: 12 },
});
