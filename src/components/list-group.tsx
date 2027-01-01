import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { border, card, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

/** One rounded card holding rows, with hairline dividers between them (inset past any thumbnail). */
export function ListGroup({ children, inset = spacing.lg }: { children: ReactNode; inset?: number }) {
  const styles = useStyles();
  const rows = Children.toArray(children).filter(Boolean);
  return (
    <View style={styles.group}>
      {rows.map((row, i) => (
        <Fragment key={isValidElement(row) ? row.key : i}>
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
  trailing?: ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  accessibilityHint?: string;
};

/** A list row you tap. */
export function ListRow({ title, subtitle, leading, value, trailing, onPress, accessibilityLabel, accessibilityHint }: RowProps) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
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
      {trailing}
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
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
}));
