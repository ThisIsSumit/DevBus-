import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Bone, BoneCard, RowBones, Skeleton } from '@/components/ui/Skeleton';
import { colors, radii, space } from '@/theme/tokens';

const HEADER_TOP = 14;

/** Home before its stop is known: the search pill, the chips and the sheet with three buses. */
export function HomeBones({ peek }: { peek: number }) {
  const insets = useSafeAreaInsets();
  return (
    <Skeleton style={styles.screen}>
      <View style={[styles.header, { top: insets.top + HEADER_TOP }]}>
        <View style={styles.row}>
          <BoneCard style={styles.search}>
            <Bone width="55%" height={13} />
          </BoneCard>
          <Bone width={52} height={52} />
        </View>
        <View style={styles.chips}>
          <Bone width={92} height={36} />
          <Bone width={74} height={36} />
          <Bone width={86} height={36} />
        </View>
      </View>
      <View style={[styles.sheet, { height: peek }]}>
        <View style={styles.handle} />
        <View style={styles.heading}>
          <Bone width="62%" height={18} />
          <Bone width="38%" height={12} />
        </View>
        <View style={styles.rows}>
          <RowBones />
          <RowBones />
          <RowBones />
        </View>
      </View>
    </Skeleton>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapGround },
  header: { position: 'absolute', left: space[4], right: space[4] },
  row: { flexDirection: 'row', gap: 10 },
  search: {
    flex: 1,
    minHeight: 54,
    justifyContent: 'center',
    paddingHorizontal: 15,
    borderRadius: radii.pill,
  },
  chips: { flexDirection: 'row', gap: space[2], marginTop: 10 },
  sheet: {
    position: 'absolute',
    left: -1,
    right: -1,
    bottom: 0,
    paddingHorizontal: space[4] + 1,
    borderWidth: 1,
    borderBottomWidth: 0,
    borderColor: colors.line,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    backgroundColor: colors.paper,
  },
  handle: {
    alignSelf: 'center',
    width: 40,
    height: 5,
    marginTop: 11,
    marginBottom: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.control,
  },
  heading: { gap: 8, paddingHorizontal: space[1], paddingBottom: 12 },
  rows: { gap: 6 },
});
