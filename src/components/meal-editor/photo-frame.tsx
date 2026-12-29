import { Image } from 'expo-image';
import { use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { HandText } from '@/components/hand-drawn';
import { Icon } from '@/components/icon';
import { photoSource, usePhotoPicker } from '@/components/meal-photo';
import { border, iconSize, radius, spacing } from '@/constants/theme';
import type { PhotoDraft } from '@/lib/photos';
import { ThemeContext, themedStyles, useColors } from '@/lib/theme';

import { useSecondTap } from './use-step';

type Props = {
  value: PhotoDraft;
  onChange: (value: PhotoDraft) => void;
  picker: ReturnType<typeof usePhotoPicker>;
  disabled: boolean;
  /** Showing its back, where the choices are written. */
  turned: boolean;
  onTurn: (turned: boolean) => void;
  /** What is written on it, for a screen reader. */
  summary: string;
  /** Written on the print, under the photo: a first line, then the rest below a dashed one. */
  children: [first: ReactNode, rest: ReactNode];
};

const TILT = { empty: '2deg', photo: '-2.5deg' };
const MAX_WIDTH = 292;
/** Room for its tilted corners at the page's edges. */
const MARGIN = 28;
/** Far enough that a corner coming forward stays under the page's top edge. */
const PERSPECTIVE = 2400;
const EMPTY_HEIGHT = 120;
/** How tall a photo is for its width. */
const RATIO = 0.84;

/**
 * The meal's photo as an instant print. Tap it to turn it over: the back says where to get a photo
 * from, or, once there is one, to change or remove it.
 */
export function PhotoFrame(props: Props) {
  const theme = use(ThemeContext);
  const { shadow } = useColors();
  /** A removed photo, still drawn while it falls. */
  const [falling, setFalling] = useState<PhotoDraft>(null);
  const print = props.value ?? falling;
  // A print is white paper in both themes; an empty place takes the page's colours.
  return (
    <ThemeContext value={print ? 'day' : theme}>
      <Frame {...props} print={print} shadow={shadow} onFall={setFalling} />
    </ThemeContext>
  );
}

type FrameProps = Props & {
  /** The photo to draw: the meal's, or one that is falling off. */
  print: PhotoDraft;
  /** The page's, which falls on the page and not on the print. */
  shadow: string;
  onFall: (photo: PhotoDraft) => void;
};

function Frame({ value, print, shadow, onFall, onChange, picker, disabled, turned, onTurn, summary, children }: FrameProps) {
  const colors = useColors();
  const styles = useStyles();
  const reduceMotion = useReducedMotion();
  const width = Math.min(MAX_WIDTH, useWindowDimensions().width - 2 * MARGIN);
  /** "Change" was tapped, so the back asks where the new photo comes from. */
  const [changing, setChanging] = useState(false);
  // Turning it over, or tapping Change, puts new choices under the same finger.
  const { mark, isSecondTap } = useSecondTap();
  const inactive = disabled || picker.busy || (!value && !!print);

  const uri = print ? (print.kind === 'saved' ? print.photo.id : print.picked.uri) : null;
  const turn = useSharedValue(turned ? 1 : 0);
  const fall = useSharedValue(0);
  const blank = useSharedValue(0);
  const pictureHeight = print ? (width - 2 * spacing.md) * RATIO : EMPTY_HEIGHT;
  const height = useSharedValue(pictureHeight);

  useEffect(() => {
    height.set(reduceMotion ? pictureHeight : withTiming(pictureHeight, { duration: 260 }));
  }, [pictureHeight, reduceMotion, height]);

  useEffect(() => {
    turn.set(reduceMotion ? Number(turned) : withTiming(Number(turned), { duration: 380, easing: Easing.inOut(Easing.cubic) }));
  }, [turned, reduceMotion, turn]);

  // A new photo develops out of white, and the empty place is back where it was once one has fallen.
  const developed = useRef(uri);
  useLayoutEffect(() => {
    if (developed.current === uri) return;
    developed.current = uri;
    if (!uri) fall.set(0);
    if (!uri || reduceMotion) return;
    blank.set(1);
    blank.set(withTiming(0, { duration: 1100, easing: Easing.out(Easing.quad) }));
  }, [uri, reduceMotion, blank, fall]);

  const tilt = print ? TILT.photo : TILT.empty;
  const drop = useAnimatedStyle(() => ({
    opacity: 1 - fall.get(),
    transform: [{ translateY: 260 * fall.get() }, { rotate: `${38 * fall.get()}deg` }],
  }));
  const front = useAnimatedStyle(() => ({
    opacity: turn.get() < 0.5 ? 1 : 0,
    transform: [{ perspective: PERSPECTIVE }, { rotateZ: tilt }, { rotateY: `${180 * turn.get()}deg` }],
  }));
  const back = useAnimatedStyle(() => ({
    opacity: turn.get() < 0.5 ? 0 : 1,
    transform: [{ perspective: PERSPECTIVE }, { rotateZ: tilt }, { rotateY: `${180 * turn.get() - 180}deg` }],
  }));
  const white = useAnimatedStyle(() => ({ opacity: interpolate(blank.get(), [0, 0.8, 1], [0, 0.9, 1]) }));

  const picture = useAnimatedStyle(() => ({ height: height.get() }));

  const turnTo = (next: boolean) => {
    mark();
    setChanging(false);
    onTurn(next);
  };

  const get = (source: 'camera' | 'library') => {
    turnTo(false);
    void picker.pick(source);
  };

  const remove = () => {
    turnTo(false);
    // Removed right away, so saving or leaving while it falls already counts it as gone.
    onChange(null);
    if (reduceMotion) return;
    onFall(value);
    fall.set(
      withTiming(1, { duration: 450, easing: Easing.in(Easing.quad) }, () => {
        scheduleOnRN(onFall, null);
      }),
    );
  };

  const change = () => {
    mark();
    setChanging(true);
  };

  const choices =
    value && !changing
      ? [
          { label: 'Change', hint: 'Change photo', onPress: change },
          { label: 'Remove', hint: 'Remove photo', onPress: remove, danger: true },
        ]
      : [
          { label: 'Camera', hint: 'Take a photo', onPress: () => get('camera') },
          { label: 'Gallery', hint: 'Choose a photo from your phone', onPress: () => get('library') },
        ];

  const paper = [styles.paper, print ? [styles.print, { boxShadow: `0px 8px 20px ${shadow}4D` }] : styles.empty];

  return (
    <Animated.View style={[{ width }, drop]}>
      <Animated.View
        style={[paper, front]}
        pointerEvents={turned ? 'none' : 'auto'}
        accessibilityElementsHidden={turned}
        importantForAccessibility={turned ? 'no-hide-descendants' : 'auto'}>
        <Pressable
          onPress={() => {
            if (!isSecondTap()) turnTo(true);
          }}
          disabled={inactive}
          accessibilityRole="button"
          accessibilityLabel={value ? 'Your photo' : 'Add a photo'}
          accessibilityValue={{ text: summary }}
          accessibilityHint={value ? 'Shows how to change or remove it' : 'Shows where to get one from'}>
          <Animated.View style={[styles.picture, picture]}>
            {print ? (
              <>
                <Image
                  source={print.kind === 'saved' ? photoSource(print.photo) : { uri: print.picked.uri }}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                />
                <Animated.View style={[StyleSheet.absoluteFill, styles.blank, white]} />
              </>
            ) : null}
            {picker.busy ? (
              <ActivityIndicator color={print ? colors.onPhoto : colors.accent} />
            ) : print ? null : (
              <>
                <Icon name="camera" size={iconSize.lg} color="accent" />
                <HandText size={22} color="accent" maxFontSizeMultiplier={1.1}>
                  add a photo
                </HandText>
              </>
            )}
          </Animated.View>
          {children[0]}
          <View style={[styles.divided, styles.rest]}>{children[1]}</View>
        </Pressable>
      </Animated.View>

      <Animated.View
        style={[StyleSheet.absoluteFill, paper, back]}
        pointerEvents={turned ? 'auto' : 'none'}
        accessibilityElementsHidden={!turned}
        importantForAccessibility={turned ? 'auto' : 'no-hide-descendants'}>
        {choices.map((choice, i) => (
          <Pressable
            key={choice.label}
            onPress={() => {
              if (!isSecondTap()) choice.onPress();
            }}
            disabled={inactive}
            accessibilityRole="button"
            accessibilityLabel={choice.hint}
            // Touching elsewhere turns it back; a screen reader needs its own way.
            accessibilityActions={[{ name: 'turnBack', label: 'Turn the photo back' }]}
            onAccessibilityAction={() => turnTo(false)}
            style={({ pressed }) => [styles.choice, i > 0 && styles.divided, pressed && styles.pressed]}>
            <HandText size={36} color={choice.danger ? 'danger' : 'ink'} maxFontSizeMultiplier={1.1}>
              {choice.label}
            </HandText>
          </Pressable>
        ))}
      </Animated.View>
    </Animated.View>
  );
}

const useStyles = themedStyles((colors) => ({
  paper: {
    padding: spacing.md,
    paddingBottom: spacing.xs,
    borderRadius: radius.sm,
    borderWidth: border.touch,
  },
  empty: {
    borderStyle: 'dashed',
    borderColor: colors.accent,
    backgroundColor: colors.background,
  },
  print: {
    borderColor: colors.surface,
    backgroundColor: colors.surface,
  },
  picture: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    overflow: 'hidden',
    borderRadius: spacing.xs,
    backgroundColor: colors.surfaceMuted,
  },
  blank: {
    backgroundColor: colors.surface,
  },
  rest: {
    paddingTop: spacing.xs,
    paddingBottom: spacing.xs,
  },
  choice: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divided: {
    borderTopWidth: border.touch,
    borderStyle: 'dashed',
    borderTopColor: colors.border,
  },
  pressed: {
    transform: [{ rotate: '-3deg' }, { scale: 1.1 }],
  },
}));
