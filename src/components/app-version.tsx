import { format } from 'date-fns';
import { createdAt } from 'expo-updates';
import { StyleSheet, View } from 'react-native';

import { AppText } from './app-text';

/**
 * The version people see. Raise it with every update; 1.0.0 is the launch. It's separate from
 * `version` in app.json, which has to match the installed app for updates to reach it.
 */
const APP_VERSION = '0.1.11';

/** The version, and when the update that's running was made. */
export function AppVersion() {
  return (
    <View accessible style={styles.version}>
      <AppText variant="caption" color="textSecondary">
        Version {APP_VERSION}
      </AppText>
      {createdAt ? (
        <AppText variant="caption" color="textTertiary">
          Updated {format(createdAt, 'd MMM yyyy, h:mm a')}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  version: {
    alignItems: 'center',
  },
});
