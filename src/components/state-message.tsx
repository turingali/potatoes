import { StyleSheet, View } from 'react-native';

import { spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { Button } from './button';
import type { IconName } from './icon';

type Props = {
  title: string;
  description?: string;
  action?: { label: string; onPress: () => void; icon?: IconName };
};

/** Empty and error states: what happened, and one clear next step. */
export function StateMessage({ title, description, action }: Props) {
  return (
    <View style={styles.container}>
      <AppText variant="heading" style={styles.center}>
        {title}
      </AppText>
      {description ? (
        <AppText variant="body" color="textSecondary" style={styles.center}>
          {description}
        </AppText>
      ) : null}
      {action ? (
        <View style={styles.action}>
          <Button label={action.label} onPress={action.onPress} icon={action.icon} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xxl,
    paddingHorizontal: spacing.xl,
  },
  center: {
    textAlign: 'center',
  },
  action: {
    marginTop: spacing.md,
  },
});
