import { useEffect, useState } from 'react';
import { type StyleProp, type TextStyle } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';

import { Text } from '@/components/ui/Text';
import { durations } from '@/theme/motion';

type CountUpProps = { value: number; style: StyleProp<TextStyle> };

/** Counts from zero, fast at first. With Reduce Motion on, the number is just there. */
export function CountUp({ value, style }: CountUpProps) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reduceMotion) return;
    let start: number | undefined;
    let frame = requestAnimationFrame(function step(now) {
      start ??= now;
      const part = Math.min(1, (now - start) / durations.countUp);
      setShown(Math.round(value * (1 - (1 - part) ** 3)));
      if (part < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, value]);

  return (
    <Text accessibilityLabel={String(value)} style={style}>
      {reduceMotion ? value : shown}
    </Text>
  );
}
