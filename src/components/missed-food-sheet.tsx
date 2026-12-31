import { format } from 'date-fns';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { FlatList, Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { border, iconSize, radius, spacing } from '@/constants/theme';
import { lookForFood, previewCandidate, type Candidate, type Preview } from '@/lib/food-wall';
import { themedStyles } from '@/lib/theme';

import { AppText } from './app-text';
import { Button } from './button';
import { Icon } from './icon';

export function MissedFoodSheet({ photos, onClose }: { photos: Candidate[]; onClose: () => void }) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<Preview[]>([]);
  const send = () => {
    onClose();
    void lookForFood(true, selected);
  };
  return (
    <Modal visible animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <View style={[styles.page, { paddingTop: insets.top + spacing.lg, paddingBottom: insets.bottom + spacing.lg }]}>
        <AppText variant="heading" accessibilityRole="header">Did we miss any food?</AppText>
        <AppText color="textSecondary">
          Your phone wasn’t sure about these. Pick photos for Luna to check. Only the ones you select will be sent.
        </AppText>
        <FlatList
          data={photos}
          keyExtractor={item => `${item.id}:${item.taken}`}
          numColumns={3}
          renderItem={({ item }) => {
            const picked = selected.find(p => p.id === item.id && p.taken === item.taken);
            return (
              <Tile
                photo={item}
                picked={picked}
                onPress={preview => setSelected(all => picked ? all.filter(p => p !== picked) : [...all, preview])}
              />
            );
          }}
        />
        <AppText variant="caption" color="textSecondary">
          Small copies of the whole photos, including people and backgrounds, go through our server to OpenAI. We don’t keep them. OpenAI may keep them for up to 30 days.
        </AppText>
        <Button label={selected.length ? `Send ${selected.length} to Luna` : 'Send to Luna'} disabled={!selected.length} onPress={send} />
        <Button label="Cancel" variant="ghost" compact onPress={onClose} />
      </View>
    </Modal>
  );
}

function Tile({ photo, picked, onPress }: { photo: Candidate; picked?: Preview; onPress: (p: Preview) => void }) {
  const styles = useStyles();
  const [copy, setCopy] = useState<Preview | null>();
  useEffect(() => {
    if (picked) return;
    let active = true;
    void previewCandidate(photo).then(p => { if (active) setCopy(p); });
    return () => { active = false; };
  }, [photo, picked]);
  const preview = picked ?? copy;
  return (
    <Pressable
      style={styles.tile}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: !!picked, disabled: !preview }}
      accessibilityLabel={`Photo from ${format(photo.taken, 'd MMM yyyy, h:mm a')}`}
      disabled={!preview}
      onPress={() => preview && onPress(preview)}>
      <View style={[styles.frame, picked && styles.selected]}>
        {preview ? (
          <Image source={{ uri: `data:image/jpeg;base64,${preview.jpeg}` }} cachePolicy="none" style={styles.image} contentFit="contain" />
        ) : <AppText variant="caption">{preview === null ? 'Unavailable' : '…'}</AppText>}
        {picked ? <View style={styles.tick}><Icon name="check" size={iconSize.md} color="onAccent" /></View> : null}
      </View>
    </Pressable>
  );
}

const useStyles = themedStyles(colors => ({
  page: { flex: 1, backgroundColor: colors.background, paddingHorizontal: spacing.lg, gap: spacing.md },
  tile: { width: '33.33%', aspectRatio: 1, padding: spacing.xs },
  frame: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderColor: colors.border,
    borderWidth: border.touch,
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  selected: { borderColor: colors.accent, borderWidth: border.picked },
  tick: { position: 'absolute', right: spacing.xs, top: spacing.xs, backgroundColor: colors.accentFill, borderRadius: radius.md },
}));
