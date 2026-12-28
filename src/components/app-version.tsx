import Constants from 'expo-constants';
import { format } from 'date-fns';
import { createdAt } from 'expo-updates';
import { StyleSheet, View } from 'react-native';

import { AppText } from './app-text';

/**
 * The installed version, and when the update that's running was made. The version only changes
 * with a new install; the time changes with every update sent to the phone.
 */
export function AppVersion() {
  return (
    <View accessible style={styles.version}>
      <AppText variant="caption" color="textSecondary">
        Version {Constants.expoConfig?.version}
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
