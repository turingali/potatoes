import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';

import { AppText } from '@/components/app-text';
import { FOOD_ICON_WIDTH, FoodIcon } from '@/components/food-icon';
import { Icon } from '@/components/icon';
import { ListGroup, ListRow } from '@/components/list-group';
import { iconSize, size, spacing } from '@/constants/theme';
import { FOOD_SPRITES } from '@/lib/food-sprites';
import { ingredientSprite } from '@/lib/ingredient-sprite';
import { BLANK_AMOUNT, type ItemFormValues } from '@/lib/meal-form';
import { formatAmount, formatNumber } from '@/lib/meals';
import { checkEnergy, parseNumber, parseNutrients } from '@/lib/nutrition';
import { themedStyles } from '@/lib/theme';

/** A longer list folds down to its first few foods. */
const FOLDS_OVER = 4;
const SHOWN = 3;
const PILE = 4;

type Props = {
  items: ItemFormValues[];
  /** Foods added since the page opened, newest last. */
  added: string[];
  /** The food that was just added, which slides in. */
  arriving: string | null;
  onOpen: (index: number) => void;
};

/** What the meal is made of. */
export function FoodList({ items, added, arriving, onOpen }: Props) {
  const [open, setOpen] = useState(false);
  const foods = items.map((item, index) => ({ item, index }));
  const folds = foods.length > FOLDS_OVER;
  // What was just added comes first, to be in view, then the foods that count most.
  if (folds) {
    const kcal = (item: ItemFormValues) => parseNumber(item.kcal) ?? 0;
    foods.sort((a, b) => added.indexOf(b.item.key) - added.indexOf(a.item.key) || kcal(b.item) - kcal(a.item));
  }
  const shown = folds && !open ? foods.slice(0, SHOWN) : foods;
  const hidden = foods.slice(shown.length);

  return (
    <ListGroup inset={spacing.lg + FOOD_ICON_WIDTH + spacing.md}>
      {shown.map(({ item, index }, place) => {
        const unfolded = folds && place >= SHOWN;
        return (
          <Animated.View
            key={item.key}
            entering={
              unfolded
                ? FadeInDown.duration(220).delay((place - SHOWN) * 28)
                : item.key === arriving
                  ? (folds ? FadeInUp : FadeInDown).springify().delay(120)
                  : undefined
            }>
            <Food item={item} onPress={() => onOpen(index)} />
          </Animated.View>
        );
      })}
      {folds ? <Fold hidden={hidden.map((f) => f.item.name)} onPress={() => setOpen(!open)} /> : null}
    </ListGroup>
  );
}

/** Opens the rest of the list, shown as a little pile of pictures. */
function Fold({ hidden, onPress }: { hidden: string[]; onPress: () => void }) {
  const styles = useStyles();
  const open = hidden.length === 0;
  const label = open ? 'Show less' : `${hidden.length} more`;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={open ? label : `${label}: ${hidden.join(', ')}`}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => [styles.fold, pressed && styles.pressed]}>
      {open ? null : (
        <View style={styles.pile}>
          {hidden.slice(0, PILE).map((name, i) => (
            <Image
              key={i}
              source={{ uri: FOOD_SPRITES[ingredientSprite(name)] }}
              style={[styles.piled, i > 0 && styles.overlap]}
              fadeDuration={0}
              accessible={false}
            />
          ))}
        </View>
      )}
      <AppText variant="label" color="accent" style={styles.foldLabel}>
        {label}
      </AppText>
      <View style={open && styles.up}>
        <Icon name="chevronDown" size={iconSize.sm} color="accent" />
      </View>
    </Pressable>
  );
}

/** One food in the meal. Tap it to change its numbers. */
function Food({ item, onPress }: { item: ItemFormValues; onPress: () => void }) {
  const { amount, unit } = item.amount.trim() ? { amount: parseNumber(item.amount), unit: item.unit } : BLANK_AMOUNT;
  const amountText = amount == null ? item.amount : formatAmount(amount, unit);
  const kcal = parseNumber(item.kcal);
  const energy = checkEnergy(parseNutrients(item));
  const problem =
    energy.kind === 'low' || energy.kind === 'high' ? 'Calories don’t match' : kcal == null ? 'No calories yet' : null;
  return (
    <ListRow
      title={item.name}
      subtitle={problem ? `${amountText} · ${problem}` : amountText}
      value={kcal == null ? undefined : `${formatNumber(kcal)} kcal`}
      leading={<FoodIcon name={item.name} />}
      onPress={onPress}
      accessibilityLabel={[item.name, amountText, kcal == null ? null : `${kcal} calories`, problem].filter(Boolean).join(', ')}
      accessibilityHint="Changes its numbers"
    />
  );
}

const useStyles = themedStyles((colors) => ({
  fold: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    minHeight: size.line,
    paddingHorizontal: spacing.lg,
  },
  pressed: {
    backgroundColor: colors.surfaceMuted,
  },
  pile: {
    flexDirection: 'row',
  },
  piled: {
    width: 28,
    height: 28,
  },
  overlap: {
    marginLeft: -spacing.sm,
  },
  foldLabel: {
    flex: 1,
  },
  up: {
    transform: [{ rotate: '180deg' }],
  },
}));
