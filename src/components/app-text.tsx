import { Text, type TextProps } from 'react-native';

import { monoFamily, typography, type ColorName, type TypographyVariant } from '@/constants/theme';
import { useColors } from '@/lib/theme';

type Props = TextProps & {
  variant?: TypographyVariant;
  color?: ColorName;
  tabular?: boolean;
};

export function AppText({ variant = 'body', color = 'text', tabular, style, ...props }: Props) {
  const colors = useColors();
  return (
    <Text
      {...props}
      style={[
        typography[variant],
        { color: colors[color] },
        tabular && { fontFamily: monoFamily(variant), fontVariant: ['tabular-nums'], letterSpacing: -0.2 },
        style,
      ]}
    />
  );
}
