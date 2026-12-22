import { StyleSheet, View } from 'react-native';

import { Bone, BoneCard, Skeleton } from '@/components/ui/Skeleton';
import { radii, space } from '@/theme/tokens';

const DAYS = 7;

/** The Me tab while it loads: the trip card, three numbers, the week and the badges heading. */
export function ImpactBones() {
  return (
    <Skeleton style={styles.summary}>
      <Bone height={195} radius={radii.hero} />
      <View style={styles.stats}>
        {[0, 1, 2].map((index) => (
          <BoneCard key={index} style={styles.tile}>
            <Bone width={36} height={22} radius={radii.label} />
            <Bone width="70%" height={11} />
          </BoneCard>
        ))}
      </View>
      <BoneCard style={styles.week}>
        <Bone width="40%" height={14} />
        <View style={styles.days}>
          {Array.from({ length: DAYS }, (_, index) => (
            <Bone key={index} width={22} height={22} />
          ))}
        </View>
      </BoneCard>
      <Bone width={90} height={15} style={styles.badges} />
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  summary: { marginTop: space[5] },
  stats: { flexDirection: 'row', gap: 10, marginVertical: 14 },
  tile: { flex: 1, minHeight: 74, justifyContent: 'center', gap: 8, paddingHorizontal: 12 },
  week: { gap: 12, paddingTop: 14, paddingBottom: 12, paddingHorizontal: 14 },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  badges: { marginTop: 14 },
});
