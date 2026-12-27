import { usePreventRemove } from 'expo-router';
import { useState } from 'react';

import { showAlert } from '@/components/dialog';

/**
 * Asks before closing a form that was changed since it opened, whether by ✕ or the back button.
 * Pass everything the person can change in `form`, and `saving` while it's being sent: closing is
 * fine then. Call the returned function just before leaving on purpose, once saved or deleted.
 */
export function useConfirmDiscard(form: unknown, saving: boolean) {
  const current = JSON.stringify(form);
  const [opened] = useState(current);
  const [leaving, setLeaving] = useState(false);
  const allowClosing = usePreventRemove(current !== opened && !saving && !leaving, ({ repeat }) =>
    showAlert('Discard what you typed?', 'It isn’t saved yet.', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setLeaving(true);
          repeat();
        },
      },
    ]),
  );
  return () => {
    setLeaving(true);
    allowClosing();
  };
}
