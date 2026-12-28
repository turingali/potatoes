import { Box, Image, Text } from '@expo/ui/jetpack-compose';
import { background, cornerRadius, fillMaxSize, openURL, paddingAll } from '@expo/ui/jetpack-compose/modifiers';
import { createWidget } from 'expo-widgets';

export type CalendarWidgetProps = {
  /** File link to the drawn month; empty until there is one, and after signing out. */
  picture: string;
  /** The month's background, so the card has no edges when it isn't the picture's shape. */
  color: string;
  textColor: string;
};

/**
 * The home screen widget. The phone can't use our handwriting font in a widget, so the app draws
 * the month as a picture (see calendar-updater) and this only shows it.
 * It runs outside the app: everything it needs must be inside this function or in its props.
 */
const CalendarWidget = (props: CalendarWidgetProps) => {
  'widget';
  return (
    <Box
      contentAlignment="center"
      modifiers={[fillMaxSize(), background(props.color), cornerRadius(24), openURL('potatoes://history')]}>
      {props.picture ? (
        <Image
          source={{ uri: props.picture }}
          contentScale="fit"
          contentDescription="This month's food photos"
          modifiers={[fillMaxSize()]}
        />
      ) : (
        <Text color={props.textColor} modifiers={[paddingAll(16)]}>
          Open potatoes to see your month
        </Text>
      )}
    </Box>
  );
};

export default createWidget<CalendarWidgetProps>('CalendarWidget', CalendarWidget, {
  picture: '',
  color: '#FFFFFF',
  textColor: '#000000',
});
