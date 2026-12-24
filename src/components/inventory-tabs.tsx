import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/constants/theme';

import { AppText } from './app-text';
import { Icon } from './icon';
import { PixelText, Sprite, type SpriteName } from './pixel';

export type InventoryTab<K extends string> = { key: K; label: string; sprite: SpriteName; count?: number };

type Props<K extends string> = {
  tabs: InventoryTab<K>[];
  selected: K;
  onSelect: (key: K) => void;
  children: ReactNode;
};

const BORDER = 2;

/**
 * Wooden tabs sitting on top of a parchment panel, like a game's inventory. The selected tab
 * is parchment and opens into the panel; the others are wood.
 */
export function InventoryTabs<K extends string>({ tabs, selected, onSelect, children }: Props<K>) {
  return (
    <View>
      <View style={styles.tabs} accessibilityRole="tablist">
        {tabs.map((tab) => {
          const active = tab.key === selected;
          return (
            <Pressable
              key={tab.key}
              onPress={() => onSelect(tab.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={tab.count != null ? `${tab.label}, ${tab.count}` : tab.label}
              hitSlop={4}
              style={({ pressed }) => [styles.tab, active ? styles.tabActive : pressed ? styles.tabPressed : styles.tabIdle]}>
              <Sprite name={tab.sprite} scale={2} silhouette={active ? undefined : colors.woodLight} />
              <PixelText size={10} bold color={active ? 'text' : 'surface'}>
                {tab.label.toUpperCase()}
              </PixelText>
              {tab.count ? (
                <View style={[styles.count, !active && styles.countIdle]}>
                  <PixelText size={8} bold color={active ? 'text' : 'woodDark'}>
                    {tab.count > 99 ? '99+' : tab.count}
                  </PixelText>
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <View style={styles.panelOuter}>
        <View style={styles.panelShadow} />
        <View style={styles.panel}>{children}</View>
      </View>
    </View>
  );
}

/** An empty inventory slot that adds something: dashed, with a ＋. */
export function AddSlot({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.addSlot, pressed && styles.addSlotPressed]}>
      <Icon name="add" size={18} color="wood" />
      <AppText variant="label" color="wood">
        {label}
      </AppText>
    </Pressable>
  );
}

/** Shared look for a filled slot (a saved meal or recipe row) inside the panel. */
export const slotStyle = {
  backgroundColor: colors.background,
  borderWidth: BORDER,
  borderColor: colors.border,
} as const;

const styles = StyleSheet.create({
  addSlot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    minHeight: 52,
    borderWidth: BORDER,
    borderStyle: 'dashed',
    borderColor: colors.woodLight,
  },
  addSlotPressed: {
    backgroundColor: colors.surfaceMuted,
  },
  tabs: {
    flexDirection: 'row',
    gap: spacing.xs,
    paddingLeft: spacing.sm,
    zIndex: 1,
  },
  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    minHeight: 44,
    paddingHorizontal: spacing.md,
    borderWidth: BORDER,
    borderBottomWidth: 0,
    borderColor: colors.woodDark,
  },
  tabActive: {
    backgroundColor: colors.surface,
    // Covers the panel's top border so the tab opens into it.
    marginBottom: -BORDER,
    paddingBottom: BORDER,
  },
  tabIdle: {
    backgroundColor: colors.wood,
    marginTop: spacing.xs,
  },
  tabPressed: {
    backgroundColor: colors.woodDark,
    marginTop: spacing.xs,
  },
  count: {
    minWidth: 18,
    paddingHorizontal: 3,
    paddingVertical: 1,
    alignItems: 'center',
    backgroundColor: colors.gold,
  },
  countIdle: {
    backgroundColor: colors.woodLight,
  },
  panelOuter: {
    paddingRight: 3,
    paddingBottom: 3,
  },
  panelShadow: {
    position: 'absolute',
    top: 3,
    left: 3,
    right: 0,
    bottom: 0,
    backgroundColor: colors.woodDark,
  },
  panel: {
    borderWidth: BORDER,
    borderColor: colors.woodDark,
    backgroundColor: colors.surface,
    padding: spacing.md,
    gap: spacing.sm,
  },
});
