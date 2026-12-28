import { startOfToday, startOfTomorrow } from 'date-fns';
import { widgetsDirectory } from 'expo-widgets';
import { use, useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useListMeals } from '@/api/generated/endpoints';
import { monthRange, photoByDay } from '@/lib/calendar';
import { deleteCalendarPictures, deleteFile, deleteThumbnails, saveCalendarPicture, thumbnailOf } from '@/lib/calendar-files';
import { ThemeContext, useColors } from '@/lib/theme';
import CalendarWidget from '@/widgets/calendar-widget';

import { CALENDAR_HEIGHT, CALENDAR_INK, CALENDAR_WIDTH, CalendarPicture } from './calendar-picture';

/** Sharp at any widget size, and under the million pixels a widget picture may have. */
const EXPORT_WIDTH = 900;
const EXPORT_HEIGHT = Math.round((EXPORT_WIDTH * CALENDAR_HEIGHT) / CALENDAR_WIDTH);

/** Keeps the home screen widget showing this month's photos while the app is open. It's white in both themes. */
export function CalendarUpdater({ signedIn }: { signedIn: boolean }) {
  return <ThemeContext value="day">{signedIn ? <CalendarDrawer /> : <CalendarClearer />}</ThemeContext>;
}

/** Signed out: the photos leave the home screen, and this phone. */
function CalendarClearer() {
  const colors = useColors();
  useEffect(() => {
    try {
      CalendarWidget.updateSnapshot({ picture: '', color: colors.surface, textColor: CALENDAR_INK });
      deleteCalendarPictures(widgetsDirectory!, 0);
      deleteThumbnails();
    } catch (e) {
      console.warn('Could not clear the calendar widget', e);
    }
  }, [colors]);
  return null;
}

type Drawing = {
  /** What's drawn; the same key means the widget is already right. */
  key: string;
  today: Date;
  photos: ReadonlyMap<number, string>;
};

/** Draws the month out of sight whenever it changes, then hands the widget a picture of it. */
function CalendarDrawer() {
  const theme = use(ThemeContext);
  const colors = useColors();
  const today = useToday();
  const { data } = useListMeals(monthRange(today));
  const [drawing, setDrawing] = useState<Drawing | null>(null);
  const page = useRef<ComponentRef<typeof View>>(null);
  // Taking the picture is slow. This says which one may still reach the widget: none after signing out.
  const wanted = useRef<string | null>(null);
  useEffect(() => {
    wanted.current = drawing?.key ?? null;
    return () => {
      wanted.current = null;
    };
  }, [drawing]);

  useEffect(() => {
    if (!data) return;
    const photos = photoByDay(data.meals, today);
    const key = [theme, today.getTime(), ...[...photos].map(([day, photo]) => `${day}:${photo.id}`).sort()].join();
    let stale = false;
    void (async () => {
      const links = new Map<number, string>();
      for (const [day, photo] of photos) {
        if (stale) return;
        // A photo that can't load leaves its number; the next refresh tries again.
        const link = await thumbnailOf(photo).catch(() => null);
        if (link) links.set(day, link);
      }
      if (stale) return;
      const drawn = `${key}/${links.size}`;
      setDrawing((current) => (current?.key === drawn ? current : { key: drawn, today, photos: links }));
    })();
    return () => {
      stale = true;
    };
  }, [data, today, theme]);

  const send = async (key: string) => {
    // One more frame, so the last photo is on the page and not only loaded.
    await new Promise(requestAnimationFrame);
    try {
      const shot = await captureRef(page, {
        format: 'jpg',
        quality: 0.95,
        result: 'tmpfile',
        width: EXPORT_WIDTH,
        height: EXPORT_HEIGHT,
      });
      if (wanted.current !== key) {
        deleteFile(shot);
        return;
      }
      const picture = saveCalendarPicture(shot, widgetsDirectory!);
      CalendarWidget.updateSnapshot({ picture, color: colors.surface, textColor: CALENDAR_INK });
      deleteCalendarPictures(widgetsDirectory!, 2);
    } catch (e) {
      // The widget keeps its last picture.
      console.warn('Could not update the calendar widget', e);
    }
  };

  if (!drawing) return null;
  return (
    <View
      pointerEvents="none"
      style={styles.outOfSight}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants">
      <CalendarPicture
        key={drawing.key}
        ref={page}
        today={drawing.today}
        photos={drawing.photos}
        onReady={() => void send(drawing.key)}
      />
    </View>
  );
}

/** Today's date, checked again at midnight and each time the app comes back to the front. */
function useToday() {
  const [today, setToday] = useState(startOfToday);
  useEffect(() => {
    const check = () => setToday((current) => (current.getTime() === startOfToday().getTime() ? current : startOfToday()));
    const midnight = setTimeout(check, startOfTomorrow().getTime() - Date.now() + 1000);
    const subscription = AppState.addEventListener('change', (status) => {
      if (status === 'active') check();
    });
    return () => {
      clearTimeout(midnight);
      subscription.remove();
    };
  }, [today]);
  return today;
}

const styles = StyleSheet.create({
  outOfSight: {
    position: 'absolute',
    top: 0,
    left: -CALENDAR_WIDTH * 4,
  },
});
