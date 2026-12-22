import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { PopIn, PulseRing } from '@/components/motion';
import { Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

import { SCENE, type SceneProps } from './scene';

const CIRCLE = 200;
/** PulseRing grows to 2.6 times its size, so this ends at the circle's edge. */
const PULSE = CIRCLE / 2.6;

const AVATARS_AT = 300;
const AVATAR_STEP = 200;

/** Positions are of the 44 pt avatar's top left corner, border included. */
const riders = [
  { initials: 'AR', color: colors.avatarBrown, left: 40, top: 70 },
  { initials: 'MK', color: colors.sky, left: 250, top: 50 },
  { initials: 'PN', color: colors.avatarPurple, left: 22, top: 210 },
  { initials: 'RD', color: colors.avatarSlate, left: 262, top: 220 },
];

const PILL_AT = AVATARS_AT + riders.length * AVATAR_STEP + 100;

export function ShareScene({ playing }: SceneProps) {
  const { t } = useTranslation();
  const helped = t('onboarding.scene.helped', { n: 14 });
  return (
    <View style={SCENE}>
      <View style={styles.circle}>
        <View style={styles.innerCircle} />
        {playing ? <PulseRing color={colors.saffron} size={PULSE} style={styles.pulse} /> : null}
        <View style={styles.bus}>
          <Icon name="bus" size={40} color={colors.ink} />
        </View>
      </View>
      {playing ? (
        <>
          {riders.map(({ initials, color, left, top }, index) => (
            <PopIn
              key={initials}
              delay={AVATARS_AT + index * AVATAR_STEP}
              style={[styles.avatar, { left, top, backgroundColor: color }]}
            >
              <Text style={styles.initials}>{initials}</Text>
            </PopIn>
          ))}
          <PopIn delay={PILL_AT} style={styles.pill}>
            <Text style={[typeFor(type.link, helped), styles.pillText]}>{helped}</Text>
          </PopIn>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  circle: {
    position: 'absolute',
    left: 60,
    top: 50,
    width: CIRCLE,
    height: CIRCLE,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.pill,
    backgroundColor: colors.mintDeep,
  },
  innerCircle: {
    position: 'absolute',
    width: 150,
    height: 150,
    borderRadius: radii.pill,
    backgroundColor: colors.mint,
  },
  pulse: { position: 'absolute' },
  bus: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 5,
    borderColor: colors.surface,
    borderRadius: radii.pill,
    backgroundColor: colors.saffron,
  },
  avatar: {
    position: 'absolute',
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.paper,
    borderRadius: radii.pill,
  },
  initials: { ...type.avatar, color: colors.surface },
  pill: {
    position: 'absolute',
    left: 92,
    top: 262,
    minHeight: 34,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: radii.pill,
    backgroundColor: colors.pine,
  },
  pillText: { color: colors.surface },
});
