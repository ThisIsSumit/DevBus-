import { useCallback, useState } from 'react';
import { usePanGesture } from 'react-native-gesture-handler';
import { cancelAnimation, useSharedValue, withSpring } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { springs } from '@/theme/motion';

/** Points per second above which a short flick still turns the page. */
const FLICK = 250;
/** How much the first and last slides give when pulled past the end. */
const EDGE_GIVE = 0.25;

const turn = { ...springs.sheet, overshootClamping: true } as const;

/** Swipeable pages. `position` is in pages, so 0.5 is halfway between the first two. */
export function useSlidePager(count: number, width: number) {
  const position = useSharedValue(0);
  /** Where the finger took hold: the pager's position, and the drag distance so far. */
  const grip = useSharedValue({ position: 0, drag: 0, page: 0 });
  const [{ page, leaving }, setPages] = useState<Pages>({ page: 0, leaving: null });

  const changePage = useCallback((next: number) => {
    setPages((now) => (now.page === next ? now : { page: next, leaving: now.page }));
  }, []);

  const settle = useCallback(() => {
    setPages((now) => (now.leaving === null ? now : { ...now, leaving: null }));
  }, []);

  const slideTo = useCallback(
    (next: number, velocity: number) => {
      'worklet';
      position.set(
        withSpring(next, { ...turn, velocity }, (finished) => {
          if (finished) scheduleOnRN(settle);
        }),
      );
    },
    [position, settle],
  );

  const goTo = useCallback(
    (next: number) => {
      changePage(next);
      slideTo(next, 0);
    },
    [changePage, slideTo],
  );

  const gesture = usePanGesture({
    activeOffsetX: [-10, 10],
    failOffsetY: [-12, 12],
    onActivate: (event) => {
      'worklet';
      cancelAnimation(position);
      grip.set({ position: position.get(), drag: event.translationX, page });
    },
    onUpdate: (event) => {
      'worklet';
      const held = grip.get();
      const next = held.position - (event.translationX - held.drag) / width;
      const last = count - 1;
      if (next < 0) position.set(next * EDGE_GIVE);
      else if (next > last) position.set(last + (next - last) * EDGE_GIVE);
      else position.set(next);
    },
    onDeactivate: (event) => {
      'worklet';
      const from = grip.get().page;
      const at = position.get();
      const speed = -event.velocityX;
      let nearest = Math.round(at);
      if (speed > FLICK) nearest = Math.ceil(at);
      else if (speed < -FLICK) nearest = Math.floor(at);
      const next = Math.min(Math.max(nearest, from - 1, 0), from + 1, count - 1);
      scheduleOnRN(changePage, next);
      slideTo(next, speed / width);
    },
  });

  return { position, page, leaving, gesture, goTo };
}

type Pages = {
  page: number;
  /** The slide moving out of view; it keeps its content until it is gone. */
  leaving: number | null;
};
