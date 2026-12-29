import { useEffect, useRef, useState } from 'react';
import { useReducedMotion } from 'react-native-reanimated';

import { HandText } from '@/components/hand-drawn';
import { formatNumber } from '@/lib/meals';

const DURATION = 500;

/** A handwritten number that counts to its new value when it changes. `from` is what it showed before this screen. */
export function CountUp({ value, from, size }: { value: number; from: number; size: number }) {
  const reduceMotion = useReducedMotion();
  const [shown, setShown] = useState(from);
  const last = useRef(from);

  useEffect(() => {
    const start = last.current;
    const began = Date.now();
    let frame = requestAnimationFrame(function step() {
      const done = reduceMotion ? 1 : Math.min(1, (Date.now() - began) / DURATION);
      last.current = Math.round(start + (value - start) * (1 - (1 - done) ** 3));
      setShown(last.current);
      if (done < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [value, reduceMotion]);

  return (
    <HandText size={size} maxFontSizeMultiplier={1.1}>
      {formatNumber(shown)}
    </HandText>
  );
}
