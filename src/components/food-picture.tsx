import { Image } from 'expo-image';
import { StyleSheet } from 'react-native';

import type { Photo } from '@/api/generated/model';
import { radius } from '@/constants/theme';
import { cutOutLater, useCutout } from '@/lib/cutouts';
import { photoShape } from '@/lib/photo-shape';

import { photoSource } from './meal-photo';

/** A small photo of food with its background cut away, or the whole photo in its own shape until then. */
export function FoodPicture({ photo }: { photo: Photo }) {
  const cutout = useCutout(photo);
  // One Image for both, so the food stays while the background fades away.
  return (
    <Image
      source={cutout ? { uri: cutout.uri } : photoSource(photo)}
      style={[cutout ? null : styles.whole, photoShape(cutout ?? photo)]}
      contentFit={cutout ? 'contain' : 'cover'}
      transition={150}
      onLoad={cutout ? undefined : () => cutOutLater(photo)}
      accessible={false}
    />
  );
}

const styles = StyleSheet.create({
  whole: {
    borderRadius: radius.sm,
  },
});
