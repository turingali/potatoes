import { addMonths, format, isSameMonth, setDate, startOfMonth, startOfToday, subMonths } from 'date-fns';
import { Image } from 'expo-image';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { describeError } from '@/api/client';
import { useListMeals } from '@/api/generated/endpoints';
import type { Photo } from '@/api/generated/model';
import { border, faded, iconSize, radius, spacing } from '@/constants/theme';
import { monthRange, monthWeeks, photoByDay } from '@/lib/calendar';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { DayPhotos } from './day-photos';
import { HandText } from './hand-drawn';
import { Icon } from './icon';
import { photoSource } from './meal-photo';

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** A month of food photos. A day with photos opens them; any other day opens in Today. */
export function PhotoCalendar({ onOpenDay }: { onOpenDay: (day: Date) => void }) {
  const styles = useStyles();
  const today = startOfToday();
  const [month, setMonth] = useState(() => startOfMonth(today));
  const [open, setOpen] = useState<Date | null>(null);
  const query = useListMeals(monthRange(month));
  const photos = useMemo(() => photoByDay(query.data?.meals ?? [], month), [query.data, month]);
  const isCurrent = isSameMonth(month, today);

  return (
    <View style={styles.calendar}>
      <View style={styles.header}>
        <MonthButton label="Previous month" icon="chevronLeft" onPress={() => setMonth(subMonths(month, 1))} />
        <HandText size={30} accessibilityRole="header" accessibilityLiveRegion="polite" maxFontSizeMultiplier={1.3}>
          {format(month, 'MMMM yyyy')}
        </HandText>
        <MonthButton
          label="Next month"
          icon="chevronRight"
          disabled={isCurrent}
          onPress={() => setMonth(addMonths(month, 1))}
        />
      </View>

      <View style={styles.week} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {WEEKDAYS.map((letter, i) => (
          <AppText key={i} variant="caption" color="textTertiary" style={styles.weekday}>
            {letter}
          </AppText>
        ))}
      </View>
      {monthWeeks(month).map((week, i) => (
        <View key={i} style={styles.week}>
          {week.map((number, j) => {
            if (!number) return <View key={j} style={styles.day} />;
            const day = setDate(month, number);
            const photo = photos.get(number);
            return (
              <Day
                key={day.getTime()}
                day={day}
                photo={photo}
                isToday={day.getTime() === today.getTime()}
                isLater={day > today}
                onPress={() => (photo ? setOpen(day) : onOpenDay(day))}
              />
            );
          })}
        </View>
      ))}

      {query.isError ? (
        <View style={styles.note}>
          <AppText variant="caption" color="danger" style={styles.noteText}>
            {describeError(query.error)}
          </AppText>
          <Button label="Try again" variant="secondary" compact icon="refresh" onPress={() => query.refetch()} />
        </View>
      ) : query.isSuccess && photos.size === 0 ? (
        <AppText variant="caption" color="textSecondary" style={styles.noteText}>
          No food photos this month. Add one when you log a meal and it shows up here.
        </AppText>
      ) : null}

      {open ? (
        <DayPhotos
          day={open}
          meals={query.data?.meals ?? []}
          first={photos.get(open.getDate())}
          onClose={() => setOpen(null)}
          onOpenDay={() => {
            setOpen(null);
            onOpenDay(open);
          }}
        />
      ) : null}
    </View>
  );
}

type DayProps = { day: Date; photo?: Photo; isToday: boolean; isLater: boolean; onPress: () => void };

function Day({ day, photo, isToday, isLater, onPress }: DayProps) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={isLater}
      accessibilityRole="button"
      accessibilityLabel={`${isToday ? 'Today, ' : ''}${format(day, 'd MMMM')}${photo ? ', has photos' : ''}`}
      accessibilityHint={photo ? 'Shows the photos' : 'Opens this day'}
      style={({ pressed }) => [styles.day, isLater && styles.later, pressed && styles.pressed]}>
      {photo ? (
        <Image source={photoSource(photo)} style={StyleSheet.absoluteFill} contentFit="cover" transition={150} />
      ) : (
        <AppText variant="body" color={isToday ? 'accent' : 'text'} maxFontSizeMultiplier={1.2}>
          {day.getDate()}
        </AppText>
      )}
      {isToday ? <View style={styles.today} /> : null}
    </Pressable>
  );
}

type MonthButtonProps = { label: string; icon: 'chevronLeft' | 'chevronRight'; onPress: () => void; disabled?: boolean };

function MonthButton({ label, icon, onPress, disabled }: MonthButtonProps) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [styles.monthButton, disabled && styles.later, pressed && styles.pressed]}>
      <Icon name={icon} size={iconSize.md} color="accent" />
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  calendar: {
    gap: spacing.xs,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  week: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  weekday: {
    flex: 1,
    textAlign: 'center',
  },
  day: {
    flex: 1,
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  later: {
    opacity: 0.35,
  },
  pressed: {
    opacity: faded.pressed,
  },
  today: {
    ...StyleSheet.absoluteFill,
    borderWidth: border.picked,
    borderColor: colors.accent,
    borderRadius: radius.md,
  },
  note: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  noteText: {
    marginTop: spacing.sm,
    textAlign: 'center',
  },
}));
