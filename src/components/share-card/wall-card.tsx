import type { ComponentRef, Ref } from 'react';
import { View } from 'react-native';

import { Sketch } from '@/components/hand-drawn';
import { spacing, type ColorName } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { themedStyles } from '@/lib/theme';

import { Brand, CARD, CardPhoto, Hand, POST_CARD, YELLOW } from './cards';

export type WallLook = 'blue' | 'pinned' | 'light';

/** The wall's picture on each card, in points. */
export const WALL_ART = {
  story: { width: 344, height: 390 },
  post: { width: 344, height: 290 },
} as const;

/** The pinned paper leaves less room, so the picture is this much smaller on it. */
const ON_PAPER = { story: 0.86, post: 0.8 } as const;

const COLORS: Record<WallLook, { title: ColorName; count: ColorName }> = {
  blue: { title: 'onPhoto', count: 'onBackdropQuiet' },
  pinned: { title: 'ink', count: 'textSecondary' },
  light: { title: 'ink', count: 'textSecondary' },
};

type Props = {
  ref: Ref<ComponentRef<typeof View>>;
  look: WallLook;
  format: 'story' | 'post';
  /** The drawn wall. Undefined while it's being made. */
  art?: string;
  count: number;
};

/** Everything on the food wall, as one picture. */
export function WallCard({ ref, look, format, art, count }: Props) {
  const styles = useStyles();
  const { title, count: quiet } = COLORS[look];
  const story = format === 'story';
  const scale = look === 'pinned' ? ON_PAPER[format] : 1;
  const { width, height } = WALL_ART[format];
  const wall = (
    <>
      <View>
        <Hand size={story ? 52 : 40} color={title} center>
          Everything I ate
        </Hand>
        <Hand size={story ? 27 : 22} color={quiet} center>
          {`${formatNumber(count)} ${count === 1 ? 'food' : 'foods'}`}
        </Hand>
      </View>
      <View style={{ width: width * scale, height: height * scale }}>{art ? <CardPhoto photo={{ uri: art }} /> : null}</View>
    </>
  );
  return (
    <View ref={ref} collapsable={false} style={[story ? styles.story : styles.post, styles[look]]}>
      {look === 'pinned' ? (
        <View style={styles.paper}>
          <View style={styles.pin}>
            <Sketch name="pin" size={30} />
          </View>
          {wall}
        </View>
      ) : (
        wall
      )}
      <Brand color={title} />
    </View>
  );
}

const useStyles = themedStyles((colors) => {
  const card = {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'space-between',
  } as const;
  return {
    // Instagram's own bars cover the top and bottom of a story, so words stay clear of both.
    story: {
      ...card,
      ...CARD,
      paddingTop: 60,
      paddingBottom: 48,
    },
    post: {
      ...card,
      ...POST_CARD,
      paddingVertical: spacing.xl,
    },
    blue: {
      backgroundColor: colors.backdrop,
    },
    pinned: {
      backgroundColor: YELLOW,
    },
    light: {
      backgroundColor: colors.accentSoft,
    },
    paper: {
      alignItems: 'center',
      padding: spacing.md,
      borderRadius: spacing.md,
      backgroundColor: colors.surface,
      boxShadow: `0px 10px 24px ${colors.text}40`,
      transform: [{ rotate: '-1deg' }],
    },
    pin: {
      position: 'absolute',
      top: -16,
      alignSelf: 'center',
      zIndex: 1,
    },
  };
});
