/**
 * Pixel accents: used sparingly on top of the clean UI — game cards, big numbers, bars.
 * All sprites are original 8×8-ish drawings; each char in a row is one pixel.
 */
import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type TextProps, type ViewStyle } from 'react-native';

import { colors, fonts, type ColorName } from '@/constants/theme';

// ---- Text ----

type PixelTextProps = TextProps & {
  /** Silkscreen is drawn on an 8px grid — multiples of 8 render crispest. */
  size?: number;
  color?: ColorName;
  bold?: boolean;
};

export function PixelText({ size = 8, color = 'text', bold, style, ...props }: PixelTextProps) {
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
  const ink = muted ? colors.border : colors.text;
  return (
    <View style={[styles.frameOuter, style]}>
      <View style={[styles.frameShadow, { backgroundColor: ink }]} />
      <View style={[styles.frame, { borderColor: ink }, contentStyle]}>{children}</View>
    </View>
  );
}

// ---- Sprites ----

type SpriteData = { rows: string[]; palette: Record<string, string> };

export const SPRITES = {
  heart: {
    rows: ['.rr..rr.', 'rwrrrrrr', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rrrr..', '...rr...'],
    palette: { r: '#D9423A', w: '#FFD3CF' },
  },
  drumstick: {
    rows: ['...mmmm.', '..mmmmmm', '.mmhmmmm', '.mmmmmmd', '..mmmmd.', '.bbddd..', 'bbb.....', '.b......'],
    palette: { m: '#C8743F', h: '#F0A877', d: '#8C4A22', b: '#F2EBDD' },
  },
  leaf: {
    rows: ['.....ggg', '...ggggg', '..gghggg', '.gghgggg', '.ghgggg.', '.hggg...', 'h.......', 'h.......'],
    palette: { g: '#5B8C5A', h: '#3E6B3D' },
  },
  target: {
    rows: ['..rrrr..', '.rwwwwr.', 'rwwrrwwr', 'rwrwwrwr', 'rwrwwrwr', 'rwwrrwwr', '.rwwwwr.', '..rrrr..'],
    palette: { r: '#5A3A1D', w: '#FBF6E9' },
  },
  bolt: {
    rows: ['....yyo.', '...yyo..', '..yyo...', '.yyyyyy.', '...oyyo.', '...yyo..', '..yyo...', '.yo.....'],
    palette: { y: '#F2C230', o: '#B9851A' },
  },
  shield: {
    rows: ['ssssssss', 'sllllsss', 'sllllsss', 'sllllsss', 'ssssssss', '.sssssd.', '..sssd..', '...sd...'],
    palette: { s: '#4F7CAC', l: '#9CC0E6', d: '#34557A' },
  },
  spark: {
    rows: ['...y....', '...y....', '.y.y.y..', '..yyy...', 'yyywyyy.', '..yyy...', '.y.y.y..', '...y....'],
    palette: { y: '#F2C230', w: '#FFFFFF' },
  },
  ingot: {
    rows: ['..hhhh..', '.hbbbbd.', 'hbbbbbbd', 'dddddddd'],
    palette: {},
  },
  /** Same drawing as the app icon (scripts/make-icon.py). */
  banana: {
    rows: [
      '..............b.',
      '.............bb.',
      'tt..........oyo.',
      'oyo........oyyso',
      'oyyo......oyhyso',
      '.oyyoo..ooyhyyso',
      '.oyhyyooyyhyyso.',
      '..oyhhyyyhhyyso.',
      '..oyyyhhhhyysso.',
      '...osyyyyyyssso.',
      '....oossssssoo..',
      '......oooooo....',
    ],
    palette: { o: '#4A3212', y: '#F6C93A', h: '#FFEC96', s: '#D69E2A', b: '#7A5320', t: '#3A2A10' },
  },
  /** Push pin for notes on the Tavern board. */
  pin: {
    rows: ['..rrr..', '.rhrrr.', '.rrrrr.', '..rrr..', '...d...', '...d...', '...d...'],
    palette: { r: '#C0392B', h: '#F5B7B1', d: '#6E6A63' },
  },
  /** Dish quality star; tinted per tier (silver, gold, purple). */
  star: {
    rows: ['...s...', '..shs..', 'sssssss', '.sssss.', '..sss..', '.ss.ss.', '.s...s.'],
    palette: { s: '#E8B923', h: '#FFF1B8' },
  },
  /** Tavern sign: a mug of something foamy. */
  mug: {
    rows: [
      '.wwwww...',
      'wwwwwww..',
      'ayyyyya..',
      'ayhyyyaaa',
      'ayhyyya.a',
      'ayhyyya.a',
      'ayyyyyaaa',
      'ayyyyya..',
      '.aaaaa...',
    ],
    palette: { w: '#FFF8E7', y: '#E8A33A', h: '#F6D27A', a: '#7A5320' },
  },
  boss: {
    rows: [
      '..d....d..',
      '.dmd..dmd.',
      '.dmmmmmmd.',
      'dmmmmmmmmd',
      'dmwemmwemd',
      'dmmmmmmmmd',
      'dmdwdwdwmd',
      '.dmmmmmmd.',
      '..dddddd..',
    ],
    palette: { w: '#FFFFFF', e: '#1D1C1A' },
  },
  /** Stew pot for the import loader; sits on `fireA` / `fireB`. */
  pot: {
    rows: [
      '.kkkkkkkkkk.',
      'kllllllllllk',
      'kssssshssssk',
      'kkppgpppppkk',
      'k.ppgppppp.k',
      'kkppgpppppkk',
      '.kppppppppk.',
      '..kkkkkkkk..',
    ],
    palette: { k: '#2E2A28', l: '#8C8378', s: '#D9784A', h: '#F2A877', p: '#4A4650', g: '#77727E' },
  },
  /** Two flame frames, swapped a few times a second under the pot. */
  fireA: {
    rows: ['...y....y...', '..yoy..yoyy.', '.yoroyyoroy.', 'wwwwwwwwwwww'],
    palette: { y: '#F6D25A', o: '#E8892E', r: '#C0392B', w: '#7A5320' },
  },
  fireB: {
    rows: ['....y..y....', '.yyoy..yoy..', '.yoroyyoroy.', 'wwwwwwwwwwww'],
    palette: { y: '#F6D25A', o: '#E8892E', r: '#C0392B', w: '#7A5320' },
  },
  /** The potatoes mascot, for empty states. */
  potato: {
    rows: ['..bbbbbb..', '.bttttttb.', 'btettttetb', 'bttttttdtb', 'btmttttmtb', '.btmmmmtb.', '..bbbbbb..'],
    palette: { b: '#7A5320', t: '#D9A75F', e: '#3A2817', d: '#B98545', m: '#3A2817' },
  },
  /** Worried potato, for gentle errors. */
  potatoSad: {
    rows: ['..bbbbbb..', '.bttttttb.', 'btettttetb', 'bttttttdtb', 'bttmmmmttb', '.bmttttmb.', '..bbbbbb..'],
    palette: { b: '#7A5320', t: '#D9A75F', e: '#3A2817', d: '#B98545', m: '#3A2817' },
  },
  /** Recipe scroll, for the Recipes tab. */
  scroll: {
    rows: ['.hhhhhhhh.', 'hwwwwwwwwh', '.wllllllw.', '.wwwwwwww.', '.wlllllww.', '.wwwwwwww.', 'hwwwwwwwwh', '.hhhhhhhh.'],
    palette: { h: '#8A5A2E', w: '#FBF0D2', l: '#8A7354' },
  },
} satisfies Record<string, SpriteData>;

export type SpriteName = keyof typeof SPRITES;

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

const styles = StyleSheet.create({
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
});
