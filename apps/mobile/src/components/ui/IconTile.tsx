import { StyleSheet, View, type ViewStyle } from 'react-native';

import { colors, radii } from '@/theme/tokens';

import { Icon, type IconName } from './Icon';

const tones = {
  mint: { color: colors.pine, style: { backgroundColor: colors.mint } },
  /** A live bus. */
  live: { color: colors.ink, style: { backgroundColor: colors.saffron } },
  lowConfidence: {
    color: colors.liveText,
    style: {
      backgroundColor: colors.liveTint,
      borderWidth: 2,
      borderStyle: 'dashed',
      borderColor: colors.liveBorder,
    },
  },
  sand: { color: colors.liveText, style: { backgroundColor: colors.sand } },
  surface: { color: colors.muted, style: { backgroundColor: colors.surface } },
} as const satisfies Record<string, { color: string; style: ViewStyle }>;

export type IconTileTone = keyof typeof tones;

type IconTileProps = {
  icon: IconName;
  tone?: IconTileTone;
  size?: number;
  iconSize?: number;
  radius?: number;
};

export function IconTile({
  icon,
  tone = 'mint',
  size = 42,
  // The dashed border takes 2 pt on each side.
  iconSize = (tone === 'lowConfidence' ? size - 4 : size) * 0.48,
  radius = radii.tile,
}: IconTileProps) {
  const { color, style } = tones[tone];
  return (
    <View style={[styles.tile, { width: size, height: size, borderRadius: radius }, style]}>
      <Icon name={icon} color={color} size={iconSize} />
    </View>
  );
}

const styles = StyleSheet.create({
  tile: { alignItems: 'center', justifyContent: 'center' },
});
