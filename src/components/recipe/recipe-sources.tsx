import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/app-text';
import { HandText, Sketch } from '@/components/hand-drawn';
import { Icon } from '@/components/icon';
import { ListGroup, ListRow } from '@/components/list-group';
import { RoundButton } from '@/components/round-button';
import { BAR_TITLE, iconSize, radius, size, spacing } from '@/constants/theme';
import { useRouter } from '@/lib/navigation';
import { themedStyles } from '@/lib/theme';

const sources = [
  { source: 'text', icon: 'scroll', title: 'Write or paste', subtitle: 'Ingredients, steps or a message' },
  { source: 'link', icon: 'reel', title: 'Instagram Reel', subtitle: 'Paste a link to a cooking Reel' },
  { source: 'video', icon: 'video', title: 'Video from phone', subtitle: 'Choose a clip from your gallery' },
] as const;

export type RecipeSource = (typeof sources)[number]['source'];

export function RecipeSources({ onPick, error }: { onPick: (source: RecipeSource) => void; error: string | null }) {
  const router = useRouter();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const close = () => router.back();

  return (
    <View style={[styles.backdrop, { paddingTop: insets.top }]} accessibilityViewIsModal>
      <Pressable style={StyleSheet.absoluteFill} accessible={false} onPress={close} />
      <ScrollView
        bounces={false}
        style={styles.sheet}
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}>
        <View style={styles.header}>
          <HandText size={BAR_TITLE} accessibilityRole="header">New recipe</HandText>
          <RoundButton icon="close" label="Close" onPress={close} />
        </View>
        <ListGroup inset={spacing.lg + size.compact + spacing.md}>
          {sources.map(({ source, icon, title, subtitle }) => (
            <ListRow
              key={source}
              title={title}
              subtitle={<AppText variant="caption" color="textSecondary">{subtitle}</AppText>}
              leading={<Sketch name={icon} size={size.compact} />}
              trailing={<Icon name="chevronRight" size={iconSize.md} color="textSecondary" />}
              accessibilityLabel={title}
              accessibilityHint={subtitle}
              onPress={() => onPick(source)}
            />
          ))}
        </ListGroup>
        <AppText variant="caption" color={error ? 'danger' : 'textSecondary'} accessibilityLiveRegion="polite">
          {error ?? 'You can check the ingredients and steps before logging.'}
        </AppText>
      </ScrollView>
    </View>
  );
}

const useStyles = themedStyles((colors) => ({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: colors.scrim },
  sheet: {
    flexGrow: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
  },
  content: { padding: spacing.lg, gap: spacing.lg },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
}));
