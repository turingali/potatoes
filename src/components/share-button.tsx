import { View } from 'react-native';

import { HandButton } from './hand-button';

type Props = {
  /** What a screen reader says for it. */
  hint: string;
  onPress: () => void;
  disabled?: boolean;
};

/** Opens a share sheet. It sits in the middle, right below the picture of what's shared. */
export function ShareButton(props: Props) {
  return (
    <View style={{ alignItems: 'center' }}>
      <HandButton label="Share" {...props} />
    </View>
  );
}
