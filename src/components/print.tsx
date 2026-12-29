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

/** The least a print's photo is wide, so its name still fits under a very tall one. */
const MIN_PHOTO = 160;
/** The most of the screen's height a photo in its own shape takes. */
const MAX_HEIGHT = 0.52;

/** The print's shadow falls on the page, so it takes the page's colour. */
export const printShadow = (color: string) => `0px 8px 20px ${color}4D`;

type Props = {
  /** Fills the photo's place. */
  photo: ReactNode;
  /** The photo's own size, to show all of it. Otherwise every print has the same shape. */
  size?: { width: number; height: number };
  tilt: string;
  /** Held up by a pin, like on the Tavern's board. */
  pinned?: boolean;
  /** Written under the photo. */
  children: ReactNode;
};

/** A dish as an instant print: white paper in both themes, with its name written under the photo. */
export function Print({ photo, size, tilt, pinned, children }: Props) {
  const { shadow } = useColors();
  const widest = usePrintWidth();
  const window = useWindowDimensions();
  const ratio = size?.width && size.height ? size.width / size.height : 1 / PRINT_RATIO;
  const edges = 2 * spacing.md;
  const width = size
    ? Math.min(widest, Math.max(MIN_PHOTO, window.height * MAX_HEIGHT * ratio) + edges)
    : widest;
  return (
    <ThemeContext value="day">
      <Paper shadow={shadow} width={width} ratio={ratio} tilt={tilt} pinned={pinned} photo={photo}>
        {children}
      </Paper>
    </ThemeContext>
  );
}

type PaperProps = Omit<Props, 'size'> & { width: number; ratio: number; shadow: string };

function Paper({ photo, tilt, pinned, children, width, ratio, shadow }: PaperProps) {
  const styles = useStyles();
  return (
    <View style={[styles.paper, { width, boxShadow: printShadow(shadow), transform: [{ rotate: tilt }] }]}>
      {pinned ? (
        <View style={styles.pin} pointerEvents="none">
          <Sketch name="pin" size={30} />
        </View>
      ) : null}
      <View style={[styles.photo, { aspectRatio: ratio }]}>{photo}</View>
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
    overflow: 'hidden',
    borderRadius: spacing.xs,
    backgroundColor: colors.surfaceMuted,
  },
  words: {
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
}));
