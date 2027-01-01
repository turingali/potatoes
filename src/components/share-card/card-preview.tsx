import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { radius } from '@/constants/theme';
import { ThemeContext, themedStyles } from '@/lib/theme';

import { CARD } from './cards';

/** The most a card is shown at, for its real size. */
const SCALE = 0.4;
/** What the rest of a share sheet needs, and how much more when the phone's text is twice as big. */
const REST = { height: 360, bigText: 180 };

/** A card, small enough to sit on a share sheet. It looks the same whatever theme the phone is on. */
export function CardPreview({ children }: { children: ReactNode }) {
  const styles = useStyles();
  const { height, fontScale } = useWindowDimensions();
  // The sheet can't scroll, so on a small phone the card makes room for the buttons.
  const scale = Math.min(SCALE, Math.max(0.2, (height - REST.height - (fontScale - 1) * REST.bigText) / CARD.height));
  return (
    <View style={[styles.preview, { width: CARD.width * scale, height: CARD.height * scale }]} importantForAccessibility="no-hide-descendants">
      <View
        style={[
          styles.full,
          { left: (CARD.width * (scale - 1)) / 2, top: (CARD.height * (scale - 1)) / 2, transform: [{ scale }] },
        ]}>
        <ThemeContext value="day">{children}</ThemeContext>
      </View>
    </View>
  );
}

const useStyles = themedStyles(() => ({
  preview: {
    overflow: 'hidden',
    borderRadius: radius.lg,
  },
  full: {
    ...CARD,
    position: 'absolute',
  },
}));
