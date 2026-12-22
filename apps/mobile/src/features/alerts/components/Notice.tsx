import { Trans, useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, View } from 'react-native';

import { Icon } from '@/components/ui';
import { Text } from '@/components/ui/Text';
import { typeFor } from '@/theme/hindi';
import { colors, radii, type } from '@/theme/tokens';

type NoticeProps = {
  /** Its text may have a part in <b>. */
  textKey: 'alerts.delay' | 'notify.offNotice' | 'notify.exactNotice';
  onPress?: () => void;
};

export function Notice({ textKey, onPress }: NoticeProps) {
  const { t } = useTranslation();
  const text = t(textKey);
  const content = (
    <>
      <Icon name="alert" size={24} color={colors.lateIcon} />
      <Text style={[typeFor(type.notice, text), styles.text]}>
        <Trans
          i18nKey={textKey}
          components={{ b: <Text style={typeFor(type.noticeStrong, text)} /> }}
        />
      </Text>
    </>
  );
  if (!onPress) return <View style={styles.notice}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.notice, pressed && styles.pressed]}
    >
      {content}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: {
    minHeight: 68,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 12,
    paddingLeft: 13,
    paddingRight: 14,
    borderWidth: 1,
    borderColor: colors.lateLine,
    borderRadius: radii.card,
    backgroundColor: colors.lateTint,
  },
  pressed: { opacity: 0.6 },
  text: { flex: 1, color: colors.lateText },
});
