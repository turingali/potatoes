import { useEffect } from 'react';

import { Stories } from '@/components/stories';
import { useRouter } from '@/lib/navigation';
import { markNewsSeen, NEWS } from '@/lib/whats-new';

/** The latest update, told like the welcome stories. Opening it is enough to count as seen. */
export default function WhatsNewScreen() {
  const router = useRouter();
  useEffect(markNewsSeen, []);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));
  return <Stories stories={NEWS.stories} onDone={close} doneHint="Goes back to Today" skipLabel="Skip what’s new" />;
}
