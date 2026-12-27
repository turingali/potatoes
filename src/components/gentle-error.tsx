import type { ReactNode } from 'react';
import { View } from 'react-native';

import { spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { PixelFrame, Sprite } from './pixel';
import type { SpriteName } from './pixel-sprites';

type Props = {
  title: string;
  body: string;
  /** Buttons for the way forward. */
  children?: ReactNode;
  /** Defaults to the worried potato; the happy one suits empty states. */
  sprite?: SpriteName;
  /** No pixel frame: for quiet screens like Saved. */
  plain?: boolean;
};

/** A calm, friendly card for failures and empty states: what happened, then what to do. */
export function GentleError({ title, body, children, sprite = 'potatoSad', plain }: Props) {
  const styles = useStyles();
  const content = (
    <>
      <View style={styles.top} accessible accessibilityRole="summary" accessibilityLabel={`${title}. ${body}`}>
        <Sprite name={sprite} scale={6} />
        <AppText variant="heading" style={styles.center}>
          {title}
        </AppText>
        <AppText variant="body" color="textSecondary" style={styles.center}>
          {body}
        </AppText>
      </View>
      {children ? <View style={[styles.actions, plain && styles.actionsPlain]}>{children}</View> : null}
    </>
  );
  if (plain) return <View style={styles.plain}>{content}</View>;
  return <PixelFrame contentStyle={styles.panel}>{content}</PixelFrame>;
}

const useStyles = themedStyles((colors) => ({
  panel: {
    gap: spacing.lg,
    padding: spacing.xl,
    backgroundColor: colors.surface,
    borderColor: colors.woodDark,
  },
  top: {
    alignItems: 'center',
    gap: spacing.sm,
  },
  center: {
    textAlign: 'center',
  },
  actions: {
    gap: spacing.sm,
  },
  plain: {
    gap: spacing.lg,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.lg,
  },
  actionsPlain: {
    alignSelf: 'center',
  },
}));
