/**
 * Both pictures are laid out at a fixed 360-point width (so text is the same size on every
 * phone) and exported at 1080 px wide. The on-screen preview is just scaled down.
 */
export const BASE_WIDTH = 360;

export type Format = 'post' | 'story';

export const FORMATS: Record<Format, { label: string; ratio: number; description: string }> = {
  // 1080 × 1350: Instagram feed, WhatsApp, X.
  post: { label: 'Post', ratio: 5 / 4, description: 'Square-ish picture for feeds and chats' },
  // 1080 × 1920: Instagram and WhatsApp stories.
  story: { label: 'Story', ratio: 16 / 9, description: 'Tall picture for stories' },
};
