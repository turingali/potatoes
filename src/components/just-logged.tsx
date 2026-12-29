import { format, isToday, isYesterday } from 'date-fns';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown, useAnimatedStyle } from 'react-native-reanimated';

import { border, faded, iconSize, radius, spacing } from '@/constants/theme';
import { useSqueezed } from '@/lib/hide-on-scroll';
import { hideJustLogged, isBusy, undoLast, type JustLogged as Logged } from '@/lib/log-again';
import { MEAL_TYPE_LABELS } from '@/lib/meals';
import { useRouter } from '@/lib/navigation';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

type Props = {
  logged: Logged | null;
  /** The tab bar's. */
  width: number;
  /** The tab bar's height, which the message shares, and the space between the two. */
  height: number;
  gap: number;
};

/** Says a meal was logged in one tap, or removed, with Undo. It sits above the tabs, and beside them once they're squeezed. */
export function JustLogged({ logged, width, height, gap }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const squeezed = useSqueezed();
  const place = useAnimatedStyle(() => {
    const beside = squeezed.get();
    return { width: width - (height + gap) * beside, bottom: (height + gap) * (1 - beside) };
  });
  if (!logged) return null;

  const { name, mealId, eatenAt, mealType, removed, none } = logged;
  const busy = isBusy(logged);
  const added = !removed && !none;
  const doing = removed ? 'Removing…' : 'Logging…';
  const day = isToday(eatenAt) ? 'Today' : isYesterday(eatenAt) ? 'Yesterday' : format(eatenAt, 'd MMM');
  return (
    <Animated.View pointerEvents="box-none" entering={FadeInDown.duration(200)} exiting={FadeOutDown.duration(150)} style={styles.stage}>
      <Animated.View accessibilityLiveRegion="polite" style={[styles.pill, { height }, place]}>
        {busy ? (
          <ActivityIndicator size={iconSize.md} color={colors.accent} />
        ) : (
          <Icon name={added ? 'check' : 'trash'} size={iconSize.md} color={added ? 'accent' : 'textSecondary'} />
        )}
        <View style={styles.text}>
          <AppText variant="row" numberOfLines={1} maxFontSizeMultiplier={1.3}>
            {name}
          </AppText>
          <AppText
            variant="caption"
            color="textSecondary"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel={mealId ? `${removed ? 'Removed' : 'Logged'}, ${day}, ${MEAL_TYPE_LABELS[mealType]}` : undefined}>
            {busy ? doing : none ? `None to remove · ${day}` : removed ? `Removed · ${day}` : `${day} · ${MEAL_TYPE_LABELS[mealType]}`}
          </AppText>
        </View>
        {mealId ? (
          <>
            <Action label="Undo" hint={`Undo ${removed ? 'removing' : 'logging'} ${name}`} onPress={() => void undoLast(logged)} />
            {removed ? null : (
              <Action
                label="Edit"
                hint={`Edit ${name}`}
                onPress={() => {
                  hideJustLogged();
                  router.push({ pathname: '/log-meal', params: { id: mealId } });
                }}
              />
            )}
          </>
        ) : null}
      </Animated.View>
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
      <AppText variant="label" color="accent" maxFontSizeMultiplier={1.3}>
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  stage: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    right: 0,
  },
  pill: {
    position: 'absolute',
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: spacing.lg,
    paddingRight: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: border.hold,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  text: {
    flex: 1,
    marginLeft: spacing.md,
  },
  action: {
    minHeight: 48,
    paddingHorizontal: spacing.sm,
    justifyContent: 'center',
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
