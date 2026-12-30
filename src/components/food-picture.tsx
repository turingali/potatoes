import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import type { Photo } from '@/api/generated/model';
import { radius } from '@/constants/theme';
import { cutOutLater, forgetCutout, useCutout } from '@/lib/cutouts';
import { photoShape, photoSize } from '@/lib/photo-shape';

import { photoSource } from './meal-photo';

type Props = {
  photo?: Photo;
  /** A new photo still on its way to the server, shown instead. */
  uploading?: { uri: string; width: number; height: number };
  /** Fills as much of this as it can. Without it, the square it's in. */
  room?: { width: number; height: number };
  /** Trims a photo that isn't cut out to a circle this wide, instead of keeping its own shape. */
  round?: number;
};

/** A photo of food with its background cut away, or the whole photo in its own shape until then. */
export function FoodPicture({ photo, uploading, room, round }: Props) {
  const cut = useCutout(photo);
  const cutout = uploading ? null : cut;
  const shown = uploading ?? cutout ?? photo;
  if (!shown) return null;
  const size = room ? photoSize(shown, room) : photoShape(shown);
  // One Image for all three, so the food stays on screen while one takes over from another.
  return (
    <Image
      source={'uri' in shown ? { uri: shown.uri } : photoSource(shown)}
      style={cutout ? size : round ? { width: round, height: round, borderRadius: round / 2 } : [styles.whole, size]}
      contentFit={cutout ? 'contain' : 'cover'}
      transition={150}
      onLoad={() => {
        if (photo && !uploading && !cutout) cutOutLater(photo);
      }}
      onError={() => {
        if (photo && cutout) forgetCutout(photo);
      }}
      accessible={false}
    />
  );
}

const styles = StyleSheet.create({
  whole: {
    borderRadius: radius.sm,
  },
});
