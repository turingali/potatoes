import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions } from 'react-native';

import { AppText } from '@/components/app-text';
import { CookieShape } from '@/components/cookie-shape';
import { useColors } from '@/lib/theme';

type Props = {
  label: string;
  loading: boolean;
  disabled?: boolean;
  onPress: () => void;
};

export function MealAction({ label, loading, disabled, onPress }: Props) {
  const colors = useColors();
  const { width, height } = useWindowDimensions();
  const size = Math.min(128, Math.max(84, height * 0.15), width * 0.33);
  const [verb, ...detail] = label.split(' ');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => (pressed || disabled) && styles.muted}>
      <CookieShape kind="burst" color={colors.text} size={size}>
        {loading ? (
          <ActivityIndicator color={colors.background} />
        ) : (
          <>
            <AppText
              color="background"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.verb, { width: size * 0.76, fontSize: size * 0.27, lineHeight: size * 0.3 }]}>
              {verb}
            </AppText>
            <AppText
              variant="label"
              color="background"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.detail, { width: size * 0.72 }]}>
              {detail.join(' ')}
            </AppText>
          </>
        )}
      </CookieShape>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  verb: { fontFamily: 'RoundedBlack', letterSpacing: -1, textAlign: 'center' },
  detail: { textAlign: 'center' },
  muted: { opacity: 0.6 },
});
