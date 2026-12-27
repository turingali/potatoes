import { useRouter } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

type Props = {
  /** Plain title. Ignored when `header` is given. */
  title?: string;
  /** Custom header content (left of the close button). */
  header?: ReactNode;
  /** Pinned to the bottom, above the keyboard — for totals and the main action. */
  footer?: ReactNode;
  children: ReactNode;
};

/** Chrome for form sheets: header with close button, scroll area, optional sticky footer. */
export function SheetFrame({ title, header, footer, children }: Props) {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView behavior="padding" style={styles.flex}>
      <View style={styles.header}>
        <View style={styles.flex}>
          {header ?? (
            <AppText variant="heading" accessibilityRole="header">
              {title}
            </AppText>
          )}
        </View>
        <Pressable
          onPress={() => router.back()}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={({ pressed }) => [styles.close, pressed && styles.closePressed]}>
          <Icon name="close" size={16} color="textSecondary" />
        </Pressable>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingBottom: footer ? spacing.xl : insets.bottom + spacing.xl },
        ]}
        keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>

      {footer ? (
        <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
          {footer}
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.lg,
  },
  close: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closePressed: {
    backgroundColor: colors.border,
  },
  content: {
    paddingHorizontal: spacing.lg,
    gap: spacing.xl,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
}));
