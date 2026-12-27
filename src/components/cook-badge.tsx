import { Image } from 'expo-image';
import { useState } from 'react';
import { View } from 'react-native';

import { themedStyles } from '@/lib/theme';

import { HandText } from './hand-drawn';

// Blues dark enough for a white initial; each cook always gets the same one.
const TONES = ['#2A42AA', '#4F68CC', '#5B74D6', '#3C54B8'];

export function toneFor(username: string) {
  let h = 0;
  for (const ch of username) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/**
 * A cook's badge in the Tavern: their account photo, or their initial on a blue of their own
 * when there's no photo (or it fails to load). Real names are never shown, only cook names.
 */
export function CookBadge({
  username,
  pictureUrl,
  size = 32,
}: {
  username: string;
  pictureUrl?: string | null;
  size?: number;
}) {
  const styles = useStyles();
  const [failed, setFailed] = useState(false);
  if (pictureUrl && !failed) {
    return (
      <Image
        source={{ uri: pictureUrl }}
        style={[styles.badge, styles.photo, { width: size, height: size }]}
        contentFit="cover"
        onError={() => setFailed(true)}
        accessibilityIgnoresInvertColors
        accessible={false}
      />
    );
  }
  return (
    <View
      style={[styles.badge, { width: size, height: size, backgroundColor: toneFor(username) }]}
      importantForAccessibility="no-hide-descendants">
      <HandText size={Math.round(size * 0.65)} color="onPhoto">
        {username.charAt(0).toUpperCase()}
      </HandText>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  photo: {
    backgroundColor: colors.surfaceMuted,
  },
}));
