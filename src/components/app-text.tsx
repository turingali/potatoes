import { Text, type TextProps } from 'react-native';

import { typography, type ColorName, type TypographyVariant } from '@/constants/theme';
import { useColors } from '@/lib/theme';

type Props = TextProps & {
  variant?: TypographyVariant;
  color?: ColorName;
};

export function AppText({ variant = 'body', color = variant === 'title' ? 'ink' : 'text', style, ...props }: Props) {
  const colors = useColors();
  return (
    <Text
      {...props}
      style={[
        typography[variant],
        { color: colors[color] },
        style,
      ]}
    />
  );
}
