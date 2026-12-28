import { Text, type TextProps } from 'react-native';

import { monoFamily, typography, type ColorName, type TypographyVariant } from '@/constants/theme';
import { useColors } from '@/lib/theme';

type Props = TextProps & {
  variant?: TypographyVariant;
  color?: ColorName;
  /** Numbers: set in Lilex (monospace) so digits line up and don't jiggle when they change. */
  tabular?: boolean;
};

export function AppText({ variant = 'body', color = variant === 'title' ? 'ink' : 'text', tabular, style, ...props }: Props) {
  const colors = useColors();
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
