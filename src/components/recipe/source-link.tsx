import { Linking, Pressable, StyleSheet } from 'react-native';

import type { Recipe } from '@/api/generated/model';
import { AppText } from '@/components/app-text';
import { faded } from '@/constants/theme';

const HANDLE = /^[A-Za-z0-9._]{1,30}$/;

/** "@username" (opens the reel in Instagram); older imports stored a display name, so those just say "Instagram". */
export function SourceLink({ recipe }: { recipe: Recipe }) {
  const source = recipe.source;
  if (!source) {
    return (
      <AppText variant="caption" color="textSecondary">
        {recipe.written ? 'Written by you' : 'From a video you uploaded'}
      </AppText>
    );
  }
  const handle = source.author && HANDLE.test(source.author) ? `@${source.author}` : null;
  return (
    <Pressable
      onPress={() => void Linking.openURL(source.url)}
      hitSlop={8}
      accessibilityRole="link"
      accessibilityLabel={`Open the reel${handle ? ` by ${handle}` : ''} on Instagram`}
      style={({ pressed }) => [styles.source, pressed && styles.dim]}>
      <AppText variant="label" color="accent" numberOfLines={1}>
        {handle ?? 'View on Instagram'}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  source: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  dim: {
    opacity: faded.pressed,
  },
});
