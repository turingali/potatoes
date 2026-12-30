import * as Sharing from 'expo-sharing';
import { useEffect, useState, type ComponentRef } from 'react';
import type { View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { describeError } from '@/api/client';
import { saveToGallery, shareTo, SHARE_PLACES, type SharePlace } from '@/lib/share-to';

/** A card's pixels for each of its points: a story comes out at 1080 × 1920. */
const SHARP = 3;
/** How long the button says the picture was saved. */
const SAVED_MS = 3_000;

export type SharedWith = SharePlace | 'gallery' | 'other';

/** Takes a picture of a card and sends it somewhere. `name` is what's shared, in words. */
export function useSendPicture(name: string) {
  const [sending, setSending] = useState<SharedWith | null>(null);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useEffect(() => {
    if (!saved) return;
    const timer = setTimeout(() => setSaved(false), SAVED_MS);
    return () => clearTimeout(timer);
  }, [saved]);

  /** Forgets how the last one went. */
  const clear = () => {
    setSaved(false);
    setFailure(null);
  };

  /** Whether it was handed over. */
  const send = async (view: ComponentRef<typeof View>, size: { width: number; height: number }, to: SharedWith) => {
    clear();
    setSending(to);
    try {
      const uri = await captureRef(view, {
        format: 'jpg',
        quality: 0.95,
        result: 'tmpfile',
        width: size.width * SHARP,
        height: size.height * SHARP,
      });
      if (to === 'gallery') {
        await saveToGallery(uri);
        setSaved(true);
      } else if (to !== 'other') {
        if (!(await shareTo(to, uri))) {
          setFailure(`${SHARE_PLACES[to].app} isn’t on this phone.`);
          return false;
        }
      } else if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(uri, { mimeType: 'image/jpeg', UTI: 'public.jpeg', dialogTitle: `Share ${name}` });
      } else {
        setFailure('This phone can’t share pictures.');
        return false;
      }
      return true;
    } catch (e) {
      setFailure(`Couldn’t ${to === 'gallery' ? 'save' : 'share'} the picture. ${describeError(e)}`);
      return false;
    } finally {
      setSending(null);
    }
  };

  return { send, sending, saved, failure, clear };
}
