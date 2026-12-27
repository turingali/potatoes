import { Image, type ImageSource } from 'expo-image';
import { Modal, Pressable, useWindowDimensions, View } from 'react-native';

import { radius, spacing } from '@/constants/theme';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';

type Props = {
  visible: boolean;
  onClose: () => void;
  source: ImageSource;
  width: number;
  height: number;
  title: string;
  subtitle?: string;
};

/** A large look at a meal photo while holding its row. Tap anywhere (or let go) to close. */
export function PhotoPeek({ visible, onClose, source, width, height, title, subtitle }: Props) {
  const styles = useStyles();
  const window = useWindowDimensions();
  const maxW = window.width - spacing.lg * 2;
  const maxH = window.height * 0.7;
  const ratio = width && height ? width / height : 4 / 3;
  const w = Math.min(maxW, maxH * ratio);

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close photo">
        <View style={[styles.card, { width: w }]}>
          <Image source={source} style={{ width: w, height: w / ratio }} contentFit="cover" accessibilityLabel={`Photo of ${title}`} />
          <View style={styles.caption}>
            <AppText variant="label" numberOfLines={1}>
              {title}
            </AppText>
            {subtitle ? (
              <AppText variant="caption" color="textSecondary" numberOfLines={1}>
                {subtitle}
              </AppText>
            ) : null}
          </View>
        </View>
      </Pressable>
    </Modal>
  );
}

const useStyles = themedStyles((colors) => ({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(20,18,16,0.75)',
  },
  card: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  caption: {
    padding: spacing.md,
    gap: 2,
  },
}));
