import { Image as Photo } from 'expo-image';
import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { FOOD_SPRITES } from '@/lib/food-sprites';
import { ingredientSprite } from '@/lib/ingredient-sprite';

const shapes = {
  burst: require('@/assets/cookies/burst.png'),
  clover: require('@/assets/cookies/clover.png'),
  scallop: require('@/assets/cookies/scallop.png'),
};

const masks = {
  burst: require('@/assets/cookies/burst-mask.png'),
  clover: require('@/assets/cookies/clover-mask.png'),
  scallop: require('@/assets/cookies/scallop-mask.png'),
};

type Shape = { kind?: keyof typeof shapes; size: number };

export function CookieShape({
  kind = 'scallop', size, color, children,
}: Shape & { color: string; children?: ReactNode }) {
  return (
    <View style={[styles.center, { width: size, height: size }]}>
      <Image accessible={false} source={shapes[kind]} tintColor={color} style={styles.fill} />
      {children}
    </View>
  );
}

export function CookiePhoto({
  kind = 'scallop', size, uri, background, cacheKey,
}: Shape & { uri: string; background: string; cacheKey?: string }) {
  return (
    <View style={{ width: size, height: size }}>
      <Photo source={{ uri, cacheKey }} recyclingKey={cacheKey ?? uri} contentFit="cover" style={StyleSheet.absoluteFill} />
      <Image accessible={false} source={masks[kind]} tintColor={background} style={styles.fill} />
    </View>
  );
}

export function DishIllustration({ name, size }: { name: string; size: number }) {
  return <Image source={{ uri: FOOD_SPRITES[ingredientSprite(name)] }} style={{ width: size, height: size }} />;
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  fill: { position: 'absolute', width: '100%', height: '100%' },
});
