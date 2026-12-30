import type { ComponentRef, Ref } from 'react';
import { View } from 'react-native';

import { ShapeBehind } from '@/components/food-wall';
import { spacing, type ColorName } from '@/constants/theme';
import { formatNumber } from '@/lib/meals';
import { themedStyles, useColors } from '@/lib/theme';
import type { Bar } from '@/lib/wall-layout';

import { Brand, CARD, CardPhoto, Hand, POST_CARD } from './cards';

export type WallLook = 'blue' | 'light';

/** The wall's picture on each card, in points. */
export const WALL_ART = {
  story: { width: 344, height: 390 },
  post: { width: 344, height: 290 },
} as const;

const COLORS: Record<WallLook, { title: ColorName; count: ColorName; behind: ColorName }> = {
  blue: { title: 'onPhoto', count: 'onBackdropQuiet', behind: 'accentFill' },
  light: { title: 'ink', count: 'textSecondary', behind: 'surface' },
};

type Props = {
  ref: Ref<ComponentRef<typeof View>>;
  look: WallLook;
  format: 'story' | 'post';
  /** The drawn wall. Undefined while it's being made. */
  art?: string;
  /** The shape behind a small wall. */
  behind: Bar[];
  count: number;
};

/** Everything on the food wall, as one picture. */
export function WallCard({ ref, look, format, art, behind, count }: Props) {
  const styles = useStyles();
  const colors = useColors();
  const { title, count: quiet, behind: shade } = COLORS[look];
  const story = format === 'story';
  return (
    <View ref={ref} collapsable={false} style={[story ? styles.story : styles.post, styles[look]]}>
      <View>
        <Hand size={story ? 52 : 40} color={title} center>
          Everything I ate
        </Hand>
        <Hand size={story ? 27 : 22} color={quiet} center>
          {`${formatNumber(count)} ${count === 1 ? 'food' : 'foods'}`}
        </Hand>
      </View>
      <View style={WALL_ART[format]}>
        <View style={styles.middle}>
          <ShapeBehind bars={behind} color={colors[shade]} />
        </View>
        {art ? <CardPhoto photo={{ uri: art }} /> : null}
      </View>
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
    middle: {
      position: 'absolute',
      left: '50%',
      top: '50%',
    },
    blue: {
      backgroundColor: colors.backdrop,
    },
    light: {
      backgroundColor: colors.accentSoft,
    },
  };
});
