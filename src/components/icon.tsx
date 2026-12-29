import { SymbolView } from 'expo-symbols';
import type { ComponentProps } from 'react';

import { iconSize, type ColorName } from '@/constants/theme';
import { useColors } from '@/lib/theme';

type SymbolName = ComponentProps<typeof SymbolView>['name'];

/** One name per icon, mapped to SF Symbols (iOS) and Material Symbols (Android/web). */
const ICONS = {
  add: { ios: 'plus', android: 'add', web: 'add' },
  chevronLeft: { ios: 'chevron.left', android: 'chevron_left', web: 'chevron_left' },
  chevronRight: { ios: 'chevron.right', android: 'chevron_right', web: 'chevron_right' },
  chevronDown: { ios: 'chevron.down', android: 'expand_more', web: 'expand_more' },
  backspace: { ios: 'delete.left', android: 'backspace', web: 'backspace' },
  minus: { ios: 'minus', android: 'remove', web: 'remove' },
  check: { ios: 'checkmark', android: 'check', web: 'check' },
  supplement: { ios: 'pills', android: 'medication', web: 'medication' },
  checkCircle: { ios: 'checkmark.circle.fill', android: 'check_circle', web: 'check_circle' },
  circle: { ios: 'circle', android: 'radio_button_unchecked', web: 'radio_button_unchecked' },
  close: { ios: 'xmark', android: 'close', web: 'close' },
  meal: { ios: 'fork.knife', android: 'restaurant', web: 'restaurant' },
  trash: { ios: 'trash', android: 'delete', web: 'delete' },
  refresh: { ios: 'arrow.clockwise', android: 'refresh', web: 'refresh' },
  bookmark: { ios: 'bookmark', android: 'bookmark', web: 'bookmark' },
  calendar: { ios: 'calendar', android: 'calendar_month', web: 'calendar_month' },
  edit: { ios: 'pencil', android: 'edit', web: 'edit' },
  camera: { ios: 'camera', android: 'photo_camera', web: 'photo_camera' },
  photo: { ios: 'photo', android: 'image', web: 'image' },
  tavern: { ios: 'mug.fill', android: 'sports_bar', web: 'sports_bar' },
  heart: { ios: 'heart', android: 'favorite_border', web: 'favorite_border' },
  share: { ios: 'square.and.arrow.up', android: 'share', web: 'share' },
  link: { ios: 'link', android: 'link', web: 'link' },
  video: { ios: 'video', android: 'videocam', web: 'videocam' },
  recipe: { ios: 'book', android: 'menu_book', web: 'menu_book' },
  openExternal: { ios: 'arrow.up.right.square', android: 'open_in_new', web: 'open_in_new' },
} as const satisfies Record<string, SymbolName>;

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  size?: (typeof iconSize)[keyof typeof iconSize];
  color?: ColorName;
};

export function Icon({ name, size = iconSize.md, color = 'ink' }: Props) {
  const colors = useColors();
  return <SymbolView name={ICONS[name]} size={size} tintColor={colors[color]} />;
}
