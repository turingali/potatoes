import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';
import { StyleSheet } from 'react-native';

import { TabBar, TabButton } from '@/components/tab-bar';
import { colors } from '@/constants/theme';
import { useRecipeShares } from '@/lib/incoming-share';

export default function TabsLayout() {
  useRecipeShares();
  return (
    <Tabs style={styles.root}>
      <TabSlot />
      <TabList asChild>
        <TabBar>
          <TabTrigger name="index" href="/" asChild>
            <TabButton icon="meal" label="Today" />
          </TabTrigger>
          <TabTrigger name="tavern" href="/tavern" asChild>
            <TabButton icon="tavern" label="Tavern" />
          </TabTrigger>
          <TabTrigger name="saved" href="/saved" asChild>
            <TabButton icon="bookmark" label="Saved" />
          </TabTrigger>
          <TabTrigger name="supplements" href="/supplements" asChild>
            <TabButton icon="pill" label="Supps" accessibilityLabel="Supplements" />
          </TabTrigger>
          <TabTrigger name="history" href="/history" asChild>
            <TabButton icon="calendar" label="History" />
          </TabTrigger>
        </TabBar>
      </TabList>
    </Tabs>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
});
