import { Text, type TextProps } from 'react-native';

import {
  colors,
  monoFamily,
  typography,
  type ColorName,
  type TypographyVariant,
} from '@/constants/theme';

type Props = TextProps & {
  variant?: TypographyVariant;
  color?: ColorName;
  /** Numbers: set in Lilex (monospace) so digits line up and don't jiggle when they change. */
  tabular?: boolean;
};

export function AppText({ variant = 'body', color = 'text', tabular, style, ...props }: Props) {
  return (
    <Text
      {...props}
      style={[
        typography[variant],
        { color: colors[color] },
        tabular && { fontFamily: monoFamily(variant), letterSpacing: -0.2 },
        style,
      ]}
    />
  );
}
