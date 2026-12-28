import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { useChosenTheme, useColors } from '@/lib/theme';

const petals = Array.from({ length: 20 }, (_, i) => `${9 + i * 18}deg` as const);

export function FlowerMeter({ progress, scale, children }: { progress: number; scale: number; children: ReactNode }) {
  const colors = useColors();
  const dark = useChosenTheme() === 'dark';
  const diameter = 284 * scale;

  return (
    <View style={[styles.center, { width: 390 * scale, height: 404 * scale, overflow: 'hidden' }]}>
      {petals.map((rotate, i) => {
        const fraction = Math.min(1, Math.max(0, progress * petals.length - i));
        return (
          <View key={rotate} style={[styles.spoke, { transform: [{ rotate }] }]}>
            <View
              style={{
                width: 44 * scale,
                height: 100 * scale,
                borderRadius: 22 * scale,
                backgroundColor: dark ? '#863651' : '#ff9fb4',
              }}>
              {fraction > 0 ? (
                <View
                  style={{
                    width: (fraction === 1 ? 44 : Math.max(18, 44 * fraction)) * scale,
                    height: '100%',
                    borderRadius: 22 * scale,
                    backgroundColor: '#b9d63a',
                  }}
                />
              ) : null}
            </View>
          </View>
        );
      })}
      <View
        style={[
          styles.center,
          { width: diameter, height: diameter, borderRadius: diameter / 2, backgroundColor: dark ? colors.text : '#6d0f2b' },
        ]}>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
  spoke: { ...StyleSheet.absoluteFill, alignItems: 'center' },
});
