import { useNavigation, useNavigationContainerRef, useRouter as useExpoRouter } from 'expo-router';
import { useMemo } from 'react';

/** When a page last started to open or close; 0 once it has. */
const moving = { open: 0, close: 0 };

/**
 * If a tap leads nowhere, taps work again after this long. Closing a changed form leads to a
 * question first, so it waits less.
 */
const GIVE_UP_MS = { open: 1000, close: 300 };

/**
 * Expo's router, except that tapping twice quickly opens or closes one page, not two. A page can
 * still be tapped while another slides in over it; those taps do nothing. Use this for anything a
 * person taps.
 */
export function useRouter() {
  const router = useExpoRouter();
  const navigation = useNavigation();
  const root = useNavigationContainerRef();

  return useMemo(() => {
    const once =
      <Args extends unknown[]>(kind: 'open' | 'close', go: (...args: Args) => void) =>
      (...args: Args) => {
        if (!navigation.isFocused() || Date.now() - moving[kind] < GIVE_UP_MS[kind]) return;
        moving[kind] = Date.now();
        const stop = root.addListener('state', () => {
          moving[kind] = 0;
          stop();
        });
        go(...args);
      };
    return {
      ...router,
      push: once('open', router.push),
      navigate: once('open', router.navigate),
      back: once('close', router.back),
    };
  }, [router, navigation, root]);
}
