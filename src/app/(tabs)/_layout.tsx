import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';

import { TabBar, TabButton } from '@/components/tab-bar';
import { useRecipeShares } from '@/lib/incoming-share';
import { usePreloadHistory } from '@/lib/preload-history';
import { usePreloadTavern } from '@/lib/tavern';
import { themedStyles } from '@/lib/theme';

export default function TabsLayout() {
  const styles = useStyles();
  useRecipeShares();
  usePreloadHistory();
  usePreloadTavern();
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
          <TabTrigger name="history" href="/history" asChild>
            <TabButton icon="calendar" label="History" />
          </TabTrigger>
        </TabBar>
      </TabList>
    </Tabs>
  );
}

const useStyles = themedStyles((colors) => ({
  root: {
    flex: 1,
    backgroundColor: colors.background,
  },
}));
