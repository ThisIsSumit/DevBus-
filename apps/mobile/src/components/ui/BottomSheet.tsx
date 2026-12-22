import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from '@gorhom/bottom-sheet';
import {
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ReactNode,
  type Ref,
} from 'react';
import { useTranslation } from 'react-i18next';
import { BackHandler, StyleSheet, View, type HostInstance } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { typeFor } from '@/theme/hindi';
import { springs } from '@/theme/motion';
import { colors, radii, space, type } from '@/theme/tokens';

import { IconButton } from './IconButton';
import { useFocusWhenShown, useSheetOpen } from './ScreenReaderLayer';
import { Text } from './Text';

/** Done once off the screen: there the spring would go on swinging for a second, unseen. */
const CLOSING = { ...springs.sheet, overshootClamping: true };

export type BottomSheetHandle = { open: () => void; close: () => void };

type BottomSheetProps = {
  ref: Ref<BottomSheetHandle>;
  /** With a title, the sheet also gets a close button. */
  title?: string;
  subtitle?: string;
  /** For a subtitle of two lines, which the design sets closer together. */
  longSubtitle?: boolean;
  /** 30 for modal sheets, 28 to match the Home sheet. */
  radius?: typeof radii.sheetModal | typeof radii.sheet;
  onClose?: () => void;
  children: ReactNode;
};

/**
 * Sizes itself to its content. Needs GestureHandlerRootView and BottomSheetModalProvider
 * above it.
 */
export function BottomSheet({
  ref,
  title,
  subtitle,
  longSubtitle = false,
  radius = radii.sheetModal,
  onClose,
  children,
}: BottomSheetProps) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const sheet = useRef<BottomSheetModal>(null);
  const [isOpen, setIsOpen] = useState(false);
  const titleRef = useRef<HostInstance>(null);
  // A screen reader starts at the title and stays in the sheet: title, subtitle, close, content.
  useSheetOpen(isOpen);
  useFocusWhenShown(titleRef, isOpen);

  const closing = useRef(false);
  const openAgain = useRef(false);
  const close = useCallback(() => sheet.current?.dismiss(CLOSING), []);

  useImperativeHandle(ref, () => ({
    open: () => {
      // The library ignores this while the sheet is on its way out.
      if (closing.current) openAgain.current = true;
      else sheet.current?.present();
    },
    close,
  }));

  // The library leaves Android's back button to the app.
  useEffect(() => {
    if (!isOpen) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      close();
      return true;
    });
    return () => subscription.remove();
  }, [close, isOpen]);

  return (
    <BottomSheetModal
      ref={sheet}
      animationConfigs={springs.sheet}
      backdropComponent={Backdrop}
      onAnimate={(_, toIndex) => {
        closing.current = toIndex < 0;
      }}
      backgroundStyle={{
        backgroundColor: colors.paper,
        borderTopLeftRadius: radius,
        borderTopRightRadius: radius,
      }}
      handleStyle={styles.handleArea}
      handleIndicatorStyle={styles.handle}
      onChange={(index) => setIsOpen(index >= 0)}
      onDismiss={() => {
        setIsOpen(false);
        closing.current = false;
        onClose?.();
        if (openAgain.current) {
          openAgain.current = false;
          sheet.current?.present();
        }
      }}
    >
      <BottomSheetView
        style={[styles.content, { paddingBottom: Math.max(insets.bottom, space[7]) }]}
      >
        {title ? (
          <View style={styles.header}>
            <View style={styles.heading}>
              <Text
                ref={titleRef}
                accessibilityRole="header"
                style={[typeFor(type.title, title), styles.title]}
              >
                {title}
              </Text>
              {subtitle ? (
                <Text
                  style={[
                    typeFor(longSubtitle ? type.subtitleLong : type.subtitle, subtitle),
                    styles.subtitle,
                  ]}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <IconButton
              icon="close"
              accessibilityLabel={t('sheet.close')}
              variant="well"
              size={40}
              onPress={close}
            />
          </View>
        ) : null}
        {children}
      </BottomSheetView>
    </BottomSheetModal>
  );
}

function Backdrop(props: BottomSheetBackdropProps) {
  return (
    <BottomSheetBackdrop
      {...props}
      appearsOnIndex={0}
      disappearsOnIndex={-1}
      opacity={1}
      pressBehavior="close"
      style={[props.style, styles.backdrop]}
    />
  );
}

const styles = StyleSheet.create({
  backdrop: { backgroundColor: colors.scrim },
  handleArea: { paddingTop: 10, paddingBottom: 17 },
  handle: { width: 40, height: 5, borderRadius: radii.pill, backgroundColor: colors.control },
  content: { paddingHorizontal: space[5], gap: 17 },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: space[4] },
  heading: { flex: 1, gap: space[1] },
  title: { color: colors.ink },
  subtitle: { color: colors.muted },
});
