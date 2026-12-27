import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { HandFrame, Sketch, type SketchName } from './hand-drawn';

type Props = {
  title: string;
  body: string;
  /** Buttons for the way forward. */
  children?: ReactNode;
  /** Defaults to the worried potato; the happy one suits empty states. */
  sketch?: SketchName;
  /** No outline: for quiet screens like Saved. */
  plain?: boolean;
};

/** A calm, friendly card for failures and empty states: what happened, then what to do. */
export function GentleError({ title, body, children, sketch = 'potatoSad', plain }: Props) {
  const content = (
    <>
      <View style={styles.top} accessible accessibilityRole="summary" accessibilityLabel={`${title}. ${body}`}>
        <Sketch name={sketch} size={110} />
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
  return <HandFrame contentStyle={styles.panel}>{content}</HandFrame>;
}

const styles = StyleSheet.create({
  panel: {
    gap: spacing.lg,
    padding: spacing.xl,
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
});
