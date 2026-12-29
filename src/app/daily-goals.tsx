import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import { setGoals } from '@/api/generated/endpoints';
import type { Goals } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { MACROS } from '@/components/nutrition-fields';
import { SheetFrame } from '@/components/sheet-frame';
import { TextField } from '@/components/text-field';
import { spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { useGoals } from '@/lib/goals';
import { formatNumber } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { MAX_GRAMS, MAX_KCAL, NUTRIENT_KEYS, parseNumber, type NutrientKey, type NutrientText } from '@/lib/nutrition';
import { useSession } from '@/lib/session';
import { useColors } from '@/lib/theme';

/** Same limit as the API. */
const MIN_KCAL = 800;

/** Change what you aim to eat in a day. */
export default function DailyGoalsScreen() {
  const router = useRouter();
  const colors = useColors();
  const { setUser } = useSession();
  const current = useGoals();
  const [values, setValues] = useState<NutrientText>(() => ({
    kcal: String(current.kcal),
    proteinG: String(current.proteinG),
    carbsG: String(current.carbsG),
    fatG: String(current.fatG),
    fiberG: String(current.fiberG),
  }));
  const [touched, setTouched] = useState<Partial<Record<NutrientKey, boolean>>>({});
  const [tried, setTried] = useState(false);
  const [saving, setSaving] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const goals = parseGoals(values);
  const changed = NUTRIENT_KEYS.some((key) => goals?.[key] !== current[key]);

  const field = (key: NutrientKey) => ({
    value: values[key],
    onChangeText: (text: string) => {
      setValues((v) => ({ ...v, [key]: text }));
      setServerError(null);
    },
    onBlur: () => setTouched((t) => ({ ...t, [key]: true })),
    error: tried || touched[key] ? goalError(key, values[key]) : undefined,
    keyboardType: 'number-pad' as const,
    selectTextOnFocus: true,
  });

  const save = async () => {
    setTried(true);
    if (!goals) return;
    setSaving(true);
    setServerError(null);
    try {
      const user = await setGoals(goals);
      track('goals_changed');
      await setUser(user);
      router.back();
    } catch (e) {
      setServerError(describeError(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SheetFrame
      title="Daily goals"
      footer={
        <>
          {serverError ? (
            <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
              {serverError}
            </AppText>
          ) : null}
          <Button label="Save goals" onPress={save} loading={saving} disabled={!changed} />
        </>
      }>
      <AppText variant="body" color="textSecondary">
        What you want to eat in a day. Today, your boosts and the weekly boss all use these.
      </AppText>
      <View style={styles.grid}>
        <TextField label="Calories" suffix="kcal" {...field('kcal')} />
        {[MACROS.slice(0, 2), MACROS.slice(2)].map((pair) => (
          <View key={pair[0].field} style={styles.row}>
            {pair.map(({ field: key, label, color }) => (
              <TextField key={key} grow label={label} suffix="g" dotColor={colors[color]} {...field(key)} />
            ))}
          </View>
        ))}
        {goals ? (
          <AppText variant="caption" color="textSecondary">
            This protein, carbs and fat add up to about{' '}
            {formatNumber(4 * goals.proteinG + 4 * goals.carbsG + 9 * goals.fatG)} kcal.
          </AppText>
        ) : null}
      </View>
    </SheetFrame>
  );
}

function goalError(key: NutrientKey, text: string): string | undefined {
  const [min, max, unit] = key === 'kcal' ? [MIN_KCAL, MAX_KCAL, 'kcal'] : [1, MAX_GRAMS, 'g'];
  const n = parseNumber(text);
  if (n == null || !Number.isInteger(n)) return 'Enter a whole number';
  if (n < min) return `At least ${formatNumber(min)} ${unit}`;
  if (n > max) return `At most ${formatNumber(max)} ${unit}`;
  return undefined;
}

/** All five as numbers, or null while any of them has a mistake. */
function parseGoals(text: NutrientText): Goals | null {
  const goals: Goals = { kcal: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 };
  for (const key of NUTRIENT_KEYS) {
    const n = parseNumber(text[key]);
    if (n == null || goalError(key, text[key])) return null;
    goals[key] = n;
  }
  return goals;
}

const styles = StyleSheet.create({
  grid: {
    gap: spacing.md,
  },
  row: {
    flexDirection: 'row',
    gap: spacing.md,
  },
});
