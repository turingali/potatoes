import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { Image, Modal, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { describeError } from '@/api/client';
import { AppText } from '@/components/app-text';
import { Button } from '@/components/button';
import { HandText } from '@/components/hand-drawn';
import { RoundButton } from '@/components/round-button';
import { Skeleton } from '@/components/skeleton';
import { BAR_TITLE, radius, spacing } from '@/constants/theme';
import { track } from '@/lib/analytics';
import { drawWall, type WallFood } from '@/lib/food-wall';
import { formatNumber } from '@/lib/meals';
import { shareTo, SOCIAL_APPS, type SocialApp } from '@/lib/share-to';
import { ThemeContext, themedStyles } from '@/lib/theme';
import type { WallShape } from '@/lib/wall-layout';

import { Brand } from './cards';

/** Instagram's tallest shape for a post, which X shows nearly whole. */
const CARD = { width: 360, height: 450 } as const;
const EXPORT = { width: 1080, height: 1350 };
/** The food's part of the card. */
const FOOD = { width: 336, height: 336 } as const;

type Props = { foods: WallFood[]; shape: WallShape; onClose: () => void };

/** The wall as a picture, to post on Instagram or X. */
export function WallShareSheet(props: Props) {
  return (
    <Modal visible animationType="slide" statusBarTranslucent navigationBarTranslucent onRequestClose={props.onClose}>
      <Sheet {...props} />
    </Modal>
  );
}

function Sheet({ foods, shape, onClose }: Props) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [room, setRoom] = useState(0);
  const [picture, setPicture] = useState<string | null>(null);
  /** Whether the picture is on the card, not only made. */
  const [ready, setReady] = useState(false);
  const [sending, setSending] = useState<SocialApp | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const card = useRef<ComponentRef<typeof View>>(null);

  // The wall as it was when this opened.
  const [opened] = useState({ foods, shape });
  useEffect(() => {
    let closed = false;
    drawWall(opened.foods, opened.shape, FOOD.width, FOOD.height, EXPORT.width / CARD.width)
      .then((uri) => {
        if (!closed) setPicture(uri);
      })
      .catch((e: unknown) => {
        if (!closed) setProblem(`Couldn’t make the picture. ${describeError(e)}`);
      });
    return () => {
      closed = true;
    };
  }, [opened]);

  const share = async (app: SocialApp, name: string) => {
    setProblem(null);
    setSending(app);
    try {
      const uri = await captureRef(card, { format: 'jpg', quality: 0.95, result: 'tmpfile', ...EXPORT });
      if (await shareTo(app, uri)) track('wall_shared', { to: app, shape: opened.shape });
      else setProblem(`${name} isn’t on this phone.`);
    } catch (e) {
      setProblem(`Couldn’t share the picture. ${describeError(e)}`);
    } finally {
      setSending(null);
    }
  };

  const scale = Math.min((width - 2 * spacing.xl) / CARD.width, room / CARD.height, 1.2);

  return (
    <View style={[styles.page, { paddingTop: insets.top + spacing.lg, paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
      <View style={styles.header}>
        <HandText size={BAR_TITLE} accessibilityRole="header">
          Share it
        </HandText>
        <RoundButton icon="close" label="Close" onPress={onClose} />
      </View>

      <View style={styles.middle} onLayout={(e) => setRoom(e.nativeEvent.layout.height)}>
        {room > 0 ? (
          <View
            accessible
            accessibilityLabel={`Picture of your wall, with ${formatNumber(opened.foods.length)} foods`}
            style={[styles.preview, { width: CARD.width * scale, height: CARD.height * scale }]}>
            <View style={{ width: CARD.width, height: CARD.height, transform: [{ scale }] }}>
              {/* Shared pictures look the same whatever theme the phone is on. */}
              <ThemeContext value="day">
                <Card
                  ref={card}
                  picture={picture}
                  count={opened.foods.length}
                  onReady={() => setReady(true)}
                  onError={() => setProblem('Couldn’t make the picture. Close this and try again.')}
                />
              </ThemeContext>
            </View>
          </View>
        ) : null}
      </View>

      {problem ? (
        <AppText variant="caption" color="danger" style={styles.words} accessibilityLiveRegion="polite">
          {problem}
        </AppText>
      ) : null}
      <View style={styles.buttons}>
        {SOCIAL_APPS.map(({ key, name }) => (
          <View key={key} style={styles.button}>
            <Button label={name} onPress={() => void share(key, name)} loading={sending === key} disabled={!ready || sending !== null} />
          </View>
        ))}
      </View>
    </View>
  );
}

type CardProps = {
  ref: Ref<ComponentRef<typeof View>>;
  picture: string | null;
  count: number;
  onReady: () => void;
  onError: () => void;
};

function Card({ ref, picture, count, onReady, onError }: CardProps) {
  const styles = useStyles();
  return (
    <View ref={ref} collapsable={false} style={styles.card}>
      <HandText size={36} allowFontScaling={false}>
        Everything I ate
      </HandText>
      {picture ? (
        <Image source={{ uri: picture }} style={FOOD} fadeDuration={0} onLoad={onReady} onError={onError} />
      ) : (
        <View style={[FOOD, styles.making]}>
          <Skeleton height={FOOD.height - 2 * spacing.xxl} rounded={radius.xl} />
        </View>
      )}
      <View style={styles.foot}>
        <HandText size={25} color="textSecondary" allowFontScaling={false}>
          {formatNumber(count)} {count === 1 ? 'food' : 'foods'}
        </HandText>
        <Brand color="ink" />
      </View>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  page: {
    flex: 1,
    gap: spacing.lg,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
  },
  middle: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.lg,
  },
  card: {
    width: CARD.width,
    height: CARD.height,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.lg,
    backgroundColor: colors.accentSoft,
  },
  making: {
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  foot: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    paddingHorizontal: spacing.xl,
  },
  words: {
    textAlign: 'center',
    paddingHorizontal: spacing.lg,
  },
  buttons: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  button: {
    flex: 1,
  },
}));
