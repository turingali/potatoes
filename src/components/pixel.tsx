/**
 * Pixel accents: used sparingly on top of the clean UI — game cards, big numbers, bars.
 * The drawings themselves are in pixel-sprites.ts.
 */
import type { ReactNode } from 'react';
import { Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';

import { fonts, type ColorName } from '@/constants/theme';
import { themedStyles, useColors } from '@/lib/theme';

import { SPRITES, type SpriteName } from './pixel-sprites';

// ---- Text ----

type PixelTextProps = TextProps & {
  /** Silkscreen is drawn on an 8px grid — multiples of 8 render crispest. */
  size?: number;
  color?: ColorName;
  bold?: boolean;
};

export function PixelText({ size = 8, color = 'text', bold, style, ...props }: PixelTextProps) {
  const colors = useColors();
  return (
    <Text
      {...props}
      style={[
        {
          fontFamily: bold ? fonts.pixelBold : fonts.pixel,
          fontSize: size,
          lineHeight: Math.round(size * 1.25),
          color: colors[color],
        },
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
  /** Colour when value exceeds max. */
  overColor?: string;
  height?: number;
};

/** A bar made of blocks, like a health bar. Any progress above zero shows at least one block. */
export function SegmentBar({ value, max, segments = 20, color, overColor, height = 8 }: SegmentBarProps) {
  const colors = useColors();
  const styles = useStyles();
  const ratio = max > 0 ? value / max : 0;
  const filled = value > 0 ? Math.min(Math.max(Math.round(ratio * segments), 1), segments) : 0;
  const fill = overColor && value > max ? overColor : color;
  return (
    <View style={styles.segments} importantForAccessibility="no-hide-descendants">
      {Array.from({ length: segments }, (_, i) => (
        <View
          key={i}
          style={[styles.segment, { height, backgroundColor: i < filled ? fill : colors.surfaceMuted }]}
        />
      ))}
    </View>
  );
}

// ---- Frame ----

const SHADOW = 3;

type PixelFrameProps = {
  children: ReactNode;
  /** Outer box: margins, flex, size. */
  style?: StyleProp<ViewStyle>;
  /** Inner box: padding, background. */
  contentStyle?: StyleProp<ViewStyle>;
  /** Fainter border and shadow, for empty or inactive states. */
  muted?: boolean;
};

/** Square box with a 2px border and a hard drop shadow — the main pixel accent. */
export function PixelFrame({ children, style, contentStyle, muted }: PixelFrameProps) {
  const colors = useColors();
  const styles = useStyles();
  const ink = muted ? colors.border : colors.text;
  return (
    <View style={[styles.frameOuter, style]}>
      <View style={[styles.frameShadow, { backgroundColor: ink }]} />
      <View style={[styles.frame, { borderColor: ink }, contentStyle]}>{children}</View>
    </View>
  );
}

// ---- Sprites ----

type SpriteProps = {
  name: SpriteName;
  /** Size of one pixel in points. */
  scale?: number;
  /** Overrides or adds palette colours (ingot and boss are tinted this way). */
  palette?: Record<string, string>;
  /** Draw everything in one flat colour, e.g. for locked/defeated states. */
  silhouette?: string;
};

/** Renders a sprite as horizontal runs of Views — no images, stays sharp at any scale. */
export function Sprite({ name, scale = 3, palette, silhouette }: SpriteProps) {
  const colors = useColors();
  const { rows } = SPRITES[name];
  const colorsFor: Record<string, string> = { ...SPRITES[name].palette, ...palette };
  const width = Math.max(...rows.map((r) => r.length)) * scale;

  const runs: { x: number; y: number; len: number; color: string }[] = [];
  rows.forEach((row, y) => {
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      let len = 1;
      while (row[x + len] === ch) len += 1;
      if (ch !== '.') runs.push({ x, y, len, color: silhouette ?? colorsFor[ch] ?? colors.text });
      x += len;
    }
  });

  return (
    <View style={{ width, height: rows.length * scale }} importantForAccessibility="no-hide-descendants">
      {runs.map((r) => (
        <View
          key={`${r.x}-${r.y}`}
          style={{
            position: 'absolute',
            left: r.x * scale,
            top: r.y * scale,
            width: r.len * scale,
            height: scale,
            backgroundColor: r.color,
          }}
        />
      ))}
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  segments: {
    flexDirection: 'row',
    gap: 2,
  },
  segment: {
    flex: 1,
  },
  frameOuter: {
    paddingRight: SHADOW,
    paddingBottom: SHADOW,
  },
  frameShadow: {
    position: 'absolute',
    top: SHADOW,
    left: SHADOW,
    right: 0,
    bottom: 0,
  },
  frame: {
    borderWidth: 2,
    backgroundColor: colors.surface,
  },
}));
