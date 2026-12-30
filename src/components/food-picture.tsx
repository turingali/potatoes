import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import type { Photo } from '@/api/generated/model';
import { radius } from '@/constants/theme';
import { cutOutLater, forgetCutout, useCutout } from '@/lib/cutouts';
import { photoShape } from '@/lib/photo-shape';

import { photoSource } from './meal-photo';

type Props = {
  photo?: Photo;
  /** A new photo still on its way to the server, shown instead. */
  uploading?: { uri: string; width: number; height: number };
};

/** A small photo of food with its background cut away, or the whole photo in its own shape until then. */
export function FoodPicture({ photo, uploading }: Props) {
  const cut = useCutout(photo);
  const cutout = uploading ? null : cut;
  const shown = uploading ?? cutout ?? photo;
  if (!shown) return null;
  // One Image for all three, so the food stays on screen while one takes over from another.
  return (
    <Image
      source={'uri' in shown ? { uri: shown.uri } : photoSource(shown)}
      style={[cutout ? null : styles.whole, photoShape(shown)]}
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
