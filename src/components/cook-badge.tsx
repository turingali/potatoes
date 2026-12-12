import { StyleSheet, View } from 'react-native';

import { PixelText } from './pixel';

// Warm, readable-on-white tones; each cook always gets the same one.
const TONES = ['#C4541C', '#4F7CAC', '#5B8C5A', '#8E6BB0', '#B9851A', '#A0442F', '#3E7C7C', '#7A5320'];

function toneFor(username: string) {
  let h = 0;
  for (const ch of username) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length];
}

/**
 * A cook's badge in the Tavern: their initial on a colour of their own. The Tavern never shows
 * account photos or real names, only cook names.
 */
export function CookBadge({ username, size = 32 }: { username: string; size?: number }) {
  return (
    <View
      style={[styles.badge, { width: size, height: size, backgroundColor: toneFor(username) }]}
      importantForAccessibility="no-hide-descendants">
      <PixelText size={Math.round(size * 0.4)} bold color="onAccent">
        {username.charAt(0).toUpperCase()}
      </PixelText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
  },
});
