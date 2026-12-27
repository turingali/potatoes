import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import type { Meal } from '@/api/generated/model';
import { radius, spacing } from '@/constants/theme';
import { useAddFoodPhotos } from '@/lib/food-photos';
import { formatTime, isFoodPhoto } from '@/lib/meals';
import { usePendingPhotos } from '@/lib/photo-uploads';
import { themedStyles, useColors } from '@/lib/theme';

import { AppText } from './app-text';
import { Icon, type IconName } from './icon';
import { photoSource } from './meal-photo';

const TILE = 100;

type Props = {
  day: Date;
  meals: Meal[];
  onPressMeal: (meal: Meal) => void;
};

/** The day's photos in a row, with buttons to add more without filling in a meal. */
export function FoodPhotos({ day, meals, onPressMeal }: Props) {
  const colors = useColors();
  const styles = useStyles();
  const pending = usePendingPhotos();
  const { adding, add } = useAddFoodPhotos(day);
  const withPhoto = meals.filter((m) => m.photo || pending.has(m.id));

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <AppText variant="heading" accessibilityRole="header">
          Food photos
        </AppText>
        {withPhoto.length > 0 ? (
          <AppText variant="label" color="textSecondary" tabular>
            {withPhoto.length}
          </AppText>
        ) : null}
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.scroll} contentContainerStyle={styles.row}>
        <View style={styles.adders}>
          <AddButton icon="camera" label="Take photo" onPress={() => add('camera')} disabled={adding} />
          <AddButton icon="photo" label="Choose photos" onPress={() => add('library')} disabled={adding} />
        </View>
        {adding ? (
          <View style={[styles.tile, styles.center]} accessibilityLabel="Adding photos">
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}
        {withPhoto.length === 0 && !adding ? (
          <View style={styles.hint}>
            <AppText variant="caption" color="textSecondary">
              Snap whatever you eat, as many as you like. No form to fill in.
            </AppText>
          </View>
        ) : null}
        {withPhoto.map((meal) => {
          const uploading = pending.get(meal.id);
          return (
            <Pressable
              key={meal.id}
              onPress={() => onPressMeal(meal)}
              accessibilityRole="button"
              accessibilityLabel={`${meal.name}, ${formatTime(meal.eatenAt)}${uploading ? ', uploading' : ''}`}
              accessibilityHint={isFoodPhoto(meal) ? 'Opens it so you can say what it is' : 'Opens the meal to edit'}
              style={({ pressed }) => [styles.tile, pressed && styles.pressed]}>
              <Image
                source={uploading ? { uri: uploading.photo.uri } : photoSource(meal.photo!)}
                style={styles.image}
                contentFit="cover"
                transition={150}
              />
              {uploading ? (
                <View style={[styles.uploading, styles.center]}>
                  <ActivityIndicator size="small" color={colors.onPhoto} />
                </View>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function AddButton({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress: () => void; disabled: boolean }) {
  const styles = useStyles();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.adder, pressed && styles.adderPressed]}>
      <Icon name={icon} size={18} color="accent" />
      <AppText variant="label" color="accent">
        {label}
      </AppText>
    </Pressable>
  );
}

const useStyles = themedStyles((colors) => ({
  section: {
    gap: spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
  },
  // Lets photos slide off the edge of the screen instead of stopping at the page margin.
  scroll: {
    marginHorizontal: -spacing.lg,
  },
  row: {
    paddingHorizontal: spacing.lg,
    gap: spacing.sm,
  },
  adders: {
    gap: spacing.sm,
    height: TILE,
  },
  adder: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.accent,
  },
  adderPressed: {
    backgroundColor: colors.accentSoft,
  },
  hint: {
    width: 170,
    height: TILE,
    justifyContent: 'center',
    paddingLeft: spacing.sm,
  },
  tile: {
    width: TILE,
    height: TILE,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceMuted,
    overflow: 'hidden',
  },
  pressed: {
    opacity: 0.7,
  },
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  uploading: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
}));
