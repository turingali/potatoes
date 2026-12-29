import { format, isToday, isYesterday } from 'date-fns';
import { Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';

import { faded, radius, spacing } from '@/constants/theme';
import { hideJustLogged, undoLogged, useJustLogged } from '@/lib/log-again';
import { MEAL_TYPE_LABELS } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

/** Says a meal was logged in one tap, with Undo and Edit, just above the tab bar. */
export function JustLogged({ bottom }: { bottom: number }) {
  const styles = useStyles();
  const router = useRouter();
  const logged = useJustLogged();
  if (!logged) return null;

  const { name, mealId, eatenAt, mealType } = logged;
  const day = isToday(eatenAt) ? 'Today' : isYesterday(eatenAt) ? 'Yesterday' : format(eatenAt, 'EEE d MMM');
  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      exiting={FadeOutDown.duration(150)}
      accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom }]}>
      <View style={styles.text}>
        <AppText variant="row" color="onAccent" numberOfLines={1}>
          {mealId ? 'Logged' : 'Logging'} {name}
        </AppText>
        <AppText variant="caption" color="onAccent" numberOfLines={1}>
          {day} · {MEAL_TYPE_LABELS[mealType]}
        </AppText>
      </View>
      {mealId ? (
        <>
          <Action label="Undo" hint={`Undo logging ${name}`} onPress={() => void undoLogged(logged)} />
          <Action
            label="Edit"
            hint={`Edit ${name}`}
            onPress={() => {
              hideJustLogged();
              router.push({ pathname: '/log-meal', params: { id: mealId } });
            }}
          />
        </>
      ) : null}
    </Animated.View>
  );
}

function Action({ label, hint, onPress }: { label: string; hint: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={hint}
      style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
      <AppText variant="label" color="onAccent" style={styles.actionText}>
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  toast: {
    position: 'absolute',
    left: spacing.lg,
    right: spacing.lg,
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 56,
    paddingLeft: spacing.lg,
    paddingRight: spacing.xs,
    backgroundColor: colors.accentFill,
    borderRadius: radius.lg,
  },
  text: {
    flex: 1,
    paddingVertical: spacing.sm,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: spacing.md,
    justifyContent: 'center',
  },
  actionText: {
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
