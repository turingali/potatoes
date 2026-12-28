import { useWindowDimensions } from 'react-native';

import { Button } from './button';
import { RoundButton } from './round-button';

/** Starts a recipe, from beside the Saved titles. Just a plus when there's no room for the word. */
export function NewRecipeButton({ onPress }: { onPress: () => void }) {
  const { width, fontScale } = useWindowDimensions();
  if (width < 360 || fontScale > 1.15) return <RoundButton icon="add" label="New recipe" onPress={onPress} />;
  return (
    <Button label="Add" accessibilityLabel="New recipe" picture="pot" variant="soft" compact pill onPress={onPress} />
  );
}
