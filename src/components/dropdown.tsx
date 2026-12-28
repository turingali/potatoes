import { useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, faded, iconSize, radius, size, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon } from './icon';

type Option<T extends string> = { value: T; label: string };

type Props<T extends string> = {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  /** What's being chosen, for screen readers — e.g. "Unit". */
  accessibilityLabel: string;
  /** "pill" for inline pickers (meal type), "field" to sit next to inputs (unit). */
  variant?: 'pill' | 'field';
  /** Shorter text for the button than the menu shows, e.g. "tbsp" vs "Tablespoons (tbsp)". */
  triggerLabel?: string;
};

const MENU_WIDTH = 220;
const ROW_HEIGHT = 44;

/**
 * Compact "Label ▾" button that opens a small menu anchored to it.
 * Plain React Native (no native module), so it works in Expo Go.
 */
export function Dropdown<T extends string>({
  value,
  options,
  onChange,
  accessibilityLabel,
  variant = 'pill',
  triggerLabel,
}: Props<T>) {
  const styles = useStyles();
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<{ x: number; y: number; height: number } | null>(null);
  const window = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const current = triggerLabel ?? options.find((o) => o.value === value)?.label ?? value;

  const open = () => {
    triggerRef.current?.measureInWindow((x, y, _w, height) => setAnchor({ x, y, height }));
  };
  const close = () => setAnchor(null);
  const pick = (v: T) => {
    close();
    if (v !== value) onChange(v);
  };

  // Place the menu below the button, or above it if there isn't room; keep it on screen.
  const menuHeight = Math.min(options.length * ROW_HEIGHT + spacing.sm * 2, window.height * 0.5);
  let menuStyle = {};
  if (anchor) {
    const below = anchor.y + anchor.height + spacing.xs;
    const fitsBelow = below + menuHeight < window.height - insets.bottom - spacing.lg;
    menuStyle = {
      top: fitsBelow ? below : Math.max(insets.top + spacing.lg, anchor.y - menuHeight - spacing.xs),
      left: Math.min(Math.max(spacing.lg, anchor.x), window.width - MENU_WIDTH - spacing.lg),
      maxHeight: menuHeight,
    };
  }

  return (
    <>
      <Pressable
        ref={triggerRef}
        onPress={open}
        hitSlop={spacing.sm}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${current}`}
        accessibilityHint="Opens a menu to change it"
        accessibilityState={{ expanded: !!anchor }}
        style={({ pressed }) => [
          styles.trigger,
          variant === 'field' ? styles.field : styles.pill,
          pressed && styles.triggerPressed,
        ]}>
        <AppText variant="label" color={variant === 'pill' ? 'accentPressed' : 'text'}>
          {current}
        </AppText>
        <Icon
          name="chevronDown"
          size={iconSize.sm}
          color={variant === 'pill' ? 'accentPressed' : 'textSecondary'}
        />
      </Pressable>

      <Modal visible={!!anchor} transparent animationType="fade" onRequestClose={close}>
        <Pressable
          style={styles.backdrop}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Close menu">
          <View style={[styles.menu, menuStyle]} accessibilityViewIsModal>
            <ScrollView bounces={false}>
              {options.map((o) => {
                const selected = o.value === value;
                return (
                  <Pressable
                    key={o.value}
                    onPress={() => pick(o.value)}
                    accessibilityRole="menuitem"
                    accessibilityState={{ selected }}
                    style={({ pressed }) => [styles.option, pressed && styles.optionPressed]}>
                    <AppText
                      variant="body"
                      color={selected ? 'accentPressed' : 'text'}
                      style={styles.optionLabel}>
                      {o.label}
                    </AppText>
                    {selected ? <Icon name="check" size={iconSize.sm} color="accentPressed" /> : null}
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </Pressable>
      </Modal>
    </>
  );
}

const useStyles = themedStyles((colors) => ({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  pill: {
    minHeight: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.accentSoft,
  },
  field: {
    minHeight: size.control,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: border.touch,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  triggerPressed: {
    opacity: faded.pressed,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.08)',
  },
  menu: {
    position: 'absolute',
    width: MENU_WIDTH,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: border.hold,
    borderColor: colors.border,
    shadowColor: colors.shadow,
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: ROW_HEIGHT,
    paddingHorizontal: spacing.lg,
  },
  optionPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  optionLabel: {
    flex: 1,
  },
}));
