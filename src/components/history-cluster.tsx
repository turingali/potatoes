import { format, isToday, isYesterday } from 'date-fns';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { Meal, SupplementIntake } from '@/api/generated/model';
import { DAILY_KCAL_GOAL } from '@/constants/goals';
import { spacing } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { dayTotals } from '@/lib/nutrition';
import { useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { CookieShape } from './cookie-shape';

type HistoryDay = { day: Date; meals: Meal[]; intakes: SupplementIntake[] };

const light = { kind: 'clover', color: '#5f9a1e', ink: '#fff', label: 'Light day' } as const;
const near = { kind: 'scallop', color: '#2c3f9e', ink: '#fff', label: 'About right' } as const;
const over = {
  kind: 'burst',
  color: '#ff8b1f',
  ink: '#3a1500',
  label: `Over ${formatNumber(DAILY_KCAL_GOAL)}`,
} as const;
const peak = { ...over, color: '#d3164a', ink: '#fff' };

const top = [[64, 52], [166, 52], [268, 52], [115, 140], [217, 140], [319, 140]];
const withPeak = [...top, [64, 228], [326, 246], [248, 316], [148, 316], [49, 331],
  [49, 430], [335, 390]];
const regular = [...top, [64, 228], [166, 228], [268, 228], [115, 316], [217, 316],
  [319, 316], [166, 404], [268, 404]];

export function HistoryCluster({
  days,
  onOpenDay,
}: {
  days: HistoryDay[];
  onOpenDay: (day: Date) => void;
}) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const scale = width / 384;
  const totals = days.map(({ meals, intakes }) => dayTotals(meals, intakes));
  const largest = Math.max(...totals.map(({ kcal }) => kcal));
  const featured = largest > DAILY_KCAL_GOAL * 1.25 ? totals.findIndex((t) => t.kcal === largest) : -1;
  const positions = featured < 0 ? regular : [...withPeak];
  if (featured >= 0) positions.splice(featured, 0, [198, 484]);
  const empty = { kind: 'scallop', color: colors.accentSoft, ink: colors.text } as const;

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={{ height: scale * (featured < 0 ? 456 : 594) }}>
        {width > 0 && days.map(({ day, meals, intakes }, index) => {
          const { kcal, hasKcal } = totals[index];
          const ratio = kcal / DAILY_KCAL_GOAL;
          const featuredDay = index === featured;
          const [x, y] = positions[index];
          const size = scale * (featuredDay ? 216 : Math.min(98, 60 + ratio ** 2 * 38));
          const shape = !hasKcal ? empty : featuredDay ? peak : ratio > 1 ? over : ratio > 0.85 ? near : light;
          const value = hasKcal ? formatNumber(kcal) : '—';
          const valueSize = size * (featuredDay ? 0.3 : 0.26) * Math.min(1, 5 / value.length);
          const dateSize = (featuredDay ? 14 : isToday(day) && size < 70 * scale ? 11 : 12.5) * scale;
          const date = isToday(day) ? `${format(day, 'd')} today` : format(day, featuredDay ? 'EEEE d' : 'd');
          const caption = featuredDay ? `${date}, ${formatNumber(kcal - DAILY_KCAL_GOAL)} over` : date;
          const label = [
            isToday(day) ? 'Today' : isYesterday(day) ? 'Yesterday' : format(day, 'EEEE, d MMM'),
            meals.length && `${meals.length} ${meals.length === 1 ? 'meal' : 'meals'}`,
            intakes.length && `${intakes.length} ${intakes.length === 1 ? 'supplement' : 'supplements'}`,
            hasKcal ? `${value} kcal` : meals.length || intakes.length ? 'Calories unknown' : 'Nothing logged',
            ...meals.map((meal) => meal.name),
          ].filter(Boolean).join(', ');

          return (
            <Pressable
              key={day.toISOString()}
              accessibilityRole="button"
              accessibilityLabel={label}
              onPress={() => onOpenDay(day)}
              style={({ pressed }) => [
                styles.day,
                { left: x * scale - size / 2, top: y * scale - size / 2 },
                pressed && styles.pressed,
              ]}>
              <CookieShape kind={shape.kind} color={shape.color} size={size}>
                <AppText
                  numberOfLines={1}
                  allowFontScaling={false}
                  style={{
                    color: shape.ink,
                    fontFamily: 'RoundedBlack',
                    fontSize: valueSize,
                    lineHeight: valueSize * 1.1,
                    letterSpacing: -valueSize * 0.05,
                  }}>
                  {value}
                </AppText>
                <AppText
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  allowFontScaling={false}
                  style={{
                    color: shape.ink,
                    maxWidth: size * 0.82,
                    fontSize: dateSize,
                    lineHeight: dateSize * 1.15,
                  }}>
                  {caption}
                </AppText>
              </CookieShape>
            </Pressable>
          );
        })}
      </View>
      <View style={styles.legend}>
        {[light, near, over].map(({ kind, color, label }) => (
          <View key={kind} style={styles.key}>
            <CookieShape kind={kind} size={24 * scale} color={color} />
            <AppText variant="caption">{label}</AppText>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  day: { position: 'absolute' },
  pressed: { opacity: 0.75, transform: [{ scale: 0.95 }] },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: spacing.xs,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  key: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
