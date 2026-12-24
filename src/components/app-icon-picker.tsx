import { requireOptionalNativeModule } from 'expo';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/app-text';
import { colors, radius, spacing } from '@/constants/theme';

const icons = [
  { name: null, image: require('@/assets/images/icon.png') },
  { name: 'Bunch', image: require('@/assets/images/bunch.png') },
  { name: 'Christmas', image: require('@/assets/images/christmas.png') },
  { name: 'Fresh', image: require('@/assets/images/fresh.png') },
  { name: 'Midnight', image: require('@/assets/images/midnight.png') },
];

const launcher = requireOptionalNativeModule<
  Pick<typeof import('expo-alternate-app-icons'), 'supportsAlternateIcons' | 'getAppIconName' | 'setAlternateAppIcon'>
>('ExpoAlternateAppIcons');

export function AppIconPicker() {
  const [active, setActive] = useState(() => launcher?.supportsAlternateIcons ? launcher.getAppIconName() : null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!launcher?.supportsAlternateIcons) return null;

  async function select(name: string | null) {
    if (!launcher || saving || name === active) return;
    setSaving(true);
    setFailed(false);
    try {
      await launcher.setAlternateAppIcon(name);
      const current = launcher.getAppIconName();
      setActive(current);
      setFailed(current !== name);
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={styles.section}>
      <AppText variant="label" color="textSecondary" accessibilityRole="header">
        App icon
      </AppText>
      <View style={styles.row} accessibilityRole="radiogroup">
        {icons.map(({ name, image }) => {
          const selected = name === active;
          const label = name ?? 'Classic';
          return (
            <Pressable
              key={label}
              accessibilityRole="radio"
              accessibilityLabel={label}
              accessibilityState={{ checked: selected, disabled: saving }}
              disabled={saving}
              onPress={() => select(name)}
              style={({ pressed }) => [styles.option, pressed && styles.pressed]}>
              <View style={[styles.frame, selected && styles.selected]}>
                <Image source={image} style={styles.image} />
                {selected && <AppText style={styles.check} color="onAccent" variant="caption">✓</AppText>}
              </View>
              <AppText variant="caption" color={selected ? 'text' : 'textSecondary'}>{label}</AppText>
            </Pressable>
          );
        })}
      </View>
      {failed && (
        <AppText variant="caption" color="danger" accessibilityLiveRegion="polite">
          Couldn’t change the app icon. Try again.
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.sm },
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    rowGap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
  },
  option: { flexBasis: '33%', minWidth: 68, alignItems: 'center', gap: spacing.xs },
  pressed: { opacity: 0.65 },
  frame: { padding: 2, borderRadius: radius.lg, borderWidth: 2, borderColor: 'transparent' },
  selected: { borderColor: colors.accent },
  image: { width: 52, height: 52, borderRadius: radius.md },
  check: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    lineHeight: 20,
    textAlign: 'center',
    backgroundColor: colors.accent,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
});
