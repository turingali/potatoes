import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { describeError } from '@/api/client';
import { ShareSheet, type ShareCard } from '@/components/share-card/share-sheet';
import { WALL_ART, WallCard, type WallLook } from '@/components/share-card/wall-card';
import { track } from '@/lib/analytics';
import { drawWall, useFoodWall } from '@/lib/food-wall';
import { layOut, type WallShape } from '@/lib/wall-layout';

const LOOKS: { key: WallLook; label: string }[] = [
  { key: 'blue', label: 'Blue' },
  { key: 'light', label: 'Light' },
];

/** Pixels for each point of the wall's picture, as sharp as the card it goes on. */
const SHARP = 3;

/** Send the food wall as a picture, on a choice of backgrounds. ?shape= */
export default function ShareWallScreen() {
  const { shape } = useLocalSearchParams<{ shape: WallShape }>();
  const { foods } = useFoodWall();
  // The wall as it was when this opened.
  const [wall] = useState({ foods, shape });
  const [art, setArt] = useState<{ story: string; post: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let closed = false;
    const draw = ({ width, height }: { width: number; height: number }) => drawWall(wall.foods, wall.shape, width, height, SHARP);
    void (async () => {
      try {
        const story = await draw(WALL_ART.story);
        const post = await draw(WALL_ART.post);
        if (!closed) setArt({ story, post });
      } catch (e) {
        if (!closed) setProblem(`Couldn’t make the picture. ${describeError(e)}`);
      }
    })();
    return () => {
      closed = true;
    };
  }, [wall, attempt]);

  const count = wall.foods.length;
  const outline = ({ width, height }: { width: number; height: number }) => layOut(count, wall.shape, width, height).behind;
  const behind = { story: outline(WALL_ART.story), post: outline(WALL_ART.post) };
  const cards = LOOKS.map(
    ({ key, label }): ShareCard<WallLook> => ({
      key,
      label,
      draw: (ref, post) => {
        const format = post ? 'post' : 'story';
        return <WallCard ref={ref} look={key} format={format} art={art?.[format]} behind={behind[format]} count={count} />;
      },
      photos: (post) => [art?.[post ? 'post' : 'story'] ?? null],
    }),
  );

  return (
    <ShareSheet
      name="Everything I ate"
      cards={cards}
      problem={problem}
      onRetry={() => {
        setProblem(null);
        setArt(null);
        setAttempt(attempt + 1);
      }}
      onShared={(card, to) => track('wall_shared', { to, look: card.key, shape: wall.shape })}
    />
  );
}
