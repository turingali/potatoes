import { Pressable, useWindowDimensions } from 'react-native';

import { border, faded, iconSize, radius, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Sketch } from './hand-drawn';
import { Icon } from './icon';

/** Starts a recipe, from beside the Saved titles. Just a plus when there's no room. */
export function NewRecipeButton({ onPress }: { onPress: () => void }) {
  const styles = useStyles();
  const { width, fontScale } = useWindowDimensions();
  const roomy = width >= 360 && fontScale <= 1.15;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel="New recipe"
      style={({ pressed }) => [styles.button, roomy && styles.roomy, pressed && styles.pressed]}>
      {roomy ? (
        <>
          <Sketch name="pot" size={28} />
          <AppText variant="label" color="accent">
            Add
          </AppText>
        </>
      ) : (
        <Icon name="add" size={iconSize.md} color="accent" />
      )}
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    minWidth: size.compact,
    height: size.compact,
    borderRadius: radius.pill,
    borderWidth: border.touch,
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  roomy: {
    paddingLeft: spacing.sm,
    paddingRight: spacing.md,
  },
  pressed: {
    opacity: faded.pressed,
  },
}));
