import { useRoute } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BAR_TITLE, border, radius, size, spacing } from '@/constants/theme';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';
import { isDrawnSheet } from '@/lib/typing-sheets';

import { HandText } from './hand-drawn';
import { RoundButton } from './round-button';

type Props = {
  /** Plain title. Ignored when `header` is given. */
  title?: string;
  /** Custom header content (left of the close button). */
  header?: ReactNode;
  /** Pinned to the bottom, above the keyboard — for totals and the main action. */
  footer?: ReactNode;
  /** What the close button does, when it isn't closing the page. */
  onClose?: () => void;
  children: ReactNode;
};

/** Chrome for form sheets: header with close button, scroll area, optional sticky footer. */
export function SheetFrame({ title, header, footer, onClose, children }: Props) {
  const styles = useStyles();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const drawn = isDrawnSheet(useRoute().name);

  const content = (
    <>
      <View style={styles.header}>
        <View style={styles.title}>
          {header ?? (
            <HandText size={BAR_TITLE} accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit>
              {title}
            </HandText>
          )}
        </View>
        <RoundButton icon="close" label="Close" onPress={onClose ?? (() => router.back())} />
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
    </>
  );

  return (
    <KeyboardAvoidingView behavior="padding" style={[styles.flex, drawn && styles.backdrop]}>
      {drawn ? <View style={[styles.panel, { marginTop: insets.top }]}>{content}</View> : content}
    </KeyboardAvoidingView>
  );
}

const useStyles = themedStyles((colors) => ({
  flex: {
    flex: 1,
  },
  backdrop: {
    backgroundColor: colors.scrim,
  },
  panel: {
    flex: 1,
    overflow: 'hidden',
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    backgroundColor: colors.background,
  },
  title: {
    flex: 1,
    minHeight: size.compact,
    justifyContent: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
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
    borderTopWidth: border.hold,
    borderTopColor: colors.border,
  },
}));
