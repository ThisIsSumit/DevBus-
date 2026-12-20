import type { ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { PopIn } from '@/components/motion';
import { typeFor } from '@/theme/hindi';
import { colors, radii, space, type } from '@/theme/tokens';

type DialogCardProps = {
  title: string;
  /** Text; wrap part of it in <Text style={{ fontFamily: fonts.bold }}> to make it bold. */
  message?: ReactNode;
  /** Artwork above the title. */
  media?: ReactNode;
  /** Pills or other content below the message. */
  children?: ReactNode;
  /** Buttons, side by side. Give each `style={{ flex: 1 }}`. */
  actions: ReactNode;
};

type DialogProps = DialogCardProps & {
  visible: boolean;
  /** Called by the back button and by a tap outside the card. */
  onClose: () => void;
};

export function Dialog({ visible, onClose, ...card }: DialogProps) {
  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="none"
      onRequestClose={onClose}
    >
      <View style={styles.screen}>
        {/* Hidden from screen readers, which close with the back gesture or a button. */}
        <Pressable accessible={false} onPress={onClose} style={styles.scrim} />
        <PopIn style={styles.popIn}>
          <DialogCard {...card} />
        </PopIn>
      </View>
    </Modal>
  );
}

/** The card by itself, for a dialog with more on screen than the card. */
export function DialogCard({ title, message, media, children, actions }: DialogCardProps) {
  return (
    <View accessibilityViewIsModal style={styles.card}>
      {media}
      <View style={styles.text}>
        <Text accessibilityRole="header" style={[typeFor(type.headline, title), styles.title]}>
          {title}
        </Text>
        {message ? (
          <Text style={[typeFor(type.message, title), styles.message]}>{message}</Text>
        ) : null}
      </View>
      {children}
      <View style={styles.actions}>{actions}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: space[5] },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: colors.scrimStrong,
  },
  popIn: { width: '100%', maxWidth: 400 },
  card: {
    alignItems: 'center',
    gap: space[4],
    paddingHorizontal: 22,
    paddingTop: 36,
    paddingBottom: space[5],
    borderRadius: radii.dialog,
    backgroundColor: colors.paper,
  },
  text: { alignSelf: 'stretch', gap: 13 },
  title: { color: colors.ink, textAlign: 'center' },
  message: { color: colors.soft, textAlign: 'center' },
  actions: { alignSelf: 'stretch', flexDirection: 'row', gap: 10 },
});
