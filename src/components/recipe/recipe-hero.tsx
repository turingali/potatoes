import { useEffect, useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { CookiePhoto } from '@/components/cookie-shape';
import { themedStyles, useColors } from '@/lib/theme';

const petals = Array.from({ length: 12 }, (_, i) => {
  const angle = (i * Math.PI) / 6;
  return { x: (118 + 118 * Math.sin(angle)) / 310, y: (118 - 118 * Math.cos(angle)) / 310 };
});

type Props = {
  uri?: string;
  step?: string;
  index: number;
  count: number;
  servings: number;
};

export function RecipeHero({ uri, step, index, count, servings }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const width = Math.min(useWindowDimensions().width, 480);
  const size = width * 0.79;
  const minutes = Number(step?.match(/(?:^|\s)(\d{1,3}(?:\.\d+)?)\s*min(?:ute)?s?\b/i)?.[1] ?? 0);
  const duration = Math.round(minutes * 60);
  const [seconds, setSeconds] = useState(duration);
  const [endTime, setEndTime] = useState<number | null>(null);
  useEffect(() => {
    if (!endTime) return;
    const timer = setInterval(() => {
      const remaining = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
      setSeconds(remaining);
      if (!remaining) setEndTime(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [endTime]);

  const toggle = () => {
    if (endTime) setEndTime(null);
    else {
      const remaining = seconds || duration;
      setSeconds(remaining);
      setEndTime(Date.now() + remaining * 1000);
    }
  };
  const progress = duration ? 1 - seconds / duration : count ? index / count : 0;
  const time = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  const label = endTime ? 'Tap to pause' : !seconds ? 'Done · restart' : seconds < duration ? 'Tap to resume' : 'Tap to start';

  return (
    <View style={[styles.hero, { width, height: size + (uri ? width * 0.21 : 0) }]}>
      {uri ? (
        <View style={{ position: 'absolute', top: -width * 0.13, left: -width * 0.2 }}>
          <CookiePhoto kind="scallop" uri={uri} size={width * 0.78} background={colors.background} />
        </View>
      ) : null}
      <View style={[styles.badge, { width: size, height: size, right: uri ? -width * 0.06 : (width - size) / 2 }]}>
        {petals.map(({ x, y }, i) => (
          <View
            key={i}
            style={[
              styles.petal,
              { left: x * size, top: y * size },
              i < Math.floor(progress * 12) && styles.elapsed,
            ]}
          />
        ))}
        <Pressable
          style={styles.face}
          disabled={!minutes}
          accessibilityRole={minutes ? 'button' : 'text'}
          accessibilityLabel={minutes ? `Step timer, ${time}. ${label}` : undefined}
          onPress={toggle}>
          <AppText
            numberOfLines={1}
            adjustsFontSizeToFit
            color="onAccent"
            style={[styles.value, { fontSize: size * (minutes >= 100 ? 0.18 : minutes >= 10 ? 0.22 : 0.26), lineHeight: size * 0.31 }]}>
            {minutes ? time : count ? `${index + 1}/${count}` : servings}
          </AppText>
          <AppText color="onAccent" variant="label">
            {minutes ? label : count ? 'Cooking step' : servings === 1 ? 'Serving' : 'Servings'}
          </AppText>
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  hero: { alignSelf: 'center' },
  badge: {
    position: 'absolute',
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  petal: {
    position: 'absolute',
    width: '24%',
    height: '24%',
    borderRadius: 100,
    backgroundColor: colors.accentFill,
  },
  elapsed: { backgroundColor: colors.surface },
  face: {
    width: '79%',
    height: '79%',
    borderRadius: 200,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentFill,
  },
  value: {
    width: '90%',
    textAlign: 'center',
    fontFamily: 'RoundedBlack',
    letterSpacing: -3,
  },
}));
