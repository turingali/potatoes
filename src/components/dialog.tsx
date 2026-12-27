import { useSyncExternalStore } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';

export type DialogAction = {
  text: string;
  /** cancel: the way out (also Android back). destructive: deletes or signs out. */
  style?: 'default' | 'cancel' | 'destructive';
  onPress?: () => void;
};

type DialogRequest = { title: string; message?: string; actions: DialogAction[] };

// One dialog at a time; later ones wait their turn.
let queue: DialogRequest[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

/**
 * The app's themed replacement for Alert.alert, with the same arguments.
 * With no actions it shows a single "Got it" button.
 */
export function showAlert(title: string, message?: string, actions?: DialogAction[]) {
  queue = [...queue, { title, message, actions: actions?.length ? actions : [{ text: 'Got it' }] }];
  emit();
}

function useCurrentDialog() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => queue[0],
    () => undefined, // server render (web): no dialog open
  );
}

function close(action?: DialogAction) {
  queue = queue.slice(1);
  emit();
  action?.onPress?.();
}

/** Renders whichever dialog is showing. Mount once, near the root. */
export function DialogHost() {
  const styles = useStyles();
  const dialog = useCurrentDialog();
  if (!dialog) return null;

  const cancel = dialog.actions.find((a) => a.style === 'cancel');
  // Cancel goes first (left/top); the main action last, where the thumb lands.
  const ordered = [...dialog.actions].sort((a, b) => Number(b.style === 'cancel') - Number(a.style === 'cancel'));
  const stacked = ordered.length > 2 || ordered.some((a) => a.text.length > 16);

  return (
    <Modal
      visible
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => close(cancel)}>
      <Pressable
        style={styles.backdrop}
        onPress={cancel ? () => close(cancel) : undefined}
        accessible={false}>
        {/* Swallow taps on the card so they don't close it. */}
        <Pressable style={styles.card} accessibilityRole="alert" onPress={() => {}}>
          <AppText variant="heading">{dialog.title}</AppText>
          {dialog.message ? (
            <AppText variant="body" color="textSecondary">
              {dialog.message}
            </AppText>
          ) : null}
          <View style={[styles.actions, stacked && styles.actionsStacked]}>
            {(stacked ? [...ordered].reverse() : ordered).map((a) => (
              <View key={a.text} style={stacked ? undefined : styles.actionCell}>
                <Button
                  label={a.text}
                  variant={
                    a.style === 'destructive' ? 'destructive' : a.style === 'cancel' ? 'secondary' : 'primary'
                  }
                  onPress={() => close(a)}
                />
              </View>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const useStyles = themedStyles((colors) => ({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xl,
    backgroundColor: 'rgba(29,28,26,0.45)',
  },
  card: {
    gap: spacing.md,
    padding: spacing.xl,
    borderRadius: radius.xl,
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    maxWidth: 420,
    width: '100%',
    alignSelf: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
  },
  actionsStacked: {
    flexDirection: 'column',
  },
  actionCell: {
    flex: 1,
  },
}));
