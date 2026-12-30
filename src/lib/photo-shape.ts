import type { DimensionValue } from 'react-native';

type Size = { width: number; height: number };

const ratioOf = ({ width, height }: Size) => (width && height ? Math.min(Math.max(width / height, 0.5), 2) : 1);

/**
 * As big as fits a small square place, in the photo's own shape. Only a very long or tall one is
 * trimmed, so it can still be made out.
 */
export function photoShape(photo: Size): { width?: DimensionValue; height?: DimensionValue; aspectRatio: number } {
  const aspectRatio = ratioOf(photo);
  return aspectRatio >= 1 ? { width: '100%', aspectRatio } : { height: '100%', aspectRatio };
}

/** The same, in a place that isn't square. */
export function photoSize(photo: Size, room: Size): Size {
  const ratio = ratioOf(photo);
  const width = Math.min(room.width, room.height * ratio);
  return { width, height: width / ratio };
}
