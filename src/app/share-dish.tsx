import { useLocalSearchParams } from 'expo-router';

import { describeError } from '@/api/client';
import type { TavernPost } from '@/api/generated/model';
import { DayCard, PrintCard } from '@/components/share-card/cards';
import { SHARE_TITLE, ShareSheet, type ShareCard } from '@/components/share-card/share-sheet';
import { useDayToShare } from '@/components/share-card/use-day-to-share';
import { ErrorSheet, LoadingSheet } from '@/components/sheet-states';
import { track } from '@/lib/analytics';
import { usePendingPhoto } from '@/lib/photo-uploads';
import { useSession } from '@/lib/session';
import { dishFromPost, dishHandedOver, type ShareDish as Dish } from '@/lib/share-dish';
import { useBoardDish, type DishParams } from '@/lib/tavern';

/** Send a dish as a picture. ?id= and its board for one on the Tavern; anything else is handed over. */
export default function ShareDishScreen() {
  const params = useLocalSearchParams<Partial<DishParams>>();
  const { state } = useSession();
  if (params.id) return <BoardDish {...params} id={params.id} />;
  const handed = dishHandedOver();
  return state.status === 'signedIn' && handed?.owner === state.user.id
    ? <ShareDish dish={handed.dish} />
    : <ErrorSheet title={SHARE_TITLE} message="Go back and tap Share again." />;
}

function BoardDish(params: DishParams) {
  const { feed, post, looking } = useBoardDish(params);
  if (post) return <PostedDish post={post} />;
  if (feed.isPending || looking) return <LoadingSheet title={SHARE_TITLE} />;
  return (
    <ErrorSheet
      title={SHARE_TITLE}
      message={feed.isError ? describeError(feed.error) : 'This dish isn’t on the board.'}
      retry={feed.refetch}
    />
  );
}

function PostedDish({ post }: { post: TavernPost }) {
  return <ShareDish dish={dishFromPost(post, usePendingPhoto(post.id)?.photo)} />;
}

function ShareDish({ dish }: { dish: Dish }) {
  const day = useDayToShare(dish.day);
  const cards: ShareCard<'print' | 'day'>[] = [
    {
      key: 'print',
      label: dish.name,
      photos: () => (dish.photo ? [dish.photo.uri] : []),
      draw: (ref, post) => <PrintCard ref={ref} dish={dish} numbers={dish.numbers} post={post} />,
    },
  ];
  if (day) {
    cards.push({
      key: 'day',
      label: 'My day',
      photos: () => day.photos.map((p) => p.photo.uri),
      draw: (ref, post) => <DayCard ref={ref} day={day} showKcal post={post} />,
    });
  }
  return (
    <ShareSheet
      name={dish.name}
      cards={cards}
      onShared={(card, to) => track('card_shared', { has_photo: card.photos(false).length > 0, card: card.key, from: dish.from, to })}
    />
  );
}
