import { StyleSheet, Text, View } from 'react-native';

import type { Meal, SupplementIntake } from '@/api/generated/model';
import {
  DAILY_CARBS_GOAL,
  DAILY_FAT_GOAL,
  DAILY_FIBER_GOAL,
  DAILY_KCAL_GOAL,
  DAILY_PROTEIN_GOAL,
} from '@/constants/goals';
import { formatNumber } from '@/lib/meals';
import { dayTotals } from '@/lib/nutrition';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { CookieShape } from './cookie-shape';
import { FlowerMeter } from './flower-meter';

/** The main card on Today: how many calories are left, and how far along each macro is. */
export function CalorieCard({
  meals,
  intakes,
  isToday,
  scale,
}: {
  meals: Meal[];
  intakes: SupplementIntake[];
  isToday: boolean;
  scale: number;
}) {
  const colors = useColors();
  const t = dayTotals(meals, intakes);
  const left = DAILY_KCAL_GOAL - t.kcal;
  const amount = formatNumber(Math.round(Math.abs(left)));
  const meaning = left < 0 ? 'over' : isToday ? 'left' : 'under';
  const size = Math.min(148, 444 / amount.length) * scale;
  const missing = missingCalories(t.itemsMissingKcal, t.supplementsMissingKcal);

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={
        `${formatNumber(t.kcal)} of ${formatNumber(DAILY_KCAL_GOAL)} calories, ${amount} ${meaning}. ` +
        `Protein ${Math.round(t.proteinG)} of ${DAILY_PROTEIN_GOAL} grams, carbs ${Math.round(t.carbsG)} of ${DAILY_CARBS_GOAL}, ` +
        `fat ${Math.round(t.fatG)} of ${DAILY_FAT_GOAL}, fiber ${Math.round(t.fiberG)} of ${DAILY_FIBER_GOAL}. ${missing}`
      }>
      <FlowerMeter progress={t.kcal / DAILY_KCAL_GOAL} scale={scale}>
        <View style={[styles.center, { width: '98%', height: 160 * scale, top: 52 * scale }]}>
          <Text
            adjustsFontSizeToFit
            numberOfLines={1}
            maxFontSizeMultiplier={1}
            style={[
              styles.number,
              {
                color: colors.background,
                fontSize: size,
                lineHeight: size * 1.06,
                letterSpacing: -0.065 * size,
                paddingRight: size * 0.065,
              },
            ]}>
            {amount}
          </Text>
        </View>
        <Text
          maxFontSizeMultiplier={1.1}
          style={[styles.subtitle, { color: colors.background, top: 196 * scale, fontSize: 20 * scale, lineHeight: 24 * scale }]}>
          kcal {meaning}
        </Text>
        <Text
          maxFontSizeMultiplier={1.1}
          style={[styles.subtitle, { color: colors.background, top: 222 * scale, fontSize: 14 * scale, lineHeight: 18 * scale }]}>
          {formatNumber(t.kcal)} of {formatNumber(DAILY_KCAL_GOAL)} eaten
        </Text>
      </FlowerMeter>
      <View style={[styles.macros, { marginTop: 6 * scale }]}>
        <Macro kind="scallop" scale={scale} label="Protein" grams={t.proteinG} goal={DAILY_PROTEIN_GOAL} />
        <Macro kind="clover" scale={scale} label="Carbs" grams={t.carbsG} goal={DAILY_CARBS_GOAL} />
        <Macro kind="scallop" scale={scale} label="Fat" grams={t.fatG} goal={DAILY_FAT_GOAL} />
        <Macro kind="burst" scale={scale} label="Fiber" grams={t.fiberG} goal={DAILY_FIBER_GOAL} />
      </View>

      {missing ? (
        <AppText variant="caption" color="textSecondary">
          {missing}
        </AppText>
      ) : null}
    </View>
  );
}

type MacroProps = {
  kind: 'scallop' | 'clover' | 'burst';
  scale: number;
  label: string;
  grams: number;
  goal: number;
};

function Macro({ kind, scale, label, grams, goal }: MacroProps) {
  const size = 92 * scale;
  const fill = Math.max(0, Math.min(1, grams / goal));
  return (
    <View style={styles.card}>
      <View style={{ width: size, height: size }}>
        <CookieShape kind={kind} size={size} color="#ffb3c3" />
        <View style={[styles.fill, { height: size * fill }]}>
          <CookieShape kind={kind} size={size} color={fill === 1 ? '#b9d63a' : '#ff6f8f'} />
        </View>
        <View style={[styles.center, { height: 40 * scale, top: 18 * scale }]}>
          <Text
            maxFontSizeMultiplier={1.1}
            adjustsFontSizeToFit
            numberOfLines={1}
            style={[styles.number, { color: '#5a0a22', fontSize: 33 * scale, lineHeight: 36 * scale, letterSpacing: -2 * scale }]}>
            {Math.round(grams)}
          </Text>
        </View>
        <Text
          maxFontSizeMultiplier={1.1}
          style={[styles.subtitle, { color: '#5a0a22', top: 53 * scale, fontSize: 13 * scale, lineHeight: 16 * scale }]}>
          of {goal} g
        </Text>
      </View>
      <AppText maxFontSizeMultiplier={1.2} style={{ fontSize: 16 * scale, lineHeight: 26 * scale }}>
        {label}
      </AppText>
    </View>
  );
}

/** Why the calories may be too low, or '' if every food has them. */
function missingCalories(foods: number, supplements: number) {
  return [
    foods > 0 && `${foods} ${foods === 1 ? 'food has' : 'foods have'} no calories`,
    supplements > 0 && `${supplements} ${supplements === 1 ? 'supplement adds' : 'supplements add'} macros but no calories`,
  ]
    .filter(Boolean)
    .join(' · ');
}

const styles = StyleSheet.create({
  card: {
    alignItems: 'center',
  },
  center: {
    position: 'absolute',
    width: '94%',
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: {
    fontFamily: 'RoundedBlack',
    includeFontPadding: false,
  },
  subtitle: {
    position: 'absolute',
    alignSelf: 'center',
    fontFamily: 'RoundedBold',
    includeFontPadding: false,
  },
  macros: {
    flexDirection: 'row',
  },
  fill: {
    position: 'absolute',
    bottom: 0,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
});
