import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { border, card, iconSize, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';

/** One rounded card holding rows, with hairline dividers between them (inset past any thumbnail). */
export function ListGroup({ children, inset = spacing.lg }: { children: ReactNode; inset?: number }) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {rows.map((row, i) => (
        <Fragment key={i}>
          {i > 0 ? <View style={[styles.divider, { marginLeft: inset }]} /> : null}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

type RowProps = {
  title: ReactNode;
  subtitle?: ReactNode;
  /** Thumbnail or icon on the left. */
  leading?: ReactNode;
  /** Small value on the right, e.g. "520 kcal". */
  value?: string;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
  /** A secondary action on the right, e.g. edit. */
  action?: { icon: IconName; label: string; onPress: () => void };
};

/** A list row: tap the row for the main action; an optional trailing button for a second one. */
export function ListRow({ title, subtitle, leading, value, onPress, accessibilityLabel, accessibilityHint, action }: RowProps) {
  const styles = useStyles();
  return (
    <View style={styles.row}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel}
        accessibilityHint={accessibilityHint}
        style={({ pressed }) => [styles.main, pressed && styles.pressed]}>
        {leading}
        <View style={styles.text}>
          {typeof title === 'string' ? (
            <AppText variant="row" numberOfLines={1}>
              {title}
            </AppText>
          ) : (
            title
          )}
          {typeof subtitle === 'string' ? (
            <AppText variant="caption" color="textSecondary" numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : (
            subtitle
          )}
        </View>
        {value ? (
          <AppText variant="caption" color="textSecondary">
            {value}
          </AppText>
        ) : null}
      </Pressable>
      {action ? (
        <Pressable
          onPress={action.onPress}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel={action.label}
          style={({ pressed }) => [styles.action, pressed && styles.pressed]}>
          <Icon name={action.icon} size={iconSize.sm} color="textTertiary" />
        </Pressable>
      ) : null}
    </View>
  );
}

/** The last row of a group that adds another item. */
export function AddRow({ label, onPress }: { label: string; onPress: () => void }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.add, pressed && styles.pressed]}>
      <Icon name="add" size={iconSize.sm} color="accent" />
      <AppText variant="label" color="accent">
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  group: {
    ...card(colors),
    overflow: 'hidden',
  },
  divider: {
    height: border.hold,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  main: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: size.row,
    paddingVertical: spacing.md,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
  },
  text: {
    flex: 1,
    gap: 2,
  },
  action: {
    width: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  add: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: size.line,
    paddingHorizontal: spacing.lg,
  },
}));
