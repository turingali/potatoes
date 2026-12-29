import { useCallback, useRef, useState } from 'react';

/** A tap this soon after a new step was meant for the step before. */
const SAME_TAP_MS = 400;

/** For places where one tap swaps the buttons under the finger: `mark` the swap, then ask `isSecondTap`. */
export function useSecondTap() {
  const markedAt = useRef(0);
  const mark = useCallback(() => {
    markedAt.current = Date.now();
  }, []);
  const isSecondTap = useCallback(() => Date.now() - markedAt.current < SAME_TAP_MS, []);
  return { mark, isSecondTap };
}

/**
 * Which step of the editor is showing. Next, Done and Save share a place on the screen, so they ask
 * `isSecondTap` first: the second half of a double tap mustn't press the button after.
 */
export function useStep<Step extends string>(initial: Step) {
  const [step, show] = useState(initial);
  const { mark, isSecondTap } = useSecondTap();

  const setStep = useCallback((next: Step) => {
    mark();
    show(next);
  }, [mark]);

  return { step, setStep, isSecondTap };
}
