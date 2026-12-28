import { usePathname } from 'expo-router';
import { TabList, Tabs, TabSlot, TabTrigger } from 'expo-router/ui';
import { useState } from 'react';

import { TabBar, TabButton } from '@/components/tab-bar';
import { useRecipeShares } from '@/lib/incoming-share';
import { ScreenContext, themedStyles } from '@/lib/theme';

export default function TabsLayout() {
  useRecipeShares();
  const tab = usePathname().slice(1);
  const [last, setLast] = useState<'today' | 'saved' | 'tavern' | 'history'>('today');
  const palette = tab === 'saved' || tab === 'tavern' || tab === 'history' ? tab : tab === '' ? 'today' : last;
  if (palette !== last) setLast(palette);
  return (
    <ScreenContext value={palette}>
      <ThemedTabs />
    </ScreenContext>
  );
}

function ThemedTabs() {
  const styles = useStyles();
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
