import { useCallback, useRef, useState } from 'react';

/** A tap this soon after a new step was meant for the step before. */
const SAME_TAP_MS = 400;

/**
 * Which step of the editor is showing. Next, Done and Save share a place on the screen, so they ask
 * `isSecondTap` first: the second half of a double tap mustn't press the button after.
 */
export function useStep<Step extends string>(initial: Step) {
  const [step, show] = useState(initial);
  const steppedAt = useRef(0);

  const setStep = useCallback((next: Step) => {
    steppedAt.current = Date.now();
    show(next);
  }, []);
  const isSecondTap = useCallback(() => Date.now() - steppedAt.current < SAME_TAP_MS, []);

  return { step, setStep, isSecondTap };
}
