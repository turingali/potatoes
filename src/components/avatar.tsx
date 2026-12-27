import { Image } from 'expo-image';
import { View } from 'react-native';

import type { User } from '@/api/generated/model';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

function initial(user: User) {
  return (user.name?.trim() || user.email || '?').charAt(0).toUpperCase();
}

/** Google profile photo, or the first letter of the name when there isn't one. */
export function Avatar({ user, size = 36 }: { user: User; size?: number }) {
  const styles = useStyles();
  const shape = { width: size, height: size, borderRadius: size / 2 };
  if (user.pictureUrl) {
    return <Image source={{ uri: user.pictureUrl }} style={[styles.base, shape]} contentFit="cover" />;
  }
  return (
    <View style={[styles.base, styles.fallback, shape]}>
      <AppText variant={size >= 56 ? 'heading' : 'label'} color="accent">
        {initial(user)}
      </AppText>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  base: {
    backgroundColor: colors.surfaceMuted,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.accentSoft,
  },
}));
