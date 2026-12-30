import { format } from 'date-fns';
import { createdAt } from 'expo-updates';
import { Pressable, StyleSheet } from 'react-native';

import { cutoutReport } from '@/lib/cutouts';

import { AppText } from './app-text';
import { showAlert } from './dialog';

/**
 * The version people see. Raise it with every update; 1.0.0 is the launch. It's separate from
 * `version` in app.json, which has to match the installed app for updates to reach it.
 */
const APP_VERSION = '0.1.48';

/** The version, and when the update that's running was made. Tapping it says how photo cut-outs are going. */
export function AppVersion() {
  return (
    <Pressable accessibilityRole="button" onPress={() => showAlert('Photo cut-outs', cutoutReport())} style={styles.version}>
      <AppText variant="caption" color="textSecondary">
        Version {APP_VERSION}
      </AppText>
      {createdAt ? (
        <AppText variant="caption" color="textTertiary">
          Updated {format(createdAt, 'd MMM yyyy, h:mm a')}
        </AppText>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  version: {
    alignItems: 'center',
  },
});
