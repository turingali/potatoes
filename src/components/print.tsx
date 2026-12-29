import type { ReactNode } from 'react';
import { useWindowDimensions, View } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { ThemeContext, themedStyles, useColors } from '@/lib/theme';

import { Sketch } from './hand-drawn';

const MAX_WIDTH = 292;
/** Room for its tilted corners at the page's edges. */
const MARGIN = 28;
/** How tall a print's photo is for its width. */
export const PRINT_RATIO = 0.84;

/** How wide a print is on a page. */
export function usePrintWidth() {
  return Math.min(MAX_WIDTH, useWindowDimensions().width - 2 * MARGIN);
}

/** The print's shadow falls on the page, so it takes the page's colour. */
export const printShadow = (color: string) => `0px 8px 20px ${color}4D`;

type Props = {
  /** Fills the photo's place. */
  photo: ReactNode;
  tilt: string;
  /** Held up by a pin, like on the Tavern's board. */
  pinned?: boolean;
  /** Written under the photo. */
  children: ReactNode;
};

/** A dish as an instant print: white paper in both themes, with its name written under the photo. */
export function Print({ photo, tilt, pinned, children }: Props) {
  const { shadow } = useColors();
  const width = usePrintWidth();
  return (
    <ThemeContext value="day">
      <Paper shadow={shadow} width={width} tilt={tilt} pinned={pinned} photo={photo}>
        {children}
      </Paper>
    </ThemeContext>
  );
}

function Paper({ photo, tilt, pinned, children, width, shadow }: Props & { width: number; shadow: string }) {
  const styles = useStyles();
  return (
    <View style={[styles.paper, { width, boxShadow: printShadow(shadow), transform: [{ rotate: tilt }] }]}>
      {pinned ? (
        <View style={styles.pin} pointerEvents="none">
          <Sketch name="pin" size={30} />
        </View>
      ) : null}
      <View style={styles.photo}>{photo}</View>
      <View style={styles.words}>{children}</View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  paper: {
    alignSelf: 'center',
    padding: spacing.md,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
  },
  pin: {
    position: 'absolute',
    top: -16,
    alignSelf: 'center',
    zIndex: 1,
  },
  photo: {
    aspectRatio: 1 / PRINT_RATIO,
    overflow: 'hidden',
    borderRadius: spacing.xs,
    backgroundColor: colors.surfaceMuted,
  },
  words: {
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
}));
