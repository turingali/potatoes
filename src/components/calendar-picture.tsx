import { format } from 'date-fns';
import { useRef, type ComponentRef, type Ref } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';

import { fonts } from '@/constants/theme';
import { monthWeeks } from '@/lib/calendar';
import { themedStyles } from '@/lib/theme';

export const CALENDAR_WIDTH = 360;
export const CALENDAR_HEIGHT = 406;
/** The widget's words and numbers are black, not the app's blue. */
export const CALENDAR_INK = '#000000';

const PHOTO_WIDTH = 49;
/** Taller than wide, to fill the page. A month that spans six weeks has less room. */
const PHOTO_HEIGHT = 57;
const PHOTO_HEIGHT_SIX_WEEKS = 49;

/** A day's food: cut out with nothing around it, or the whole photo. */
export type DayPicture = { uri: string; cutOut: boolean };

type Props = {
  today: Date;
  /** Day number → its photo. */
  photos: ReadonlyMap<number, DayPicture>;
  /** Called once, when every photo has loaded or failed to. Give a new `key` to draw another month. */
  onReady?: () => void;
  ref?: Ref<ComponentRef<typeof View>>;
};

/** The month as one drawing: a photo on days that have one, the number on the rest. */
export function CalendarPicture({ today, photos, onReady, ref }: Props) {
  const styles = useStyles();
  const weeks = monthWeeks(today);
  const height = weeks.length > 5 ? PHOTO_HEIGHT_SIX_WEEKS : PHOTO_HEIGHT;
  const loaded = useRef(0);
  const photoLoaded = () => {
    loaded.current += 1;
    if (loaded.current === photos.size) onReady?.();
  };
  return (
    <View ref={ref} collapsable={false} onLayout={photos.size === 0 ? onReady : undefined} style={styles.page}>
      <Text allowFontScaling={false} style={styles.title}>
        {format(today, 'MMMM yyyy')}
      </Text>
      <View style={styles.weeks}>
        {weeks.map((week, i) => (
          <View key={i} style={styles.week}>
            {week.map((day, j) => {
              const photo = day ? photos.get(day) : undefined;
              return (
                <View key={j} style={styles.square}>
                  {photo ? (
                    // The plain Image: expo-image's pictures can't be copied into another picture on Android.
                    <Image
                      source={{ uri: photo.uri }}
                      style={[styles.photo, !photo.cutOut && styles.whole, { height }]}
                      resizeMode={photo.cutOut ? 'contain' : 'cover'}
                      fadeDuration={0}
                      onLoadEnd={photoLoaded}
                    />
                  ) : day ? (
                    <Text allowFontScaling={false} style={[styles.day, { height, lineHeight: height }, day > today.getDate() && styles.later]}>
                      {day}
                    </Text>
                  ) : null}
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  page: {
    width: CALENDAR_WIDTH,
    height: CALENDAR_HEIGHT,
    paddingHorizontal: 5,
    paddingTop: 28,
    paddingBottom: 24,
    backgroundColor: colors.surface,
  },
  title: {
    fontFamily: fonts.handLight,
    fontSize: 33,
    lineHeight: 42,
    marginBottom: 6,
    textAlign: 'center',
    color: CALENDAR_INK,
  },
  weeks: {
    flex: 1,
    justifyContent: 'space-around',
  },
  week: {
    flexDirection: 'row',
  },
  square: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  day: {
    fontFamily: fonts.handLight,
    fontSize: 26,
    color: CALENDAR_INK,
  },
  later: {
    opacity: 0.5,
  },
  photo: {
    width: PHOTO_WIDTH,
  },
  whole: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: '#D9D9D9',
  },
}));
