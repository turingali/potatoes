import type { Goals } from '@/api/generated/model';

/** For anyone who hasn't set their own in Account. Read a person's goals with `useGoals`. */
export const STANDARD_GOALS: Goals = { kcal: 2000, proteinG: 120, carbsG: 250, fatG: 65, fiberG: 30 };
