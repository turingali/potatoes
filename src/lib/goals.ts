import { STANDARD_GOALS } from '@/constants/goals';

import { useSession } from './session';

/** The signed-in person's daily goals. Past days are measured against today's goals too. */
export function useGoals() {
  const { state } = useSession();
  return (state.status === 'signedIn' && state.user.goals) || STANDARD_GOALS;
}
