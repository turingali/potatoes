import { useCallback, useRef } from 'react';

/** A second tap within this long makes it a double tap. */
const DOUBLE_TAP_MS = 300;
/** Further taps this soon after a double tap still belong to it. */
const SETTLE_MS = 400;

/** For things in a row, by `key`: one tap does `once`, after waiting briefly for a second, and two do `twice`. */
export function useDoubleTap() {
  const waiting = useRef<{ key: string; timer: ReturnType<typeof setTimeout> } | null>(null);
  const doubled = useRef({ key: '', at: 0 });
  return useCallback((key: string, once: () => void, twice: () => void) => {
    if (doubled.current.key === key && Date.now() - doubled.current.at < SETTLE_MS) return;
    const first = waiting.current;
    if (first?.key === key) {
      clearTimeout(first.timer);
      waiting.current = null;
      doubled.current = { key, at: Date.now() };
      twice();
      return;
    }
    // A tap on something else leaves the first one's to go through.
    const timer = setTimeout(() => {
      if (waiting.current?.timer === timer) waiting.current = null;
      once();
    }, DOUBLE_TAP_MS);
    waiting.current = { key, timer };
  }, []);
}
