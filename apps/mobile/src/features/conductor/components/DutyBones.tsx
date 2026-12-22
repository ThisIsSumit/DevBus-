import { StyleSheet, View } from 'react-native';

import { Bone, BoneCard, RowBones, Skeleton } from '@/components/ui/Skeleton';
import { radii } from '@/theme/tokens';

const TRIPS = 3;

/** Today's numbers and trips while they load. */
export function DutyBones() {
  return (
    <Skeleton>
      <View style={styles.tiles}>
        {[0, 1].map((index) => (
          <BoneCard key={index} style={styles.tile}>
            <Bone width={48} height={26} radius={radii.label} />
            <Bone width="60%" height={11} />
          </BoneCard>
        ))}
      </View>
      <Bone width={110} height={12} style={styles.heading} />
      <View style={styles.trips}>
        {Array.from({ length: TRIPS }, (_, index) => (
          <RowBones key={index} />
        ))}
      </View>
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: 10, marginTop: 14 },
  tile: { flex: 1, minHeight: 95, justifyContent: 'center', gap: 10, padding: 14 },
  heading: { marginTop: 21, marginBottom: 15 },
  trips: { gap: 14 },
});
