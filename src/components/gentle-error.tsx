import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { PixelFrame, Sprite, type SpriteName } from './pixel';

type Props = {
  title: string;
  body: string;
  /** Buttons for the way forward. */
  children?: ReactNode;
  /** Defaults to the worried potato; the happy one suits empty states. */
  sprite?: SpriteName;
};

/** A calm, friendly card for failures and empty states: what happened, then what to do. */
export function GentleError({ title, body, children, sprite = 'potatoSad' }: Props) {
  return (
    <PixelFrame contentStyle={styles.panel}>
      <View style={styles.top} accessible accessibilityRole="summary" accessibilityLabel={`${title}. ${body}`}>
        <Sprite name={sprite} scale={6} />
        <AppText variant="heading" style={styles.center}>
          {title}
        </AppText>
        <AppText variant="body" color="textSecondary" style={styles.center}>
          {body}
        </AppText>
      </View>
      {children ? <View style={styles.actions}>{children}</View> : null}
    </PixelFrame>
  );
}

const styles = StyleSheet.create({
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
});
