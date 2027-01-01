import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming, ZoomIn } from 'react-native-reanimated';

import type { Meal } from '@/api/generated/model';
import { size, spacing } from '@/constants/theme';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { useColors } from '@/lib/theme';

import { FoodPicture } from './food-picture';
import { Sketch } from './hand-drawn';
import { MealIcon } from './meal-icon';

const HEIGHT = 166;
const FOOD = { width: 84, height: 68 };

export function BananaMeter({ progress, meals, horizon }: { progress: number; meals: Meal[]; horizon: string }) {
  const colors = useColors();
  const [width, setWidth] = useState(0);
  const shown = useSharedValue(0);
  useEffect(() => {
    shown.set(withTiming(Math.max(0, Math.min(progress, 1)), { duration: 700, easing: Easing.out(Easing.cubic) }));
  }, [progress, shown]);

  const reveal = useAnimatedStyle(() => ({ width: width * (0.1 + 0.8 * shown.get()) }));
  const position = useAnimatedStyle(() => {
    const p = shown.get();
    return {
      transform: [
        { translateX: width * (0.1 + 0.8 * p) },
        { translateY: (57 - 128 * p * (1 - p)) * HEIGHT / 182 },
        { rotate: '-9deg' },
      ],
    };
  });
  const latest = [...meals].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt)).slice(-4);
  return (
    <View style={styles.field} onLayout={e => setWidth(e.nativeEvent.layout.width)} pointerEvents="none" importantForAccessibility="no-hide-descendants">
      <View style={[styles.art, { backgroundImage: `linear-gradient(to bottom, ${horizon}00, ${horizon} 65%)` }]} />
      <Image source={require('@/assets/orchard/field.png')} resizeMode="stretch" style={styles.art} fadeDuration={0} />
      <View style={[styles.fade, { backgroundImage: `linear-gradient(to bottom, ${colors.background}00, ${colors.background} 98%)` }]} />
      {width > 0 ? (
        <>
          <Animated.View style={[styles.clip, reveal]}>
            <Image source={require('@/assets/orchard/arc.png')} resizeMode="stretch" style={{ width, height: HEIGHT }} fadeDuration={0} />
          </Animated.View>
          <Animated.Image source={require('@/assets/meter/banana.png')} style={[styles.banana, position]} fadeDuration={0} />
        </>
      ) : null}
      {latest.map((meal, i) => <Plant key={meal.id} meal={meal} high={i % 2 === 0} />)}
    </View>
  );
}

function Plant({ meal, high }: { meal: Meal; high: boolean }) {
  const pending = usePendingPhoto(meal.id);
  return (
    <View style={[styles.plant, high && styles.high]}>
      <Sketch name="leaf" size={27} />
      <Animated.View entering={ZoomIn.duration(320)} style={styles.food}>
        {pending || meal.photo ? (
          <FoodPicture photo={meal.photo} uploading={pending?.photo} room={FOOD} round={60} />
        ) : (
          <MealIcon meal={meal} size={52} />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    height: HEIGHT,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
  art: { position: 'absolute', top: 0, left: 0, width: '100%', height: HEIGHT },
  fade: { position: 'absolute', bottom: 0, left: 0, right: 0, height: size.line },
  clip: { position: 'absolute', left: 0, top: 0, overflow: 'hidden' },
  banana: { position: 'absolute', left: -26, top: -19.5, width: 52, height: 39 },
  plant: {
    width: '22%',
    maxWidth: 88,
    alignItems: 'center',
    flexDirection: 'column-reverse',
    transform: [{ rotate: '7deg' }],
  },
  high: { marginBottom: spacing.sm, transform: [{ rotate: '-9deg' }] },
  food: { marginBottom: -spacing.sm },
});
