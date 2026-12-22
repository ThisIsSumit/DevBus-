import { StyleSheet, View } from 'react-native';

import { Bone, Skeleton } from '@/components/ui/Skeleton';
import { radii, space } from '@/theme/tokens';

const STOPS = 4;

/** The live bus card while the bus is found: title, countdown, chips and the stops ahead. */
export function TripBones() {
  return (
    <Skeleton style={styles.content}>
      <View style={styles.titleRow}>
        <Bone width="66%" height={20} />
        <Bone width={70} height={26} />
      </View>
      <Bone width="30%" height={12} style={styles.label} />
      <Bone width={150} height={56} radius={radii.control} style={styles.countdown} />
      <View style={styles.chips}>
        <Bone width={104} height={30} />
        <Bone width={88} height={30} />
      </View>
      <View style={styles.timeline}>
        {Array.from({ length: STOPS }, (_, index) => (
          <View key={index} style={styles.stop}>
            <Bone width={14} height={14} />
            <Bone width="52%" height={13} style={styles.name} />
            <Bone width={42} height={13} />
          </View>
        ))}
      </View>
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  content: { paddingTop: space[5], paddingHorizontal: space[5] },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  label: { marginTop: 18 },
  countdown: { marginTop: 10 },
  chips: { flexDirection: 'row', gap: space[2], marginTop: space[3] },
  timeline: { gap: 22, marginTop: 24 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  name: { flex: 1 },
});
