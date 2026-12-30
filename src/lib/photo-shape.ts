import type { DimensionValue } from 'react-native';

/**
 * As big as fits a small square place, in the photo's own shape. Only a very long or tall one is
 * trimmed, so it can still be made out.
 */
export function photoShape({ width, height }: { width: number; height: number }): { width?: DimensionValue; height?: DimensionValue; aspectRatio: number } {
  const aspectRatio = width && height ? Math.min(Math.max(width / height, 0.5), 2) : 1;
  return aspectRatio >= 1 ? { width: '100%', aspectRatio } : { height: '100%', aspectRatio };
}
