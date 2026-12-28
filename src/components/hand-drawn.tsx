/**
 * The hand-drawn look: marker-pen words, wobbly boxes and coloured-in sketches.
 */
import type { ReactNode } from 'react';
import { Image, Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';

import { fonts, type ColorName } from '@/constants/theme';
import { themedStyles, useColors } from '@/lib/theme';

// ---- Text ----

type HandTextProps = TextProps & { size: number; color?: ColorName };

/** Handwriting, for a few words at a time. It runs small: 16 looks like 13 in the text font. */
export function HandText({ size, color = 'text', style, ...props }: HandTextProps) {
  const colors = useColors();
  return (
    <Text
      {...props}
      style={[
        { fontFamily: fonts.hand, fontSize: size, lineHeight: Math.round(size * 1.25), color: colors[color] },
        style,
      ]}
    />
  );
}

// ---- Segmented bar ----

type SegmentBarProps = {
  value: number;
  max: number;
  segments?: number;
  color: string;
  height?: number;
};

/** A bar made of blocks, like a health bar. Any progress above zero shows at least one block. */
export function SegmentBar({ value, max, segments = 20, color, height = 8 }: SegmentBarProps) {
  const colors = useColors();
  const styles = useStyles();
  const ratio = max > 0 ? value / max : 0;
  const filled = value > 0 ? Math.min(Math.max(Math.round(ratio * segments), 1), segments) : 0;
  return (
    <View style={styles.segments} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: segments }, (_, i) => (
        <View
          key={i}
          style={[styles.segment, { height, backgroundColor: i < filled ? color : colors.surfaceMuted }]}
        />
      ))}
    </View>
  );
}

// ---- Frame ----

type HandFrameProps = {
  children: ReactNode;
  /** Outer box: margins, flex, size. */
  style?: StyleProp<ViewStyle>;
  /** Inner box: padding, background. */
  contentStyle?: StyleProp<ViewStyle>;
  /** Fainter outline, for empty or inactive states. */
  muted?: boolean;
};

/** An outlined box whose corners don't quite match, as if drawn by hand. */
export function HandFrame({ children, style, contentStyle, muted }: HandFrameProps) {
  const colors = useColors();
  const styles = useStyles();
  return (
    <View style={style}>
      <View style={[styles.frame, { borderColor: muted ? colors.border : colors.text }, contentStyle]}>{children}</View>
    </View>
  );
}

// ---- Sketches ----

const SKETCHES = {
  avocado: require('@/assets/pixel-icons/avocado.png'),
  banana: require('@/assets/pixel-icons/banana.png'),
  bananaWhole: require('@/assets/pixel-icons/banana-whole.png'),
  bolt: require('@/assets/pixel-icons/bolt.png'),
  boss: require('@/assets/pixel-icons/boss.png'),
  bowl: require('@/assets/pixel-icons/bowl.png'),
  bread: require('@/assets/pixel-icons/bread.png'),
  heart: require('@/assets/pixel-icons/heart.png'),
  leaf: require('@/assets/pixel-icons/leaf.png'),
  medal: require('@/assets/pixel-icons/medal.png'),
  paneer: require('@/assets/pixel-icons/paneer.png'),
  pin: require('@/assets/pixel-icons/pin.png'),
  pot: require('@/assets/pixel-icons/pot.png'),
  potato: require('@/assets/pixel-icons/potato.png'),
  potatoSad: require('@/assets/pixel-icons/potato-sad.png'),
  scroll: require('@/assets/pixel-icons/scroll.png'),
  shield: require('@/assets/pixel-icons/shield.png'),
  spark: require('@/assets/pixel-icons/spark.png'),
  star: require('@/assets/pixel-icons/star.png'),
  target: require('@/assets/pixel-icons/target.png'),
};
export type SketchName = keyof typeof SKETCHES;

/** A small decorative drawing. Screen readers skip it. */
export function Sketch({ name, size, faded }: { name: SketchName; size: number; faded?: boolean }) {
  return (
    <Image
      source={SKETCHES[name]}
      style={{ width: size, height: size, opacity: faded ? 0.35 : 1 }}
      fadeDuration={0}
      accessible={false}
      importantForAccessibility="no"
    />
  );
}

const useStyles = themedStyles((colors) => ({
  segments: {
    flexDirection: 'row',
    gap: 2,
  },
  segment: {
    flex: 1,
    borderRadius: 3,
  },
  frame: {
    borderWidth: 1.5,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 11,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 9,
    backgroundColor: colors.surface,
  },
}));
