import { router } from 'expo-router';
import { useEffect } from 'react';

/**
 * Where browser sign-in sends the phone back (potatoes://oauth-return?ticket=…).
 * expo-web-browser reads the ticket from the link itself; this screen only exists so the router
 * has somewhere to land, and closes itself straight away.
 */
export default function OAuthReturn() {
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);
  return null;
}
