import { widgetsDirectory } from 'expo-widgets';
import { use, useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { useListMeals } from '@/api/generated/endpoints';
import { monthRange, photoByDay } from '@/lib/calendar';
import { deleteCalendarPictures, deleteFile, deleteThumbnails, saveCalendarPicture, thumbnailOf } from '@/lib/calendar-files';
import { cutoutOf, cutOutLater, deleteCutouts, useCutoutRuns } from '@/lib/cutouts';
import { deleteFoodWall } from '@/lib/food-wall';
import { ThemeContext, useColors } from '@/lib/theme';
import { useToday } from '@/lib/use-today';
import CalendarWidget from '@/widgets/calendar-widget';

import { CALENDAR_HEIGHT, CALENDAR_INK, CALENDAR_WIDTH, CalendarPicture, type DayPicture } from './calendar-picture';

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
    deleteCutouts();
    deleteFoodWall();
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
  photos: ReadonlyMap<number, DayPicture>;
};

/** Draws the month out of sight whenever it changes, then hands the widget a picture of it. */
function CalendarDrawer() {
  const theme = use(ThemeContext);
  const colors = useColors();
  const today = useToday();
  const { data } = useListMeals(monthRange(today));
  const runs = useCutoutRuns();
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
    let stale = false;
    void (async () => {
      const links = new Map<number, DayPicture>();
      for (const [day, photo] of photos) {
        if (stale) return;
        const cutout = cutoutOf(photo);
        if (!cutout) cutOutLater(photo);
        // A photo that can't load leaves its number; the next refresh tries again.
        const uri = cutout?.uri ?? (await thumbnailOf(photo).catch(() => null));
        if (uri) links.set(day, { uri, cutOut: cutout !== null });
      }
      if (stale) return;
      const drawn = [theme, today.getTime(), ...[...links].map(([day, { uri }]) => `${day}:${uri}`).sort()].join();
      setDrawing((current) => (current?.key === drawn ? current : { key: drawn, today, photos: links }));
    })();
    return () => {
      stale = true;
    };
  }, [data, today, theme, runs]);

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

const styles = StyleSheet.create({
  outOfSight: {
    position: 'absolute',
    top: 0,
    left: -CALENDAR_WIDTH * 4,
  },
});
