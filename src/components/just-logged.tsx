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
import { HandText } from './hand-drawn';

type Props = {
  logged: Logged | null;
  /** The tab bar's. */
  width: number;
  height: number;
  /** How far up it sits over the plate, and how much narrower it is beside a small one. */
  above: number;
  beside: number;
};

/** Says a meal was logged in one tap, or removed, with Undo. It sits above the plate, and beside it once it's small. */
export function JustLogged({ logged, width, height, above, beside }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const router = useRouter();
  const squeezed = useSqueezed();
  const place = useAnimatedStyle(() => {
    const down = squeezed.get();
    return { width: width - beside * down, bottom: above * (1 - down) };
  });
  if (!logged) return null;

  const { name, mealId, eatenAt, mealType, removed, none } = logged;
  const busy = isBusy(logged);
  const doing = removed ? 'Removing…' : 'Logging…';
  const day = isToday(eatenAt) ? 'Today' : isYesterday(eatenAt) ? 'Yesterday' : format(eatenAt, 'd MMM');
  return (
    <Animated.View pointerEvents="box-none" entering={FadeInDown.duration(200)} exiting={FadeOutDown.duration(150)} style={styles.stage}>
      <Animated.View accessibilityLiveRegion="polite" style={[styles.pill, { height }, place]}>
        <View style={styles.text}>
          <HandText size={25} numberOfLines={1} maxFontSizeMultiplier={1.1}>
            {name}
          </HandText>
          <AppText
            variant="caption"
            color="textSecondary"
            numberOfLines={1}
            maxFontSizeMultiplier={1.3}
            accessibilityLabel={mealId ? `${removed ? 'Removed' : 'Logged'}, ${day}, ${MEAL_TYPE_LABELS[mealType]}` : undefined}>
            {busy ? doing : none ? `None to remove · ${day}` : removed ? `Removed · ${day}` : `${day} · ${MEAL_TYPE_LABELS[mealType]}`}
          </AppText>
        </View>
        {busy ? <ActivityIndicator size={iconSize.md} color={colors.accent} style={styles.busy} /> : null}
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
      <HandText size={22} maxFontSizeMultiplier={1.1}>
        {label}
      </HandText>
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
    paddingLeft: spacing.lg + spacing.xs,
    paddingRight: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: border.hold,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    boxShadow: `0px 8px 26px ${colors.shadow}33`,
  },
  text: {
    flex: 1,
  },
  busy: {
    marginRight: spacing.lg,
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
