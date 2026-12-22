import { useEffect, type ReactNode, type RefObject } from 'react';
import { AccessibilityInfo, StyleSheet, View, type HostInstance } from 'react-native';
import { create } from 'zustand';

/** How many modal sheets are open. They draw above the app, outside the screen they belong to. */
const useOpenSheets = create<{ count: number }>(() => ({ count: 0 }));

/** While mounted and `open`, screen readers stay in the sheet. */
export function useSheetOpen(open: boolean) {
  useEffect(() => {
    if (!open) return;
    useOpenSheets.setState(({ count }) => ({ count: count + 1 }));
    return () => useOpenSheets.setState(({ count }) => ({ count: Math.max(0, count - 1) }));
  }, [open]);
}

/** The app below the sheets: hidden from screen readers while one is open, as a dialog does. */
export function BehindSheets({ children }: { children: ReactNode }) {
  const hidden = useOpenSheets(({ count }) => count > 0);
  return (
    <View
      accessibilityElementsHidden={hidden}
      importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      style={styles.fill}
    >
      {children}
    </View>
  );
}

/** Long enough for a sheet or dialog to settle before the screen reader moves. */
const FOCUS_AFTER_MS = 350;

/** Puts the screen reader on this element, such as a title, once `shown` turns true. */
export function useFocusWhenShown(ref: RefObject<HostInstance | null>, shown = true) {
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => {
      if (ref.current) AccessibilityInfo.sendAccessibilityEvent(ref.current, 'focus');
    }, FOCUS_AFTER_MS);
    return () => clearTimeout(timer);
  }, [ref, shown]);
}

const styles = StyleSheet.create({ fill: { flex: 1 } });
