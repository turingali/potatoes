import { addDays, addWeeks, format, isAfter, isSameDay, startOfToday, startOfWeek } from 'date-fns';
import { Pressable, View } from 'react-native';

import { iconSize, radius, size, spacing } from '@/constants/theme';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

type Props = {
  selected: Date;
  onSelect: (day: Date) => void;
};

/** One week (Mon–Sun) around the selected day. Future days can't be picked. */
export function DayStrip({ selected, onSelect }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const today = startOfToday();
  const weekStart = startOfWeek(selected, { weekStartsOn: 1 });
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  const isCurrentWeek = days.some((d) => isSameDay(d, today));

  const goToWeek = (offset: number) => {
    const target = addWeeks(selected, offset);
    onSelect(isAfter(target, today) ? today : target);
  };

  return (
    <View style={styles.row}>
      <ArrowButton direction="left" onPress={() => goToWeek(-1)} label="Previous week" />

      <View style={styles.days}>
        {days.map((day) => {
          const isSelected = isSameDay(day, selected);
          const isToday = isSameDay(day, today);
          const isFuture = isAfter(day, today);
          return (
            <Pressable
              key={day.toISOString()}
              onPress={() => onSelect(day)}
              disabled={isFuture}
              accessibilityRole="button"
              accessibilityLabel={format(day, 'EEEE d MMMM') + (isToday ? ', today' : '')}
              accessibilityState={{ selected: isSelected, disabled: isFuture }}
              style={[styles.day, isSelected && styles.daySelected, isFuture && styles.dayFuture]}>
              <AppText maxFontSizeMultiplier={1.2} variant="caption" color={isSelected ? 'onSunshine' : 'onBackdrop'}>
                {format(day, 'EEEEE')}
              </AppText>
              <AppText maxFontSizeMultiplier={1.2} variant="label" color={isSelected ? 'onSunshine' : 'onBackdrop'}>
                {format(day, 'd')}
              </AppText>
              <View
                style={[
                  styles.todayDot,
                  isToday && !isSelected && { backgroundColor: colors.sunshine },
                ]}
              />
            </Pressable>
          );
        })}
      </View>

      <ArrowButton
        direction="right"
        onPress={() => goToWeek(1)}
        label="Next week"
        disabled={isCurrentWeek}
      />
    </View>
  );
}

function ArrowButton({
  direction,
  onPress,
  label,
  disabled,
}: {
  direction: 'left' | 'right';
  onPress: () => void;
  label: string;
  disabled?: boolean;
}) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.arrow,
        pressed && styles.arrowPressed,
        disabled && styles.dayFuture,
      ]}>
      <Icon name={direction === 'left' ? 'chevronLeft' : 'chevronRight'} size={iconSize.sm} color="onBackdrop" />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  days: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  day: {
    flex: 1,
    maxWidth: size.compact,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    alignItems: 'center',
    gap: 2,
  },
  daySelected: {
    backgroundColor: colors.sunshine,
  },
  dayFuture: {
    opacity: 0.35,
  },
  todayDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'transparent',
  },
  arrow: {
    width: 24,
    height: 44,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowPressed: {
    backgroundColor: colors.backdrop,
  },
}));
