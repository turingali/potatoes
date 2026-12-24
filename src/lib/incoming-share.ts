import { useRouter } from 'expo-router';
import { useIncomingShare } from 'expo-sharing';
import { useEffect } from 'react';

/**
 * Opens the import sheet when a reel is shared into potatoes from Instagram. Mounted in the
 * tabs layout, which is always underneath while signed in. It reads the shared text straight
 * from expo-sharing (checked at launch and whenever the app comes to the foreground), so it
 * works the same on a cold start and when the app was already open.
 */
export function useRecipeShares() {
  const router = useRouter();
  const { sharedPayloads, clearSharedPayloads } = useIncomingShare();
  const text = sharedPayloads.find((p) => p.shareType === 'text' || p.shareType === 'url')?.value;

  useEffect(() => {
    if (!text) return;
    // Clearing (native and the hook's memory) means the same reel can be shared again later.
    clearSharedPayloads();
    router.push({ pathname: '/import-recipe', params: { shared: text } });
  }, [text, router, clearSharedPayloads]);
}
