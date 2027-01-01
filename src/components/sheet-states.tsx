import { SheetFrame } from './sheet-frame';
import { Skeleton } from './skeleton';
import { StateMessage } from './state-message';

/** Placeholder sheet while the thing being edited loads. */
export function LoadingSheet({ title }: { title: string }) {
  return (
    <SheetFrame title={title}>
      <Skeleton height={72} />
      <Skeleton height={60} />
      <Skeleton height={60} />
      <Skeleton height={48} />
    </SheetFrame>
  );
}

/** Sheet shown when loading failed, with a retry. */
export function ErrorSheet({
  title,
  message,
  retry,
}: {
  title: string;
  message: string;
  retry?: () => unknown;
}) {
  return (
    <SheetFrame title={title}>
      <StateMessage
        title="Couldn’t open this"
        description={message}
        action={retry && { label: 'Try again', icon: 'refresh', onPress: () => void retry() }}
      />
    </SheetFrame>
  );
}
